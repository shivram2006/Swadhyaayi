import { Router } from 'express';
import { AuthController } from './auth.controller';
import { validateRequest } from '../../core/middleware/validateRequest';
import { registerInstitutionSchema, studentRegisterSchema, loginSchema, refreshTokenSchema } from './auth.schema';
import { authenticateToken } from '../../core/middleware/authMiddleware';
import { authLimiter } from '../../core/middleware/rateLimiters';

export const authRouter = Router();

authRouter.get('/institutions', AuthController.getPublicInstitutions);
authRouter.post('/register-student', authLimiter, validateRequest(studentRegisterSchema), AuthController.registerStudent);
authRouter.post('/register-institution', authLimiter, validateRequest(registerInstitutionSchema), AuthController.registerInstitution);
authRouter.post('/login', authLimiter, validateRequest(loginSchema), AuthController.login);
authRouter.post('/refresh-token', validateRequest(refreshTokenSchema), AuthController.refreshToken);
authRouter.post('/logout', authenticateToken, AuthController.logout);
authRouter.get('/me', authenticateToken, AuthController.getMe);
