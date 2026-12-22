import { Schema, model, Document, Types } from 'mongoose';
import { getTenantContext } from '../../core/context/tenantContext';

function applyTenantFilter(this: any) {
  if (this.getOptions()?.bypassTenantFilter) return;
  const context = getTenantContext();
  if (context?.tenantId && !context?.isSuperAdmin) {
    this.where({ institutionId: new Types.ObjectId(context.tenantId) });
  }
}

export interface IMockInterviewQuestionFeedback {
  index: number;
  title: string;
  score: number;
  status: string;
  feedback: string;
  idealTip: string;
}

export interface IMockInterviewResult extends Document {
  userId: Types.ObjectId;
  institutionId: Types.ObjectId;
  interviewType: 'hr' | 'technical';
  role: string;
  overallScore: number;
  grade: string;
  verdict: string;
  answeredCount: number;
  totalQuestions: number;
  metrics: {
    communicationScore: number;
    technicalOrRoleFitScore: number;
    completenessScore: number;
    clarityScore: number;
  };
  strengths: string[];
  improvements: string[];
  perQuestionFeedback: IMockInterviewQuestionFeedback[];
  createdAt: Date;
  updatedAt: Date;
}

const MockInterviewResultSchema = new Schema<IMockInterviewResult>(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    institutionId: { type: Schema.Types.ObjectId, ref: 'Institution', required: true, index: true },
    interviewType: { type: String, enum: ['hr', 'technical'], required: true },
    role: { type: String, required: true, trim: true, maxlength: 120 },
    overallScore: { type: Number, required: true, min: 0, max: 100 },
    grade: { type: String, required: true },
    verdict: { type: String, required: true },
    answeredCount: { type: Number, required: true, min: 0 },
    totalQuestions: { type: Number, required: true, min: 1 },
    metrics: {
      communicationScore: { type: Number, required: true },
      technicalOrRoleFitScore: { type: Number, required: true },
      completenessScore: { type: Number, required: true },
      clarityScore: { type: Number, required: true },
    },
    strengths: [{ type: String }],
    improvements: [{ type: String }],
    perQuestionFeedback: [
      {
        index: { type: Number, required: true },
        title: { type: String, required: true },
        score: { type: Number, required: true },
        status: { type: String, required: true },
        feedback: { type: String, required: true },
        idealTip: { type: String, required: true },
      },
    ],
  },
  { timestamps: true }
);

MockInterviewResultSchema.index({ userId: 1, institutionId: 1, createdAt: -1 });
MockInterviewResultSchema.pre('find', applyTenantFilter);
MockInterviewResultSchema.pre('findOne', applyTenantFilter);
MockInterviewResultSchema.pre('countDocuments', applyTenantFilter);

export const MockInterviewResult = model<IMockInterviewResult>(
  'MockInterviewResult',
  MockInterviewResultSchema
);
