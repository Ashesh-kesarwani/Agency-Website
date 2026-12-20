import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import { Admin } from '../models/Admin.js';
import { ApiError, asyncHandler } from '../utils/helpers.js';

export function signAuthToken(admin) {
  return jwt.sign(
    { sub: String(admin._id), role: admin.role, email: admin.email },
    env.jwtSecret,
    { expiresIn: env.jwtExpiresIn, issuer: 'fold-studio-api', audience: 'fold-admin' }
  );
}

export function cookieOptions() {
  return {
    httpOnly: true,
    secure: env.isProd,
    sameSite: 'lax',
    path: '/',
    maxAge: 7 * 24 * 60 * 60 * 1000,
  };
}

function getToken(req) {
  const header = req.headers.authorization;
  if (header && /^Bearer\s+/i.test(header)) return header.replace(/^Bearer\s+/i, '').trim();
  return req.cookies?.[env.adminCookieName] || null;
}

export const requireAuth = asyncHandler(async (req, _res, next) => {
  const token = getToken(req);
  if (!token) throw new ApiError(401, 'Authentication required', 'AUTH_REQUIRED');

  let payload;
  try {
    payload = jwt.verify(token, env.jwtSecret, { issuer: 'fold-studio-api', audience: 'fold-admin' });
  } catch {
    throw new ApiError(401, 'Session is invalid or has expired', 'AUTH_INVALID');
  }

  const admin = await Admin.findById(payload.sub).select('-password');
  if (!admin || !admin.isActive) throw new ApiError(401, 'Admin account is unavailable', 'AUTH_INVALID');

  req.admin = admin;
  next();
});

export function requireRole(...roles) {
  return (req, _res, next) => {
    if (!req.admin || !roles.includes(req.admin.role)) {
      return next(new ApiError(403, 'You do not have permission to perform this action', 'FORBIDDEN'));
    }
    next();
  };
}
