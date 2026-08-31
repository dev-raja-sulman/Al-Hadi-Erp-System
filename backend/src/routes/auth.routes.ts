import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { login, refreshToken, register } from '../controllers/auth.controller';

const router = Router();

const loginLimiter = rateLimit({
	windowMs: 15 * 60 * 1000, // 15 minutes
	max: 20, // Limit each IP to 20 login requests per `window` (here, per 15 minutes)
	message: { message: 'Too many login attempts from this IP, please try again after 15 minutes' },
	standardHeaders: true, // Return rate limit info in the `RateLimit-*` headers
	legacyHeaders: false // Disable the `X-RateLimit-*` headers
});

router.post('/login', loginLimiter, login);
router.post('/refresh', refreshToken);
router.post('/register', register); // Optional for testing/seeding

import { changePassword } from '../controllers/auth.controller';
router.post('/change-password', changePassword);

export default router;
