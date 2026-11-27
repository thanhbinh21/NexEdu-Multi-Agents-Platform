import { metrics, type Meter } from '@opentelemetry/api';

const DEPENDENCIES = new Set(['ai', 'auth', 'catalog', 'learning', 'media', 'mux', 'notification', 'payment', 'platform']);
const SERVICE_HOSTS: Record<string, string> = {
  'ai-service': 'ai',
  'auth-service': 'auth',
  'catalog-service': 'catalog',
  'course-service': 'catalog',
  'learning-service': 'learning',
  'payment-service': 'payment',
  'api.mux.com': 'mux',
};
const LOCAL_SERVICE_PORTS: Record<string, string> = {
  '3001': 'auth', '3002': 'catalog', '3003': 'payment', '3006': 'learning', '3007': 'ai',
};

export function normalizeDependencyName(input: string | URL): string {
  let url: URL;
  try { url = new URL(input); } catch { return 'other'; }
  const hostname = url.hostname.toLowerCase();
  const loopback = ['localhost', '127.0.0.1', '[::1]'].includes(hostname);
  if (hostname === 'platform-service' || (loopback && url.port === '3004')) {
    return /^\/(?:internal\/)?(media|notification)(?:\/|$)/.exec(url.pathname)?.[1] ?? 'platform';
  }
  return SERVICE_HOSTS[hostname]
    || (DEPENDENCIES.has(hostname) ? hostname : undefined)
    || (loopback ? LOCAL_SERVICE_PORTS[url.port] : undefined)
    || 'other';
}

export type DependencyMetricOutcome = 'success' | 'http_error' | 'transport_error' | 'timeout' | 'aborted' | 'unknown';
type DependencyMetricEffect = 'not_sent' | 'unknown';

export function createDependencyMetrics(meter: Meter = metrics.getMeter('nexedu.http')) {
  const attempts = meter.createCounter('nexedu.http.dependency.attempts', { unit: '{attempt}' });
  const failures = meter.createCounter('nexedu.http.dependency.failures', { unit: '{call}' });
  const timeouts = meter.createCounter('nexedu.http.dependency.timeouts', { unit: '{call}' });
  const retries = meter.createCounter('nexedu.http.dependency.retries', { unit: '{retry}' });
  const breakerOpen = meter.createCounter('nexedu.http.dependency.breaker_open', { unit: '{call}' });
  const duration = meter.createHistogram('nexedu.http.dependency.duration', { unit: 's' });
  const dependency = (value: string) => DEPENDENCIES.has(value) ? value : 'other';
  return {
    attempt: (value: string) => attempts.add(1, { dependency: dependency(value) }),
    retry: (value: string) => retries.add(1, { dependency: dependency(value) }),
    breakerOpen: (value: string, effect: DependencyMetricEffect = 'not_sent') => breakerOpen.add(1, { dependency: dependency(value), effect }),
    finish: (value: string, outcome: DependencyMetricOutcome, seconds: number, effect: DependencyMetricEffect = 'unknown') => {
      const attributes = { dependency: dependency(value), outcome };
      duration.record(seconds, attributes);
      if (outcome !== 'success') failures.add(1, attributes);
      if (outcome === 'timeout') timeouts.add(1, { dependency: dependency(value), effect });
    },
  };
}

export const dependencyMetrics = createDependencyMetrics();
