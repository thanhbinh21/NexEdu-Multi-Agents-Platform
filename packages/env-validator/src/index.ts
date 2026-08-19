import { z } from 'zod';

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

// JWT (chi auth-service)
const jwtEnvSchema = z.object({
  JWT_SECRET: z.string().min(32, 'JWT_SECRET must be at least 32 characters'),
  JWT_ACCESS_EXPIRY: z.string().default('15m'),
  JWT_REFRESH_EXPIRY: z.string().default('7d'),
});

// VNPay (Phase 13-14 - payment-service)
const vnpayEnvSchema = z.object({
  VNPAY_TMN_CODE: z.string().min(1, 'VNPAY_TMN_CODE is required'),
  VNPAY_HASH_SECRET: z.string().min(1, 'VNPAY_HASH_SECRET is required'),
  VNPAY_URL: z.string().url('VNPAY_URL must be valid URL'),
  VNPAY_RETURN_URL: z.string().url('VNPAY_RETURN_URL must be valid URL'),
  VNPAY_IPN_URL: z.string().url('VNPAY_IPN_URL must be valid URL').optional(),
  PAYMENT_CURRENCY: z.string().default('VND'),
  PAYMENT_TIMEOUT: z.string().default('15'),
  PAYMENT_VERSION: z.string().default('2.1.0'),
  PAYMENT_COMMAND: z.string().default('pay'),
  PAYMENT_LOCALE: z.string().default('vn'),
  PAYMENT_ORDER_TYPE: z.string().default('other'),
  PAYMENT_INSTRUCTOR_SHARE_RATIO: z
    .string()
    .refine((value) => {
      const n = Number(value);
      return Number.isFinite(n) && n > 0 && n < 1;
    }, 'PAYMENT_INSTRUCTOR_SHARE_RATIO must be a number between 0 and 1')
    .default('0.7'),
});

// Service discovery noi bo (payment -> course de verify price)
const internalServiceEnvSchema = z.object({
  COURSE_SERVICE_URL: z.string().url('COURSE_SERVICE_URL must be valid URL').optional(),
  AUTH_SERVICE_URL: z.string().url('AUTH_SERVICE_URL must be valid URL').optional(),
  NOTIFICATION_SERVICE_URL: z.string().url('NOTIFICATION_SERVICE_URL must be valid URL').optional(),
  WEB_APP_URL: z.string().url('WEB_APP_URL must be valid URL').optional(),
  INTERNAL_SERVICE_SECRET: z.string().min(1, 'INTERNAL_SERVICE_SECRET is required'),
});

// Storage (Phase 6 - media-service)
const storageEnvSchema = z.object({
  STORAGE_PROVIDER: z.enum(['local', 's3', 'cloudinary']).default('local'),
  CLOUDINARY_URL: z.string().url('CLOUDINARY_URL must be valid URL').optional(),
});

// SMTP (Phase 11.1 - notification-service)
const smtpEnvSchema = z.object({
  SMTP_HOST: z.string().optional(),
  SMTP_PORT: z.coerce.number().optional(),
  SMTP_USER: z.string().optional(),
  SMTP_PASS: z.string().optional(),
  SMTP_FROM: z.string().optional(),
});

/**
 * Xac thuc env vars voi cac schema Zod da merge
 * @throws {Error} Neu xac thuc that bai
 */
export function validateEnv<T extends z.ZodRawShape>(
  ...schemas: z.ZodObject<any>[]
): z.infer<z.ZodObject<T>> {
  const mergedSchema = schemas.reduce((acc, schema) => acc.merge(schema), z.object({}));

  const parsed = mergedSchema.safeParse(process.env);

  if (!parsed.success) {
    console.error('Xac thuc bien moi truong that bai:');
    console.error(JSON.stringify(parsed.error.format(), null, 2));
    throw new Error('Bien moi truong khong hop le. Kiem tra log phia tren.');
  }

  return parsed.data as z.infer<z.ZodObject<T>>;
}

// Export schemas de tai su dung
export const envSchemas = {
  base: baseEnvSchema,
  kafka: kafkaEnvSchema,
  redis: redisEnvSchema,
  cacheRedis: cacheRedisEnvSchema,
  database: databaseEnvSchema,
  jwt: jwtEnvSchema,
  vnpay: vnpayEnvSchema,
  storage: storageEnvSchema,
  internalService: internalServiceEnvSchema,
};

// Helper functions for common service patterns
export const validateAuthServiceEnv = () =>
  validateEnv(baseEnvSchema, databaseEnvSchema, redisEnvSchema, jwtEnvSchema, internalServiceEnvSchema);

// Course-service: Kafka consumer + Upstash Redis cache
export const validateCourseServiceEnv = () =>
  validateEnv(
    baseEnvSchema,
    databaseEnvSchema,
    kafkaEnvSchema.partial(),
    cacheRedisEnvSchema,
    internalServiceEnvSchema,
  );

export const validatePaymentServiceEnv = () =>
  validateEnv(
    baseEnvSchema,
    databaseEnvSchema,
    kafkaEnvSchema,
    vnpayEnvSchema,
    internalServiceEnvSchema,
  );

// Media-service: Storage provider; service hiện không có cache consumer
export const validateMediaServiceEnv = () =>
  validateEnv(baseEnvSchema, databaseEnvSchema, storageEnvSchema);

export const validateNotificationServiceEnv = () =>
  validateEnv(
    baseEnvSchema,
    databaseEnvSchema,
    kafkaEnvSchema,
    internalServiceEnvSchema,
    smtpEnvSchema,
  );

