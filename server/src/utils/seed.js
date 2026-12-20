import { assertRuntimeConfig, env } from '../config/env.js';
import { connectDB, disconnectDB } from '../config/db.js';
import { ensureAdminFromEnv, seedContent } from '../utils/bootstrap.js';

async function run() {
  assertRuntimeConfig();
  await connectDB();
  console.log('[seed] connected to MongoDB');
  const admin = await ensureAdminFromEnv();
  const inserted = await seedContent();
  console.log(`[seed] admin: ${admin ? admin.email : 'skipped (set ADMIN_EMAIL / ADMIN_PASSWORD)'}`);
  console.log(`[seed] inserted ${inserted.projects} projects, ${inserted.services} services, ${inserted.testimonials} testimonials`);
  console.log(`[seed] collections that already had data were left untouched. Env: ${env.nodeEnv}`);
  await disconnectDB();
}

run().catch(async err => {
  console.error('[seed] failed:', err.message);
  try { await disconnectDB(); } catch {}
  process.exit(1);
});
