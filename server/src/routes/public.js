import { Router } from 'express';
import { body } from 'express-validator';
import { validate } from '../middleware/validate.js';
import { enquiryLimiter } from '../middleware/rateLimit.js';
import { createEnquiry, getProject, listProjects, listServices, listTestimonials } from '../controllers/publicController.js';
import { dbState } from '../config/db.js';

const router = Router();

router.get('/health', (_req, res) => {
  const state = dbState();
  res.status(state === 'connected' ? 200 : 503).json({
    success: state === 'connected',
    status: state === 'connected' ? 'ok' : 'degraded',
    db: state,
    time: new Date().toISOString(),
  });
});

router.get('/projects', listProjects);
router.get('/projects/:slug', getProject);
router.get('/services', listServices);
router.get('/testimonials', listTestimonials);

const enquiryValidation = [
  body('name').isString().trim().isLength({ min: 2, max: 100 }).withMessage('Please enter your full name.'),
  body('email').isString().trim().isEmail().withMessage('Enter a valid email address.').isLength({ max: 180 }).customSanitizer(v => String(v).toLowerCase()),
  body('phone')
    .isString().trim().isLength({ min: 7, max: 30 }).withMessage('Enter a valid phone number.')
    .matches(/^[+()\-\s\d]{7,30}$/).withMessage('Enter a valid phone number.')
    .custom(v => String(v).replace(/\D/g, '').length >= 7).withMessage('Enter a valid phone number.'),
  body('company').optional({ values: 'falsy' }).isString().trim().isLength({ max: 120 }).withMessage('Company name is too long.'),
  body('service').isString().trim().isLength({ min: 2, max: 140 }).withMessage('Choose the service you need.'),
  body('budget').optional({ values: 'falsy' }).isString().trim().isLength({ max: 80 }).withMessage('Budget value is too long.'),
  body('message').isString().trim().isLength({ min: 10, max: 5000 }).withMessage('Please share a few more details (10+ characters).'),
  body('source').optional({ values: 'falsy' }).isString().trim().isLength({ max: 60 }),
  body('website').optional({ values: 'falsy' }).isString().isLength({ max: 200 }),
  validate,
];

router.post('/enquiries', enquiryLimiter, enquiryValidation, createEnquiry);

export default router;
