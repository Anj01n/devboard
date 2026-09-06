import { Router } from 'express';
import { requireAuth } from '../../middleware/require-auth';
import { validateBody } from '../../middleware/validate';
import * as authController from './auth.controller';
import { loginSchema, registerSchema } from './auth.schema';

export const authRoutes = Router();

// Public — validated at the boundary before the controller ever runs.
authRoutes.post('/register', validateBody(registerSchema), authController.register);
authRoutes.post('/login', validateBody(loginSchema), authController.login);

// No body to validate: the credential is the httpOnly cookie.
authRoutes.post('/refresh', authController.refresh);
authRoutes.post('/logout', authController.logout);

// Protected — the guard runs first and attaches req.userId.
authRoutes.get('/me', requireAuth, authController.me);
