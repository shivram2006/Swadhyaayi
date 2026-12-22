import rateLimit, { RateLimitRequestHandler, Store } from 'express-rate-limit';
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
let redisClient: Redis | null = null;
let redisAvailable = false;
let warnedRedisDown = false;

export function initRateLimitRedis(): Redis | null {
  const redisUrl = process.env.REDIS_URL;
  if (!redisUrl || process.env.NODE_ENV === 'test') {
    return null;
  }
  if (redisClient) return redisClient;

  try {
    redisClient = new Redis(redisUrl, {
      maxRetriesPerRequest: 1,
      enableOfflineQueue: false,
      lazyConnect: true,
      retryStrategy: (times) => Math.min(times * 500, 5000),
    });

    redisClient.on('ready', () => {
      redisAvailable = true;
      warnedRedisDown = false;
    });

    redisClient.on('error', () => {
      redisAvailable = false;
      if (!warnedRedisDown) {
        warnedRedisDown = true;
        console.warn(
          `[RATE_LIMIT] Redis unavailable (${redisUrl}). Policy: ${
            isFailClosed() ? 'FAIL_CLOSED (503)' : 'IN_MEMORY_FALLBACK'
          }`
        );
      }
    });

    redisClient.connect().catch(() => {
      redisAvailable = false;
    });
    return redisClient;
  } catch {
    redisAvailable = false;
    return null;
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

function buildRedisStore(prefix: string): Store | undefined {
  const client = initRateLimitRedis();
  if (!client) return undefined;

  return new RedisStore({
    prefix: `rl:${prefix}:`,
    sendCommand: (...args: string[]) => {
      if (!redisAvailable) {
        throw new Error('REDIS_UNAVAILABLE');
      }
      return (client as any).call(...args);
    },
  });
}

export function createLimiter(options: {
  prefix: string;
  windowMs: number;
  max: number;
  message: string;
}): RateLimitRequestHandler {
  const baseConfig = {
    windowMs: options.windowMs,
    max: options.max,
    standardHeaders: true,
    legacyHeaders: false,
    keyGenerator: rateLimitKeyGenerator,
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
  const redisStore = buildRedisStore(options.prefix);
  const redisLimiter = redisStore ? rateLimit({ ...baseConfig, store: redisStore }) : memoryFallbackLimiter;

  return ((req: Request, res: Response, next: NextFunction) => {
    if (isLoadTestBypassActive()) {
      return next();
    }
    if (redisStore && !redisAvailable) {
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
    }
    return redisLimiter(req, res, next);
  }) as RateLimitRequestHandler;
}

// 1. General API limiter (300 req / 15 min per user or IP)
export const apiLimiter = createLimiter({
  prefix: 'api',
  windowMs: 15 * 60 * 1000,
  max: 300,
  message: 'Too many requests. Please slow down and try again shortly.',
});

// 2. Auth / Login brute-force limiter (10 req / 15 min per IP/user)
export const authLimiter = createLimiter({
  prefix: 'auth',
  windowMs: 15 * 60 * 1000,
  max: 10,
  message: 'Too many authentication attempts. Please try again in 15 minutes.',
});

// 3. Code execution limiter (20 req / min per user or IP)
export const codeExecLimiter = createLimiter({
  prefix: 'codeexec',
  windowMs: 60 * 1000,
  max: 20,
  message: 'Too many code executions. Please wait a moment before running again.',
});
