import { Project } from '../models/Project.js';
import { Service } from '../models/Service.js';
import { Testimonial } from '../models/Testimonial.js';
import { Enquiry } from '../models/Enquiry.js';
import { sendEnquiryEmails } from '../services/email.js';
import { ApiError, asyncHandler } from '../utils/helpers.js';

export const listProjects = asyncHandler(async (_req, res) => {
  const projects = await Project.find({ published: true }).sort({ order: 1, createdAt: 1 }).lean();
  res.json({ success: true, projects });
});

export const getProject = asyncHandler(async (req, res) => {
  const project = await Project.findOne({ slug: req.params.slug, published: true }).lean();
  if (!project) throw new ApiError(404, 'Project not found', 'NOT_FOUND');
  res.json({ success: true, project });
});

export const listServices = asyncHandler(async (_req, res) => {
  const services = await Service.find({ active: true }).sort({ order: 1, createdAt: 1 }).lean();
  res.json({ success: true, services });
});

export const listTestimonials = asyncHandler(async (_req, res) => {
  const testimonials = await Testimonial.find({ active: true }).sort({ order: 1, createdAt: 1 }).lean();
  res.json({ success: true, testimonials });
});

export const createEnquiry = asyncHandler(async (req, res) => {
  // Honeypot: bots that fill the hidden "website" field get a harmless success response.
  if (req.body.website && String(req.body.website).trim() !== '') {
    return res.status(201).json({
      success: true,
      message: 'Thank you — your inquiry has been received.',
    });
  }

  const linkCount = (String(req.body.message || '').match(/https?:\/\//gi) || []).length;
  if (linkCount > 3) {
    throw new ApiError(422, 'Your message contains too many links. Please remove some and try again.', 'SPAM_SUSPECTED');
  }

  const enquiry = await Enquiry.create({
    name: req.body.name,
    email: req.body.email,
    phone: req.body.phone,
    company: req.body.company || '',
    service: req.body.service,
    budget: req.body.budget || '',
    message: req.body.message,
    source: req.body.source || 'website',
  });

  // Send notifications without blocking on failure; record delivery state.
  try {
    const status = await sendEnquiryEmails(enquiry);
    enquiry.emailStatus = status;
    await enquiry.save({ validateBeforeSave: false });
  } catch (err) {
    console.error('[enquiry] email notification error:', err.message);
  }

  res.status(201).json({
    success: true,
    message: 'Your inquiry is in — we will reply from hello@fold.studio within one business day.',
    id: enquiry._id,
    createdAt: enquiry.createdAt,
  });
});
