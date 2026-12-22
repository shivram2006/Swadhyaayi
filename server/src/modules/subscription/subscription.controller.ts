import { Request, Response, NextFunction } from 'express';
import { SubscriptionService } from './subscription.service';
import { User } from '../user/user.model';
import { sendSuccess } from '../../core/utils/response';
import {
  upgradeSubscriptionSchema,
  adjustSeatsSchema,
  billingWebhookSchema,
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
      const webhookSecret = process.env.BILLING_WEBHOOK_SECRET;
      const providedSig = req.headers['x-webhook-signature'] || req.headers['stripe-signature'] || req.headers['x-razorpay-signature'];
      if (process.env.NODE_ENV === 'production' && (!webhookSecret || !providedSig)) {
        res.status(401).json({
          success: false,
          data: null,
          error: { code: 'UNAUTHORIZED', message: 'Missing or invalid billing webhook signature' },
        });
        return;
      }
      if (webhookSecret && providedSig !== webhookSecret) {
        res.status(401).json({
          success: false,
          data: null,
          error: { code: 'UNAUTHORIZED', message: 'Invalid billing webhook signature' },
        });
        return;
      }
      const parsed = billingWebhookSchema.parse(req.body);
      sendSuccess(res, { received: true, event: parsed.event });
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
      // Require payment verification for paid plans in production
      if (process.env.NODE_ENV === 'production' && rawPlan !== 'CAMPUS_PASS' && !req.body?.paymentVerifiedToken) {
        res.status(402).json({
          success: false,
          data: null,
          error: { code: 'PAYMENT_REQUIRED', message: 'Payment verification required to activate paid plans.' },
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
        { new: true }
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
