import crypto from 'crypto';
import { Request, Response, NextFunction } from 'express';
import { AuthService } from './auth.service';
import { sendSuccess } from '../../core/utils/response';

import { config } from '../../config';

const getCookieBase = (httpOnly: boolean, path: string) => ({
  httpOnly,
  secure: config.cookieSameSite === 'none' || process.env.NODE_ENV === 'production',
  sameSite: config.cookieSameSite,
  path,
});

const REFRESH_COOKIE_OPTIONS = () => ({
  ...getCookieBase(true, '/api/v1/auth'),
  maxAge: 7 * 24 * 60 * 60 * 1000, // 7 days
});

const CSRF_COOKIE_OPTIONS = () => ({
  ...getCookieBase(false, '/'), // readable by SPA for double-submit X-CSRF-Token
  maxAge: 7 * 24 * 60 * 60 * 1000,
});

function setAuthCookies(res: Response, refreshToken: string): string {
  const csrfToken = crypto.randomBytes(32).toString('hex');
  res.cookie('refreshToken', refreshToken, REFRESH_COOKIE_OPTIONS());
  res.cookie('csrfToken', csrfToken, CSRF_COOKIE_OPTIONS());
  return csrfToken;
}

function clearAuthCookies(res: Response): void {
  res.clearCookie('refreshToken', getCookieBase(true, '/api/v1/auth'));
  res.clearCookie('csrfToken', getCookieBase(false, '/'));
}

function isValidCsrf(req: Request): boolean {
  const cookieToken = req.cookies?.csrfToken;
  const headerRaw = req.headers['x-csrf-token'];
  const headerToken = Array.isArray(headerRaw) ? headerRaw[0] : headerRaw;
  if (!cookieToken || !headerToken || typeof cookieToken !== 'string' || typeof headerToken !== 'string') {
    return false;
  }
  const a = Buffer.from(cookieToken);
  const b = Buffer.from(headerToken);
  if (a.length !== b.length || a.length === 0) return false;
  return crypto.timingSafeEqual(a, b);
}

function stripRefreshToken<T extends { tokens?: { accessToken: string; refreshToken?: string } }>(result: T) {
  return {
    ...result,
    tokens: result.tokens ? { accessToken: result.tokens.accessToken } : undefined,
  };
}

export class AuthController {
  static async getPublicInstitutions(_req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const institutions = await AuthService.getPublicInstitutions();
      sendSuccess(res, institutions, 200);
    } catch (error) {
      next(error);
    }
  }

  static async getCsrfToken(req: Request, res: Response): Promise<void> {
    let csrfToken = req.cookies?.csrfToken;
    if (!csrfToken) {
      csrfToken = crypto.randomBytes(32).toString('hex');
      res.cookie('csrfToken', csrfToken, CSRF_COOKIE_OPTIONS());
    }
    sendSuccess(res, { csrfToken }, 200);
  }

  static async registerStudent(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const result = await AuthService.registerStudent(req.body);
      const csrfToken = setAuthCookies(res, result.tokens.refreshToken);
      sendSuccess(res, { ...stripRefreshToken(result), csrfToken }, 201);
    } catch (error) {
      next(error);
    }
  }

  static async registerInstitution(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const result = await AuthService.registerInstitution(req.body);
      const csrfToken = setAuthCookies(res, result.tokens.refreshToken);
      sendSuccess(res, { ...stripRefreshToken(result), csrfToken }, 201);
    } catch (error) {
      next(error);
    }
  }

  static async login(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const { email, password } = req.body;
      const result = await AuthService.login(email, password);
      const csrfToken = setAuthCookies(res, result.tokens.refreshToken);
      sendSuccess(res, { ...stripRefreshToken(result), csrfToken }, 200);
    } catch (error) {
      next(error);
    }
  }

  static async refreshToken(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const token = req.cookies?.refreshToken;
      if (!token) {
        res.status(401).json({
          success: false,
          error: { code: 'UNAUTHORIZED', message: 'Refresh token cookie missing' },
        });
        return;
      }

      // Double-submit CSRF check for cookie-authenticated token refresh
      if (!isValidCsrf(req)) {
        res.status(403).json({
          success: false,
          error: { code: 'CSRF_INVALID', message: 'Missing or invalid CSRF token' },
        });
        return;
      }

      const tokens = await AuthService.refreshToken(token);
      const csrfToken = setAuthCookies(res, tokens.refreshToken);
      sendSuccess(res, { accessToken: tokens.accessToken, csrfToken }, 200);
    } catch (error) {
      clearAuthCookies(res);
      next(error);
    }
  }

  static async logout(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      // Enforce CSRF check if authenticating logout with refresh cookie
      if (req.cookies?.refreshToken && !req.headers.authorization && !isValidCsrf(req)) {
        res.status(403).json({
          success: false,
          error: { code: 'CSRF_INVALID', message: 'Missing or invalid CSRF token' },
        });
        return;
      }

      if (req.user?.userId) {
        await AuthService.logout(req.user.userId);
      }
      clearAuthCookies(res);
      sendSuccess(res, { message: 'Logged out successfully' }, 200);
    } catch (error) {
      next(error);
    }
  }

  static async getMe(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const result = await AuthService.getMe(req.user!.userId);
      sendSuccess(res, result, 200);
    } catch (error) {
      next(error);
    }
  }
}
