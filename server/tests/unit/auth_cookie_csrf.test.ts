import { describe, it, expect, vi, beforeEach } from 'vitest';
import request from 'supertest';
import { createApp } from '../../src/app';
import { AuthService } from '../../src/modules/auth/auth.service';
import { generateAccessToken } from '../../src/core/utils/jwt';
import { UnauthorizedError } from '../../src/core/utils/appError';

describe('HttpOnly Refresh Cookie, Rotation & CSRF Protection', () => {
  const app = createApp();

  beforeEach(() => {
    vi.restoreAllMocks();
  });

  function extractCookie(cookies: string[] | undefined, name: string): string | null {
    if (!cookies) return null;
    for (const c of cookies) {
      if (c.startsWith(`${name}=`)) {
        return c.split(';')[0].slice(name.length + 1);
      }
    }
    return null;
  }

  it('sets HttpOnly SameSite refresh cookie & CSRF cookie and omits refreshToken from JSON body on login', async () => {
    vi.spyOn(AuthService, 'login').mockResolvedValue({
      user: { id: 'u1', email: 'student@nit.ac.in', role: 'STUDENT' } as any,
      tokens: { accessToken: 'acc_1', refreshToken: 'ref_1' },
    });

    const res = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: 'student@nit.ac.in', password: 'Password@123' });

    expect(res.status).toBe(200);
    expect(res.body.data.tokens.accessToken).toBe('acc_1');
    expect(res.body.data.tokens.refreshToken).toBeUndefined();
    expect(res.body.data.csrfToken).toBeTruthy();

    const setCookies = res.headers['set-cookie'] as unknown as string[];
    const refreshHeader = setCookies.find((c) => c.startsWith('refreshToken='));
    expect(refreshHeader).toContain('HttpOnly');
    expect(refreshHeader).toContain('SameSite=Lax');
    expect(refreshHeader).toContain('Path=/api/v1/auth');
  });

  it('blocks /refresh-token without matching X-CSRF-Token header (403) and rotates on valid CSRF', async () => {
    vi.spyOn(AuthService, 'refreshToken').mockResolvedValue({
      accessToken: 'acc_2',
      refreshToken: 'ref_2',
    });

    // Missing CSRF header -> 403
    const badRes = await request(app)
      .post('/api/v1/auth/refresh-token')
      .set('Cookie', ['refreshToken=ref_1', 'csrfToken=csrf_abc']);
    expect(badRes.status).toBe(403);
    expect(badRes.body.error.code).toBe('CSRF_INVALID');

    // Valid cookie + matching CSRF -> 200 & rotated cookie
    const goodRes = await request(app)
      .post('/api/v1/auth/refresh-token')
      .set('Cookie', ['refreshToken=ref_1', 'csrfToken=csrf_abc'])
      .set('X-CSRF-Token', 'csrf_abc');
    expect(goodRes.status).toBe(200);
    expect(goodRes.body.data.accessToken).toBe('acc_2');
    expect(goodRes.body.data.refreshToken).toBeUndefined();
    const cookies = goodRes.headers['set-cookie'] as unknown as string[];
    expect(extractCookie(cookies, 'refreshToken')).toBe('ref_2');
  });

  it('rejects body-only refresh token with 401 and handles expired token by clearing cookies', async () => {
    const bodyOnly = await request(app)
      .post('/api/v1/auth/refresh-token')
      .send({ refreshToken: 'ref_in_body' });
    expect(bodyOnly.status).toBe(401);

    vi.spyOn(AuthService, 'refreshToken').mockRejectedValue(
      new UnauthorizedError('Invalid or expired refresh token')
    );
    const expired = await request(app)
      .post('/api/v1/auth/refresh-token')
      .set('Cookie', ['refreshToken=expired', 'csrfToken=c1'])
      .set('X-CSRF-Token', 'c1');
    expect(expired.status).toBe(401);
    const cookies = expired.headers['set-cookie'] as unknown as string[];
    expect(cookies.some((c) => c.startsWith('refreshToken=;'))).toBe(true);
  });

  it('revokes refresh token hash and clears auth cookies on logout', async () => {
    const logoutSpy = vi.spyOn(AuthService, 'logout').mockResolvedValue();
    const token = generateAccessToken({ userId: '60d5ecb8b5c9c614b8e8b003', role: 'STUDENT' });

    const res = await request(app)
      .post('/api/v1/auth/logout')
      .set('Authorization', `Bearer ${token}`)
      .set('Cookie', ['refreshToken=ref_2', 'csrfToken=c2'])
      .set('X-CSRF-Token', 'c2');

    expect(res.status).toBe(200);
    expect(logoutSpy).toHaveBeenCalledWith('60d5ecb8b5c9c614b8e8b003');
    const cookies = res.headers['set-cookie'] as unknown as string[];
    expect(cookies.some((c) => c.startsWith('refreshToken=;'))).toBe(true);
    expect(cookies.some((c) => c.startsWith('csrfToken=;'))).toBe(true);
  });
});
