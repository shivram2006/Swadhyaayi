import { describe, it, expect, vi, beforeEach } from 'vitest';
import request from 'supertest';
import { createApp } from '../../src/app';
import { generateAccessToken } from '../../src/core/utils/jwt';
import { MockInterviewResult } from '../../src/modules/interview/interview.model';

describe('AI Mock Interview Result Persistence & Ownership Scoping', () => {
  const app = createApp();
  const studentA = '60d5ecb8b5c9c614b8e8b003';
  const studentB = '60d5ecb8b5c9c614b8e8b004';
  const instA = '60d5ecb8b5c9c614b8e8b999';
  const instB = '60d5ecb8b5c9c614b8e8b888';
  const resultId = '60d5ecb8b5c9c614b8e8bc01';

  const tokenA = generateAccessToken({ userId: studentA, role: 'STUDENT', institutionId: instA });
  const tokenB = generateAccessToken({ userId: studentB, role: 'STUDENT', institutionId: instA });
  const tokenOtherTenant = generateAccessToken({ userId: studentA, role: 'STUDENT', institutionId: instB });

  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('persists evaluated interview result scoped to student and institution', async () => {
    const createSpy = vi.spyOn(MockInterviewResult, 'create').mockResolvedValue({
      _id: { toString: () => resultId },
    } as any);

    const res = await request(app)
      .post('/api/v1/interview/evaluate')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({
        interviewType: 'hr',
        role: 'Software Engineer (SDE)',
        questions: [{ title: 'Tell me about yourself' }],
        answers: [
          {
            questionIndex: 0,
            answer:
              'I built a full-stack placement portal focusing on database indexing, teamwork, and measurable impact across our college cohort.',
          },
        ],
      });

    expect(res.status).toBe(200);
    expect(res.body.data.resultId).toBe(resultId);
    expect(createSpy).toHaveBeenCalledTimes(1);
    const savedArg = createSpy.mock.calls[0][0] as any;
    expect(savedArg.userId.toString()).toBe(studentA);
    expect(savedArg.institutionId.toString()).toBe(instA);
  });

  it('lists results scoped to authenticated userId and institutionId', async () => {
    const findSpy = vi.spyOn(MockInterviewResult, 'find').mockReturnValue({
      sort: vi.fn().mockReturnValue({
        limit: vi.fn().mockReturnValue({
          lean: vi.fn().mockResolvedValue([{ _id: resultId, overallScore: 84, role: 'SDE' }]),
        }),
      }),
    } as any);

    const res = await request(app)
      .get('/api/v1/interview/results')
      .set('Authorization', `Bearer ${tokenA}`);

    expect(res.status).toBe(200);
    expect(res.body.data).toHaveLength(1);
    const filter = findSpy.mock.calls[0][0] as any;
    expect(filter.userId.toString()).toBe(studentA);
    expect(filter.institutionId.toString()).toBe(instA);
  });

  it('enforces ownership and institution scoping on GET and DELETE /results/:resultId', async () => {
    vi.spyOn(MockInterviewResult, 'findById').mockReturnValue({
      lean: vi.fn().mockResolvedValue({
        _id: resultId,
        userId: { toString: () => studentA },
        institutionId: { toString: () => instA },
        overallScore: 88,
      }),
    } as any);
    const delSpy = vi.spyOn(MockInterviewResult, 'deleteOne').mockResolvedValue({ deletedCount: 1 } as any);

    // Owner in same institution -> 200
    const okRes = await request(app)
      .get(`/api/v1/interview/results/${resultId}`)
      .set('Authorization', `Bearer ${tokenA}`);
    expect(okRes.status).toBe(200);

    // Different student in same institution -> 403
    const otherUserRes = await request(app)
      .get(`/api/v1/interview/results/${resultId}`)
      .set('Authorization', `Bearer ${tokenB}`);
    expect(otherUserRes.status).toBe(403);

    // Same userId in different institution -> 403
    const otherTenantRes = await request(app)
      .get(`/api/v1/interview/results/${resultId}`)
      .set('Authorization', `Bearer ${tokenOtherTenant}`);
    expect(otherTenantRes.status).toBe(403);

    // Different student DELETE -> 403 and no deletion
    const badDel = await request(app)
      .delete(`/api/v1/interview/results/${resultId}`)
      .set('Authorization', `Bearer ${tokenB}`);
    expect(badDel.status).toBe(403);
    expect(delSpy).not.toHaveBeenCalled();
  });
});
