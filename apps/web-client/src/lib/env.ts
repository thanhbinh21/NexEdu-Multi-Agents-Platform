import { z } from 'zod';

const webServerEnvSchema = z.object({
  NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
  GATEWAY_URL: z.string().url().default('http://localhost:8000'),
  NEXT_PUBLIC_GATEWAY_URL: z.string().url().default('http://localhost:8000'),
  AUTH_COOKIE_DOMAIN: z.string().optional(),
  NEXEDU_GRAFANA_URL: z.string().url().optional(),
  NEXEDU_PROMETHEUS_URL: z.string().url().optional(),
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
