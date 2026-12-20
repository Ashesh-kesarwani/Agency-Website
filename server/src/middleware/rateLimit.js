import { rateLimit } from 'express-rate-limit';
import { ApiError } from '../utils/helpers.js';

function limiter({ windowMs, limit, message, skipSuccessfulRequests = false }) {
  return rateLimit({
    windowMs,
    limit,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    skipSuccessfulRequests,
    handler: (_req, _res, next) => {
      next(new ApiError(429, message, 'RATE_LIMITED'));
    },
  });
}

export const apiLimiter = limiter({
  windowMs: 15 * 60 * 1000,
  limit: 400,
  message: 'Too many requests. Please try again in a few minutes.',
});

export const enquiryLimiter = limiter({
  windowMs: 15 * 60 * 1000,
  limit: 6,
  message: 'You have sent several enquiries in a short time. Please wait a few minutes or email hello@fold.studio directly.',
});

export const loginLimiter = limiter({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  message: 'Too many login attempts. Please try again in 15 minutes.',
  skipSuccessfulRequests: true,
});

export const uploadLimiter = limiter({
  windowMs: 60 * 60 * 1000,
  limit: 80,
  message: 'Upload limit reached for this hour. Please try again later.',
});
