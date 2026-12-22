import { spawn, spawnSync } from 'child_process';
import crypto from 'crypto';
import { ExecutionResult, ITestCaseInput, BatchEvaluationResult } from './codeRunner.types';
import { TestCaseComparator } from './testCaseComparator';
import { ServiceUnavailableError } from '../../../core/utils/appError';

const MAX_STDOUT_BYTES = 64 * 1024; // 64 KB
const MAX_STDERR_BYTES = 32 * 1024; // 32 KB
const DEFAULT_IMAGE = process.env.SANDBOX_DOCKER_IMAGE || 'swadhyayi-sandbox:1.0';
const MAX_CONCURRENCY = Math.max(1, parseInt(process.env.SANDBOX_MAX_CONCURRENCY || '4', 10));
const MAX_QUEUE = Math.max(1, parseInt(process.env.SANDBOX_MAX_QUEUE || '32', 10));

/**
 * Tiny bootstrap executed inside the disposable Docker container.
 * Reads a JSON envelope { lang, code, input, compileOnly } from stdin, writes source
 * strictly inside /work (tmpfs), compiles if C++, runs with capped stdout/stderr,
 * and prints a JSON result line. Zero host mounts, zero app env vars.
 */
const CONTAINER_BOOTSTRAP = `
import json, os, subprocess, sys, time

payload = json.loads(sys.stdin.read())
lang = payload["lang"]
code = payload["code"]
inp = payload.get("input", "")
cases = payload.get("cases")
timeout_s = max(0.5, float(payload.get("timeoutMs", 2000)) / 1000.0)

def run_cmd(cmd, stdin_data, t_s):
    t0 = time.monotonic()
    try:
        p = subprocess.run(cmd, input=stdin_data, capture_output=True, text=True, timeout=t_s, cwd="/work")
        ms = int((time.monotonic() - t0) * 1000)
        return {"exit": p.returncode, "out": p.stdout[:65536], "err": p.stderr[:32768], "ms": ms, "tle": False}
    except subprocess.TimeoutExpired:
        return {"exit": -1, "out": "", "err": "Time Limit Exceeded", "ms": int(t_s * 1000), "tle": True}

if lang in ("python", "py"):
    src = "/work/solution.py"
    open(src, "w", encoding="utf-8").write(code)
    cmd = ["python3", src]
elif lang in ("javascript", "js", "node"):
    src = "/work/solution.js"
    open(src, "w", encoding="utf-8").write(code)
    cmd = ["node", "--max-old-space-size=192", src]
elif lang in ("cpp", "c++", "c") or "g++" in lang:
    src = "/work/solution.cpp"
    exe = "/work/solution"
    wrapped = code if "<bits/stdc++.h>" in code else "#include <bits/stdc++.h>\\nusing namespace std;\\n" + code
    open(src, "w", encoding="utf-8").write(wrapped)
    comp = run_cmd(["g++", "-O2", "-std=c++17", src, "-o", exe], "", 15.0)
    if comp["exit"] != 0:
        print(json.dumps({"compileError": comp["err"] or "Compilation failed"}))
        sys.exit(0)
    cmd = [exe]
else:
    print(json.dumps({"compileError": f"Unsupported language: {lang}"}))
    sys.exit(0)

if cases is None:
    print(json.dumps({"single": run_cmd(cmd, inp, timeout_s)}))
else:
    results = []
    for tc in cases:
        r = run_cmd(cmd, tc.get("input", ""), timeout_s)
        results.append(r)
        if r["tle"] or r["exit"] != 0:
            break
    print(json.dumps({"batch": results}))
`;

/**
 * Hardened Docker-only student code sandbox.
 * NEVER falls back to executing untrusted code on the host OS.
 */
export class SandboxRunner {
  private static activeRuns = 0;
  private static waitQueue: Array<() => void> = [];
  private static cachedDockerOk: boolean | null = null;

  public static resetDockerCache(): void {
    this.cachedDockerOk = null;
  }

  public static isDockerAvailable(): boolean {
    if (this.cachedDockerOk !== null) return this.cachedDockerOk;
    try {
      const check = spawnSync('docker', ['info', '--format', '{{.ServerVersion}}'], {
        stdio: 'pipe',
        timeout: 4000,
      });
      this.cachedDockerOk = check.status === 0;
    } catch {
      this.cachedDockerOk = false;
    }
    return this.cachedDockerOk;
  }

  public static buildDockerArgs(containerName: string, image: string = DEFAULT_IMAGE): string[] {
    return [
      'run',
      '--rm',
      '-i',
      '--name',
      containerName,
      '--network=none',
      '--user=10001:10001',
      '--read-only',
      '--tmpfs',
      '/work:rw,exec,nosuid,nodev,size=64m,uid=10001,gid=10001,mode=0700',
      '--cap-drop=ALL',
      '--security-opt=no-new-privileges',
      '--memory=256m',
      '--memory-swap=256m',
      '--cpus=0.5',
      '--pids-limit=64',
      image,
      'python3',
      '-c',
      CONTAINER_BOOTSTRAP,
    ];
  }

  private static async acquireSlot(): Promise<void> {
    if (this.activeRuns < MAX_CONCURRENCY) {
      this.activeRuns += 1;
      return;
    }
    if (this.waitQueue.length >= MAX_QUEUE) {
      throw new ServiceUnavailableError(
        'Sandbox execution queue is full. Please retry in a few seconds.',
        'SANDBOX_QUEUE_FULL'
      );
    }
    await new Promise<void>((resolve) => this.waitQueue.push(resolve));
    this.activeRuns += 1;
  }

  private static releaseSlot(): void {
    this.activeRuns = Math.max(0, this.activeRuns - 1);
    const next = this.waitQueue.shift();
    if (next) next();
  }

  private static minimalDockerEnv(): NodeJS.ProcessEnv {
    const env: NodeJS.ProcessEnv = { PATH: process.env.PATH || '' };
    if (process.platform === 'win32') {
      env.SystemRoot = process.env.SystemRoot || 'C:\\Windows';
      env.USERPROFILE = process.env.USERPROFILE || '';
      env.LOCALAPPDATA = process.env.LOCALAPPDATA || '';
    }
    return env;
  }

  private static async invokeContainer(
    payload: Record<string, any>,
    wallTimeoutMs: number
  ): Promise<any> {
    if (!this.isDockerAvailable()) {
      throw new ServiceUnavailableError(
        'Code execution sandbox (Docker) is currently unavailable. Host execution is disabled for security.',
        'SANDBOX_UNAVAILABLE'
      );
    }

    await this.acquireSlot();
    const containerName = `sw-sbx-${crypto.randomBytes(6).toString('hex')}`;
    const args = this.buildDockerArgs(containerName);

    try {
      return await new Promise<any>((resolve, reject) => {
        let stdout = '';
        let stderr = '';
        let settled = false;

        const proc = spawn('docker', args, {
          env: this.minimalDockerEnv(),
          stdio: ['pipe', 'pipe', 'pipe'],
        });

        const killContainer = () => {
          try {
            spawn('docker', ['kill', containerName], {
              env: this.minimalDockerEnv(),
              stdio: 'ignore',
            });
          } catch {}
          try {
            proc.kill('SIGKILL');
          } catch {}
        };

        const timer = setTimeout(() => {
          if (settled) return;
          settled = true;
          killContainer();
          resolve({ single: { exit: -1, out: '', err: 'Time Limit Exceeded', ms: wallTimeoutMs, tle: true } });
        }, wallTimeoutMs);

        proc.stdout.on('data', (chunk) => {
          if (stdout.length < MAX_STDOUT_BYTES) stdout += chunk.toString();
        });
        proc.stderr.on('data', (chunk) => {
          if (stderr.length < MAX_STDERR_BYTES) stderr += chunk.toString();
        });

        proc.on('error', (err) => {
          clearTimeout(timer);
          if (settled) return;
          settled = true;
          reject(
            new ServiceUnavailableError(
              `Sandbox container failed to launch: ${err.message}`,
              'SANDBOX_UNAVAILABLE'
            )
          );
        });

        proc.on('close', (code) => {
          clearTimeout(timer);
          if (settled) return;
          settled = true;
          if (code === 137) {
            resolve({ memoryLimit: true, err: 'Memory Limit Exceeded (OOM killed)' });
            return;
          }
          try {
            const parsed = JSON.parse(stdout.trim());
            resolve(parsed);
          } catch {
            reject(
              new ServiceUnavailableError(
                stderr.trim() || `Sandbox exited unexpectedly with code ${code}`,
                'SANDBOX_ERROR'
              )
            );
          }
        });

        try {
          proc.stdin.write(JSON.stringify(payload));
          proc.stdin.end();
        } catch {}
      });
    } finally {
      this.releaseSlot();
    }
  }

  static async executeSingle(
    language: string,
    code: string,
    input: string,
    timeLimitMs: number = 2000
  ): Promise<ExecutionResult> {
    const lang = language.toLowerCase();
    const isCpp = lang === 'cpp' || lang === 'c++' || lang === 'c' || lang.includes('g++');
    const wallTimeout = (isCpp ? 15000 : 0) + timeLimitMs + 4000;
    const raw = await this.invokeContainer({ lang, code, input, timeoutMs: timeLimitMs }, wallTimeout);

    if (raw.memoryLimit) {
      return {
        status: 'MEMORY_LIMIT_EXCEEDED',
        stdout: '',
        stderr: raw.err,
        executionTimeMs: timeLimitMs,
        memoryUsedKb: 256 * 1024,
        errorLog: raw.err,
      };
    }
    if (raw.compileError) {
      return {
        status: 'COMPILATION_ERROR',
        stdout: '',
        stderr: raw.compileError,
        executionTimeMs: 0,
        memoryUsedKb: 0,
        errorLog: raw.compileError,
      };
    }

    const r = raw.single || { exit: -1, out: '', err: 'Empty sandbox response', ms: 0, tle: false };
    if (r.tle) {
      return {
        status: 'TIME_LIMIT_EXCEEDED',
        stdout: '',
        stderr: 'Time Limit Exceeded',
        executionTimeMs: timeLimitMs,
        memoryUsedKb: 0,
        errorLog: 'Execution exceeded wall clock timeout',
      };
    }
    if (r.exit !== 0) {
      return {
        status: (r.err || '').includes('SyntaxError') ? 'COMPILATION_ERROR' : 'RUNTIME_ERROR',
        stdout: r.out || '',
        stderr: r.err || '',
        executionTimeMs: r.ms || 0,
        memoryUsedKb: 0,
        errorLog: (r.err || '').trim() || `Exited with code ${r.exit}`,
      };
    }
    return {
      status: 'ACCEPTED',
      stdout: (r.out || '').trim(),
      stderr: (r.err || '').trim(),
      executionTimeMs: r.ms || 0,
      memoryUsedKb: 0,
    };
  }

  static async evaluateBatch(
    language: string,
    code: string,
    testCases: ITestCaseInput[],
    timeLimitMs: number = 2000
  ): Promise<BatchEvaluationResult> {
    const lang = language.toLowerCase();
    const isCpp = lang === 'cpp' || lang === 'c++' || lang === 'c' || lang.includes('g++');
    const wallTimeout = (isCpp ? 15000 : 0) + timeLimitMs * Math.max(1, testCases.length) + 5000;
    const raw = await this.invokeContainer(
      { lang, code, cases: testCases, timeoutMs: timeLimitMs },
      wallTimeout
    );

    if (raw.memoryLimit) {
      return {
        overallStatus: 'MEMORY_LIMIT_EXCEEDED',
        totalCases: testCases.length,
        passedCases: 0,
        maxExecutionTimeMs: timeLimitMs,
        maxMemoryUsedKb: 256 * 1024,
        firstFailedCase: {
          caseNumber: 1,
          input: testCases[0]?.input || '',
          expectedOutput: testCases[0]?.expectedOutput || '',
          actualOutput: raw.err,
          errorLog: raw.err,
        },
      };
    }
    if (raw.compileError) {
      return {
        overallStatus: 'COMPILATION_ERROR',
        totalCases: testCases.length,
        passedCases: 0,
        maxExecutionTimeMs: 0,
        maxMemoryUsedKb: 0,
        firstFailedCase: {
          caseNumber: 1,
          input: testCases[0]?.input || '',
          expectedOutput: testCases[0]?.expectedOutput || '',
          actualOutput: raw.compileError,
          errorLog: raw.compileError,
        },
      };
    }

    const results: any[] = raw.batch || [];
    let passedCases = 0;
    let maxTime = 0;

    for (let i = 0; i < results.length; i++) {
      const r = results[i];
      const tc = testCases[i];
      maxTime = Math.max(maxTime, r.ms || 0);

      if (r.tle) {
        return {
          overallStatus: 'TIME_LIMIT_EXCEEDED',
          totalCases: testCases.length,
          passedCases,
          maxExecutionTimeMs: maxTime,
          maxMemoryUsedKb: 0,
          firstFailedCase: {
            caseNumber: i + 1,
            input: tc.input,
            expectedOutput: tc.expectedOutput,
            actualOutput: 'Time Limit Exceeded',
            errorLog: 'Execution exceeded timeout',
          },
        };
      }
      if (r.exit !== 0) {
        return {
          overallStatus: (r.err || '').includes('SyntaxError') ? 'COMPILATION_ERROR' : 'RUNTIME_ERROR',
          totalCases: testCases.length,
          passedCases,
          maxExecutionTimeMs: maxTime,
          maxMemoryUsedKb: 0,
          firstFailedCase: {
            caseNumber: i + 1,
            input: tc.input,
            expectedOutput: tc.expectedOutput,
            actualOutput: r.err || '',
            errorLog: r.err || `Exited with code ${r.exit}`,
          },
        };
      }
      if (TestCaseComparator.compare((r.out || '').trim(), tc.expectedOutput)) {
        passedCases++;
      } else {
        return {
          overallStatus: 'WRONG_ANSWER',
          totalCases: testCases.length,
          passedCases,
          maxExecutionTimeMs: maxTime,
          maxMemoryUsedKb: 0,
          firstFailedCase: {
            caseNumber: i + 1,
            input: tc.input,
            expectedOutput: tc.expectedOutput,
            actualOutput: (r.out || '').trim(),
          },
        };
      }
    }

    return {
      overallStatus: passedCases === testCases.length ? 'ACCEPTED' : 'RUNTIME_ERROR',
      totalCases: testCases.length,
      passedCases,
      maxExecutionTimeMs: maxTime,
      maxMemoryUsedKb: 0,
    };
  }
}
