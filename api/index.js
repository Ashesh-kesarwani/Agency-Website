/* ==========================================================================
   FOLD® Studio — Vercel serverless entry point
   Routes /api/* through the existing Express app without serving static files
   (the website and admin dashboard are served statically by Vercel).
   ========================================================================== */
import { createApp } from '../server/src/app.js';
import { assertRuntimeConfig, env } from '../server/src/config/env.js';
import { connectDB, dbState } from '../server/src/config/db.js';
import { ensureAdminFromEnv, seedContent } from '../server/src/utils/bootstrap.js';

let app = null;
let initialized = false;
let initPromise = null;

async function init() {
  assertRuntimeConfig();
  if (initialized && app && dbState() === 'connected') return app;

  if (!initPromise) {
    initPromise = (async () => {
      if (dbState() !== 'connected') {
        await connectDB();
      }
      if (!initialized) {
        await ensureAdminFromEnv();
        if (env.autoSeed) await seedContent();
        initialized = true;
      }
      if (!app) app = createApp({ serveStatic: false });
      return app;
    })().catch(err => {
      initPromise = null;
      throw err;
    }).finally(() => {
      initPromise = null;
    });
  }

  return initPromise;
}

export default async function handler(req, res) {
  try {
    const expressApp = await init();
    return expressApp(req, res);
  } catch (err) {
    console.error('[vercel] initialization failed:', err);
    if (!res.headersSent) {
      res.statusCode = 500;
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.end(JSON.stringify({
        success: false,
        message: 'Service temporarily unavailable. Please try again later.',
        code: 'INIT_FAILED',
      }));
    }
  }
}
