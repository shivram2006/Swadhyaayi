import { Request, Response, NextFunction } from 'express';
import { SubscriptionService } from './subscription.service';
import { PaymentService } from './payment.service';
import { User } from '../user/user.model';
import { sendSuccess } from '../../core/utils/response';
import {
  upgradeSubscriptionSchema,
  createStudentOrderSchema,
  createInstitutionOrderSchema,
  verifyPaymentSchema,
  adjustSeatsSchema,
} from './subscription.schema';
import { ValidationError } from '../../core/utils/appError';

export class SubscriptionController {
  static async getCurrentSubscription(req: Request, res: Response, next: NextFunction) {
    try {
      const user = (req as any).user;
      const institutionId = user?.institutionId?.toString();

      if (!institutionId) {
        throw new ValidationError('Institution context required');
      }

      const subscription = await SubscriptionService.getSubscription(institutionId);
      sendSuccess(res, subscription);
    } catch (error) {
      next(error);
    }
  }

  static async upgradeSubscription(req: Request, res: Response, next: NextFunction) {
    try {
      const user = (req as any).user;
      const institutionId = user?.institutionId?.toString();

      if (!institutionId) {
        throw new ValidationError('Institution context required');
      }

      const parsed = upgradeSubscriptionSchema.parse(req.body);

      // Paid institutional upgrades MUST go through verified Razorpay orders in production
      if (process.env.NODE_ENV === 'production' && parsed.tier !== 'FREE_TRIAL') {
        res.status(402).json({
          success: false,
          data: null,
          error: {
            code: 'PAYMENT_REQUIRED',
            message: 'Simulated upgrades are disabled in production. Create a Razorpay order via /subscriptions/orders/institution.',
          },
        });
        return;
      }

      const upgraded = await SubscriptionService.upgradeSubscription(
        institutionId,
        parsed.tier,
        parsed.billingCycle,
        parsed.additionalSeats
      );
      sendSuccess(res, upgraded);
    } catch (error) {
      next(error);
    }
  }

  static async createStudentOrder(req: Request, res: Response, next: NextFunction) {
    try {
      const user = (req as any).user;
      const userId = user?.userId || user?._id?.toString();
      if (!userId) throw new ValidationError('Student authentication required');
      const parsed = createStudentOrderSchema.parse(req.body);
      const order = await PaymentService.createStudentOrder(
        userId,
        user?.institutionId?.toString(),
        parsed.plan
      );
      sendSuccess(res, order, 201);
    } catch (error) {
      next(error);
    }
  }

  static async createInstitutionOrder(req: Request, res: Response, next: NextFunction) {
    try {
      const user = (req as any).user;
      const institutionId = user?.institutionId?.toString();
      if (!institutionId) throw new ValidationError('Institution context required');
      const parsed = createInstitutionOrderSchema.parse(req.body);
      const order = await PaymentService.createInstitutionOrder(
        institutionId,
        parsed.tier,
        parsed.billingCycle,
        parsed.additionalSeats
      );
      sendSuccess(res, order, 201);
    } catch (error) {
      next(error);
    }
  }

  static async verifyPayment(req: Request, res: Response, next: NextFunction) {
    try {
      const user = (req as any).user;
      const parsed = verifyPaymentSchema.parse(req.body);
      const result = await PaymentService.verifyCheckoutSignature(
        parsed.razorpay_order_id,
        parsed.razorpay_payment_id,
        parsed.razorpay_signature,
        user?.userId || user?._id?.toString(),
        user?.institutionId?.toString()
      );
      sendSuccess(res, {
        verified: true,
        alreadyProcessed: result.alreadyProcessed,
        orderId: parsed.razorpay_order_id,
        status: result.order?.status || 'PAID',
      });
    } catch (error) {
      next(error);
    }
  }

  static async getInvoices(req: Request, res: Response, next: NextFunction) {
    try {
      const user = (req as any).user;
      const institutionId = user?.institutionId?.toString();

      if (!institutionId) {
        throw new ValidationError('Institution context required');
      }

      const invoices = await SubscriptionService.getInvoices(institutionId);
      sendSuccess(res, invoices);
    } catch (error) {
      next(error);
    }
  }

  static async getAdminTelemetry(_req: Request, res: Response, next: NextFunction) {
    try {
      const telemetry = await SubscriptionService.getAdminTelemetry();
      sendSuccess(res, telemetry);
    } catch (error) {
      next(error);
    }
  }

  static async adminAdjustSeats(req: Request, res: Response, next: NextFunction) {
    try {
      const id = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
      const parsed = adjustSeatsSchema.parse(req.body);
      const adjusted = await SubscriptionService.adminAdjustSeats(id, parsed.seatLimit);
      sendSuccess(res, adjusted);
    } catch (error) {
      next(error);
    }
  }

  static async handleWebhook(req: Request, res: Response, next: NextFunction) {
    try {
      const rawBody: Buffer = Buffer.isBuffer(req.body)
        ? req.body
        : (req as any).rawBody instanceof Buffer
          ? (req as any).rawBody
          : Buffer.from(JSON.stringify(req.body || {}), 'utf8');
      const sigHeader = req.headers['x-razorpay-signature'];
      const providedSig = Array.isArray(sigHeader) ? sigHeader[0] : sigHeader;
      const eventIdHeader = req.headers['x-razorpay-event-id'];
      const eventId = Array.isArray(eventIdHeader) ? eventIdHeader[0] : eventIdHeader;

      const result = await PaymentService.handleRazorpayWebhook(rawBody, providedSig, eventId);
      sendSuccess(res, result);
    } catch (error) {
      next(error);
    }
  }

  static async activateStudentSubscription(req: Request, res: Response, next: NextFunction) {
    try {
      const user = (req as any).user;
      const userId = user?.userId || user?._id?.toString();
      if (!userId) {
        throw new ValidationError('Student authentication required');
      }

      const ALLOWED_PLANS = ['PRO_MONTHLY', 'PRO_ANNUAL', 'CAMPUS_PASS'];
      const rawPlan = typeof req.body?.plan === 'string' ? req.body.plan.trim().toUpperCase() : 'PRO_ANNUAL';
      if (!ALLOWED_PLANS.includes(rawPlan)) {
        throw new ValidationError(`Invalid plan. Must be one of: ${ALLOWED_PLANS.join(', ')}`);
      }
      // Paid plans CANNOT be activated directly in production — must verify Razorpay order/webhook
      if (process.env.NODE_ENV === 'production' && rawPlan !== 'CAMPUS_PASS') {
        res.status(402).json({
          success: false,
          data: null,
          error: {
            code: 'PAYMENT_REQUIRED',
            message: 'Simulated payments are disabled in production. Use /subscriptions/orders/student and /subscriptions/verify.',
          },
        });
        return;
      }

      const updated = await User.findByIdAndUpdate(
        userId,
        {
          isSubscribed: true,
          subscriptionPlan: rawPlan,
          subscribedAt: new Date(),
        },
        { returnDocument: 'after' }
      ).select('isSubscribed subscriptionPlan subscribedAt');

      sendSuccess(res, {
        isSubscribed: !!updated?.isSubscribed,
        subscriptionPlan: updated?.subscriptionPlan,
        subscribedAt: updated?.subscribedAt,
      });
    } catch (error) {
      next(error);
    }
  }
}
