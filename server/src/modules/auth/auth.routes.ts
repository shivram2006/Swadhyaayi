import { Router } from 'express';
import { AuthController } from './auth.controller';
import { validateRequest } from '../../core/middleware/validateRequest';
import { registerInstitutionSchema, studentRegisterSchema, loginSchema } from './auth.schema';
import { authenticateToken } from '../../core/middleware/authMiddleware';
import { loginEmailIpLimiter, loginIpLimiter, registerLimiter } from '../../core/middleware/rateLimiters';

export const authRouter = Router();

authRouter.get('/institutions', AuthController.getPublicInstitutions);
authRouter.get('/csrf-token', AuthController.getCsrfToken);
authRouter.post('/register-student', registerLimiter, validateRequest(studentRegisterSchema), AuthController.registerStudent);
authRouter.post('/register-institution', registerLimiter, validateRequest(registerInstitutionSchema), AuthController.registerInstitution);
authRouter.post('/login', loginIpLimiter, loginEmailIpLimiter, validateRequest(loginSchema), AuthController.login);
authRouter.post('/refresh-token', AuthController.refreshToken);
authRouter.post('/logout', authenticateToken, AuthController.logout);
authRouter.get('/me', authenticateToken, AuthController.getMe);
