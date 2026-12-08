import { z } from 'zod';

const normalizedUrl = (fallback?: string) => {
  const schema = z.string().transform((value) => value.trim().replace(/\/+$/u, '')).pipe(z.string().url());
  return fallback ? schema.default(fallback) : schema.optional();
};

const webServerEnvSchema = z.object({
  NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
  GATEWAY_URL: normalizedUrl('http://localhost:8000'),
  NEXT_PUBLIC_GATEWAY_URL: normalizedUrl('http://localhost:8000'),
  AUTH_COOKIE_DOMAIN: z.string().optional(),
  NEXEDU_GRAFANA_URL: normalizedUrl(),
  NEXEDU_PROMETHEUS_URL: normalizedUrl(),
});

export type WebServerEnv = z.infer<typeof webServerEnvSchema>;

let cachedEnv: WebServerEnv | null = null;

export function getWebServerEnv(): WebServerEnv {
  if (cachedEnv) return cachedEnv;
  const parsed = webServerEnvSchema.safeParse({
    NODE_ENV: process.env.NODE_ENV,
    GATEWAY_URL: process.env.GATEWAY_URL || undefined,
    NEXT_PUBLIC_GATEWAY_URL: process.env.NEXT_PUBLIC_GATEWAY_URL || undefined,
    AUTH_COOKIE_DOMAIN: process.env.AUTH_COOKIE_DOMAIN || undefined,
    NEXEDU_GRAFANA_URL: process.env.NEXEDU_GRAFANA_URL || undefined,
    NEXEDU_PROMETHEUS_URL: process.env.NEXEDU_PROMETHEUS_URL || undefined,
  });
  if (!parsed.success) {
    throw new Error('WEB_ENV_VALIDATION_FAILED');
  }
  cachedEnv = parsed.data;
  return cachedEnv;
}
