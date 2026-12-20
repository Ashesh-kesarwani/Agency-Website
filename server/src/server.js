import { createApp } from './app.js';
import { assertRuntimeConfig, env, cloudinaryConfigured, emailConfigured } from './config/env.js';
import { connectDB, disconnectDB } from './config/db.js';
import { ensureAdminFromEnv, seedContent } from './utils/bootstrap.js';

async function start() {
  assertRuntimeConfig();
  await connectDB();
  console.log(`[mongo] connected (${env.nodeEnv})`);

  await ensureAdminFromEnv();
  if (env.autoSeed) {
    const seeded = await seedContent();
    if (seeded.projects || seeded.services || seeded.testimonials) {
      console.log(`[seed] inserted ${seeded.projects} projects, ${seeded.services} services, ${seeded.testimonials} testimonials`);
    }
  }

  const app = createApp();
  const server = app.listen(env.port, () => {
    console.log(`[server] FOLD API + site running at http://localhost:${env.port}`);
    console.log(`[server] Admin dashboard: http://localhost:${env.port}/admin`);
    console.log(`[integrations] cloudinary=${cloudinaryConfigured ? 'on' : 'off'} email=${emailConfigured ? 'on' : 'off'}`);
  });

  const shutdown = signal => {
    console.log(`\n[server] ${signal} received, shutting down…`);
    server.close(async () => {
      try { await disconnectDB(); } catch (err) { console.error(err.message); }
      process.exit(0);
    });
    setTimeout(() => process.exit(1), 10000).unref();
  };
  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT', () => shutdown('SIGINT'));
}

start().catch(err => {
  console.error('[server] failed to start:', err.message);
  process.exit(1);
});
