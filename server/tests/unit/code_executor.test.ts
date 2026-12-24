import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import http from 'http';
import { CodeExecutor } from '../../src/modules/coding/runner/codeExecutor';
import { AssessmentService } from '../../src/modules/assessment/assessment.service';
import { Assessment, AssessmentSession } from '../../src/modules/assessment/assessment.model';
import { QuestionCoding } from '../../src/modules/coding/coding.model';
import { QuestionAptitude } from '../../src/modules/aptitude/aptitude.model';
import { User } from '../../src/modules/user/user.model';
import { Types } from 'mongoose';

function b64(s: string) {
  return Buffer.from(s, 'utf8').toString('base64');
}

describe('CodeExecutor (disabled & Judge0 provider) + Pending Grading', () => {
  const originalEnv = { ...process.env };
  let server: http.Server | null = null;
  let baseUrl = '';
  let postBatchCalls = 0;
  let mode: 'ok' | 'wa' | 'ce' | 'tle' | '429' | '500' | 'hindi' = 'ok';

  beforeEach(async () => {
    process.env = { ...originalEnv };
    CodeExecutor.resetCache();
    postBatchCalls = 0;
    mode = 'ok';

    server = http.createServer((req, res) => {
      const url = new URL(req.url || '/', 'http://127.0.0.1');
      if (req.method === 'GET' && url.pathname === '/languages') {
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(
          JSON.stringify([
            { id: 71, name: 'Python (3.8.1)' },
            { id: 63, name: 'JavaScript (Node.js 12.14.0)' },
            { id: 54, name: 'C++ (GCC 9.2.0)' },
            { id: 62, name: 'Java (OpenJDK 13.0.1)' },
          ])
        );
        return;
      }

      if (req.method === 'POST' && url.pathname === '/submissions/batch') {
        postBatchCalls += 1;
        if (mode === '429') {
          res.writeHead(429, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ message: 'quota exceeded' }));
          return;
        }
        if (mode === '500') {
          res.writeHead(500, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ message: 'secret internal detail' }));
          return;
        }
        let body = '';
        req.on('data', (c) => (body += c));
        req.on('end', () => {
          const parsed = JSON.parse(body || '{}');
          const count = (parsed.submissions || []).length;
          // Ensure base64 encoding & no PII fields leaked
          const tokens = Array.from({ length: count }, (_, i) => ({ token: `tok_${postBatchCalls}_${i}` }));
          res.writeHead(201, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify(tokens));
        });
        return;
      }

      if (req.method === 'GET' && url.pathname === '/submissions/batch') {
        const tokens = (url.searchParams.get('tokens') || '').split(',').filter(Boolean);
        const submissions = tokens.map((token) => {
          if (mode === 'wa') {
            return { token, status: { id: 3, description: 'Accepted' }, stdout: b64('wrong\n'), stderr: '', time: '0.02', memory: 1024 };
          }
          if (mode === 'ce') {
            return { token, status: { id: 6, description: 'Compilation Error' }, stdout: '', compile_output: b64('SyntaxError'), time: '0.0', memory: 0 };
          }
          if (mode === 'tle') {
            return { token, status: { id: 5, description: 'Time Limit Exceeded' }, stdout: '', stderr: '', time: '2.0', memory: 2048 };
          }
          if (mode === 'hindi') {
            return { token, status: { id: 3, description: 'Accepted' }, stdout: b64('नमस्ते दुनिया\n'), stderr: '', time: '0.01', memory: 1024 };
          }
          return { token, status: { id: 3, description: 'Accepted' }, stdout: b64('42\n'), stderr: '', time: '0.01', memory: 1024 };
        });
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ submissions }));
        return;
      }

      res.writeHead(404);
      res.end();
    });

    await new Promise<void>((resolve) => server!.listen(0, '127.0.0.1', resolve));
    const addr = server.address() as any;
    baseUrl = `http://127.0.0.1:${addr.port}`;
  });

  afterEach(async () => {
    vi.restoreAllMocks();
    process.env = { ...originalEnv };
    if (server) {
      await new Promise<void>((resolve) => server!.close(() => resolve()));
      server = null;
    }
  });

  it('throws CODE_EXECUTION_DISABLED in default disabled mode', async () => {
    process.env.CODE_EXECUTION_PROVIDER = 'disabled';
    expect(CodeExecutor.isEnabled()).toBe(false);
    await expect(CodeExecutor.executeSingle('python', 'print(1)', '', 2000)).rejects.toMatchObject({
      statusCode: 503,
      errorCode: 'CODE_EXECUTION_DISABLED',
    });
  });

  it('fails startup validation if judge0 selected without JUDGE0_URL', () => {
    process.env.CODE_EXECUTION_PROVIDER = 'judge0';
    delete process.env.JUDGE0_URL;
    expect(() => CodeExecutor.validateConfig()).toThrow(/JUDGE0_URL/);
  });

  it('handles accepted, Hindi UTF-8, wrong answer, compile error, and TLE via Judge0', async () => {
    process.env.CODE_EXECUTION_PROVIDER = 'judge0';
    process.env.JUDGE0_URL = baseUrl;
    process.env.JUDGE0_API_KEY = 'fake-secret-key';

    mode = 'ok';
    const acc = await CodeExecutor.evaluateBatch('python', 'print(42)', [{ input: '', expectedOutput: '42' }], 2000);
    expect(acc.overallStatus).toBe('ACCEPTED');
    expect(acc.passedCases).toBe(1);

    mode = 'hindi';
    const hi = await CodeExecutor.evaluateBatch('python', 'print("नमस्ते दुनिया")', [{ input: '', expectedOutput: 'नमस्ते दुनिया' }], 2000);
    expect(hi.overallStatus).toBe('ACCEPTED');

    mode = 'wa';
    const wa = await CodeExecutor.evaluateBatch('python', 'print(0)', [{ input: '', expectedOutput: '42' }], 2000);
    expect(wa.overallStatus).toBe('WRONG_ANSWER');
    expect(wa.passedCases).toBe(0);

    mode = 'ce';
    const ce = await CodeExecutor.evaluateBatch('cpp', 'bad code', [{ input: '', expectedOutput: '42' }], 2000);
    expect(ce.overallStatus).toBe('COMPILATION_ERROR');

    mode = 'tle';
    const tle = await CodeExecutor.evaluateBatch('python', 'while True: pass', [{ input: '', expectedOutput: '42' }], 2000);
    expect(tle.overallStatus).toBe('TIME_LIMIT_EXCEEDED');
  });

  it('maps provider 429 and 500 to CODE_EXECUTION_UNAVAILABLE without leaking keys', async () => {
    process.env.CODE_EXECUTION_PROVIDER = 'judge0';
    process.env.JUDGE0_URL = baseUrl;
    process.env.JUDGE0_API_KEY = 'super-secret-xyz';

    mode = '429';
    await expect(CodeExecutor.executeSingle('python', 'print(1)', '', 2000)).rejects.toMatchObject({
      statusCode: 503,
      errorCode: 'CODE_EXECUTION_UNAVAILABLE',
    });

    mode = '500';
    try {
      await CodeExecutor.executeSingle('python', 'print(1)', '', 2000);
      expect.unreachable('should have thrown');
    } catch (err: any) {
      expect(err.statusCode).toBe(503);
      expect(err.errorCode).toBe('CODE_EXECUTION_UNAVAILABLE');
      expect(err.message).not.toContain('super-secret-xyz');
      expect(err.message).not.toContain('secret internal detail');
    }
  });

  it('splits large batches according to JUDGE0_BATCH_LIMIT', async () => {
    process.env.CODE_EXECUTION_PROVIDER = 'judge0';
    process.env.JUDGE0_URL = baseUrl;
    process.env.JUDGE0_BATCH_LIMIT = '2';

    mode = 'ok';
    const cases = Array.from({ length: 5 }, (_, i) => ({ input: `${i}`, expectedOutput: '42' }));
    const res = await CodeExecutor.evaluateBatch('python', 'print(42)', cases, 2000);
    expect(res.totalCases).toBe(5);
    expect(res.passedCases).toBe(5);
    expect(postBatchCalls).toBe(3); // 2 + 2 + 1
  });

  it('sets PENDING_REVIEW with 0 points (never free marks) and supports idempotent double regrade', async () => {
    process.env.CODE_EXECUTION_PROVIDER = 'disabled';

    const aId = new Types.ObjectId();
    const sId = new Types.ObjectId();
    const instId = new Types.ObjectId();
    const uId = new Types.ObjectId();
    const qId = new Types.ObjectId();

    const sessionDoc: any = {
      _id: sId,
      assessmentId: aId,
      institutionId: instId,
      userId: uId,
      status: 'IN_PROGRESS',
      gradingStatus: 'COMPLETE',
      maxPossibleScore: 100,
      totalScore: 0,
      percentage: 0,
      isPassed: false,
      shuffledQuestions: [{ sectionId: 'sec1', questionId: qId, type: 'CODING', points: 100 }],
      answers: [{ questionId: qId, type: 'CODING', code: 'print(42)', language: 'python', scoreAwarded: 0 }],
      save: vi.fn().mockResolvedValue(true),
    };

    vi.spyOn(AssessmentSession, 'findOne').mockResolvedValue(sessionDoc);
    vi.spyOn(Assessment, 'findById').mockResolvedValue({
      _id: aId,
      sections: [{ sectionId: 'sec1', negativeMarkingRatio: 0, questions: [] }],
    } as any);
    vi.spyOn(QuestionAptitude, 'find').mockReturnValue({
      lean: vi.fn().mockResolvedValue([]),
    } as any);
    vi.spyOn(QuestionCoding, 'find').mockReturnValue({
      lean: vi.fn().mockResolvedValue([
        {
          _id: qId,
          sampleTestCases: [{ input: '', output: '42' }],
          hiddenTestCases: [],
          starterCode: [],
          timeLimitMs: 2000,
        },
      ]),
    } as any);
    const userIncSpy = vi.spyOn(User, 'findByIdAndUpdate').mockResolvedValue({} as any);

    // 1. Submit while disabled -> 0 marks, PENDING_REVIEW, gradingStatus=PENDING
    const submitted = await AssessmentService.submitAssessment(aId.toString(), uId.toString());
    expect(submitted.gradingStatus).toBe('PENDING');
    expect(submitted.totalScore).toBe(0);
    expect(submitted.isPassed).toBe(false);
    expect(submitted.answers[0].executionStatus).toBe('PENDING_REVIEW');
    expect(submitted.answers[0].isCorrect).toBe(false);
    expect(submitted.answers[0].scoreAwarded).toBe(0);
    expect(userIncSpy).toHaveBeenCalledWith(uId, {
      $inc: { 'metrics.totalPoints': 0, 'metrics.aptitudeTestsTaken': 1 },
    });

    // 2. Turn on Judge0 mock -> first regrade awards 100 delta
    userIncSpy.mockClear();
    process.env.CODE_EXECUTION_PROVIDER = 'judge0';
    process.env.JUDGE0_URL = baseUrl;
    mode = 'ok';

    const r1 = await AssessmentService.regradePendingSession(aId.toString(), sId.toString(), instId.toString());
    expect(r1.regradedCount).toBe(1);
    expect(r1.remainingPending).toBe(0);
    expect(r1.scoreDelta).toBe(100);
    expect(sessionDoc.gradingStatus).toBe('COMPLETE');
    expect(sessionDoc.isPassed).toBe(true);
    expect(userIncSpy).toHaveBeenCalledTimes(1);
    expect(userIncSpy).toHaveBeenCalledWith(uId, { $inc: { 'metrics.totalPoints': 100 } });

    // 3. Regrade a SECOND time -> idempotent (0 delta, no duplicate points added)
    userIncSpy.mockClear();
    const r2 = await AssessmentService.regradePendingSession(aId.toString(), sId.toString(), instId.toString());
    expect(r2.regradedCount).toBe(0);
    expect(r2.scoreDelta).toBe(0);
    expect(userIncSpy).not.toHaveBeenCalled();
  });
});
