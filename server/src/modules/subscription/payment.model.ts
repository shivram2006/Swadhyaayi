import { Schema, model, Document, Types } from 'mongoose';

export type PaymentOrderPurpose = 'STUDENT_PLAN' | 'INSTITUTION_UPGRADE';
export type PaymentOrderStatus = 'CREATED' | 'PAID' | 'FAILED';

export interface IPaymentOrder extends Document {
  razorpayOrderId: string;
  razorpayPaymentId?: string;
  purpose: PaymentOrderPurpose;
  userId?: Types.ObjectId;
  institutionId?: Types.ObjectId;
  planCode?: 'PRO_MONTHLY' | 'PRO_ANNUAL';
  tier?: 'FREE_TRIAL' | 'STANDARD_CAMPUS' | 'ENTERPRISE_UNIVERSITY';
  billingCycle?: 'MONTHLY' | 'ANNUAL';
  additionalSeats?: number;
  amountPaise: number;
  currency: string;
  status: PaymentOrderStatus;
  verifiedAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

const PaymentOrderSchema = new Schema<IPaymentOrder>(
  {
    razorpayOrderId: { type: String, required: true, unique: true, index: true },
    razorpayPaymentId: { type: String, unique: true, sparse: true },
    purpose: {
      type: String,
      enum: ['STUDENT_PLAN', 'INSTITUTION_UPGRADE'],
      required: true,
    },
    userId: { type: Schema.Types.ObjectId, ref: 'User', index: true },
    institutionId: { type: Schema.Types.ObjectId, ref: 'Institution', index: true },
    planCode: { type: String, enum: ['PRO_MONTHLY', 'PRO_ANNUAL'] },
    tier: { type: String, enum: ['FREE_TRIAL', 'STANDARD_CAMPUS', 'ENTERPRISE_UNIVERSITY'] },
    billingCycle: { type: String, enum: ['MONTHLY', 'ANNUAL'] },
    additionalSeats: { type: Number, default: 0 },
    amountPaise: { type: Number, required: true },
    currency: { type: String, default: 'INR' },
    status: {
      type: String,
      enum: ['CREATED', 'PAID', 'FAILED'],
      default: 'CREATED',
      index: true,
    },
    verifiedAt: { type: Date },
  },
  { timestamps: true }
);

export interface IWebhookEvent extends Document {
  eventId: string;
  eventType: string;
  razorpayOrderId?: string;
  razorpayPaymentId?: string;
  processedAt: Date;
}

const WebhookEventSchema = new Schema<IWebhookEvent>(
  {
    eventId: { type: String, required: true, unique: true, index: true },
    eventType: { type: String, required: true },
    razorpayOrderId: { type: String },
    razorpayPaymentId: { type: String },
    processedAt: { type: Date, default: Date.now },
  },
  { timestamps: false }
);

export const PaymentOrder = model<IPaymentOrder>('PaymentOrder', PaymentOrderSchema);
export const WebhookEvent = model<IWebhookEvent>('WebhookEvent', WebhookEventSchema);
