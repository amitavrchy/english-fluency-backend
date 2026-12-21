import { registerAs } from '@nestjs/config';
import { parseDurationSeconds } from '../common/utils/duration.js';
import { envSchema } from './configuration.js';

/**
 * Development/test-only signing key, used when JWT_ACCESS_SECRET is unset. Production refuses to
 * boot without a real secret (see envSchema), so this can never sign production tokens.
 */
export const DEV_JWT_ACCESS_SECRET = 'dev-only-insecure-jwt-secret-change-me-0000';

export const appConfig = registerAs('app', () => {
  const env = envSchema.parse(process.env);
  return {
    nodeEnv: env.NODE_ENV,
    isProduction: env.NODE_ENV === 'production',
    port: env.PORT,
    apiPrefix: env.API_PREFIX,
    apiVersion: env.API_VERSION,
    frontendUrl: env.FRONTEND_URL,
    corsOrigins: env.CORS_ORIGINS,
    trustProxy: env.TRUST_PROXY,
    swaggerEnabled: env.SWAGGER_ENABLED,
    logLevel: env.LOG_LEVEL,
    bodySizeLimit: env.BODY_SIZE_LIMIT,
    throttle: { ttl: env.THROTTLE_TTL_MS, limit: env.THROTTLE_LIMIT },
    adminApiKey: env.ADMIN_API_KEY,
    jwt: {
      accessSecret: env.JWT_ACCESS_SECRET ?? DEV_JWT_ACCESS_SECRET,
      accessExpiresIn: env.JWT_ACCESS_EXPIRES_IN,
      accessTtlSeconds: parseDurationSeconds(env.JWT_ACCESS_EXPIRES_IN) ?? 7 * 86_400,
    },
    billing: {
      bkashNumber: env.BKASH_NUMBER,
      bkashAccountType: env.BKASH_ACCOUNT_TYPE,
      monthlyPriceBdt: env.MONTHLY_PRICE_BDT,
    },
  };
});

export type AppConfig = ReturnType<typeof appConfig>;
