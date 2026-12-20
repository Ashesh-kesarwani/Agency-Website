import mongoose from 'mongoose';
import { Admin } from '../models/Admin.js';
import { Enquiry, ENQUIRY_STATUSES } from '../models/Enquiry.js';
import { Project } from '../models/Project.js';
import { Service } from '../models/Service.js';
import { Testimonial } from '../models/Testimonial.js';
import { destroyAsset, uploadBuffer } from '../config/cloudinary.js';
import { ApiError, asyncHandler, escapeRegex, parseList, parseResults, slugify, toBoolean } from '../utils/helpers.js';

const isId = id => mongoose.isValidObjectId(id);

function normalizeImage(input = {}, fallback = {}) {
  const img = input && typeof input === 'object' ? input : {};
  const url = typeof img.url === 'string' ? img.url.trim() : (fallback.url || '');
  const publicId = typeof img.publicId === 'string' ? img.publicId.trim() : (img.publicId === null ? '' : (fallback.publicId || ''));
  const alt = typeof img.alt === 'string' ? img.alt.trim() : (fallback.alt || '');
  if (url && !/^(https?:\/\/|\/|assets\/)/i.test(url)) {
    throw new ApiError(422, 'Image URL must start with https://, http://, / or assets/', 'VALIDATION_ERROR', [{ field: 'image.url', message: 'Invalid image URL' }]);
  }
  return { url, publicId, alt };
}

function normalizeResults(results) {
  const parsed = parseResults(results);
  return parsed.slice(0, 6).map(r => ({ value: r.value.slice(0, 40), label: r.label.slice(0, 120) }));
}

function normalizeServicesList(services) {
  return parseList(services).map(s => s.slice(0, 120)).slice(0, 20);
}

/* ───────────────────────── Dashboard stats ───────────────────────── */

export const getStats = asyncHandler(async (_req, res) => {
  const [statusCounts, total, recent, projectCount, serviceCount, testimonialCount] = await Promise.all([
    Enquiry.aggregate([{ $group: { _id: '$status', count: { $sum: 1 } } }]),
    Enquiry.countDocuments(),
    Enquiry.find().sort({ createdAt: -1 }).limit(6).lean(),
    Project.countDocuments(),
    Service.countDocuments(),
    Testimonial.countDocuments(),
  ]);
  const byStatus = { new: 0, pending: 0, contacted: 0, completed: 0 };
  statusCounts.forEach(row => { if (row._id in byStatus) byStatus[row._id] = row.count; });
  res.json({
    success: true,
    stats: {
      totalEnquiries: total,
      newEnquiries: byStatus.new,
      pendingEnquiries: byStatus.pending,
      contactedEnquiries: byStatus.contacted,
      completedEnquiries: byStatus.completed,
      totalProjects: projectCount,
      totalServices: serviceCount,
      totalTestimonials: testimonialCount,
    },
    recentEnquiries: recent,
  });
});

/* ───────────────────────── Enquiries ───────────────────────── */

export const listEnquiries = asyncHandler(async (req, res) => {
  const page = Math.max(1, parseInt(req.query.page, 10) || 1);
  const limit = Math.min(100, Math.max(1, parseInt(req.query.limit, 10) || 12));
  const status = String(req.query.status || '').trim().toLowerCase();
  const search = String(req.query.search || '').trim().slice(0, 120);

  const filter = {};
  if (status && ENQUIRY_STATUSES.includes(status)) filter.status = status;
  if (search) {
    const rx = new RegExp(escapeRegex(search), 'i');
    filter.$or = [
      { name: rx }, { email: rx }, { phone: rx }, { company: rx },
      { service: rx }, { budget: rx }, { message: rx },
    ];
  }

  const [items, total] = await Promise.all([
    Enquiry.find(filter).sort({ createdAt: -1 }).skip((page - 1) * limit).limit(limit).lean(),
    Enquiry.countDocuments(filter),
  ]);
  res.json({
    success: true,
    enquiries: items,
    pagination: { page, limit, total, pages: Math.max(1, Math.ceil(total / limit)) },
  });
});

export const getEnquiry = asyncHandler(async (req, res) => {
  if (!isId(req.params.id)) throw new ApiError(404, 'Enquiry not found', 'NOT_FOUND');
  const enquiry = await Enquiry.findById(req.params.id).lean();
  if (!enquiry) throw new ApiError(404, 'Enquiry not found', 'NOT_FOUND');
  res.json({ success: true, enquiry });
});

export const updateEnquiry = asyncHandler(async (req, res) => {
  if (!isId(req.params.id)) throw new ApiError(404, 'Enquiry not found', 'NOT_FOUND');
  const updates = {};
  if (req.body.status !== undefined) {
    if (!ENQUIRY_STATUSES.includes(req.body.status)) {
      throw new ApiError(422, 'Invalid enquiry status', 'VALIDATION_ERROR', [{ field: 'status', message: 'Invalid status' }]);
    }
    updates.status = req.body.status;
  }
  if (req.body.adminNotes !== undefined) updates.adminNotes = String(req.body.adminNotes).trim().slice(0, 3000);
  if (!Object.keys(updates).length) throw new ApiError(422, 'No valid changes were provided', 'VALIDATION_ERROR');

  const enquiry = await Enquiry.findByIdAndUpdate(req.params.id, updates, { returnDocument: 'after', runValidators: true }).lean();
  if (!enquiry) throw new ApiError(404, 'Enquiry not found', 'NOT_FOUND');
  res.json({ success: true, message: 'Enquiry updated', enquiry });
});

export const deleteEnquiry = asyncHandler(async (req, res) => {
  if (!isId(req.params.id)) throw new ApiError(404, 'Enquiry not found', 'NOT_FOUND');
  const deleted = await Enquiry.findByIdAndDelete(req.params.id).lean();
  if (!deleted) throw new ApiError(404, 'Enquiry not found', 'NOT_FOUND');
  res.json({ success: true, message: 'Enquiry deleted' });
});

/* ───────────────────────── Projects ───────────────────────── */

function projectPayload(body, existing = null) {
  const data = {};
  if (body.title !== undefined || !existing) data.title = String(body.title || '').trim();
  if (body.shortTitle !== undefined) data.shortTitle = String(body.shortTitle || '').trim().slice(0, 60);
  if (body.slug !== undefined || !existing) {
    const slug = slugify(body.slug || data.title || existing?.title || '');
    if (!slug) throw new ApiError(422, 'Slug is required', 'VALIDATION_ERROR', [{ field: 'slug', message: 'Slug is required' }]);
    data.slug = slug;
  }
  if (body.num !== undefined) data.num = String(body.num || '').trim().slice(0, 8);
  if (body.tag !== undefined) data.tag = String(body.tag || '').trim().slice(0, 120);
  if (body.summary !== undefined) data.summary = String(body.summary || '').trim().slice(0, 400);
  if (body.description !== undefined) data.description = String(body.description || '').trim().slice(0, 6000);
  if (body.image !== undefined) data.image = normalizeImage(body.image, existing?.image || {});
  if (body.services !== undefined) data.services = normalizeServicesList(body.services);
  if (body.results !== undefined) data.results = normalizeResults(body.results);
  if (body.websiteUrl !== undefined) data.websiteUrl = String(body.websiteUrl || '').trim().slice(0, 600);
  if (body.featured !== undefined) data.featured = toBoolean(body.featured);
  if (body.published !== undefined) data.published = toBoolean(body.published, true);
  if (body.order !== undefined && body.order !== '') data.order = Number(body.order) || 0;
  return data;
}

export const adminListProjects = asyncHandler(async (_req, res) => {
  const projects = await Project.find().sort({ order: 1, createdAt: 1 }).lean();
  res.json({ success: true, projects });
});

export const createProject = asyncHandler(async (req, res) => {
  const data = projectPayload(req.body);
  const exists = await Project.exists({ slug: data.slug });
  if (exists) throw new ApiError(409, 'A project with that slug already exists.', 'DUPLICATE', [{ field: 'slug', message: 'Slug already in use' }]);
  if (!data.num) {
    const count = await Project.countDocuments();
    data.num = String(count + 1).padStart(3, '0');
  }
  if (data.order === undefined) {
    const last = await Project.findOne().sort({ order: -1 }).select('order').lean();
    data.order = (last?.order ?? 0) + 1;
  }
  const project = await Project.create(data);
  res.status(201).json({ success: true, message: 'Project created', project });
});

export const updateProject = asyncHandler(async (req, res) => {
  if (!isId(req.params.id)) throw new ApiError(404, 'Project not found', 'NOT_FOUND');
  const existing = await Project.findById(req.params.id);
  if (!existing) throw new ApiError(404, 'Project not found', 'NOT_FOUND');
  const data = projectPayload(req.body, existing);
  if (data.slug && data.slug !== existing.slug) {
    const clash = await Project.exists({ slug: data.slug, _id: { $ne: existing._id } });
    if (clash) throw new ApiError(409, 'A project with that slug already exists.', 'DUPLICATE', [{ field: 'slug', message: 'Slug already in use' }]);
  }
  const previousPublicId = existing.image?.publicId || '';
  Object.assign(existing, data);
  await existing.save();
  if (previousPublicId && previousPublicId !== (existing.image?.publicId || '')) await destroyAsset(previousPublicId);
  res.json({ success: true, message: 'Project updated', project: existing });
});

export const deleteProject = asyncHandler(async (req, res) => {
  if (!isId(req.params.id)) throw new ApiError(404, 'Project not found', 'NOT_FOUND');
  const project = await Project.findByIdAndDelete(req.params.id);
  if (!project) throw new ApiError(404, 'Project not found', 'NOT_FOUND');
  if (project.image?.publicId) await destroyAsset(project.image.publicId);
  res.json({ success: true, message: 'Project deleted' });
});

/* ───────────────────────── Services ───────────────────────── */

function servicePayload(body, existing = null) {
  const data = {};
  if (body.title !== undefined || !existing) data.title = String(body.title || '').trim();
  if (body.line1 !== undefined || !existing) data.line1 = String(body.line1 ?? '').trim().slice(0, 80);
  if (body.line2 !== undefined || !existing) data.line2 = String(body.line2 ?? '').trim().slice(0, 80);
  if (body.description !== undefined) data.description = String(body.description || '').trim().slice(0, 600);
  if (body.image !== undefined) data.image = normalizeImage(body.image, existing?.image || {});
  if (body.order !== undefined && body.order !== '') data.order = Number(body.order) || 0;
  if (body.active !== undefined) data.active = toBoolean(body.active, true);
  return data;
}

export const adminListServices = asyncHandler(async (_req, res) => {
  const services = await Service.find().sort({ order: 1, createdAt: 1 }).lean();
  res.json({ success: true, services });
});

export const createService = asyncHandler(async (req, res) => {
  const data = servicePayload(req.body);
  if (!data.line1) data.line1 = data.title;
  if (data.order === undefined) {
    const last = await Service.findOne().sort({ order: -1 }).select('order').lean();
    data.order = (last?.order ?? 0) + 1;
  }
  const service = await Service.create(data);
  res.status(201).json({ success: true, message: 'Service created', service });
});

export const updateService = asyncHandler(async (req, res) => {
  if (!isId(req.params.id)) throw new ApiError(404, 'Service not found', 'NOT_FOUND');
  const service = await Service.findById(req.params.id);
  if (!service) throw new ApiError(404, 'Service not found', 'NOT_FOUND');
  const previousPublicId = service.image?.publicId || '';
  Object.assign(service, servicePayload(req.body, service));
  await service.save();
  if (previousPublicId && previousPublicId !== (service.image?.publicId || '')) await destroyAsset(previousPublicId);
  res.json({ success: true, message: 'Service updated', service });
});

export const deleteService = asyncHandler(async (req, res) => {
  if (!isId(req.params.id)) throw new ApiError(404, 'Service not found', 'NOT_FOUND');
  const service = await Service.findByIdAndDelete(req.params.id);
  if (!service) throw new ApiError(404, 'Service not found', 'NOT_FOUND');
  if (service.image?.publicId) await destroyAsset(service.image.publicId);
  res.json({ success: true, message: 'Service deleted' });
});

/* ───────────────────────── Testimonials ───────────────────────── */

function testimonialPayload(body, existing = null) {
  const data = {};
  if (body.name !== undefined || !existing) data.name = String(body.name || '').trim();
  if (body.role !== undefined) data.role = String(body.role || '').trim().slice(0, 100);
  if (body.company !== undefined) data.company = String(body.company || '').trim().slice(0, 120);
  if (body.location !== undefined) data.location = String(body.location || '').trim().slice(0, 100);
  if (body.tag !== undefined) data.tag = String(body.tag || '').trim().slice(0, 120);
  if (body.quote !== undefined || !existing) data.quote = String(body.quote || '').trim().slice(0, 2000);
  if (body.rating !== undefined) data.rating = Math.min(5, Math.max(1, Number(body.rating) || 5));
  if (body.image !== undefined) data.image = normalizeImage(body.image, existing?.image || {});
  if (body.order !== undefined && body.order !== '') data.order = Number(body.order) || 0;
  if (body.active !== undefined) data.active = toBoolean(body.active, true);
  return data;
}

export const adminListTestimonials = asyncHandler(async (_req, res) => {
  const testimonials = await Testimonial.find().sort({ order: 1, createdAt: 1 }).lean();
  res.json({ success: true, testimonials });
});

export const createTestimonial = asyncHandler(async (req, res) => {
  const data = testimonialPayload(req.body);
  if (data.order === undefined) {
    const last = await Testimonial.findOne().sort({ order: -1 }).select('order').lean();
    data.order = (last?.order ?? 0) + 1;
  }
  const testimonial = await Testimonial.create(data);
  res.status(201).json({ success: true, message: 'Testimonial created', testimonial });
});

export const updateTestimonial = asyncHandler(async (req, res) => {
  if (!isId(req.params.id)) throw new ApiError(404, 'Testimonial not found', 'NOT_FOUND');
  const testimonial = await Testimonial.findById(req.params.id);
  if (!testimonial) throw new ApiError(404, 'Testimonial not found', 'NOT_FOUND');
  const previousPublicId = testimonial.image?.publicId || '';
  Object.assign(testimonial, testimonialPayload(req.body, testimonial));
  await testimonial.save();
  if (previousPublicId && previousPublicId !== (testimonial.image?.publicId || '')) await destroyAsset(previousPublicId);
  res.json({ success: true, message: 'Testimonial updated', testimonial });
});

export const deleteTestimonial = asyncHandler(async (req, res) => {
  if (!isId(req.params.id)) throw new ApiError(404, 'Testimonial not found', 'NOT_FOUND');
  const testimonial = await Testimonial.findByIdAndDelete(req.params.id);
  if (!testimonial) throw new ApiError(404, 'Testimonial not found', 'NOT_FOUND');
  if (testimonial.image?.publicId) await destroyAsset(testimonial.image.publicId);
  res.json({ success: true, message: 'Testimonial deleted' });
});

/* ───────────────────────── Uploads ───────────────────────── */

export const uploadImage = asyncHandler(async (req, res) => {
  if (!req.file) throw new ApiError(400, 'Choose an image file to upload.', 'NO_FILE');
  const result = await uploadBuffer(req.file.buffer);
  res.status(201).json({ success: true, message: 'Image uploaded', image: result });
});

export const deleteUploadedImage = asyncHandler(async (req, res) => {
  const publicId = String(req.body?.publicId || '').trim();
  if (!publicId) throw new ApiError(422, 'publicId is required', 'VALIDATION_ERROR');
  const result = await destroyAsset(publicId);
  res.json({ success: true, message: 'Image removed from Cloudinary', result });
});
