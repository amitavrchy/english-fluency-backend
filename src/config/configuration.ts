import { z } from 'zod';
import { parseDurationSeconds } from '../common/utils/duration.js';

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

  /**
   * HS256 signing key for access tokens. Required in production; in development/test a fixed,
   * clearly-insecure fallback is used when it is unset (see app.config.ts).
   */
  JWT_ACCESS_SECRET: z.preprocess(
    (value) => (value === '' ? undefined : value),
    z.string().min(32, 'JWT_ACCESS_SECRET must be at least 32 characters').optional(),
  ),
  JWT_ACCESS_EXPIRES_IN: z
    .string()
    .default('7d')
    .refine((value) => parseDurationSeconds(value) !== null, 'Use a duration like 15m, 12h or 7d'),
  JWT_REFRESH_EXPIRES_IN: z.string().default('30d'),

  /** bKash payment details shown on the pricing page; admin-panel settings override these. */
  BKASH_NUMBER: z.string().trim().min(1).default('01XXXXXXXXX'),
  BKASH_ACCOUNT_TYPE: z.string().trim().min(1).default('Personal'),
  MONTHLY_PRICE_BDT: z.coerce.number().int().positive().default(100),

  /** Where audio (reference audio, learner recordings) is stored: local disk or S3-compatible. */
  STORAGE_PROVIDER: z.enum(['local', 's3']).default('local'),
  STORAGE_LOCAL_DIR: z.string().default('./storage'),

  /**
   * Key for the admin API (`x-admin-key` header), an alternative to signing in as an ADMIN user
   * (e.g. for scripts). Leave empty to allow only ADMIN sign-in.
   */
  ADMIN_API_KEY: z.preprocess(
    (value) => (value === '' ? undefined : value),
    z.string().min(32, 'ADMIN_API_KEY must be at least 32 characters').optional(),
  ),
}).superRefine((env, ctx) => {
  if (env.NODE_ENV === 'production' && !env.JWT_ACCESS_SECRET) {
    ctx.addIssue({
      code: 'custom',
      path: ['JWT_ACCESS_SECRET'],
      message: 'JWT_ACCESS_SECRET is required in production',
    });
  }
});

export type Env = z.infer<typeof envSchema>;
