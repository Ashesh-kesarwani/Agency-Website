import { Router } from 'express';
import { body, param, query } from 'express-validator';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { uploadLimiter } from '../middleware/rateLimit.js';
import { uploadSingleImage } from '../middleware/upload.js';
import { ENQUIRY_STATUSES } from '../models/Enquiry.js';
import {
  adminListProjects, adminListServices, adminListTestimonials,
  createProject, createService, createTestimonial,
  deleteEnquiry, deleteProject, deleteService, deleteTestimonial, deleteUploadedImage,
  getEnquiry, getStats, listEnquiries, updateEnquiry,
  updateProject, updateService, updateTestimonial, uploadImage,
} from '../controllers/adminController.js';

const router = Router();

router.use(requireAuth);

const idParam = [param('id').isMongoId().withMessage('Invalid record id'), validate];

/* Dashboard */
router.get('/stats', requireRole('admin', 'editor'), getStats);

/* Enquiries */
router.get(
  '/enquiries',
  requireRole('admin', 'editor'),
  [
    query('page').optional().isInt({ min: 1 }).toInt(),
    query('limit').optional().isInt({ min: 1, max: 100 }).toInt(),
    query('status').optional({ values: 'falsy' }).isIn(ENQUIRY_STATUSES),
    query('search').optional({ values: 'falsy' }).isString().isLength({ max: 120 }),
    validate,
  ],
  listEnquiries
);
router.get('/enquiries/:id', requireRole('admin', 'editor'), idParam, getEnquiry);
router.patch(
  '/enquiries/:id',
  requireRole('admin', 'editor'),
  [
    param('id').isMongoId().withMessage('Invalid record id'),
    body('status').optional().isIn(ENQUIRY_STATUSES).withMessage('Invalid enquiry status'),
    body('adminNotes').optional().isString().isLength({ max: 3000 }).withMessage('Notes are too long'),
    validate,
  ],
  updateEnquiry
);
router.delete('/enquiries/:id', requireRole('admin'), idParam, deleteEnquiry);

/* Projects */
router.get('/projects', requireRole('admin', 'editor'), adminListProjects);
router.post(
  '/projects',
  requireRole('admin', 'editor'),
  [
    body('title').isString().trim().isLength({ min: 2, max: 120 }).withMessage('Project title is required.'),
    body('shortTitle').optional({ values: 'falsy' }).isString().trim().isLength({ max: 60 }).withMessage('Card label is too long.'),
    body('slug').optional({ values: 'falsy' }).isString().trim().matches(/^[a-z0-9]+(?:-[a-z0-9]+)*$/).withMessage('Slug may only contain lowercase letters, numbers and hyphens.').isLength({ max: 140 }),
    body('num').optional({ values: 'falsy' }).isString().trim().isLength({ max: 8 }),
    body('tag').optional({ values: 'falsy' }).isString().trim().isLength({ max: 120 }),
    body('summary').optional({ values: 'falsy' }).isString().trim().isLength({ max: 400 }),
    body('description').optional({ values: 'falsy' }).isString().trim().isLength({ max: 6000 }),
    body('websiteUrl').optional({ values: 'falsy' }).isString().trim().isLength({ max: 600 }).matches(/^https?:\/\/[^\s]+$/i).withMessage('Website URL must start with http:// or https://'),
    body('services').optional(),
    body('results').optional(),
    body('image').optional(),
    body('featured').optional(),
    body('published').optional(),
    body('order').optional({ values: 'falsy' }).isInt(),
    validate,
  ],
  createProject
);
router.put(
  '/projects/:id',
  requireRole('admin', 'editor'),
  [
    param('id').isMongoId().withMessage('Invalid record id'),
    body('title').optional().isString().trim().isLength({ min: 2, max: 120 }),
    body('shortTitle').optional({ values: 'falsy' }).isString().trim().isLength({ max: 60 }).withMessage('Card label is too long.'),
    body('slug').optional({ values: 'falsy' }).isString().trim().matches(/^[a-z0-9]+(?:-[a-z0-9]+)*$/).withMessage('Invalid slug.'),
    body('websiteUrl').optional({ values: 'falsy' }).isString().trim().isLength({ max: 600 }).matches(/^https?:\/\/[^\s]+$/i).withMessage('Website URL must start with http:// or https://'),
    validate,
  ],
  updateProject
);
router.delete('/projects/:id', requireRole('admin'), idParam, deleteProject);

/* Services */
router.get('/services', requireRole('admin', 'editor'), adminListServices);
router.post(
  '/services',
  requireRole('admin', 'editor'),
  [
    body('title').isString().trim().isLength({ min: 2, max: 140 }).withMessage('Service title is required.'),
    body('line1').optional({ values: 'falsy' }).isString().trim().isLength({ max: 80 }),
    body('line2').optional({ values: 'falsy' }).isString().trim().isLength({ max: 80 }),
    body('description').optional({ values: 'falsy' }).isString().trim().isLength({ max: 600 }),
    body('order').optional({ values: 'falsy' }).isInt(),
    validate,
  ],
  createService
);
router.put(
  '/services/:id',
  requireRole('admin', 'editor'),
  [
    param('id').isMongoId().withMessage('Invalid record id'),
    body('title').optional().isString().trim().isLength({ min: 2, max: 140 }),
    body('line1').optional().isString().trim().isLength({ max: 80 }),
    body('line2').optional().isString().trim().isLength({ max: 80 }),
    body('description').optional().isString().trim().isLength({ max: 600 }),
    validate,
  ],
  updateService
);
router.delete('/services/:id', requireRole('admin'), idParam, deleteService);

/* Testimonials */
router.get('/testimonials', requireRole('admin', 'editor'), adminListTestimonials);
router.post(
  '/testimonials',
  requireRole('admin', 'editor'),
  [
    body('name').isString().trim().isLength({ min: 2, max: 100 }).withMessage('Client name is required.'),
    body('quote').isString().trim().isLength({ min: 10, max: 2000 }).withMessage('Client feedback must be at least 10 characters.'),
    body('rating').optional().isInt({ min: 1, max: 5 }),
    body('role').optional({ values: 'falsy' }).isString().trim().isLength({ max: 100 }),
    body('company').optional({ values: 'falsy' }).isString().trim().isLength({ max: 120 }),
    body('location').optional({ values: 'falsy' }).isString().trim().isLength({ max: 100 }),
    body('tag').optional({ values: 'falsy' }).isString().trim().isLength({ max: 120 }),
    body('order').optional({ values: 'falsy' }).isInt(),
    validate,
  ],
  createTestimonial
);
router.put(
  '/testimonials/:id',
  requireRole('admin', 'editor'),
  [
    param('id').isMongoId().withMessage('Invalid record id'),
    body('name').optional().isString().trim().isLength({ min: 2, max: 100 }),
    body('quote').optional().isString().trim().isLength({ min: 10, max: 2000 }),
    body('rating').optional().isInt({ min: 1, max: 5 }),
    validate,
  ],
  updateTestimonial
);
router.delete('/testimonials/:id', requireRole('admin'), idParam, deleteTestimonial);

/* Uploads */
router.post('/uploads', requireRole('admin', 'editor'), uploadLimiter, uploadSingleImage, uploadImage);
router.delete('/uploads', requireRole('admin'), [body('publicId').isString().trim().isLength({ min: 1, max: 300 }), validate], deleteUploadedImage);

export default router;
