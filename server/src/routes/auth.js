import { Router } from 'express';
import { body } from 'express-validator';
import { loginLimiter } from '../middleware/rateLimit.js';
import { requireAuth } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { changePassword, login, logout, me } from '../controllers/authController.js';

const router = Router();

router.post(
  '/login',
  loginLimiter,
  [
    body('email').isString().trim().isEmail().withMessage('Enter a valid email address.'),
    body('password').isString().isLength({ min: 1, max: 200 }).withMessage('Password is required.'),
    validate,
  ],
  login
);

router.post('/logout', logout);
router.get('/me', requireAuth, me);

router.patch(
  '/password',
  requireAuth,
  [
    body('currentPassword').isString().isLength({ min: 1, max: 200 }).withMessage('Current password is required.'),
    body('newPassword').isString().isLength({ min: 8, max: 200 }).withMessage('New password must be at least 8 characters.'),
    validate,
  ],
  changePassword
);

export default router;
