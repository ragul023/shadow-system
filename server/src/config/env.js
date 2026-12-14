import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.resolve(__dirname, '../../../.env') });
dotenv.config({ path: path.resolve(__dirname, '../../.env') });

const parseBool = (val, fallback = false) => {
  if (val === undefined || val === '') return fallback;
  return String(val).toLowerCase() === 'true';
};

export const env = {
  nodeEnv: process.env.NODE_ENV || 'development',
  isProd: process.env.NODE_ENV === 'production',
  host: process.env.HOST || '0.0.0.0',
  port: Number(process.env.PORT || 4000),
  clientOrigin: process.env.CLIENT_ORIGIN || 'http://localhost:5173',
  renderExternalUrl: (process.env.RENDER_EXTERNAL_URL || '').replace(/\/$/, ''),
  corsOrigins: (process.env.CORS_ORIGINS || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean)
    .concat('https://jinwoo-rose.vercel.app'),
  allowLanOrigins: parseBool(
    process.env.ALLOW_LAN_ORIGINS,
    process.env.NODE_ENV !== 'production'
  ),
  databaseUrl:
    process.env.DATABASE_URL ||
    'postgresql://postgres:postgres@localhost:5432/shadow_system',
  databaseResetToken: process.env.DB_RESET_TOKEN || '',
  pgSsl: parseBool(
    process.env.PG_SSL,
    /render\.com|sslmode=require/i.test(process.env.DATABASE_URL || '')
  ),
  sessionSecret:
    process.env.SESSION_SECRET ||
    'dev-only-shadow-system-secret-change-in-production',
  cookieSecure: parseBool(
    process.env.COOKIE_SECURE,
    process.env.NODE_ENV === 'production'
  ),
  cookieSameSite: process.env.COOKIE_SAME_SITE || 'lax',
  sessionTtlHours: Number(process.env.SESSION_TTL_HOURS || 168),
  webPushPublicKey: process.env.WEB_PUSH_PUBLIC_KEY || '',
  webPushPrivateKey: process.env.WEB_PUSH_PRIVATE_KEY || '',
  webPushSubject: process.env.WEB_PUSH_SUBJECT || 'mailto:admin@example.com',
  registrationOpen: parseBool(process.env.REGISTRATION_OPEN, false),
  ownerEmail: (process.env.OWNER_EMAIL || process.env.OWNER_GOOGLE_EMAIL || '')
    .trim()
    .toLowerCase(),
  ownerPassword: process.env.OWNER_PASSWORD || '',
  ownerName: process.env.OWNER_NAME || 'Sung Jinwoo',
  ownerSetupToken: process.env.OWNER_SETUP_TOKEN || '',
  aiProvider: (process.env.AI_PROVIDER || 'none').toLowerCase(),
  aiApiKey: process.env.AI_API_KEY || '',
  aiModel: process.env.AI_MODEL || '',
  geminiApiKey: process.env.GEMINI_API_KEY || (process.env.AI_PROVIDER?.trim().toLowerCase() === 'gemini' ? process.env.AI_API_KEY : ''),
  geminiModel: process.env.GEMINI_MODEL || (process.env.AI_PROVIDER?.toLowerCase() === 'gemini' ? process.env.AI_MODEL : '') || 'gemini-3.8-flash',
  nvidiaApiKey: process.env.NVIDIA_API_KEY || (process.env.AI_PROVIDER?.trim().toLowerCase() === 'nvidia' ? process.env.AI_API_KEY : ''),
  nvidiaModel: process.env.NVIDIA_MODEL || (process.env.AI_PROVIDER?.toLowerCase() === 'nvidia' ? process.env.AI_MODEL : '') || 'thinkingmachines/inkling-2-mini',
  uploadDir: path.resolve(
    __dirname,
    '../../',
    process.env.UPLOAD_DIR || 'uploads'
  ),
  maxUploadMb: Number(process.env.MAX_UPLOAD_MB || 10),
};

export function validateRuntimeEnvironment() {
  if (!env.isProd) return;

  const problems = [];
  if (!process.env.DATABASE_URL) problems.push('DATABASE_URL must be set.');
  if (!process.env.SESSION_SECRET || env.sessionSecret.length < 64 || env.sessionSecret.startsWith('dev-only-')) {
    problems.push('SESSION_SECRET must be a unique random value of at least 64 characters.');
  }
  if (!env.cookieSecure) problems.push('COOKIE_SECURE must be true in production.');
  if (env.cookieSameSite === 'none' && !env.cookieSecure) {
    problems.push('COOKIE_SECURE must be true when COOKIE_SAME_SITE is none.');
  }
  if (!Number.isInteger(env.port) || env.port < 1 || env.port > 65535) {
    problems.push('PORT must be an integer between 1 and 65535.');
  }
  if (problems.length) {
    throw new Error(`Production environment is incomplete:\n- ${problems.join('\n- ')}`);
  }
}
