import { describe, expect, it, vi } from 'vitest';
import { createDependencyMetrics, normalizeDependencyName } from '../../src/http/dependency-metrics';

describe('dependency metrics', () => {
  it('maps configured service hosts to bounded logical dependency names', () => {
    expect(normalizeDependencyName('http://auth-service:3001')).toBe('auth');
    expect(normalizeDependencyName('http://course-service:3002')).toBe('catalog');
    expect(normalizeDependencyName('http://127.0.0.1:3006')).toBe('learning');
    expect(normalizeDependencyName('http://platform-service:3004/internal/notification/email-verification')).toBe('notification');
    expect(normalizeDependencyName('http://localhost:3004/internal/notification/notifications')).toBe('notification');
    expect(normalizeDependencyName('http://platform-service:3004/internal/media/media-assets/readiness')).toBe('media');
    expect(normalizeDependencyName('https://private-host.example/path?token=secret')).toBe('other');
  });

  it('uses only canonical dependency and outcome labels for call transitions', () => {
    const instruments = new Map<string, ReturnType<typeof vi.fn>>();
    const meter = {
      createCounter: vi.fn((name: string) => { const add = vi.fn(); instruments.set(name, add); return { add }; }),
      createHistogram: vi.fn((name: string) => { const record = vi.fn(); instruments.set(name, record); return { record }; }),
    };
    const metrics = createDependencyMetrics(meter as never);

    metrics.attempt('https://attacker.example/path?token=x');
    metrics.retry('auth');
    metrics.breakerOpen('auth', 'not_sent');
    metrics.finish('auth', 'timeout', 0.25, 'unknown');

    expect(instruments.get('nexedu.http.dependency.attempts')!).toHaveBeenCalledWith(1, { dependency: 'other' });
    expect(instruments.get('nexedu.http.dependency.retries')!).toHaveBeenCalledWith(1, { dependency: 'auth' });
    expect(instruments.get('nexedu.http.dependency.breaker_open')!).toHaveBeenCalledWith(1, { dependency: 'auth', effect: 'not_sent' });
    expect(instruments.get('nexedu.http.dependency.duration')!).toHaveBeenCalledWith(0.25,
      { dependency: 'auth', outcome: 'timeout' });
    expect(instruments.get('nexedu.http.dependency.failures')!).toHaveBeenCalledWith(1,
      { dependency: 'auth', outcome: 'timeout' });
    expect(instruments.get('nexedu.http.dependency.timeouts')!).toHaveBeenCalledWith(1, { dependency: 'auth', effect: 'unknown' });
  });
});
