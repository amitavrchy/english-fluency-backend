import { z } from 'zod';

const booleanString = z.enum(['true', 'false']).transform((value) => value === 'true');

const csv = z.string().transform((value) =>
  value
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean),
);

/**
 * Single source of truth for environment variables.
 * Validated once at boot: a missing required variable stops the app immediately.
 * There are deliberately NO AI/LLM provider variables: this product has no AI features.
 */
export const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().positive().default(4000),
  API_PREFIX: z.string().default('api'),
  API_VERSION: z.string().default('1'),
  FRONTEND_URL: z.url().default('http://localhost:3001'),
  CORS_ORIGINS: csv.default(['http://localhost:3001', 'http://localhost:3000']),
  TRUST_PROXY: booleanString.default(false),
  SWAGGER_ENABLED: booleanString.default(true),
  LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace']).default('info'),
  BODY_SIZE_LIMIT: z.string().default('1mb'),

  THROTTLE_TTL_MS: z.coerce.number().int().positive().default(60_000),
  THROTTLE_LIMIT: z.coerce.number().int().positive().default(120),

  DATABASE_URL: z.string().min(1, 'DATABASE_URL is required'),

  /** Required once the auth module lands (roadmap phase 1); optional until then. */
  JWT_ACCESS_SECRET: z.preprocess(
    (value) => (value === '' ? undefined : value),
    z.string().min(32, 'JWT_ACCESS_SECRET must be at least 32 characters').optional(),
  ),
  JWT_ACCESS_EXPIRES_IN: z.string().default('15m'),
  JWT_REFRESH_EXPIRES_IN: z.string().default('30d'),

  /** Where audio (reference audio, learner recordings) is stored: local disk or S3-compatible. */
  STORAGE_PROVIDER: z.enum(['local', 's3']).default('local'),
  STORAGE_LOCAL_DIR: z.string().default('./storage'),

  /**
   * Key for the content admin API (`x-admin-key` header), used by the web app's admin panel until
   * the auth module lands. Leave empty to disable the admin API entirely.
   */
  ADMIN_API_KEY: z.preprocess(
    (value) => (value === '' ? undefined : value),
    z.string().min(32, 'ADMIN_API_KEY must be at least 32 characters').optional(),
  ),
});

export type Env = z.infer<typeof envSchema>;
