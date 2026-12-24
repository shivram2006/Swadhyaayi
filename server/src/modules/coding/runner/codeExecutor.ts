import { ExecutionResult, ITestCaseInput, BatchEvaluationResult } from './codeRunner.types';
import { TestCaseComparator } from './testCaseComparator';
import { ServiceUnavailableError } from '../../../core/utils/appError';

const MAX_OUTPUT_BYTES = 64 * 1024; // 64 KB cap per stream
const DEFAULT_BATCH_LIMIT = 20;
const DEFAULT_TIMEOUT_MS = 20_000;
const DEFAULT_MAX_CONCURRENCY = 4;

type ProviderMode = 'disabled' | 'judge0';

interface Judge0Language {
  id: number;
  name: string;
}

interface Judge0SubmissionResult {
  token?: string;
  stdout?: string | null;
  stderr?: string | null;
  compile_output?: string | null;
  message?: string | null;
  time?: string | null;
  memory?: number | null;
  status?: { id: number; description?: string };
}

function getProviderMode(): ProviderMode {
  const raw = (process.env.CODE_EXECUTION_PROVIDER || 'disabled').trim().toLowerCase();
  return raw === 'judge0' ? 'judge0' : 'disabled';
}

function toBase64(text: string): string {
  return Buffer.from(text ?? '', 'utf8').toString('base64');
}

function fromBase64Capped(b64: string | null | undefined): string {
  if (!b64) return '';
  const buf = Buffer.from(b64, 'base64');
  if (buf.length > MAX_OUTPUT_BYTES) {
    return buf.subarray(0, MAX_OUTPUT_BYTES).toString('utf8') + '\n...[output truncated at 64 KB]';
  }
  return buf.toString('utf8');
}

function normalizeLanguageKey(lang: string): 'python' | 'javascript' | 'cpp' | 'c' | 'java' | null {
  const l = (lang || '').trim().toLowerCase();
  if (l === 'python' || l === 'python3' || l === 'py') return 'python';
  if (l === 'javascript' || l === 'js' || l === 'node' || l === 'nodejs') return 'javascript';
  if (l === 'cpp' || l === 'c++' || l.includes('g++')) return 'cpp';
  if (l === 'c') return 'c';
  if (l === 'java') return 'java';
  return null;
}

function matchJudge0LanguageId(languages: Judge0Language[], key: string): number | null {
  const matchers: Record<string, (name: string) => boolean> = {
    python: (n) => /python\s*\(?\s*3/i.test(n) || /^python\s+3/i.test(n),
    javascript: (n) => /javascript\s*\(\s*node/i.test(n) || /\bnode\.js\b/i.test(n),
    cpp: (n) => /c\+\+/i.test(n) && /gcc/i.test(n),
    c: (n) => /^c\s*\(\s*gcc/i.test(n),
    java: (n) => /^java\b/i.test(n),
  };
  const fn = matchers[key];
  if (!fn) return null;
  const candidates = languages.filter((l) => fn(l.name));
  if (candidates.length === 0) return null;
  // Prefer highest id (newest runtime) when multiple match
  candidates.sort((a, b) => b.id - a.id);
  return candidates[0].id;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export class CodeExecutor {
  private static cachedLanguages: { fetchedAt: number; url: string; list: Judge0Language[] } | null = null;
  private static activeRequests = 0;
  private static waitQueue: Array<() => void> = [];

  public static getProvider(): ProviderMode {
    return getProviderMode();
  }

  public static isEnabled(): boolean {
    if (getProviderMode() !== 'judge0') return false;
    return Boolean((process.env.JUDGE0_URL || '').trim());
  }

  public static validateConfig(): void {
    if (getProviderMode() === 'judge0' && !(process.env.JUDGE0_URL || '').trim()) {
      throw new Error(
        '[SWADHYAYI] FATAL: CODE_EXECUTION_PROVIDER=judge0 requires JUDGE0_URL to be set.'
      );
    }
  }

  public static resetCache(): void {
    this.cachedLanguages = null;
  }

  private static async acquireSlot(): Promise<void> {
    const maxConc = Math.max(1, parseInt(process.env.JUDGE0_MAX_CONCURRENCY || String(DEFAULT_MAX_CONCURRENCY), 10));
    if (this.activeRequests < maxConc) {
      this.activeRequests += 1;
      return;
    }
    await new Promise<void>((resolve) => {
      this.waitQueue.push(() => {
        this.activeRequests += 1;
        resolve();
      });
    });
  }

  private static releaseSlot(): void {
    this.activeRequests = Math.max(0, this.activeRequests - 1);
    const next = this.waitQueue.shift();
    if (next) next();
  }

  private static getJudge0Config() {
    const baseUrl = (process.env.JUDGE0_URL || '').trim().replace(/\/+$/, '');
    if (!baseUrl) {
      throw new ServiceUnavailableError(
        'Code execution service is currently disabled.',
        'CODE_EXECUTION_DISABLED'
      );
    }
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
    };
    const apiKey = (process.env.JUDGE0_API_KEY || '').trim();
    const apiHost = (process.env.JUDGE0_API_HOST || '').trim();
    if (apiKey && apiHost) {
      headers['X-RapidAPI-Key'] = apiKey;
      headers['X-RapidAPI-Host'] = apiHost;
    } else if (apiKey) {
      headers['X-Auth-Token'] = apiKey;
    }
    const batchLimit = Math.max(1, Math.min(20, parseInt(process.env.JUDGE0_BATCH_LIMIT || String(DEFAULT_BATCH_LIMIT), 10)));
    const timeoutMs = Math.max(2000, parseInt(process.env.JUDGE0_TIMEOUT_MS || String(DEFAULT_TIMEOUT_MS), 10));
    return { baseUrl, headers, batchLimit, timeoutMs };
  }

  private static async safeFetchJson(url: string, init: RequestInit, timeoutMs: number): Promise<any> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const res = await fetch(url, { ...init, signal: controller.signal });
      if (res.status === 429 || res.status >= 500) {
        throw new ServiceUnavailableError(
          'Code execution service is temporarily unavailable. Please try again shortly.',
          'CODE_EXECUTION_UNAVAILABLE'
        );
      }
      if (!res.ok) {
        throw new ServiceUnavailableError(
          'Code execution service returned an error. Please try again shortly.',
          'CODE_EXECUTION_UNAVAILABLE'
        );
      }
      return await res.json();
    } catch (err: any) {
      if (err instanceof ServiceUnavailableError) throw err;
      throw new ServiceUnavailableError(
        'Code execution service is temporarily unavailable. Please try again shortly.',
        'CODE_EXECUTION_UNAVAILABLE'
      );
    } finally {
      clearTimeout(timer);
    }
  }

  private static async resolveLanguageId(language: string): Promise<number> {
    const key = normalizeLanguageKey(language);
    if (!key) {
      throw new ServiceUnavailableError(
        `Unsupported programming language: ${language}`,
        'CODE_EXECUTION_UNAVAILABLE'
      );
    }
    const { baseUrl, headers, timeoutMs } = this.getJudge0Config();
    const now = Date.now();
    if (
      !this.cachedLanguages ||
      this.cachedLanguages.url !== baseUrl ||
      now - this.cachedLanguages.fetchedAt > 30 * 60 * 1000
    ) {
      const data = await this.safeFetchJson(`${baseUrl}/languages`, { method: 'GET', headers }, timeoutMs);
      if (!Array.isArray(data)) {
        throw new ServiceUnavailableError(
          'Code execution service is temporarily unavailable.',
          'CODE_EXECUTION_UNAVAILABLE'
        );
      }
      this.cachedLanguages = { fetchedAt: now, url: baseUrl, list: data };
    }

    const langId = matchJudge0LanguageId(this.cachedLanguages.list, key);
    if (!langId) {
      throw new ServiceUnavailableError(
        `Language ${language} is not available on the execution provider.`,
        'CODE_EXECUTION_UNAVAILABLE'
      );
    }
    return langId;
  }

  private static ensureEnabled(): void {
    if (getProviderMode() !== 'judge0') {
      console.info('[CODE_EXEC] Code execution request skipped (provider=disabled).');
      throw new ServiceUnavailableError(
        'Code running is coming soon. You can still read problems and write code.',
        'CODE_EXECUTION_DISABLED'
      );
    }
    this.getJudge0Config();
  }

  private static async runJudge0Batch(
    languageId: number,
    code: string,
    inputs: Array<{ input: string; expectedOutput?: string }>,
    timeLimitMs: number
  ): Promise<Judge0SubmissionResult[]> {
    const { baseUrl, headers, batchLimit, timeoutMs } = this.getJudge0Config();
    const cpuTimeSec = Math.max(1, Math.min(15, Math.ceil(timeLimitMs / 1000)));
    const deadline = Date.now() + timeoutMs;
    const allResults: Judge0SubmissionResult[] = [];

    for (let offset = 0; offset < inputs.length; offset += batchLimit) {
      const chunk = inputs.slice(offset, offset + batchLimit);
      const submissions = chunk.map((tc) => ({
        language_id: languageId,
        source_code: toBase64(code),
        stdin: toBase64(tc.input || ''),
        cpu_time_limit: cpuTimeSec,
        wall_time_limit: Math.min(20, cpuTimeSec * 2 + 2),
        memory_limit: 262144, // 256 MB in KB
      }));

      const remainingCreate = deadline - Date.now();
      if (remainingCreate <= 0) {
        throw new ServiceUnavailableError(
          'Code execution timed out waiting for the execution service.',
          'CODE_EXECUTION_UNAVAILABLE'
        );
      }

      const created = await this.safeFetchJson(
        `${baseUrl}/submissions/batch?base64_encoded=true`,
        {
          method: 'POST',
          headers,
          body: JSON.stringify({ submissions }),
        },
        remainingCreate
      );

      if (!Array.isArray(created) || created.length !== chunk.length || created.some((c) => !c?.token)) {
        throw new ServiceUnavailableError(
          'Code execution service returned an invalid batch response.',
          'CODE_EXECUTION_UNAVAILABLE'
        );
      }

      const tokens = created.map((c) => encodeURIComponent(String(c.token))).join(',');
      const fields = 'token,stdout,stderr,compile_output,message,time,memory,status';
      let backoffMs = 200;
      let chunkResults: Judge0SubmissionResult[] | null = null;

      while (Date.now() < deadline) {
        const remaining = deadline - Date.now();
        if (remaining <= 0) break;
        const polled = await this.safeFetchJson(
          `${baseUrl}/submissions/batch?tokens=${tokens}&base64_encoded=true&fields=${fields}`,
          { method: 'GET', headers },
          remaining
        );
        const list: Judge0SubmissionResult[] = Array.isArray(polled?.submissions)
          ? polled.submissions
          : Array.isArray(polled)
          ? polled
          : [];

        if (list.length !== chunk.length) {
          throw new ServiceUnavailableError(
            'Code execution service returned incomplete batch results.',
            'CODE_EXECUTION_UNAVAILABLE'
          );
        }

        const stillPending = list.some((s) => !s?.status?.id || s.status.id === 1 || s.status.id === 2);
        if (!stillPending) {
          chunkResults = list;
          break;
        }

        await sleep(Math.min(backoffMs, Math.max(50, deadline - Date.now())));
        backoffMs = Math.min(2000, Math.round(backoffMs * 1.5));
      }

      if (!chunkResults) {
        throw new ServiceUnavailableError(
          'Code execution timed out waiting for results.',
          'CODE_EXECUTION_UNAVAILABLE'
        );
      }

      allResults.push(...chunkResults);
    }

    return allResults;
  }

  private static mapJudge0Status(
    res: Judge0SubmissionResult
  ): ExecutionResult['status'] {
    const id = res.status?.id;
    if (id === 13 || id === 14) {
      throw new ServiceUnavailableError(
        'Code execution service encountered an internal error. Please try again later.',
        'CODE_EXECUTION_UNAVAILABLE'
      );
    }
    if (id === 5) return 'TIME_LIMIT_EXCEEDED';
    if (id === 6) return 'COMPILATION_ERROR';
    if (id && id >= 7 && id <= 12) return 'RUNTIME_ERROR';
    if (id === 4) return 'WRONG_ANSWER';
    return 'ACCEPTED';
  }

  public static async executeSingle(
    language: string,
    code: string,
    input: string = '',
    timeLimitMs: number = 2000
  ): Promise<ExecutionResult> {
    this.ensureEnabled();
    await this.acquireSlot();
    try {
      const languageId = await this.resolveLanguageId(language);
      const [item] = await this.runJudge0Batch(languageId, code, [{ input }], timeLimitMs);
      const status = this.mapJudge0Status(item);
      const stdout = fromBase64Capped(item.stdout);
      const stderr = fromBase64Capped(item.stderr);
      const compileOutput = fromBase64Capped(item.compile_output);
      const execMs = item.time ? Math.round(parseFloat(item.time) * 1000) : 0;
      const memKb = typeof item.memory === 'number' ? item.memory : 0;

      return {
        status,
        stdout,
        stderr,
        executionTimeMs: execMs,
        memoryUsedKb: memKb,
        errorLog:
          status === 'COMPILATION_ERROR'
            ? compileOutput || stderr || 'Compilation Error'
            : status !== 'ACCEPTED'
            ? stderr || fromBase64Capped(item.message) || item.status?.description
            : undefined,
      };
    } finally {
      this.releaseSlot();
    }
  }

  public static async evaluateBatch(
    language: string,
    code: string,
    testCases: ITestCaseInput[],
    timeLimitMs: number = 2000
  ): Promise<BatchEvaluationResult> {
    this.ensureEnabled();
    if (!testCases || testCases.length === 0) {
      return {
        overallStatus: 'ACCEPTED',
        totalCases: 0,
        passedCases: 0,
        maxExecutionTimeMs: 0,
        maxMemoryUsedKb: 0,
      };
    }

    await this.acquireSlot();
    try {
      const languageId = await this.resolveLanguageId(language);
      const results = await this.runJudge0Batch(languageId, code, testCases, timeLimitMs);

      let passedCases = 0;
      let maxExecutionTimeMs = 0;
      let maxMemoryUsedKb = 0;
      let overallStatus: BatchEvaluationResult['overallStatus'] = 'ACCEPTED';
      let firstFailedCase: BatchEvaluationResult['firstFailedCase'];

      for (let i = 0; i < testCases.length; i++) {
        const item = results[i];
        const tc = testCases[i];
        const rawStatus = this.mapJudge0Status(item);
        const stdout = fromBase64Capped(item.stdout);
        const stderr = fromBase64Capped(item.stderr);
        const compileOutput = fromBase64Capped(item.compile_output);
        const execMs = item.time ? Math.round(parseFloat(item.time) * 1000) : 0;
        const memKb = typeof item.memory === 'number' ? item.memory : 0;

        maxExecutionTimeMs = Math.max(maxExecutionTimeMs, execMs);
        maxMemoryUsedKb = Math.max(maxMemoryUsedKb, memKb);

        if (rawStatus === 'COMPILATION_ERROR') {
          return {
            overallStatus: 'COMPILATION_ERROR',
            totalCases: testCases.length,
            passedCases: 0,
            maxExecutionTimeMs,
            maxMemoryUsedKb,
            firstFailedCase: {
              caseNumber: i + 1,
              input: tc.input,
              expectedOutput: tc.expectedOutput,
              actualOutput: '',
              errorLog: compileOutput || stderr || 'Compilation Error',
            },
          };
        }

        if (rawStatus === 'TIME_LIMIT_EXCEEDED' || rawStatus === 'RUNTIME_ERROR') {
          if (overallStatus === 'ACCEPTED') {
            overallStatus = rawStatus;
            firstFailedCase = {
              caseNumber: i + 1,
              input: tc.input,
              expectedOutput: tc.expectedOutput,
              actualOutput: stdout,
              errorLog: stderr || item.status?.description || rawStatus,
            };
          }
          continue;
        }

        const isMatch = TestCaseComparator.compare(stdout, tc.expectedOutput);
        if (isMatch) {
          passedCases += 1;
        } else if (overallStatus === 'ACCEPTED') {
          overallStatus = 'WRONG_ANSWER';
          firstFailedCase = {
            caseNumber: i + 1,
            input: tc.input,
            expectedOutput: tc.expectedOutput,
            actualOutput: stdout,
          };
        }
      }

      return {
        overallStatus,
        totalCases: testCases.length,
        passedCases,
        maxExecutionTimeMs,
        maxMemoryUsedKb,
        firstFailedCase,
      };
    } finally {
      this.releaseSlot();
    }
  }
}
