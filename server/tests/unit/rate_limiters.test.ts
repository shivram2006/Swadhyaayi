import { describe, it, expect, afterEach } from 'vitest';
import express from 'express';
import request from 'supertest';
import jwt from 'jsonwebtoken';
import {
  isLoadTestBypassActive,
  rateLimitKeyGenerator,
  createLimiter,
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
});
