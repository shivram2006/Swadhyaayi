import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import request from 'supertest';
import { createApp } from '../../src/app';
import { generateAccessToken } from '../../src/core/utils/jwt';
import {
  PaymentService,
  computeWebhookHmac,
  computePaymentHmac,
  STUDENT_PLAN_PRICES_PAISE,
  INSTITUTION_PLAN_PRICES_PAISE,
  ADDITIONAL_SEAT_PRICE_PAISE,
} from '../../src/modules/subscription/payment.service';
import { PaymentOrder, WebhookEvent } from '../../src/modules/subscription/payment.model';
import { User } from '../../src/modules/user/user.model';

describe('Razorpay Payment Order & Raw-Body HMAC Webhook Tests', () => {
  const originalEnv = { ...process.env };
  const app = createApp();
  const webhookSecret = 'whsec_test_secret_12345';
  const keySecret = 'keysec_test_secret_67890';

  const studentId = '60d5ecb8b5c9c614b8e8b003';
  const otherStudentId = '60d5ecb8b5c9c614b8e8b099';
  const studentToken = generateAccessToken({
    userId: studentId,
    role: 'STUDENT',
    institutionId: '60d5ecb8b5c9c614b8e8b999',
  });
  const adminToken = generateAccessToken({
    userId: '60d5ecb8b5c9c614b8e8b001',
    role: 'INSTITUTION_ADMIN',
    institutionId: '60d5ecb8b5c9c614b8e8b999',
  });

  beforeEach(() => {
    vi.restoreAllMocks();
    process.env.RAZORPAY_KEY_ID = 'rzp_test_dummy';
    process.env.RAZORPAY_KEY_SECRET = keySecret;
    process.env.RAZORPAY_WEBHOOK_SECRET = webhookSecret;
    process.env.NODE_ENV = 'test';
  });

  afterEach(() => {
    process.env = { ...originalEnv };
  });

  it('calculates student and institutional prices strictly on the server', () => {
    expect(PaymentService.calculateStudentAmountPaise('PRO_MONTHLY').amountPaise).toBe(
      STUDENT_PLAN_PRICES_PAISE.PRO_MONTHLY
    );
    expect(PaymentService.calculateStudentAmountPaise('pro_annual').amountPaise).toBe(
      STUDENT_PLAN_PRICES_PAISE.PRO_ANNUAL
    );
    expect(() => PaymentService.calculateStudentAmountPaise('CAMPUS_PASS')).toThrow();
    expect(
      PaymentService.calculateInstitutionAmountPaise('STANDARD_CAMPUS', 'ANNUAL', 10)
    ).toBe(INSTITUTION_PLAN_PRICES_PAISE.STANDARD_CAMPUS.ANNUAL + 10 * ADDITIONAL_SEAT_PRICE_PAISE);
    expect(
      PaymentService.calculateInstitutionAmountPaise('ENTERPRISE_UNIVERSITY', 'MONTHLY', 50)
    ).toBe(INSTITUTION_PLAN_PRICES_PAISE.ENTERPRISE_UNIVERSITY.MONTHLY);
  });

  it('verifies valid raw-body webhook HMAC and activates student subscription', async () => {
    const rawPayload = JSON.stringify({
      event: 'payment.captured',
      payload: {
        payment: {
          entity: {
            id: 'pay_test_001',
            order_id: 'order_test_001',
            amount: STUDENT_PLAN_PRICES_PAISE.PRO_ANNUAL,
          },
        },
      },
    });
    const sig = computeWebhookHmac(rawPayload, webhookSecret);

    vi.spyOn(WebhookEvent, 'findOne').mockReturnValue({ lean: vi.fn().mockResolvedValue(null) } as any);
    const createEventSpy = vi.spyOn(WebhookEvent, 'create').mockResolvedValue({} as any);
    vi.spyOn(PaymentOrder, 'findOne').mockReturnValue({
      lean: vi.fn().mockResolvedValue({
        razorpayOrderId: 'order_test_001',
        purpose: 'STUDENT_PLAN',
        userId: studentId,
        planCode: 'PRO_ANNUAL',
        amountPaise: STUDENT_PLAN_PRICES_PAISE.PRO_ANNUAL,
        status: 'CREATED',
      }),
    } as any);
    vi.spyOn(PaymentOrder, 'findOneAndUpdate').mockResolvedValue({
      razorpayOrderId: 'order_test_001',
      purpose: 'STUDENT_PLAN',
      userId: studentId,
      planCode: 'PRO_ANNUAL',
      status: 'PAID',
    } as any);
    const userSpy = vi.spyOn(User, 'findByIdAndUpdate').mockResolvedValue({} as any);

    const res = await request(app)
      .post('/api/v1/subscriptions/webhook')
      .set('Content-Type', 'application/json')
      .set('x-razorpay-signature', sig)
      .set('x-razorpay-event-id', 'evt_001')
      .send(rawPayload);

    expect(res.status).toBe(200);
    expect(res.body.data.received).toBe(true);
    expect(res.body.data.idempotentDuplicate).toBe(false);
    expect(createEventSpy).toHaveBeenCalledTimes(1);
    expect(userSpy).toHaveBeenCalledTimes(1);
  });

  it('rejects tampered raw webhook body or missing signature with 401', async () => {
    const originalBody = JSON.stringify({ event: 'payment.captured', amount: 100 });
    const sig = computeWebhookHmac(originalBody, webhookSecret);
    const tamperedBody = JSON.stringify({ event: 'payment.captured', amount: 1 });

    const r1 = await request(app)
      .post('/api/v1/subscriptions/webhook')
      .set('Content-Type', 'application/json')
      .set('x-razorpay-signature', sig)
      .send(tamperedBody);
    expect(r1.status).toBe(401);

    const r2 = await request(app)
      .post('/api/v1/subscriptions/webhook')
      .set('Content-Type', 'application/json')
      .send(originalBody);
    expect(r2.status).toBe(401);
  });

  it('handles duplicate webhooks idempotently without re-activating', async () => {
    const rawPayload = JSON.stringify({ event: 'payment.captured' });
    const sig = computeWebhookHmac(rawPayload, webhookSecret);

    vi.spyOn(WebhookEvent, 'findOne').mockReturnValue({
      lean: vi.fn().mockResolvedValue({ eventId: 'evt_dup' }),
    } as any);
    const fulfillSpy = vi.spyOn(PaymentService, 'fulfillOrder');

    const res = await request(app)
      .post('/api/v1/subscriptions/webhook')
      .set('Content-Type', 'application/json')
      .set('x-razorpay-signature', sig)
      .set('x-razorpay-event-id', 'evt_dup')
      .send(rawPayload);

    expect(res.status).toBe(200);
    expect(res.body.data.idempotentDuplicate).toBe(true);
    expect(fulfillSpy).not.toHaveBeenCalled();
  });

  it('rejects captured amount mismatch in webhook', async () => {
    const rawPayload = JSON.stringify({
      event: 'payment.captured',
      payload: {
        payment: {
          entity: {
            id: 'pay_mismatch',
            order_id: 'order_mismatch',
            amount: 100, // tampered low amount
          },
        },
      },
    });
    const sig = computeWebhookHmac(rawPayload, webhookSecret);
    vi.spyOn(WebhookEvent, 'findOne').mockReturnValue({ lean: vi.fn().mockResolvedValue(null) } as any);
    vi.spyOn(WebhookEvent, 'create').mockResolvedValue({} as any);
    vi.spyOn(PaymentOrder, 'findOne').mockReturnValue({
      lean: vi.fn().mockResolvedValue({
        razorpayOrderId: 'order_mismatch',
        amountPaise: STUDENT_PLAN_PRICES_PAISE.PRO_ANNUAL,
        status: 'CREATED',
      }),
    } as any);

    const res = await request(app)
      .post('/api/v1/subscriptions/webhook')
      .set('Content-Type', 'application/json')
      .set('x-razorpay-signature', sig)
      .send(rawPayload);

    expect(res.status).toBe(400);
  });

  it('verifies checkout HMAC signature and enforces order ownership', async () => {
    const validSig = computePaymentHmac('order_own', 'pay_own', keySecret);
    vi.spyOn(PaymentOrder, 'findOne').mockReturnValue({
      lean: vi.fn().mockResolvedValue({
        razorpayOrderId: 'order_own',
        purpose: 'STUDENT_PLAN',
        userId: { toString: () => otherStudentId },
        planCode: 'PRO_MONTHLY',
        amountPaise: STUDENT_PLAN_PRICES_PAISE.PRO_MONTHLY,
        status: 'CREATED',
      }),
    } as any);

    const rWrongUser = await request(app)
      .post('/api/v1/subscriptions/verify')
      .set('Authorization', `Bearer ${studentToken}`)
      .send({
        razorpay_order_id: 'order_own',
        razorpay_payment_id: 'pay_own',
        razorpay_signature: validSig,
      });
    expect(rWrongUser.status).toBe(401);

    const rBadSig = await request(app)
      .post('/api/v1/subscriptions/verify')
      .set('Authorization', `Bearer ${studentToken}`)
      .send({
        razorpay_order_id: 'order_own',
        razorpay_payment_id: 'pay_own',
        razorpay_signature: '0'.repeat(64),
      });
    expect(rBadSig.status).toBe(401);
  });

  it('makes simulated payments impossible in production (returns 402)', async () => {
    process.env.NODE_ENV = 'production';
    const mongooseMod = await import('mongoose');
    const prevState = mongooseMod.default.connection.readyState;
    Object.defineProperty(mongooseMod.default.connection, 'readyState', { value: 1, configurable: true });
    try {
      const rStudent = await request(app)
        .post('/api/v1/subscriptions/student/activate')
        .set('Authorization', `Bearer ${studentToken}`)
        .send({ plan: 'PRO_ANNUAL', paymentVerifiedToken: 'fake-token' });
      expect(rStudent.status).toBe(402);

      const rInst = await request(app)
        .post('/api/v1/subscriptions/upgrade')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ tier: 'ENTERPRISE_UNIVERSITY', billingCycle: 'ANNUAL' });
      expect(rInst.status).toBe(402);
    } finally {
      Object.defineProperty(mongooseMod.default.connection, 'readyState', { value: prevState, configurable: true });
    }
  });
});
