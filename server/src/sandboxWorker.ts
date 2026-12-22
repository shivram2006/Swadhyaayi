import express, { Request, Response, NextFunction } from 'express';
import crypto from 'crypto';
import { SandboxRunner } from './modules/coding/runner/sandboxRunner';

/**
 * Isolated internal Sandbox Worker service (BUG-06).
 * Only this container mounts /var/run/docker.sock and sits on an internal Docker network.
 * SECURITY NOTE: Access to the Docker socket is equivalent to root on the host;
 * in production, deploy this worker on a dedicated hardened VM / isolated host.
 */
process.env.IS_SANDBOX_WORKER = '1';

const PORT = parseInt(process.env.SANDBOX_WORKER_PORT || '5060', 10);
const HOST = process.env.SANDBOX_WORKER_HOST || '0.0.0.0';
const SECRET = process.env.SANDBOX_WORKER_SECRET || '';

if (process.env.NODE_ENV === 'production' && !SECRET) {
  throw new Error('[SANDBOX_WORKER] FATAL: SANDBOX_WORKER_SECRET must be set in production.');
}

function timingSafeMatch(expected: string, provided: string): boolean {
  if (!expected || !provided) return false;
  const a = Buffer.from(expected, 'utf8');
  const b = Buffer.from(provided, 'utf8');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

const app = express();
app.use(express.json({ limit: '2mb' }));

app.get('/health', (_req: Request, res: Response) => {
  res.json({
    success: true,
    data: {
      status: 'UP',
      dockerAvailable: SandboxRunner.isDockerAvailable(),
    },
  });
});

app.use((req: Request, res: Response, next: NextFunction) => {
  if (!SECRET) {
    if (process.env.NODE_ENV === 'production') {
      res.status(503).json({ success: false, error: { code: 'MISCONFIGURED', message: 'Worker secret missing' } });
      return;
    }
    next();
    return;
  }
  const headerRaw = req.headers['x-sandbox-secret'];
  const provided = Array.isArray(headerRaw) ? headerRaw[0] : headerRaw || '';
  if (!timingSafeMatch(SECRET, provided)) {
    res.status(401).json({ success: false, error: { code: 'UNAUTHORIZED', message: 'Invalid sandbox worker secret' } });
    return;
  }
  next();
});

app.post('/execute-single', async (req: Request, res: Response) => {
  try {
    const { language, code, input, timeLimitMs } = req.body || {};
    if (typeof language !== 'string' || typeof code !== 'string') {
      res.status(400).json({ success: false, error: { code: 'VALIDATION_ERROR', message: 'language and code required' } });
      return;
    }
    const result = await SandboxRunner.executeSingle(
      language,
      code,
      typeof input === 'string' ? input : '',
      typeof timeLimitMs === 'number' ? timeLimitMs : 2000
    );
    res.json({ success: true, data: result });
  } catch (err: any) {
    const status = err?.statusCode || 503;
    res.status(status).json({
      success: false,
      error: { code: err?.errorCode || 'SANDBOX_ERROR', message: err?.message || 'Sandbox execution failed' },
    });
  }
});

app.post('/evaluate-batch', async (req: Request, res: Response) => {
  try {
    const { language, code, testCases, timeLimitMs } = req.body || {};
    if (typeof language !== 'string' || typeof code !== 'string' || !Array.isArray(testCases)) {
      res.status(400).json({
        success: false,
        error: { code: 'VALIDATION_ERROR', message: 'language, code, and testCases[] required' },
      });
      return;
    }
    const result = await SandboxRunner.evaluateBatch(
      language,
      code,
      testCases,
      typeof timeLimitMs === 'number' ? timeLimitMs : 2000
    );
    res.json({ success: true, data: result });
  } catch (err: any) {
    const status = err?.statusCode || 503;
    res.status(status).json({
      success: false,
      error: { code: err?.errorCode || 'SANDBOX_ERROR', message: err?.message || 'Sandbox evaluation failed' },
    });
  }
});

const server = app.listen(PORT, HOST, () => {
  console.log(`[SANDBOX_WORKER] Listening on http://${HOST}:${PORT}`);
});

const shutdown = () => {
  server.close(() => process.exit(0));
};
process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);
