import { env } from '../config/env.js';
import { Admin } from '../models/Admin.js';
import { Project } from '../models/Project.js';
import { Service } from '../models/Service.js';
import { Testimonial } from '../models/Testimonial.js';
import { seedProjects, seedServices, seedTestimonials } from './seedData.js';

export async function ensureAdminFromEnv() {
  if (!env.adminEmail || !env.adminPassword) {
    console.warn('[auth] ADMIN_EMAIL / ADMIN_PASSWORD not set — skipping admin bootstrap.');
    return null;
  }
  if (env.adminPassword.length < 8) {
    console.warn('[auth] ADMIN_PASSWORD must be at least 8 characters — skipping admin bootstrap.');
    return null;
  }
  const existing = await Admin.findOne({ email: env.adminEmail });
  if (existing) return existing;
  const admin = await Admin.create({
    name: env.adminName,
    email: env.adminEmail,
    password: env.adminPassword,
    role: 'admin',
  });
  console.log(`[auth] Created admin account for ${admin.email}`);
  return admin;
}

export async function seedContent({ force = false } = {}) {
  const results = { projects: 0, services: 0, testimonials: 0 };
  if (force || (await Service.countDocuments()) === 0) {
    if (force) await Service.deleteMany({});
    await Service.insertMany(seedServices);
    results.services = seedServices.length;
  }
  if (force || (await Project.countDocuments()) === 0) {
    if (force) await Project.deleteMany({});
    await Project.insertMany(seedProjects);
    results.projects = seedProjects.length;
  }
  if (force || (await Testimonial.countDocuments()) === 0) {
    if (force) await Testimonial.deleteMany({});
    await Testimonial.insertMany(seedTestimonials);
    results.testimonials = seedTestimonials.length;
  }
  return results;
}
