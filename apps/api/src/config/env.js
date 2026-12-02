import dotenv from 'dotenv';
import { z } from 'zod';

dotenv.config();

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().positive().default(3000),
  LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent']).default('info'),

  DATABASE_URL: z.string().min(1),
  DIRECT_URL: z.string().min(1),
  REDIS_URL: z.string().min(1),

  JWT_ACCESS_SECRET: z.string().min(32),
  JWT_REFRESH_SECRET: z.string().min(32),
  JWT_ACCESS_TTL_SECONDS: z.coerce.number().int().positive().default(900),
  JWT_REFRESH_TTL_SECONDS: z.coerce.number().int().positive().default(2592000),
  ENCRYPTION_KEY: z.string().regex(/^[0-9a-fA-F]{64}$/, 'ENCRYPTION_KEY must be 64 hex chars (32 bytes)'),

  RESEND_API_KEY: z.string().default(''),
  PASSWORD_RESET_FROM: z.string().default(''),
  PASSWORD_RESET_URL: z.union([z.url({ protocol: /^https?$/ }), z.literal('')]).default(''),

  CORS_ORIGINS: z.string().default('http://localhost:5173,http://localhost:3000'),

  INTELLIGENCE_BASE_URL: z.string().url().default('http://localhost:8000'),
  INTELLIGENCE_SERVICE_TOKEN: z.string().min(16).default('dev-intelligence-service-token-mednex-2026'),
  INTELLIGENCE_TIMEOUT_MS: z.coerce.number().int().positive().default(8000),

  VAPID_SUBJECT: z.string().default('mailto:ops@mednex.local'),
  VAPID_PUBLIC_KEY: z.string().default(''),
  VAPID_PRIVATE_KEY: z.string().default(''),

  GOOGLE_CLIENT_ID: z.string().default(''),
  GOOGLE_CLIENT_SECRET: z.string().default(''),
  GOOGLE_REDIRECT_URI: z.string().default('http://localhost:5173/calendar'),

  ENABLE_EVALUATION_DATA: z.enum(['true', 'false']).default('false').transform((value) => value === 'true'),
  OSM_PROVIDER_URL: z.string().url().default('https://overpass-api.de/api/interpreter'),
  OSM_USER_AGENT: z.string().default('MedNex/0.1 (ops@mednex.local)'),
});

export function loadEnv(raw = process.env) {
  const parsed = envSchema.safeParse(raw);
  if (!parsed.success) {
    const issues = parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; ');
    throw new Error(`Invalid environment configuration: ${issues}`);
  }
  return parsed.data;
}

export const env = loadEnv();
