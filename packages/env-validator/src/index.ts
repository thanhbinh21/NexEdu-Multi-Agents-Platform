import { z } from 'zod';
import { isIP } from 'node:net';
export { applyEnvFileContents, loadLocalEnv, type LoadLocalEnvOptions } from './load-env.js';

/**
 * Xac thuc bien moi truong bang Zod.
 * Ngan ung dung khoi dong voi env thieu hoac sai.
 */

// Schema chung cho moi service
const baseEnvSchema = z.object({
  NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
  LOG_LEVEL: z.enum(['trace', 'debug', 'info', 'warn', 'error', 'fatal']).default('info'),
});

// Kafka (Phase 11-16)
const kafkaEnvSchema = z.object({
  KAFKA_BROKER: z.string().min(1, 'KAFKA_BROKER is required'),
});

// Redis (auth-service session store — Upstash/cloud Redis)
const redisEnvSchema = z.object({
  REDIS_URL: z.string().url('REDIS_URL must be valid URL'),
});

// Cache Redis — Upstash cho course-service
// Dung chung 1 Upstash instance, phan biet bang key prefix 'cache:'
const cacheRedisEnvSchema = z.object({
  CACHE_REDIS_URL: z.string().url('CACHE_REDIS_URL must be valid URL'),
});

// Database (Neon PostgreSQL)
const databaseEnvSchema = z.object({
  DATABASE_URL: z.string().url('DATABASE_URL must be valid PostgreSQL URL'),
});

const aiServiceEnvSchema = baseEnvSchema.extend({
  DATABASE_URL_AI: z.string().url('DATABASE_URL_AI must be a valid PostgreSQL URL'),
  DIRECT_URL_AI: z.string().url('DIRECT_URL_AI must be a valid PostgreSQL URL'),
  PORT: z.coerce.number().int().min(1).max(65535).default(3007),
});

// JWT (chi auth-service)
const jwtEnvSchema = z.object({
  JWT_SECRET: z.string().min(32, 'JWT_SECRET must be at least 32 characters'),
  JWT_ACCESS_EXPIRY: z.string().regex(/^[1-9]\d*(s|m)$/, 'JWT_ACCESS_EXPIRY must use seconds or minutes')
    .refine(value => parseInt(value, 10) * (value.endsWith('m') ? 60 : 1) <= 900, 'JWT_ACCESS_EXPIRY must not exceed 15 minutes').default('15m'),
  JWT_REFRESH_EXPIRY: z.string().default('7d'),
});

const authProofEnvSchema = z.object({
  AUTH_OTP_SECRET: z.string().min(32, 'AUTH_OTP_SECRET must be at least 32 characters'),
});

// SePay bank transfer (payment-service)
const paymentEnvSchema = z.object({
  SEPAY_ACCOUNT_NUMBER: z.string().min(1).optional(),
  SEPAY_BANK_ACCOUNT: z.string().min(1).optional(),
  SEPAY_BANK_NAME: z.string().min(1).optional(),
  SEPAY_ACCOUNT_NAME: z.string().min(1).optional(),
  SEPAY_WEBHOOK_MODE: z.enum(['test', 'live']).optional(),
  SEPAY_TEST_WEBHOOK_SECRET: z.string().min(1).optional(),
  SEPAY_WEBHOOK_SECRET: z.string().min(1).optional(),
  SEPAY_QR_TEMPLATE: z.string().min(1).optional(),
  SEPAY_API_URL: z.string().url().optional(),
  SEPAY_API_TOKEN: z.string().min(1).optional(),
  SEPAY_SANDBOX_ACCOUNT: z.string().min(1).optional(),
  SEPAY_SANDBOX_CONFIRMED: z.enum(['true', 'false']).optional(),
  SEPAY_VERIFY_TIMEOUT: z.string().min(1).optional(),
  PAYMENT_CURRENCY: z.string().default('VND'),
  PAYMENT_INSTRUCTOR_SHARE_RATIO: z
    .string()
    .refine((value) => {
      const n = Number(value);
      return Number.isFinite(n) && n > 0 && n < 1;
    }, 'PAYMENT_INSTRUCTOR_SHARE_RATIO must be a number between 0 and 1')
    .default('0.7'),
});

const livePaymentProviderEnvSchema = z.object({
  SEPAY_ACCOUNT_NUMBER: z.string().min(1),
  SEPAY_BANK_NAME: z.string().min(1),
  SEPAY_ACCOUNT_NAME: z.string().min(1),
  SEPAY_WEBHOOK_MODE: z.literal('live').optional(),
  SEPAY_WEBHOOK_SECRET: z.string().min(1),
  SEPAY_API_URL: z.string().url(),
  SEPAY_API_TOKEN: z.string().min(1),
});

const confirmedSandboxPaymentProviderEnvSchema = z.object({
  SEPAY_ACCOUNT_NUMBER: z.string().trim().min(1),
  SEPAY_BANK_ACCOUNT: z.string().trim().min(1).optional(),
  SEPAY_BANK_NAME: z.string().trim().min(1),
  SEPAY_ACCOUNT_NAME: z.string().trim().min(1),
  SEPAY_WEBHOOK_MODE: z.literal('test'),
  SEPAY_TEST_WEBHOOK_SECRET: z.string().trim().min(1),
  SEPAY_API_URL: z.string().url().refine((value) => {
    const url = new URL(value);
    return url.protocol === 'https:' && url.hostname.toLowerCase() === 'userapi-sandbox.sepay.vn';
  }),
  SEPAY_API_TOKEN: z.string().trim().min(1),
  SEPAY_SANDBOX_ACCOUNT: z.string().trim().min(1),
  SEPAY_SANDBOX_CONFIRMED: z.literal('true'),
}).refine((value) =>
  value.SEPAY_SANDBOX_ACCOUNT === value.SEPAY_ACCOUNT_NUMBER
  && (!value.SEPAY_BANK_ACCOUNT || value.SEPAY_BANK_ACCOUNT === value.SEPAY_ACCOUNT_NUMBER),
);

// Service discovery noi bo (payment -> course de verify price)
const internalServiceEnvSchema = z.object({
  COURSE_SERVICE_URL: z.string().url('COURSE_SERVICE_URL must be valid URL').optional(),
  PLATFORM_SERVICE_URL: z.string().url('PLATFORM_SERVICE_URL must be valid URL').optional(),
  PAYMENT_SERVICE_URL: z.string().url('PAYMENT_SERVICE_URL must be valid URL').optional(),
  LEARNING_SERVICE_URL: z.string().url('LEARNING_SERVICE_URL must be valid URL').optional(),
  AUTH_SERVICE_URL: z.string().url('AUTH_SERVICE_URL must be valid URL').optional(),
  WEB_APP_URL: z.string().url('WEB_APP_URL must be valid URL').optional(),
  INTERNAL_SERVICE_SECRET: z.string().min(1, 'INTERNAL_SERVICE_SECRET is required'),
});

// Google OAuth is optional as a complete unit. When enabled, all values are
// required so the callback contract cannot start in a partially configured state.
const googleOAuthEnvSchema = z.object({
  GOOGLE_CLIENT_ID: z.string().min(1).optional(),
  GOOGLE_CLIENT_SECRET: z.string().min(1).optional(),
  GOOGLE_REDIRECT_URL: z.string().url('GOOGLE_REDIRECT_URL must be valid URL').optional(),
});

// Platform Media storage.
const storageEnvSchema = z.object({
  STORAGE_PROVIDER: z.enum(['local', 's3', 'cloudinary']).default('local'),
  CLOUDINARY_URL: z.string().url('CLOUDINARY_URL must be valid URL').optional(),
  S3_BUCKET: z.string().min(1).optional(),
  AWS_REGION: z.string().min(1).optional(),
  AWS_ACCESS_KEY_ID: z.string().min(1).optional(),
  AWS_SECRET_ACCESS_KEY: z.string().min(1).optional(),
});

// Platform Notification delivery (unified Resend API).
const optionalRedirectEmail = z.preprocess(
  (value) => (typeof value === 'string' && value.trim() === '' ? undefined : typeof value === 'string' ? value.trim() : value),
  z.string().email().optional(),
);

const resendEnvSchema = z.object({
  AUTH_EMAIL_MODE: z.enum(['resend', 'mock']),
  RESEND_API_KEY: z.string().optional(),
  RESEND_FROM: z.string().optional(),
  EMAIL_DEV_REDIRECT: optionalRedirectEmail,
  AUTH_DEV_EMAIL_REDIRECT: optionalRedirectEmail,
});

function normalizedHostname(value: string): string | null {
  try {
    return new URL(value).hostname.toLowerCase().replace(/^\[|\]$/g, '').replace(/\.$/u, '');
  } catch {
    return null;
  }
}

export function isPublicHttpsWebAppUrl(value: string): boolean {
  try {
    const url = new URL(value);
    const hostname = normalizedHostname(value);
    if (!hostname || url.protocol !== 'https:' || url.username || url.password || isIP(hostname) !== 0) return false;
    if (!hostname.includes('.') || hostname === 'localhost' || hostname.endsWith('.localhost')
      || hostname.endsWith('.local') || hostname.endsWith('.test') || hostname.endsWith('.invalid')
      || hostname.endsWith('.internal')) return false;
    return true;
  } catch {
    return false;
  }
}

export function isDevelopmentLoopbackWebAppUrl(value: string, nodeEnv: string): boolean {
  if (!['development', 'test'].includes(nodeEnv)) return false;
  try {
    const url = new URL(value);
    const hostname = normalizedHostname(value);
    if (!hostname || url.protocol !== 'http:' || url.username || url.password) return false;
    return hostname === 'localhost' || hostname.endsWith('.localhost') || hostname === '::1'
      || /^127(?:\.\d{1,3}){3}$/u.test(hostname) || /^::ffff:127\./u.test(hostname);
  } catch {
    return false;
  }
}

type UnionToIntersection<U> = (U extends unknown ? (arg: U) => void : never) extends (arg: infer I) => void ? I : never;

/**
 * Xac thuc env vars voi cac schema Zod da merge
 * @throws {Error} Neu xac thuc that bai
 */
export function validateEnv<const S extends readonly z.ZodObject<any>[]>(
  ...schemas: S
): UnionToIntersection<z.infer<S[number]>> {
  const mergedSchema = schemas.reduce((acc, schema) => acc.extend(schema.shape), z.object({}));

  const parsed = mergedSchema.safeParse(process.env);

  if (!parsed.success) {
    const invalidKeys = Array.from(new Set(parsed.error.issues.map((issue) => issue.path.join('.')).filter(Boolean)));
    console.error(JSON.stringify({ errorCode: 'ENV_VALIDATION_FAILED' }));
    throw new Error(invalidKeys.length > 0 ? `ENV_VALIDATION_FAILED: ${invalidKeys.join(', ')}` : 'ENV_VALIDATION_FAILED');
  }

  return parsed.data as UnionToIntersection<z.infer<S[number]>>;
}

// Export schemas de tai su dung
export const envSchemas = {
  base: baseEnvSchema,
  kafka: kafkaEnvSchema,
  redis: redisEnvSchema,
  cacheRedis: cacheRedisEnvSchema,
  database: databaseEnvSchema,
  aiService: aiServiceEnvSchema,
  jwt: jwtEnvSchema,
  googleOAuth: googleOAuthEnvSchema,
  payment: paymentEnvSchema,
  storage: storageEnvSchema,
  internalService: internalServiceEnvSchema,
};

export function resolveAiServiceEnv(env: NodeJS.ProcessEnv = process.env) {
  const parsed = aiServiceEnvSchema.safeParse(env);
  if (!parsed.success) {
    throw new Error('AI service requires valid DATABASE_URL_AI and DIRECT_URL_AI values and a valid PORT.');
  }

  const identity = (value: string) => {
    let url: URL;
    try {
      url = new URL(value);
    } catch {
      throw new Error('AI database URLs must identify the same AI database target.');
    }
    if (!['postgres:', 'postgresql:'].includes(url.protocol)) {
      throw new Error('AI database URLs must identify the same AI database target.');
    }
    return [url.hostname.split('.')[0]!.replace(/-pooler$/, ''), url.port, decodeURIComponent(url.pathname.slice(1)), url.searchParams.get('schema') || 'public'].join('/');
  };

  if (identity(parsed.data.DATABASE_URL_AI) !== identity(parsed.data.DIRECT_URL_AI)) {
    throw new Error('DATABASE_URL_AI and DIRECT_URL_AI must identify the same AI database target.');
  }
  if (parsed.data.NODE_ENV === 'production') {
    for (const key of ['INTERNAL_SERVICE_SECRET', 'CACHE_REDIS_URL'] as const) {
      if (!env[key]?.trim()) {
        throw new Error(`ENV_VALIDATION_FAILED: ${key}`);
      }
    }
    const role = env.AI_PROCESS_ROLE ?? 'api';
    if ((role === 'dispatcher' || role === 'worker') && !env.KAFKA_BROKER?.trim()) {
      throw new Error('ENV_VALIDATION_FAILED: KAFKA_BROKER');
    }
  }
  return parsed.data;
}

export const validateAiServiceEnv = () => resolveAiServiceEnv(process.env);

// Helper functions for common service patterns
export const validateAuthServiceEnv = () => {
  const env = validateEnv(baseEnvSchema, databaseEnvSchema, redisEnvSchema, jwtEnvSchema, authProofEnvSchema, googleOAuthEnvSchema, internalServiceEnvSchema);
  if (env.AUTH_OTP_SECRET === env.JWT_SECRET || env.AUTH_OTP_SECRET === env.INTERNAL_SERVICE_SECRET) {
    throw new Error('AUTH_OTP_SECRET must be distinct from JWT_SECRET and INTERNAL_SERVICE_SECRET');
  }
  const configured = [env.GOOGLE_CLIENT_ID, env.GOOGLE_CLIENT_SECRET, env.GOOGLE_REDIRECT_URL].filter(Boolean).length;
  if (configured > 0 && configured < 3) {
    throw new Error('GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET and GOOGLE_REDIRECT_URL must be configured together');
  }
  if (configured === 3 && !env.WEB_APP_URL) {
    throw new Error('WEB_APP_URL is required when Google OAuth is configured');
  }
  return env;
};

// Course-service: Kafka consumer + Upstash Redis cache
export const validateCourseServiceEnv = () =>
  validateEnv(
    baseEnvSchema,
    databaseEnvSchema,
    kafkaEnvSchema.partial(),
    cacheRedisEnvSchema,
    internalServiceEnvSchema,
  );

export const validatePaymentServiceEnv = () => {
  const env = validateEnv(
    baseEnvSchema,
    databaseEnvSchema,
    kafkaEnvSchema,
    paymentEnvSchema,
    internalServiceEnvSchema,
  );

  if (env.NODE_ENV === 'production' && env.SEPAY_WEBHOOK_MODE === 'test') {
    if (!confirmedSandboxPaymentProviderEnvSchema.safeParse(process.env).success) {
      throw new Error('Payment service requires a complete confirmed SePay sandbox configuration.');
    }
  } else if (env.NODE_ENV !== 'development' && !livePaymentProviderEnvSchema.safeParse(process.env).success) {
    throw new Error('Payment service requires a complete Live SePay configuration.');
  }
  return env;
};

function validateNotificationDeliveryEnv(requireKafka: boolean) {
  const env = validateEnv(
    baseEnvSchema,
    databaseEnvSchema,
    requireKafka ? kafkaEnvSchema : kafkaEnvSchema.partial(),
    internalServiceEnvSchema,
    resendEnvSchema,
  );
  if (env.AUTH_EMAIL_MODE === 'mock' && env.NODE_ENV === 'production') {
    throw new Error('AUTH_EMAIL_MODE=mock is forbidden in production');
  }
  const devRedirect = env.EMAIL_DEV_REDIRECT?.trim() || env.AUTH_DEV_EMAIL_REDIRECT?.trim();
  if (devRedirect && env.NODE_ENV === 'production') {
    throw new Error('EMAIL_DEV_REDIRECT is forbidden in production');
  }
  if (env.AUTH_EMAIL_MODE === 'resend') {
    for (const key of ['RESEND_API_KEY', 'RESEND_FROM', 'WEB_APP_URL'] as const) {
      if (!env[key] || (typeof env[key] === 'string' && !env[key].trim())) {
        throw new Error(`${key} is required when AUTH_EMAIL_MODE=resend`);
      }
    }
    if (/[\r\n]/.test(env.RESEND_FROM!) || !/^(?:[^<>]+<)?([^\s<>@]+@[^\s<>@]+\.[^\s<>@]+)>?$/.test(env.RESEND_FROM!)) {
      throw new Error('RESEND_FROM must be a single mailbox');
    }
    if (env.NODE_ENV === 'production') {
      const fromMatch = /^(?:[^<>]+<)?([^\s<>@]+@[^\s<>@]+\.[^\s<>@]+)>?$/.exec(env.RESEND_FROM!.trim());
      if (fromMatch?.[1]?.toLowerCase().endsWith('@resend.dev')) {
        throw new Error('RESEND_FROM must use a verified production domain');
      }
    } else if (!devRedirect) {
      throw new Error('EMAIL_DEV_REDIRECT is required when AUTH_EMAIL_MODE=resend outside production');
    }
    const webUrl = new URL(env.WEB_APP_URL!);
    if (!['http:', 'https:'].includes(webUrl.protocol) || webUrl.username || webUrl.password) {
      throw new Error('WEB_APP_URL must be an HTTP(S) URL without credentials');
    }
  }
  return env;
}

export const validateLearningServiceEnv = () => {
  const env = validateEnv(
    baseEnvSchema,
    databaseEnvSchema,
    kafkaEnvSchema.partial(),
    internalServiceEnvSchema.extend({
      COURSE_SERVICE_URL: z.string().url('COURSE_SERVICE_URL must be valid URL'),
      AI_SERVICE_URL: z.string().url('AI_SERVICE_URL must be valid URL').optional(),
    }),
  );
  if (env.NODE_ENV === 'production') {
    for (const key of ['KAFKA_BROKER', 'AUTH_SERVICE_URL', 'PAYMENT_SERVICE_URL', 'PLATFORM_SERVICE_URL', 'AI_SERVICE_URL'] as const) {
      if (!process.env[key]?.trim()) {
        throw new Error(`ENV_VALIDATION_FAILED: ${key}`);
      }
    }
  }
  return env;
};

export const validatePlatformServiceEnv = () => validateEnv(baseEnvSchema, databaseEnvSchema, internalServiceEnvSchema);

export const validatePlatformMediaEnv = () => {
  const env = validateEnv(storageEnvSchema);
  if (env.STORAGE_PROVIDER === 'cloudinary' && !env.CLOUDINARY_URL?.trim()) {
    throw new Error('ENV_VALIDATION_FAILED: CLOUDINARY_URL');
  }
  if (env.STORAGE_PROVIDER === 's3') {
    for (const key of ['S3_BUCKET', 'AWS_REGION', 'AWS_ACCESS_KEY_ID', 'AWS_SECRET_ACCESS_KEY'] as const) {
      if (!env[key]?.trim()) {
        throw new Error(`ENV_VALIDATION_FAILED: ${key}`);
      }
    }
  }
  return env;
};

export const validatePlatformNotificationEnv = () => {
  const notificationEnv = validateNotificationDeliveryEnv(
    Boolean(process.env.KAFKA_BROKER?.trim()) || process.env.NODE_ENV === 'production',
  );
  if (notificationEnv.NODE_ENV === 'production' && Number(process.env.DEMO_NOTIFICATION_FAIL_ATTEMPTS || '0') !== 0) {
    throw new Error('Demo notification fault injection is forbidden in production');
  }
  return notificationEnv;
};

