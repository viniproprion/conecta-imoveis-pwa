import rateLimit from 'express-rate-limit';
import type { Request } from 'express';

const tooManyMsg = { success: false, error: 'Muitas tentativas. Tente novamente em alguns minutos.' };
const globalMsg  = { success: false, error: 'Muitas requisições. Tente novamente em alguns minutos.' };

/**
 * Skip rate limiting for loopback connections (load tests, local dev tooling).
 * In production no real traffic ever originates from 127.0.0.1, so this is safe.
 */
const skipLocalhost = (req: Request): boolean => {
  const ip = req.ip ?? '';
  return ip === '127.0.0.1' || ip === '::1' || ip === '::ffff:127.0.0.1';
};

/**
 * Global rate limit: 500 requests per 15 minutes per IP.
 * Applied to all /api routes. Generous enough for power users and admin
 * dashboards with multiple tabs, while still blocking abusive scrapers.
 * (Previous value of 100 caused false-positives for legitimate users.)
 */
export const globalLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 500,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: globalMsg,
  skip: skipLocalhost,
});

/**
 * Auth-specific rate limit: 10 attempts per 15 minutes per IP.
 * Applied to /auth/login, /auth/register, /auth/verify-email, /auth/reset-password.
 */
export const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: tooManyMsg,
  skip: skipLocalhost,
});

/**
 * Email-sending rate limit: 3 requests per 15 minutes per IP.
 * Applied to /auth/resend-verification and /auth/forgot-password.
 * Stricter because each request triggers an outbound email (prevents spam).
 */
export const emailLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 3,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: tooManyMsg,
  skip: skipLocalhost,
});
