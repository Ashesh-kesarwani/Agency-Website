import express from 'express';
import path from 'node:path';
import morgan from 'morgan';
import helmet from 'helmet';
import cors from 'cors';
import cookieParser from 'cookie-parser';
import { env, PROJECT_ROOT, SERVER_ROOT, cloudinaryConfigured, emailConfigured } from './config/env.js';
import { apiLimiter } from './middleware/rateLimit.js';
import { errorHandler, notFound } from './middleware/error.js';
import publicRoutes from './routes/public.js';
import authRoutes from './routes/auth.js';
import adminRoutes from './routes/admin.js';

const ADMIN_DIR = path.join(PROJECT_ROOT, 'admin');

function corsOptions() {
  const allowed = new Set(env.clientOrigins);
  return {
    origin(origin, cb) {
      if (!origin) return cb(null, true); // same-origin / curl / server-to-server
      if (allowed.has('*') || allowed.has(origin)) return cb(null, true);
      if (!env.isProd && /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin)) return cb(null, true);
      return cb(null, false);
    },
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization'],
    maxAge: 86400,
  };
}

export function createApp({ serveStatic = true } = {}) {
  const app = express();
  app.disable('x-powered-by');
  if (env.trustProxy) app.set('trust proxy', 1);

  app.use(helmet({
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"],
        scriptSrc: ["'self'"],
        styleSrc: ["'self'", "'unsafe-inline'"],
        imgSrc: ["'self'", 'data:', 'blob:', 'https:', 'https://res.cloudinary.com'],
        fontSrc: ["'self'", 'data:'],
        connectSrc: ["'self'", 'https:'],
        frameAncestors: ["'none'"],
        objectSrc: ["'none'"],
        baseUri: ["'self'"],
        formAction: ["'self'"],
        upgradeInsecureRequests: env.isProd ? [] : null,
      },
    },
    crossOriginResourcePolicy: { policy: 'cross-origin' },
    crossOriginEmbedderPolicy: false,
    referrerPolicy: { policy: 'strict-origin-when-cross-origin' },
  }));
  app.use(cors(corsOptions()));
  app.use(cookieParser());
  app.use(express.json({ limit: '200kb' }));
  app.use(express.urlencoded({ extended: false, limit: '200kb' }));
  if (!env.isTest) app.use(morgan(env.isProd ? 'combined' : 'dev'));

  // ---------- API ----------
  app.use('/api', apiLimiter, publicRoutes);
  app.use('/api/auth', authRoutes);
  app.use('/api/admin', adminRoutes);
  app.use('/api', notFound);

  if (serveStatic) {
    // ---------- Admin dashboard (served by the backend) ----------
    app.use('/admin', express.static(ADMIN_DIR, { index: false, redirect: false, maxAge: env.isProd ? '1h' : 0 }));
    app.get(['/admin', '/admin/'], (_req, res) => {
      res.sendFile(path.join(ADMIN_DIR, 'index.html'));
    });

    // ---------- Public frontend (explicit allow-list; never expose /server) ----------
    app.use('/assets', express.static(path.join(PROJECT_ROOT, 'assets'), { maxAge: env.isProd ? '30d' : 0 }));
    app.use('/css', express.static(path.join(PROJECT_ROOT, 'css'), { maxAge: env.isProd ? '1h' : 0 }));
    app.use('/js', express.static(path.join(PROJECT_ROOT, 'js'), { maxAge: env.isProd ? '1h' : 0 }));

    app.get(['/', '/index.html'], (_req, res) => res.sendFile(path.join(PROJECT_ROOT, 'index.html')));
    app.get('/privacy.html', (_req, res) => res.sendFile(path.join(PROJECT_ROOT, 'privacy.html')));
    app.get('/terms.html', (_req, res) => res.sendFile(path.join(PROJECT_ROOT, 'terms.html')));
    app.get('/favicon.svg', (_req, res) => res.sendFile(path.join(PROJECT_ROOT, 'favicon.svg')));
    app.get('/robots.txt', (_req, res) => {
      res.type('text/plain').send('User-agent: *\nAllow: /\nDisallow: /admin\n');
    });
  }

  app.use(notFound);
  app.use(errorHandler);

  return app;
}

export function integrationStatus() {
  return {
    cloudinary: cloudinaryConfigured,
    email: emailConfigured,
    serverRoot: SERVER_ROOT,
  };
}
