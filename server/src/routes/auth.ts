import { Router } from 'express';
import { z } from 'zod';
import { validate } from '../middleware/validate.js';
import { authenticate } from '../middleware/auth.js';
import { authLoginLimiter } from '../middleware/rateLimiter.js';
import { verifyTurnstile } from '../middleware/verifyTurnstile.js';
import { register, login, refresh, logout, me } from '../controllers/authController.js';

const router = Router();

const registerSchema = z.object({
  name: z.string().min(2).max(120),
  email: z.string().email().max(255),
  password: z.string().min(8).max(128),
  city: z.string().min(2).max(100).optional(),
  turnstileToken: z.string().optional(),
});

const loginSchema = z.object({
  email: z.string().email().max(255),
  password: z.string().min(1).max(128),
  turnstileToken: z.string().optional(),
});

router.post('/register', authLoginLimiter, verifyTurnstile, validate({ body: registerSchema }), register);
router.post('/login', authLoginLimiter, verifyTurnstile, validate({ body: loginSchema }), login);
router.post('/refresh', refresh);
router.post('/logout', logout);
router.get('/me', authenticate, me);

export default router;
