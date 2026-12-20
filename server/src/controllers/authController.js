import { Admin } from '../models/Admin.js';
import { cookieOptions, signAuthToken } from '../middleware/auth.js';
import { env } from '../config/env.js';
import { ApiError, asyncHandler } from '../utils/helpers.js';

export const login = asyncHandler(async (req, res) => {
  const email = String(req.body.email || '').trim().toLowerCase();
  const password = String(req.body.password || '');

  const admin = await Admin.findOne({ email }).select('+password');
  const ok = admin ? await admin.comparePassword(password) : false;
  if (!admin || !ok) {
    throw new ApiError(401, 'Invalid email or password.', 'INVALID_CREDENTIALS');
  }
  if (!admin.isActive) {
    throw new ApiError(403, 'This admin account has been deactivated.', 'ACCOUNT_DISABLED');
  }

  admin.lastLoginAt = new Date();
  await admin.save({ validateBeforeSave: false });

  const token = signAuthToken(admin);
  res.cookie(env.adminCookieName, token, cookieOptions());
  const safeAdmin = admin.toJSON();
  res.json({ success: true, message: 'Signed in successfully.', token, admin: safeAdmin });
});

export const logout = (_req, res) => {
  res.clearCookie(env.adminCookieName, { ...cookieOptions(), maxAge: undefined });
  res.json({ success: true, message: 'Signed out.' });
};

export const me = asyncHandler(async (req, res) => {
  res.json({ success: true, admin: req.admin });
});

export const changePassword = asyncHandler(async (req, res) => {
  const currentPassword = String(req.body.currentPassword || '');
  const newPassword = String(req.body.newPassword || '');

  const admin = await Admin.findById(req.admin._id).select('+password');
  if (!admin) throw new ApiError(404, 'Admin not found', 'NOT_FOUND');
  const ok = await admin.comparePassword(currentPassword);
  if (!ok) throw new ApiError(401, 'Current password is incorrect.', 'INVALID_CREDENTIALS');

  admin.password = newPassword;
  await admin.save();
  res.json({ success: true, message: 'Password updated successfully.' });
});
