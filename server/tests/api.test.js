import { before, after, test } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { MongoMemoryServer } from 'mongodb-memory-server';
import request from 'supertest';

// Configure environment BEFORE importing app modules (env.js reads process.env on import).
process.env.NODE_ENV = 'test';
process.env.MONGO_URI = 'mongodb://127.0.0.1:27017/placeholder';
process.env.JWT_SECRET = 'test-secret-that-is-definitely-long-enough-1234567890';
process.env.ADMIN_NAME = 'Test Admin';
process.env.ADMIN_EMAIL = 'admin@test.fold';
process.env.ADMIN_PASSWORD = 'Str0ngTestPassword!';
process.env.CLIENT_ORIGIN = 'https://fold.example.com';
process.env.RESEND_API_KEY = '';
process.env.CLOUDINARY_CLOUD_NAME = '';
process.env.CLOUDINARY_API_KEY = '';
process.env.CLOUDINARY_API_SECRET = '';
process.env.AUTO_SEED = 'false';

const { createApp } = await import('../src/app.js');
const { connectDB, disconnectDB } = await import('../src/config/db.js');
const { ensureAdminFromEnv, seedContent } = await import('../src/utils/bootstrap.js');
const { Admin } = await import('../src/models/Admin.js');
const { Enquiry } = await import('../src/models/Enquiry.js');
const { Project } = await import('../src/models/Project.js');
const { Service } = await import('../src/models/Service.js');
const { Testimonial } = await import('../src/models/Testimonial.js');

const __dirname = path.dirname(fileURLToPath(import.meta.url));

let mongod;
let app;
let adminAgent;
let adminCookie;

const validEnquiry = {
  name: 'Jane Cooper',
  email: 'jane@example.com',
  phone: '+91 98765 43210',
  company: 'Acme Studio',
  service: 'Custom website development',
  budget: '$5k – $10k',
  message: 'We need a new marketing website with a CMS for our growing studio.',
  source: 'website',
};

before(async () => {
  mongod = await MongoMemoryServer.create();
  await connectDB(mongod.getUri('fold_test'));
  await ensureAdminFromEnv();
  await seedContent();
  app = createApp();
  adminAgent = request.agent(app);
});

after(async () => {
  await disconnectDB();
  if (mongod) await mongod.stop();
});

/* ─────────────────────────── Public API ─────────────────────────── */

test('health endpoint reports connected database', async () => {
  const res = await request(app).get('/api/health');
  assert.equal(res.status, 200);
  assert.equal(res.body.success, true);
  assert.equal(res.body.db, 'connected');
});

test('public content endpoints serve seeded data', async () => {
  const [projects, services, testimonials] = await Promise.all([
    request(app).get('/api/projects'),
    request(app).get('/api/services'),
    request(app).get('/api/testimonials'),
  ]);
  assert.equal(projects.status, 200);
  assert.equal(projects.body.projects.length, 8);
  assert.equal(projects.body.projects[0].slug, 'aurelia');
  assert.ok(projects.body.projects[0].image.url);
  assert.equal(services.status, 200);
  assert.equal(services.body.services.length, 10);
  assert.equal(testimonials.status, 200);
  assert.equal(testimonials.body.testimonials.length, 3);
});

test('single project endpoint returns project and 404 for unknown slug', async () => {
  const ok = await request(app).get('/api/projects/atlas');
  assert.equal(ok.status, 200);
  assert.equal(ok.body.project.title, 'Atlas Architecture');
  const missing = await request(app).get('/api/projects/does-not-exist');
  assert.equal(missing.status, 404);
});

test('valid enquiry is validated, saved and sanitised', async () => {
  const before = await Enquiry.countDocuments();
  const res = await request(app).post('/api/enquiries').send(validEnquiry);
  assert.equal(res.status, 201, JSON.stringify(res.body));
  assert.equal(res.body.success, true);
  assert.ok(res.body.id);
  assert.ok(!/Thank you,/i.test(res.body.message));

  const saved = await Enquiry.findById(res.body.id).lean();
  assert.equal(saved.name, 'Jane Cooper');
  assert.equal(saved.email, 'jane@example.com');
  assert.equal(saved.phone, '+91 98765 43210');
  assert.equal(saved.company, 'Acme Studio');
  assert.equal(saved.service, 'Custom website development');
  assert.equal(saved.budget, '$5k – $10k');
  assert.equal(saved.status, 'new');
  assert.equal(saved.emailStatus.owner, 'skipped');
  assert.ok(saved.createdAt instanceof Date);
  assert.equal(await Enquiry.countDocuments(), before + 1);
});

test('invalid enquiries are rejected with field errors and not saved', async () => {
  const before = await Enquiry.countDocuments();
  const res = await request(app).post('/api/enquiries').send({
    ...validEnquiry,
    email: 'not-an-email',
    phone: 'abc',
    message: 'too short',
  });
  assert.equal(res.status, 422);
  assert.equal(res.body.success, false);
  assert.equal(res.body.code, 'VALIDATION_ERROR');
  assert.ok(Array.isArray(res.body.errors) && res.body.errors.length >= 2);
  assert.equal(await Enquiry.countDocuments(), before);

  const missingPhone = await request(app).post('/api/enquiries').send({ ...validEnquiry, phone: '' });
  assert.equal(missingPhone.status, 422);
});

test('honeypot submissions get a success response but are not stored', async () => {
  const before = await Enquiry.countDocuments();
  const res = await request(app).post('/api/enquiries').send({ ...validEnquiry, website: 'http://spam.example' });
  assert.equal(res.status, 201);
  assert.equal(res.body.success, true);
  assert.equal(await Enquiry.countDocuments(), before);
});

test('CORS allows configured origins and live Vercel origins only', async () => {
  const allowed = await request(app).get('/api/services').set('Origin', 'https://fold.example.com');
  assert.equal(allowed.headers['access-control-allow-origin'], 'https://fold.example.com');
  const live = await request(app).get('/api/services').set('Origin', 'https://agency-website-final-rho.vercel.app');
  assert.equal(live.headers['access-control-allow-origin'], 'https://agency-website-final-rho.vercel.app');
  const legacy = await request(app).get('/api/services').set('Origin', 'https://agency-website-omega-lovat.vercel.app');
  assert.equal(legacy.headers['access-control-allow-origin'], 'https://agency-website-omega-lovat.vercel.app');
  const denied = await request(app).get('/api/services').set('Origin', 'https://evil.example.com');
  assert.equal(denied.headers['access-control-allow-origin'], undefined);
});

/* ─────────────────────────── Auth ─────────────────────────── */

test('admin endpoints require authentication', async () => {
  for (const [method, url] of [
    ['get', '/api/admin/stats'],
    ['get', '/api/admin/enquiries'],
    ['post', '/api/admin/projects'],
    ['get', '/api/admin/services'],
    ['delete', '/api/admin/testimonials/507f1f77bcf86cd799439011'],
  ]) {
    const res = await request(app)[method](url).send({});
    assert.equal(res.status, 401, `${method} ${url} should be protected`);
  }
});

test('login rejects invalid credentials', async () => {
  const res = await request(app).post('/api/auth/login').send({ email: 'admin@test.fold', password: 'wrong-password' });
  assert.equal(res.status, 401);
  const unknown = await request(app).post('/api/auth/login').send({ email: 'nobody@test.fold', password: 'whatever123' });
  assert.equal(unknown.status, 401);
});

test('admin password is hashed in DB, never returned, and login issues cookie + JWT', async () => {
  const raw = await Admin.findOne({ email: 'admin@test.fold' }).select('+password').lean();
  assert.notEqual(raw.password, 'Str0ngTestPassword!');
  assert.match(raw.password, /^\$2[aby]\$/);

  const res = await adminAgent.post('/api/auth/login').send({ email: 'ADMIN@test.fold', password: 'Str0ngTestPassword!' });
  assert.equal(res.status, 200, JSON.stringify(res.body));
  assert.ok(res.body.token);
  assert.equal(res.body.admin.email, 'admin@test.fold');
  assert.equal(res.body.admin.password, undefined);
  const setCookie = res.headers['set-cookie'].join(';');
  assert.match(setCookie, /fold_admin_token=/);
  assert.match(setCookie, /HttpOnly/i);
  adminCookie = res.headers['set-cookie'][0].split(';')[0];

  const me = await adminAgent.get('/api/auth/me');
  assert.equal(me.status, 200);
  assert.equal(me.body.admin.email, 'admin@test.fold');
  assert.equal(me.body.admin.password, undefined);

  const bearer = await request(app).get('/api/auth/me').set('Authorization', `Bearer ${res.body.token}`);
  assert.equal(bearer.status, 200);

  const tampered = await request(app).get('/api/admin/stats').set('Authorization', 'Bearer not.a.real.token');
  assert.equal(tampered.status, 401);
});

/* ─────────────────────────── Dashboard & enquiries ─────────────────────────── */

test('dashboard stats reflect saved enquiries and recent list', async () => {
  const res = await adminAgent.get('/api/admin/stats');
  assert.equal(res.status, 200);
  assert.equal(res.body.stats.totalEnquiries, 1);
  assert.equal(res.body.stats.newEnquiries, 1);
  assert.equal(res.body.stats.totalProjects, 8);
  assert.equal(res.body.stats.totalServices, 10);
  assert.equal(res.body.stats.totalTestimonials, 3);
  assert.equal(res.body.recentEnquiries.length, 1);
  assert.equal(res.body.recentEnquiries[0].name, 'Jane Cooper');
});

test('enquiry list supports search, status filter, details, notes and delete', async () => {
  // Add a second enquiry directly for filtering checks.
  await Enquiry.create({ ...validEnquiry, name: 'Marcus Reed', email: 'marcus@example.org', service: 'Shopify store development', status: 'pending' });

  const all = await adminAgent.get('/api/admin/enquiries');
  assert.equal(all.status, 200);
  assert.equal(all.body.pagination.total, 2);

  const search = await adminAgent.get('/api/admin/enquiries?search=marcus');
  assert.equal(search.body.enquiries.length, 1);
  assert.equal(search.body.enquiries[0].name, 'Marcus Reed');

  const filtered = await adminAgent.get('/api/admin/enquiries?status=pending');
  assert.equal(filtered.body.enquiries.length, 1);

  const id = all.body.enquiries.find(e => e.name === 'Jane Cooper')._id;
  const detail = await adminAgent.get(`/api/admin/enquiries/${id}`);
  assert.equal(detail.status, 200);
  assert.equal(detail.body.enquiry.message, validEnquiry.message);

  const updated = await adminAgent.patch(`/api/admin/enquiries/${id}`).send({ status: 'contacted', adminNotes: 'Called on Monday' });
  assert.equal(updated.status, 200);
  assert.equal(updated.body.enquiry.status, 'contacted');
  assert.equal(updated.body.enquiry.adminNotes, 'Called on Monday');

  const badStatus = await adminAgent.patch(`/api/admin/enquiries/${id}`).send({ status: 'bogus' });
  assert.equal(badStatus.status, 422);

  const badId = await adminAgent.get('/api/admin/enquiries/not-an-id');
  assert.equal(badId.status, 422);

  const stats = await adminAgent.get('/api/admin/stats');
  assert.equal(stats.body.stats.contactedEnquiries, 1);
  assert.equal(stats.body.stats.pendingEnquiries, 1);

  const removed = await adminAgent.delete(`/api/admin/enquiries/${id}`);
  assert.equal(removed.status, 200);
  assert.equal(await Enquiry.countDocuments(), 1);
});

test('editor role is forbidden from destructive admin actions', async () => {
  const editor = await Admin.create({ name: 'Editor', email: 'editor@test.fold', password: 'EditorPass123!', role: 'editor' });
  const agent = request.agent(app);
  const login = await agent.post('/api/auth/login').send({ email: editor.email, password: 'EditorPass123!' });
  assert.equal(login.status, 200);
  assert.equal(login.body.admin.role, 'editor');

  const stats = await agent.get('/api/admin/stats');
  assert.equal(stats.status, 200);

  const id = (await Enquiry.findOne().lean())._id;
  const del = await agent.delete(`/api/admin/enquiries/${id}`);
  assert.equal(del.status, 403);
  const delProject = await agent.delete(`/api/admin/projects/${(await Project.findOne().lean())._id}`);
  assert.equal(delProject.status, 403);
  assert.ok(await Enquiry.findById(id));
});

/* ─────────────────────────── Content CRUD ─────────────────────────── */

test('projects CRUD keeps public listing and public images consistent', async () => {
  const create = await adminAgent.post('/api/admin/projects').send({
    title: 'Test Studio Project',
    shortTitle: 'Test Studio',
    slug: 'test-studio-project',
    num: '009',
    tag: 'TEST · CATEGORY',
    summary: 'A short summary',
    description: 'Full case study description.',
    services: 'Web design\nWeb development',
    results: '+120% | Organic traffic\n2.1s | Load time',
    image: { url: 'https://res.cloudinary.com/demo/image/upload/sample.jpg', publicId: 'demo/sample', alt: 'Test image' },
    websiteUrl: 'https://example.com',
    featured: true,
    published: true,
  });
  assert.equal(create.status, 201, JSON.stringify(create.body));
  const id = create.body.project._id;
  assert.deepEqual(create.body.project.services, ['Web design', 'Web development']);
  assert.equal(create.body.project.results[0].value, '+120%');

  const publicBefore = await request(app).get('/api/projects');
  assert.equal(publicBefore.body.projects.length, 9);
  assert.ok(publicBefore.body.projects.some(p => p.slug === 'test-studio-project' && p.shortTitle === 'Test Studio'));

  const dup = await adminAgent.post('/api/admin/projects').send({ title: 'Dup', slug: 'test-studio-project' });
  assert.equal(dup.status, 409);

  const update = await adminAgent.put(`/api/admin/projects/${id}`).send({
    title: 'Updated Project Title',
    tag: 'UPDATED',
    published: false,
    image: { url: 'cost:invalid', alt: 'x' },
  });
  assert.equal(update.status, 422); // invalid image URL rejected
  assert.equal((await Project.findById(id)).title, 'Test Studio Project');

  const goodUpdate = await adminAgent.put(`/api/admin/projects/${id}`).send({
    title: 'Updated Project Title',
    tag: 'UPDATED',
    published: false,
  });
  assert.equal(goodUpdate.status, 200);
  assert.equal(goodUpdate.body.project.title, 'Updated Project Title');

  const publicAfter = await request(app).get('/api/projects');
  assert.equal(publicAfter.body.projects.length, 8);

  const invalidUrl = await adminAgent.put(`/api/admin/projects/${id}`).send({ websiteUrl: 'javascript:alert(1)' });
  assert.equal(invalidUrl.status, 422);

  const remove = await adminAgent.delete(`/api/admin/projects/${id}`);
  assert.equal(remove.status, 200);
  assert.equal(await Project.findById(id), null);
});

test('services CRUD', async () => {
  const create = await adminAgent.post('/api/admin/services').send({
    title: 'SEO & Content',
    line1: 'SEO &',
    line2: 'content',
    description: 'Search-first content systems.',
    image: { url: 'assets/images/service-code.webp', alt: 'SEO visual' },
    order: 11,
  });
  assert.equal(create.status, 201, JSON.stringify(create.body));
  const id = create.body.service._id;
  assert.equal(create.body.service.line1, 'SEO &');

  const publicList = await request(app).get('/api/services');
  assert.equal(publicList.body.services.length, 11);

  const update = await adminAgent.put(`/api/admin/services/${id}`).send({ title: 'SEO & Growth', active: false });
  assert.equal(update.status, 200);
  assert.equal(update.body.service.title, 'SEO & Growth');
  assert.equal(update.body.service.active, false);

  const publicAfter = await request(app).get('/api/services');
  assert.equal(publicAfter.body.services.length, 10);

  const remove = await adminAgent.delete(`/api/admin/services/${id}`);
  assert.equal(remove.status, 200);
  assert.equal(await Service.findById(id), null);
});

test('testimonials CRUD', async () => {
  const create = await adminAgent.post('/api/admin/testimonials').send({
    name: 'Alex Rivera',
    role: 'CEO',
    company: 'Example Co',
    location: 'Madrid',
    tag: 'TECH · WEBSITE',
    quote: 'The team delivered an exceptional website ahead of schedule.',
    rating: 5,
    image: { url: 'assets/images/testimonial-1.webp', alt: 'Alex Rivera' },
  });
  assert.equal(create.status, 201, JSON.stringify(create.body));
  const id = create.body.testimonial._id;

  const tooShort = await adminAgent.post('/api/admin/testimonials').send({ name: 'X', quote: 'short' });
  assert.equal(tooShort.status, 422);

  const publicList = await request(app).get('/api/testimonials');
  assert.equal(publicList.body.testimonials.length, 4);

  const update = await adminAgent.put(`/api/admin/testimonials/${id}`).send({ quote: 'Updated quote that is easily long enough.', active: false });
  assert.equal(update.status, 200);
  assert.equal(update.body.testimonial.active, false);

  const publicAfter = await request(app).get('/api/testimonials');
  assert.equal(publicAfter.body.testimonials.length, 3);

  const remove = await adminAgent.delete(`/api/admin/testimonials/${id}`);
  assert.equal(remove.status, 200);
  assert.equal(await Testimonial.findById(id), null);
});

/* ─────────────────────────── Uploads, password, logout ─────────────────────────── */

test('upload endpoint validates files and reports unconfigured Cloudinary cleanly', async () => {
  const noFile = await adminAgent.post('/api/admin/uploads');
  assert.equal(noFile.status, 400);

  const badType = await adminAgent.post('/api/admin/uploads')
    .attach('image', Buffer.from('not an image'), { filename: 'note.txt', contentType: 'text/plain' });
  assert.equal(badType.status, 400);
  assert.equal(badType.body.code, 'INVALID_FILE_TYPE');

  const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAusB9Y9ZQmcAAAAASUVORK5CYII=', 'base64');
  const noCloudinary = await adminAgent.post('/api/admin/uploads')
    .attach('image', png, { filename: 'pixel.png', contentType: 'image/png' });
  assert.equal(noCloudinary.status, 503);
  assert.equal(noCloudinary.body.code, 'CLOUDINARY_NOT_CONFIGURED');
});

test('password change requires current password and updates hash', async () => {
  const wrong = await adminAgent.patch('/api/auth/password').send({ currentPassword: 'nope', newPassword: 'NewPassword123!' });
  assert.equal(wrong.status, 401);

  const ok = await adminAgent.patch('/api/auth/password').send({ currentPassword: 'Str0ngTestPassword!', newPassword: 'NewPassword123!' });
  assert.equal(ok.status, 200);

  const oldLogin = await request(app).post('/api/auth/login').send({ email: 'admin@test.fold', password: 'Str0ngTestPassword!' });
  assert.equal(oldLogin.status, 401);
  const newLogin = await request(app).post('/api/auth/login').send({ email: 'admin@test.fold', password: 'NewPassword123!' });
  assert.equal(newLogin.status, 200);
});

test('frontend, admin and static assets are served while server files stay private', async () => {
  const home = await request(app).get('/');
  assert.equal(home.status, 200);
  assert.match(home.headers['content-type'], /text\/html/);
  assert.match(home.text, /FOLD/);

  const adminPage = await request(app).get('/admin');
  assert.equal(adminPage.status, 200);
  assert.match(adminPage.text, /Admin Dashboard/);

  const adminJs = await request(app).get('/admin/admin.js');
  assert.equal(adminJs.status, 200);

  const js = await request(app).get('/js/api.js');
  assert.equal(js.status, 200);

  const css = await request(app).get('/css/style.css');
  assert.equal(css.status, 200);

  for (const secretPath of ['/server/.env', '/server/src/app.js', '/server/package.json', '/.env', '/server/node_modules/express/package.json']) {
    const res = await request(app).get(secretPath);
    assert.equal(res.status, 404, `${secretPath} must not be publicly served`);
  }

  const api404 = await request(app).get('/api/does-not-exist');
  assert.equal(api404.status, 404);
  assert.equal(api404.body.code, 'NOT_FOUND');
});

test('logout clears the admin session cookie', async () => {
  const res = await adminAgent.post('/api/auth/logout');
  assert.equal(res.status, 200);
  const cookies = res.headers['set-cookie'] || [];
  assert.ok(cookies.some(c => /fold_admin_token=;/.test(c) || /fold_admin_token=;\s*Path=\//.test(c)), cookies.join('|'));
});

/* ─────────────────────────── Rate limiting (must stay last: consumes enquiry budget) ─────────────────────────── */

test('public enquiry endpoint is rate limited', async () => {
  let limited = false;
  for (let i = 0; i < 8; i += 1) {
    const res = await request(app).post('/api/enquiries').send({ ...validEnquiry, email: `rate${i}@example.com` });
    if (res.status === 429) {
      limited = true;
      assert.equal(res.body.code, 'RATE_LIMITED');
      break;
    }
  }
  assert.equal(limited, true, 'expected an enquiry request to be rate limited');
});
