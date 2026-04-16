import rateLimit from 'express-rate-limit';
import { CONSTANTS } from '../config/constants';

/**
 * Per-IP rate limiter for public endpoints.
 */
export const ipRateLimiter = rateLimit({
  windowMs: CONSTANTS.RATE_LIMIT_WINDOW_MS,
  max: CONSTANTS.RATE_LIMIT_MAX_PER_IP,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    error: 'Too many requests from this IP, please try again later.',
    code: 'RATE_LIMIT_EXCEEDED',
  },
  keyGenerator: (req) => {
    return req.ip || req.headers['x-forwarded-for']?.toString() || 'unknown';
  },
});

/**
 * Per-installation rate limiter for webhook endpoints.
 * Uses the GitHub installation ID from the webhook payload as the key.
 */
export const installationRateLimiter = rateLimit({
  windowMs: CONSTANTS.RATE_LIMIT_WINDOW_MS,
  max: CONSTANTS.RATE_LIMIT_MAX_PER_INSTALLATION,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    error: 'Too many events from this installation, please try again later.',
    code: 'INSTALLATION_RATE_LIMIT_EXCEEDED',
  },
  keyGenerator: (req) => {
    // Extract installation ID from webhook payload
    const installationId = req.body?.installation?.id;
    return installationId ? `installation:${installationId}` : req.ip || 'unknown';
  },
});

/**
 * Strict rate limiter for sensitive endpoints (API key management).
 */
export const sensitiveRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 20,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    error: 'Too many requests to sensitive endpoint, please try again later.',
    code: 'SENSITIVE_RATE_LIMIT_EXCEEDED',
  },
});
