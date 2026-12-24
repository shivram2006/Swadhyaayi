import express, { Application, Request, Response, NextFunction } from 'express';
import mongoose from 'mongoose';
import cors from 'cors';
import helmet from 'helmet';
import morgan from 'morgan';
import cookieParser from 'cookie-parser';
import compression from 'compression';
import { config } from './config';
import { authRouter } from './modules/auth/auth.routes';
import { tenantRouter } from './modules/tenant/tenant.routes';
import { studentRouter } from './modules/student/student.routes';
import { codingRouter } from './modules/coding/coding.routes';
import { aptitudeRouter } from './modules/aptitude/aptitude.routes';
import { roadmapRouter } from './modules/roadmap/roadmap.routes';
import { leaderboardRouter } from './modules/leaderboard/leaderboard.routes';
import { assessmentRouter } from './modules/assessment/assessment.routes';
import resumeRouter from './modules/resume/resume.routes';
import { opportunityRouter, applicationRouter } from './modules/opportunity/opportunity.routes';
import subscriptionRouter from './modules/subscription/subscription.routes';
import { interviewRouter } from './modules/interview/interview.routes';
import { errorHandler } from './core/middleware/errorHandler';
import { apiLimiter } from './core/middleware/rateLimiters';
import { CodeExecutor } from './modules/coding/runner/codeExecutor';
import { sendSuccess } from './core/utils/response';
import { NotFoundError } from './core/utils/appError';

export const createApp = (): Application => {
  const app = express();

  // Trust configured proxy hops (Render / reverse proxy) so rate limits & logs use real client IP
  app.set('trust proxy', config.trustProxyHops);

  // Security Headers
  app.use(helmet());

  // Fast health endpoints: keep Helmet headers, bypass CORS/rate-limit/parsers/logging
  const healthHandler = (_req: Request, res: Response) => {
    sendSuccess(res, {
      status: 'UP',
      timestamp: new Date().toISOString(),
      uptime: process.uptime(),
      environment: config.env,
    });
  };
  app.get('/api/health', healthHandler);
  app.get('/api/v1/health', healthHandler);

  // Readiness check: 200 only when MongoDB is connected, 503 otherwise
  const readyHandler = (_req: Request, res: Response) => {
    const dbReady = mongoose.connection.readyState === 1;
    if (!dbReady) {
      return res.status(503).json({
        success: false,
        data: { status: 'NOT_READY', database: 'DISCONNECTED' },
        error: { code: 'DATABASE_UNAVAILABLE', message: 'Database connection is not ready.' },
      });
    }
    return sendSuccess(res, { status: 'READY', database: 'CONNECTED' });
  };
  app.get('/api/ready', readyHandler);
  app.get('/api/v1/ready', readyHandler);

  // Public runtime feature flags (no auth required)
  app.get('/api/v1/features', (_req: Request, res: Response) => {
    sendSuccess(res, {
      codeExecution: CodeExecutor.isEnabled(),
    });
  });

  // CORS configuration (production allows only CLIENT_URL; dev adds local Vite/preview origins)
  const allowedOrigins =
    config.env === 'production'
      ? [config.clientUrl]
      : [
          config.clientUrl,
          'http://localhost:3000',
          'http://127.0.0.1:3000',
          'http://localhost:4173',
          'http://127.0.0.1:4173',
        ];
  app.use(
    cors({
      origin: allowedOrigins,
      credentials: true,
      methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
      allowedHeaders: ['Content-Type', 'Authorization', 'X-CSRF-Token'],
    })
  );

  // Rate limiting (bypassed only when LOAD_TEST=true AND NODE_ENV !== 'production')
  app.use('/api/v1', apiLimiter);

  // Core Parsers & Compression (capture raw body for HMAC webhook verification)
  app.use(compression({ threshold: 1024 }));
  app.use(cookieParser());
  app.use(
    express.json({
      limit: '10mb',
      verify: (req: any, _res, buf) => {
        if (req.originalUrl?.startsWith('/api/v1/subscriptions/webhook')) {
          req.rawBody = Buffer.from(buf);
        }
      },
    })
  );
  app.use(express.urlencoded({ extended: true, limit: '10mb' }));

  // Logging (controlled by REQUEST_LOG=on|off, default on; skips health routes)
  const requestLogEnabled = (process.env.REQUEST_LOG || 'on').toLowerCase() !== 'off';
  if (config.env !== 'test' && requestLogEnabled) {
    app.use(
      morgan('dev', {
        skip: (req) => req.path === '/api/health' || req.path === '/api/v1/health',
      })
    );
  }

  // Root landing endpoint
  app.get('/', (_req: Request, res: Response) => {
    sendSuccess(res, {
      service: 'Swadhyaayi Enterprise API',
      status: 'ONLINE',
      version: '1.0.0',
      timestamp: new Date().toISOString(),
      health: '/api/health',
    });
  });

  // Fail fast with 503 DATABASE_UNAVAILABLE while MongoDB is disconnected
  // (skipped in mocked NODE_ENV=test runs unless explicitly opted into via process.env.TEST_DB_READY_CHECK='true')
  app.use('/api/v1', (req: Request, res: Response, next: NextFunction) => {
    if (
      req.path === '/health' ||
      req.path === '/ready' ||
      req.path === '/features' ||
      req.path === '/auth/csrf-token'
    ) {
      return next();
    }
    if (process.env.NODE_ENV === 'test' && process.env.TEST_DB_READY_CHECK !== 'true') {
      return next();
    }
    if (mongoose.connection.readyState !== 1) {
      return res.status(503).json({
        success: false,
        data: null,
        error: {
          code: 'DATABASE_UNAVAILABLE',
          message: 'Service is temporarily unavailable while connecting to the database. Please retry shortly.',
        },
      });
    }
    return next();
  });

  // API Routes
  app.use('/api/v1/auth', authRouter);
  app.use('/api/v1/tenants', tenantRouter);
  app.use('/api/v1/students', studentRouter);
  app.use('/api/v1/coding', codingRouter);
  app.use('/api/v1/aptitude', aptitudeRouter);
  app.use('/api/v1/roadmaps', roadmapRouter);
  app.use('/api/v1/leaderboards', leaderboardRouter);
  app.use('/api/v1/assessments', assessmentRouter);
  app.use('/api/v1/resumes', resumeRouter);
  app.use('/api/v1/opportunities', opportunityRouter);
  app.use('/api/v1/applications', applicationRouter);
  app.use('/api/v1/subscriptions', subscriptionRouter);
  app.use('/api/v1/interview', interviewRouter);

  // 404 Fallback
  app.use((_req: Request, _res: Response, next) => {
    next(new NotFoundError('The requested endpoint does not exist on this server'));
  });

  // Global Error Handler
  app.use(errorHandler);

  return app;
};
