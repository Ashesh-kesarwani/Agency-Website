import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
export const SERVER_ROOT = path.resolve(__dirname, '../..');
export const PROJECT_ROOT = path.resolve(SERVER_ROOT, '..');

// Load server/.env if present (does not override variables already set by the host / tests).
dotenv.config({ path: path.join(SERVER_ROOT, '.env') });

const bool = (value, fallback = false) => {
  if (value === undefined || value === null || value === '') return fallback;
  return ['1', 'true', 'yes', 'on'].includes(String(value).toLowerCase());
};

const list = value => String(value || '')
  .split(',')
  .map(s => s.trim())
  .filter(Boolean);

// Production origins of the deployed website (always allowed in addition to CLIENT_ORIGIN).
export const LIVE_SITE_ORIGINS = [
  'https://agency-website-final-rho.vercel.app',
  'https://agency-website-omega-lovat.vercel.app',
];
export const LIVE_SITE_ORIGIN = LIVE_SITE_ORIGINS[0];

export const env = {
  nodeEnv: process.env.NODE_ENV || 'development',
  isProd: process.env.NODE_ENV === 'production',
  isTest: process.env.NODE_ENV === 'test',
  port: Number(process.env.PORT) || 5000,
  trustProxy: process.env.TRUST_PROXY === '1' || process.env.TRUST_PROXY === 'true',

  mongoUri: process.env.MONGO_URI || '',
  mongoDbName: process.env.MONGO_DB_NAME || undefined,

  jwtSecret: process.env.JWT_SECRET || '',
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '7d',
  adminCookieName: process.env.ADMIN_COOKIE_NAME || 'fold_admin_token',

  clientOrigins: [...new Set([...list(process.env.CLIENT_ORIGIN), ...LIVE_SITE_ORIGINS])],

  adminName: process.env.ADMIN_NAME || 'FOLD Admin',
  adminEmail: (process.env.ADMIN_EMAIL || '').trim().toLowerCase(),
  adminPassword: process.env.ADMIN_PASSWORD || '',

  resendApiKey: process.env.RESEND_API_KEY || '',
  mailFrom: process.env.MAIL_FROM || 'FOLD Studio <onboarding@resend.dev>',
  ownerEmail: process.env.OWNER_EMAIL || process.env.ADMIN_EMAIL || '',
  sendVisitorAck: bool(process.env.SEND_VISITOR_ACK, false),

  cloudinaryCloudName: process.env.CLOUDINARY_CLOUD_NAME || '',
  cloudinaryApiKey: process.env.CLOUDINARY_API_KEY || '',
  cloudinaryApiSecret: process.env.CLOUDINARY_API_SECRET || '',
  cloudinaryFolder: process.env.CLOUDINARY_FOLDER || 'fold-studio',

  autoSeed: bool(process.env.AUTO_SEED, false),
};

export const cloudinaryConfigured = Boolean(
  env.cloudinaryCloudName && env.cloudinaryApiKey && env.cloudinaryApiSecret
);

export const emailConfigured = Boolean(env.resendApiKey && env.mailFrom && env.ownerEmail);

export function assertRuntimeConfig() {
  const missing = [];
  if (!env.mongoUri) missing.push('MONGO_URI');
  if (!env.jwtSecret || env.jwtSecret.length < 32) missing.push('JWT_SECRET (min 32 characters)');
  if (env.isProd && env.jwtSecret.includes('replace-with')) missing.push('JWT_SECRET (still placeholder)');
  if (missing.length) {
    throw new Error(`Missing or invalid environment configuration: ${missing.join(', ')}. See server/.env.example`);
  }
}
