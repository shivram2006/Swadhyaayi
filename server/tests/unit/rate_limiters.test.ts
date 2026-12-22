import { describe, it, expect, afterEach } from 'vitest';
import express from 'express';
import request from 'supertest';
import jwt from 'jsonwebtoken';
import {
  isLoadTestBypassActive,
  rateLimitKeyGenerator,
  createLimiter,
  createRedisManager,
} from '../../src/core/middleware/rateLimiters';

describe('Redis-Backed Rate Limiters', () => {
  const originalEnv = { ...process.env };

  afterEach(() => {
    process.env = { ...originalEnv };
  });

  it('strictly ignores LOAD_TEST bypass when NODE_ENV=production', () => {
    process.env.LOAD_TEST = 'true';
    process.env.NODE_ENV = 'development';
    expect(isLoadTestBypassActive()).toBe(true);

    process.env.NODE_ENV = 'production';
    expect(isLoadTestBypassActive()).toBe(false);
  });

  it('keys by verified userId when Bearer token is present, otherwise by IP', () => {
    process.env.JWT_ACCESS_SECRET = 'test_access_secret_for_rl';
    const token = jwt.sign({ userId: 'user_abc_123' }, process.env.JWT_ACCESS_SECRET);

    const authReq = {
      headers: { authorization: `Bearer ${token}` },
      ip: '10.0.0.1',
    } as any;
    expect(rateLimitKeyGenerator(authReq)).toBe('user:user_abc_123');

    const anonReq = { headers: {}, ip: '203.0.113.5' } as any;
    expect(rateLimitKeyGenerator(anonReq)).toBe('ip:203.0.113.5');

    const badTokenReq = {
      headers: { authorization: 'Bearer invalid.jwt.token' },
      ip: '203.0.113.9',
    } as any;
    expect(rateLimitKeyGenerator(badTokenReq)).toBe('ip:203.0.113.9');
  });

  it('enforces 429 when limit exceeded and honors LOAD_TEST bypass only outside production', async () => {
    const app = express();
    app.set('trust proxy', 1);
    const limiter = createLimiter({
      prefix: 'test',
      windowMs: 60_000,
      max: 2,
      message: 'Too many requests',
    });
    app.get('/ping', limiter, (_req, res) => res.json({ ok: true }));

    process.env.NODE_ENV = 'test';
    process.env.LOAD_TEST = 'false';
    expect((await request(app).get('/ping')).status).toBe(200);
    expect((await request(app).get('/ping')).status).toBe(200);
    expect((await request(app).get('/ping')).status).toBe(429);

    // Bypass active in non-prod
    process.env.LOAD_TEST = 'true';
    expect((await request(app).get('/ping')).status).toBe(200);

    // Bypass IGNORED in prod — still 429!
    process.env.NODE_ENV = 'production';
    expect((await request(app).get('/ping')).status).toBe(429);
  });

  it('does not crash when Redis is unreachable (start down -> fallback / 503)', async () => {
    const manager = createRedisManager('redis://user:secret@127.0.0.1:6399');
    const app = express();
    const limiter = createLimiter({
      prefix: 'down',
      windowMs: 60_000,
      max: 2,
      message: 'limit',
      manager,
    });
    app.get('/t', limiter, (_req, res) => res.json({ ok: true }));

    process.env.RATE_LIMIT_FAIL_CLOSED = 'false';
    expect((await request(app).get('/t')).status).toBe(200);
    expect((await request(app).get('/t')).status).toBe(200);
    expect((await request(app).get('/t')).status).toBe(429);

    process.env.RATE_LIMIT_FAIL_CLOSED = 'true';
    expect((await request(app).get('/t')).status).toBe(503);
    await manager.close();
  });

  it('starts cleanly with real Redis up and handles disconnect/reconnect without crashing', async () => {
    const manager = createRedisManager('redis://127.0.0.1:6379');
    const waitReady = new Promise<boolean>((resolve) => {
      const timer = setTimeout(() => resolve(false), 3000);
      manager.onReady(() => {
        clearTimeout(timer);
        resolve(true);
      });
    });
    const connected = await waitReady;
    if (!connected) {
      await manager.close();
      return; // skip only if Redis container is offline
    }

    const prefix = `t_${Date.now()}`;
    const app = express();
    const limiter = createLimiter({
      prefix,
      windowMs: 60_000,
      max: 2,
      message: 'limit',
      manager,
    });
    app.get('/r', limiter, (_req, res) => res.json({ ok: true }));

    process.env.RATE_LIMIT_FAIL_CLOSED = 'false';
    expect((await request(app).get('/r')).status).toBe(200);
    expect((await request(app).get('/r')).status).toBe(200);
    expect((await request(app).get('/r')).status).toBe(429);

    // Simulate Redis drop mid-run: must fall back cleanly instead of crashing
    manager.markUnavailable();
    expect([200, 429]).toContain((await request(app).get('/r')).status);

    // Simulate fail-closed policy while disconnected
    process.env.RATE_LIMIT_FAIL_CLOSED = 'true';
    expect((await request(app).get('/r')).status).toBe(503);

    // Clean up test keys and disconnect
    const keys = await manager.client!.keys(`rl:${prefix}:*`);
    if (keys.length) await manager.client!.del(...keys);
    await manager.close();
  });
});
