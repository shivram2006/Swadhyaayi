import crypto from 'crypto';
import rateLimit, { RateLimitRequestHandler } from 'express-rate-limit';
import { RedisStore } from 'rate-limit-redis';
import Redis from 'ioredis';
import jwt from 'jsonwebtoken';
import type { Request, Response, NextFunction } from 'express';

/**
 * Redis-down policy:
 * - RATE_LIMIT_FAIL_CLOSED=false (default in dev/test): falls back to process-local
 *   express-rate-limit MemoryStore so local development continues while logging one warning.
 * - RATE_LIMIT_FAIL_CLOSED=true (recommended for multi-replica production): returns
 *   HTTP 503 RATE_LIMIT_UNAVAILABLE when Redis is unreachable so limits are never silently bypassed.
 */
function redactRedisUrl(rawUrl: string): string {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.password) parsed.password = '****';
    if (parsed.username) parsed.username = '****';
    return parsed.toString();
  } catch {
    return rawUrl.replace(/\/\/[^@/]*@/, '//****@');
  }
}

export function isFailClosed(): boolean {
  return process.env.RATE_LIMIT_FAIL_CLOSED === 'true';
}

export function isLoadTestBypassActive(): boolean {
  // HARD SECURITY RULE: LOAD_TEST bypass is STRICTLY IGNORED in production
  if (process.env.NODE_ENV === 'production') {
    return false;
  }
  return process.env.LOAD_TEST === 'true';
}

/**
 * Extracts verified userId if an Authorization Bearer token is present;
 * otherwise falls back to req.ip (requires app.set('trust proxy', 1)).
 */
export function rateLimitKeyGenerator(req: Request): string {
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    const token = authHeader.slice(7).trim();
    const secret = process.env.JWT_ACCESS_SECRET;
    if (secret && token) {
      try {
        const decoded = jwt.verify(token, secret) as { userId?: string };
        if (decoded?.userId) {
          return `user:${decoded.userId}`;
        }
      } catch {
        // Fall through to IP keying for invalid/expired tokens
      }
    }
  }
  return `ip:${req.ip || req.socket?.remoteAddress || 'unknown'}`;
}

export interface RedisLimiterManager {
  client: Redis | null;
  isReady: () => boolean;
  onReady: (cb: (client: Redis) => void) => void;
  markUnavailable: () => void;
  close: () => Promise<void>;
}

export function createRedisManager(redisUrl: string | undefined): RedisLimiterManager {
  let client: Redis | null = null;
  let available = false;
  let warnedDown = false;
  const readyCallbacks: Array<(c: Redis) => void> = [];

  const markUnavailable = () => {
    available = false;
    if (!warnedDown && redisUrl) {
      warnedDown = true;
      console.warn(
        `[RATE_LIMIT] Redis unavailable (${redactRedisUrl(redisUrl)}). Policy: ${
          isFailClosed() ? 'FAIL_CLOSED (503)' : 'IN_MEMORY_FALLBACK'
        }`
      );
    }
  };

  if (redisUrl) {
    try {
      client = new Redis(redisUrl, {
        maxRetriesPerRequest: 1,
        enableOfflineQueue: false,
        lazyConnect: true,
        retryStrategy: (times) => Math.min(times * 500, 5000),
      });

      client.on('ready', () => {
        available = true;
        warnedDown = false;
        const active = client!;
        for (const cb of readyCallbacks) {
          try {
            cb(active);
          } catch (err: any) {
            console.warn('[RATE_LIMIT] Failed to initialize RedisStore:', err?.message || 'unknown error');
          }
        }
      });

      client.on('error', markUnavailable);
      client.on('close', () => {
        available = false;
      });
      client.on('end', () => {
        available = false;
      });

      client.connect().catch(() => {
        markUnavailable();
      });
    } catch {
      markUnavailable();
      client = null;
    }
  }

  return {
    client,
    isReady: () => available && client !== null && client.status === 'ready',
    onReady: (cb) => {
      readyCallbacks.push(cb);
      if (available && client && client.status === 'ready') {
        cb(client);
      }
    },
    markUnavailable,
    close: async () => {
      available = false;
      if (client) {
        try {
          client.removeAllListeners('error');
          client.disconnect();
        } catch {
          // ignore shutdown errors
        }
        client = null;
      }
    },
  };
}

let defaultManager: RedisLimiterManager | null = null;

export function initRateLimitRedis(): Redis | null {
  const redisUrl = process.env.REDIS_URL;
  if (!redisUrl || process.env.NODE_ENV === 'test') {
    return null;
  }
  if (!defaultManager) {
    defaultManager = createRedisManager(redisUrl);
  }
  return defaultManager.client;
}

export async function closeRateLimitRedis(): Promise<void> {
  if (defaultManager) {
    await defaultManager.close();
    defaultManager = null;
  }
}

export function normalizeAndHashEmail(email: unknown): string {
  if (typeof email !== 'string') return 'none';
  const normalized = email.trim().toLowerCase();
  if (!normalized) return 'none';
  return crypto.createHash('sha256').update(normalized).digest('hex').slice(0, 16);
}

export function ipKeyGenerator(req: Request): string {
  return `ip:${req.ip || req.socket?.remoteAddress || 'unknown'}`;
}

export function loginEmailIpKeyGenerator(req: Request): string {
  const emailHash = normalizeAndHashEmail(req.body?.email);
  return `ip:${req.ip || req.socket?.remoteAddress || 'unknown'}:email:${emailHash}`;
}

export function createLimiter(options: {
  prefix: string;
  windowMs: number;
  max: number;
  message: string;
  keyGenerator?: (req: Request) => string;
  skipSuccessfulRequests?: boolean;
  manager?: RedisLimiterManager;
}): RateLimitRequestHandler {
  const baseConfig = {
    windowMs: options.windowMs,
    max: options.max,
    standardHeaders: true,
    legacyHeaders: false,
    keyGenerator: options.keyGenerator || rateLimitKeyGenerator,
    skipSuccessfulRequests: options.skipSuccessfulRequests ?? false,
    skip: () => isLoadTestBypassActive(),
    message: {
      success: false,
      data: null,
      error: {
        code: 'RATE_LIMIT_EXCEEDED',
        message: options.message,
      },
    },
  };

  const memoryFallbackLimiter = rateLimit(baseConfig);
  let redisLimiter: RateLimitRequestHandler | null = null;
  let storeInitDone = false;

  const manager =
    options.manager ??
    (process.env.REDIS_URL && process.env.NODE_ENV !== 'test'
      ? (initRateLimitRedis(), defaultManager)
      : null);

  const hasRedisConfigured = Boolean(manager?.client);

  // Build RedisStore & rateLimit instance ONLY after Redis emits 'ready' (fixes BUG-19).
  // Never build a RedisStore inside a request handler.
  if (manager && hasRedisConfigured) {
    manager.onReady((activeClient) => {
      if (storeInitDone) return;
      storeInitDone = true;
      try {
        const store = new RedisStore({
          prefix: `rl:${options.prefix}:`,
          sendCommand: (...args: string[]) => (activeClient as any).call(...args),
        });
        redisLimiter = rateLimit({ ...baseConfig, store });
      } catch {
        storeInitDone = false;
        redisLimiter = null;
        manager.markUnavailable();
      }
    });
  }

  const handleUnavailable = (req: Request, res: Response, next: NextFunction) => {
    if (isFailClosed()) {
      return res.status(503).json({
        success: false,
        data: null,
        error: {
          code: 'RATE_LIMIT_UNAVAILABLE',
          message: `Rate limiting service (${options.prefix}) is temporarily unavailable.`,
        },
      });
    }
    return memoryFallbackLimiter(req, res, next);
  };

  return ((req: Request, res: Response, next: NextFunction) => {
    if (isLoadTestBypassActive()) {
      return next();
    }
    if (!hasRedisConfigured) {
      return memoryFallbackLimiter(req, res, next);
    }
    if (!manager!.isReady() || !redisLimiter) {
      return handleUnavailable(req, res, next);
    }
    // Wrap next to catch Redis command failures mid-request without crashing
    return redisLimiter(req, res, (err?: any) => {
      if (err) {
        manager!.markUnavailable();
        return handleUnavailable(req, res, next);
      }
      return next();
    });
  }) as RateLimitRequestHandler;
}

// 1. General API limiter (configurable via API_RATE_LIMIT_MAX, default 1000 req / 15 min per user or IP)
const apiRateLimitMax = Math.max(100, parseInt(process.env.API_RATE_LIMIT_MAX || '1000', 10));
export const apiLimiter = createLimiter({
  prefix: 'api',
  windowMs: 15 * 60 * 1000,
  max: apiRateLimitMax,
  message: 'Too many requests. Please slow down and try again shortly.',
});

// 2a. Login failed attempts per email+IP (10 / 15 min; shared college lab friendly)
export const loginEmailIpLimiter = createLimiter({
  prefix: 'login_email_ip',
  windowMs: 15 * 60 * 1000,
  max: 10,
  keyGenerator: loginEmailIpKeyGenerator,
  skipSuccessfulRequests: true,
  message: 'Too many failed login attempts for this account. Please try again in 15 minutes.',
});

// 2b. Login failed attempts per IP (300 / 15 min; shared college lab friendly)
export const loginIpLimiter = createLimiter({
  prefix: 'login_ip',
  windowMs: 15 * 60 * 1000,
  max: 300,
  keyGenerator: ipKeyGenerator,
  skipSuccessfulRequests: true,
  message: 'Too many failed login attempts from this network. Please try again in 15 minutes.',
});

// 2c. Registration limiter (100 / 15 min per IP)
export const registerLimiter = createLimiter({
  prefix: 'register_ip',
  windowMs: 15 * 60 * 1000,
  max: 100,
  keyGenerator: ipKeyGenerator,
  message: 'Too many registration attempts from this network. Please try again in 15 minutes.',
});

// Legacy alias kept for compatibility
export const authLimiter = loginEmailIpLimiter;

// 3. Code execution limiter (20 req / min per user or IP)
export const codeExecLimiter = createLimiter({
  prefix: 'codeexec',
  windowMs: 60 * 1000,
  max: 20,
  message: 'Too many code executions. Please wait a moment before running again.',
});
