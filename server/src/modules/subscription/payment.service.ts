import crypto from 'crypto';
import { Types } from 'mongoose';
import { PaymentOrder, WebhookEvent } from './payment.model';
import { SubscriptionService } from './subscription.service';
import { SubscriptionTier, BillingCycle } from './subscription.model';
import { User } from '../user/user.model';
import {
  ServiceUnavailableError,
  UnauthorizedError,
  ValidationError,
  NotFoundError,
} from '../../core/utils/appError';

export const STUDENT_PLAN_PRICES_PAISE: Record<'PRO_MONTHLY' | 'PRO_ANNUAL', number> = {
  PRO_MONTHLY: 299 * 100, // ₹299
  PRO_ANNUAL: 1999 * 100, // ₹1,999
};

export const INSTITUTION_PLAN_PRICES_PAISE: Record<
  Exclude<SubscriptionTier, 'FREE_TRIAL'>,
  Record<BillingCycle, number>
> = {
  STANDARD_CAMPUS: {
    MONTHLY: 25000 * 100,
    ANNUAL: 250000 * 100,
  },
  ENTERPRISE_UNIVERSITY: {
    MONTHLY: 60000 * 100,
    ANNUAL: 600000 * 100,
  },
};

export const ADDITIONAL_SEAT_PRICE_PAISE = 500 * 100; // ₹500/seat

export function timingSafeHexCompare(expectedHex: string, providedHex: string): boolean {
  if (!expectedHex || !providedHex || expectedHex.length !== providedHex.length) {
    return false;
  }
  try {
    const a = Buffer.from(expectedHex, 'hex');
    const b = Buffer.from(providedHex, 'hex');
    if (a.length !== b.length || a.length === 0) return false;
    return crypto.timingSafeEqual(a, b);
  } catch {
    return false;
  }
}

export function computeWebhookHmac(rawBody: Buffer | string, secret: string): string {
  return crypto.createHmac('sha256', secret).update(rawBody).digest('hex');
}

export function computePaymentHmac(orderId: string, paymentId: string, secret: string): string {
  return crypto.createHmac('sha256', secret).update(`${orderId}|${paymentId}`).digest('hex');
}

export class PaymentService {
  static getKeys() {
    return {
      keyId: process.env.RAZORPAY_KEY_ID || '',
      keySecret: process.env.RAZORPAY_KEY_SECRET || '',
      webhookSecret: process.env.RAZORPAY_WEBHOOK_SECRET || process.env.BILLING_WEBHOOK_SECRET || '',
    };
  }

  static calculateStudentAmountPaise(plan: string): { planCode: 'PRO_MONTHLY' | 'PRO_ANNUAL'; amountPaise: number } {
    const upper = plan.trim().toUpperCase();
    if (upper !== 'PRO_MONTHLY' && upper !== 'PRO_ANNUAL') {
      throw new ValidationError('Paid student plan must be PRO_MONTHLY or PRO_ANNUAL');
    }
    return { planCode: upper, amountPaise: STUDENT_PLAN_PRICES_PAISE[upper] };
  }

  static calculateInstitutionAmountPaise(
    tier: SubscriptionTier,
    billingCycle: BillingCycle,
    additionalSeats: number = 0
  ): number {
    if (tier === 'FREE_TRIAL') return 0;
    const base = INSTITUTION_PLAN_PRICES_PAISE[tier][billingCycle];
    const seatCost = tier === 'STANDARD_CAMPUS' ? Math.max(0, additionalSeats) * ADDITIONAL_SEAT_PRICE_PAISE : 0;
    return base + seatCost;
  }

  private static async createRemoteOrder(amountPaise: number, currency: string, receipt: string, notes: Record<string, string>) {
    const { keyId, keySecret } = this.getKeys();
    if (!keyId || !keySecret) {
      throw new ServiceUnavailableError(
        'Payment gateway is not configured. Set RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET.',
        'PAYMENT_GATEWAY_NOT_CONFIGURED'
      );
    }

    const authHeader = Buffer.from(`${keyId}:${keySecret}`).toString('base64');
    const resp = await fetch('https://api.razorpay.com/v1/orders', {
      method: 'POST',
      headers: {
        Authorization: `Basic ${authHeader}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        amount: amountPaise,
        currency,
        receipt,
        notes,
      }),
    });

    if (!resp.ok) {
      throw new ServiceUnavailableError(
        `Payment gateway order creation failed (HTTP ${resp.status})`,
        'PAYMENT_GATEWAY_ERROR'
      );
    }

    return (await resp.json()) as { id: string; amount: number; currency: string; status: string };
  }

  static async createStudentOrder(userId: string, institutionId: string | undefined, plan: string) {
    const { planCode, amountPaise } = this.calculateStudentAmountPaise(plan);
    const { keyId } = this.getKeys();
    const receipt = `stu_${userId.slice(-8)}_${Date.now().toString(36)}`;

    const remote = await this.createRemoteOrder(amountPaise, 'INR', receipt, {
      purpose: 'STUDENT_PLAN',
      userId,
      planCode,
    });

    await PaymentOrder.create({
      razorpayOrderId: remote.id,
      purpose: 'STUDENT_PLAN',
      userId: new Types.ObjectId(userId),
      institutionId: institutionId && Types.ObjectId.isValid(institutionId) ? new Types.ObjectId(institutionId) : undefined,
      planCode,
      amountPaise,
      currency: 'INR',
      status: 'CREATED',
    });

    return {
      orderId: remote.id,
      amount: amountPaise,
      currency: 'INR',
      keyId,
      plan: planCode,
    };
  }

  static async createInstitutionOrder(
    institutionId: string,
    tier: SubscriptionTier,
    billingCycle: BillingCycle,
    additionalSeats: number = 0
  ) {
    const amountPaise = this.calculateInstitutionAmountPaise(tier, billingCycle, additionalSeats);
    if (amountPaise === 0) {
      throw new ValidationError('Free trial does not require a payment order');
    }

    const { keyId } = this.getKeys();
    const receipt = `inst_${institutionId.slice(-8)}_${Date.now().toString(36)}`;

    const remote = await this.createRemoteOrder(amountPaise, 'INR', receipt, {
      purpose: 'INSTITUTION_UPGRADE',
      institutionId,
      tier,
      billingCycle,
      additionalSeats: String(additionalSeats),
    });

    await PaymentOrder.create({
      razorpayOrderId: remote.id,
      purpose: 'INSTITUTION_UPGRADE',
      institutionId: new Types.ObjectId(institutionId),
      tier,
      billingCycle,
      additionalSeats,
      amountPaise,
      currency: 'INR',
      status: 'CREATED',
    });

    return {
      orderId: remote.id,
      amount: amountPaise,
      currency: 'INR',
      keyId,
      tier,
      billingCycle,
      additionalSeats,
    };
  }

  static async fulfillOrder(orderId: string, paymentId: string): Promise<{ alreadyProcessed: boolean; order: any }> {
    const order = await PaymentOrder.findOne({ razorpayOrderId: orderId });
    if (!order) {
      throw new NotFoundError(`Payment order ${orderId} not found`);
    }

    if (order.status === 'PAID') {
      return { alreadyProcessed: true, order };
    }

    // Atomic state transition to prevent duplicate activations under concurrent webhook/client verify
    const updated = await PaymentOrder.findOneAndUpdate(
      { razorpayOrderId: orderId, status: { $ne: 'PAID' } },
      { $set: { status: 'PAID', razorpayPaymentId: paymentId, verifiedAt: new Date() } },
      { returnDocument: 'after' }
    );

    if (!updated) {
      return { alreadyProcessed: true, order };
    }

    if (updated.purpose === 'STUDENT_PLAN' && updated.userId && updated.planCode) {
      await User.findByIdAndUpdate(updated.userId, {
        isSubscribed: true,
        subscriptionPlan: updated.planCode,
        subscribedAt: new Date(),
      });
    } else if (updated.purpose === 'INSTITUTION_UPGRADE' && updated.institutionId && updated.tier) {
      await SubscriptionService.upgradeSubscription(
        updated.institutionId.toString(),
        updated.tier,
        updated.billingCycle || 'ANNUAL',
        updated.additionalSeats || 0
      );
    }

    return { alreadyProcessed: false, order: updated };
  }

  static async verifyCheckoutSignature(
    orderId: string,
    paymentId: string,
    signature: string,
    requesterUserId?: string,
    requesterInstitutionId?: string
  ) {
    const { keySecret } = this.getKeys();
    if (!keySecret) {
      throw new ServiceUnavailableError(
        'Payment gateway secret is not configured',
        'PAYMENT_GATEWAY_NOT_CONFIGURED'
      );
    }

    const expected = computePaymentHmac(orderId, paymentId, keySecret);
    if (!timingSafeHexCompare(expected, signature)) {
      throw new UnauthorizedError('Invalid payment signature verification');
    }

    const order = await PaymentOrder.findOne({ razorpayOrderId: orderId }).lean();
    if (!order) {
      throw new NotFoundError('Payment order not found');
    }

    // Ownership binding: prevent reusing another user's or tenant's verified order
    if (order.purpose === 'STUDENT_PLAN' && requesterUserId && order.userId?.toString() !== requesterUserId) {
      throw new UnauthorizedError('Payment order does not belong to this student');
    }
    if (
      order.purpose === 'INSTITUTION_UPGRADE' &&
      requesterInstitutionId &&
      order.institutionId?.toString() !== requesterInstitutionId
    ) {
      throw new UnauthorizedError('Payment order does not belong to this institution');
    }

    return this.fulfillOrder(orderId, paymentId);
  }

  static async handleRazorpayWebhook(
    rawBody: Buffer,
    providedSignature: string | undefined,
    eventIdHeader: string | undefined
  ) {
    const { webhookSecret } = this.getKeys();
    if (!webhookSecret) {
      throw new ServiceUnavailableError(
        'Webhook secret is not configured. Set RAZORPAY_WEBHOOK_SECRET.',
        'WEBHOOK_NOT_CONFIGURED'
      );
    }

    if (!providedSignature) {
      throw new UnauthorizedError('Missing X-Razorpay-Signature header');
    }

    const expected = computeWebhookHmac(rawBody, webhookSecret);
    if (!timingSafeHexCompare(expected, providedSignature)) {
      throw new UnauthorizedError('Invalid Razorpay webhook signature');
    }

    let payload: any;
    try {
      payload = JSON.parse(rawBody.toString('utf8'));
    } catch {
      throw new ValidationError('Invalid JSON payload in webhook body');
    }

    const eventType: string = payload?.event || 'unknown';
    const paymentEntity = payload?.payload?.payment?.entity;
    const orderEntity = payload?.payload?.order?.entity;
    const razorpayPaymentId: string | undefined = paymentEntity?.id;
    const razorpayOrderId: string | undefined = paymentEntity?.order_id || orderEntity?.id;

    // Derive deterministic idempotency key
    const eventId =
      eventIdHeader ||
      `${eventType}:${razorpayPaymentId || razorpayOrderId || crypto.createHash('sha256').update(rawBody).digest('hex')}`;

    const existing = await WebhookEvent.findOne({ eventId }).lean();
    if (existing) {
      return { received: true, idempotentDuplicate: true, event: eventType };
    }

    // Record idempotency marker before fulfilling
    await WebhookEvent.create({
      eventId,
      eventType,
      razorpayOrderId,
      razorpayPaymentId,
      processedAt: new Date(),
    });

    if ((eventType === 'payment.captured' || eventType === 'order.paid') && razorpayOrderId && razorpayPaymentId) {
      const order = await PaymentOrder.findOne({ razorpayOrderId }).lean();
      if (order) {
        // Verify captured amount matches server-calculated order amount
        const capturedAmount = paymentEntity?.amount ?? orderEntity?.amount_paid;
        if (typeof capturedAmount === 'number' && capturedAmount !== order.amountPaise) {
          throw new ValidationError(
            `Captured amount mismatch: expected ${order.amountPaise}, received ${capturedAmount}`
          );
        }
        await this.fulfillOrder(razorpayOrderId, razorpayPaymentId);
      }
    } else if (eventType === 'payment.failed' && razorpayOrderId) {
      await PaymentOrder.updateOne(
        { razorpayOrderId, status: 'CREATED' },
        { $set: { status: 'FAILED', razorpayPaymentId } }
      );
    }

    return { received: true, idempotentDuplicate: false, event: eventType };
  }
}
