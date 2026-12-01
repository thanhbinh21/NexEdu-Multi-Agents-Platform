import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { BackgroundJobsModule } from '../../../src/learning-operator/jobs/background-jobs.module.js';

describe('BackgroundJobsModule readiness registration', () => {
  beforeEach(() => vi.stubEnv('AI_PROCESS_ROLE', 'api'));
  afterEach(() => vi.unstubAllEnvs());

  it('does not register a local background-worker probe in API-only role', () => {
    const registerProbe = vi.fn(() => () => undefined);
    const module = new BackgroundJobsModule(
      { notifyDue: vi.fn() } as never,
      undefined,
      undefined,
      undefined,
      { registerBackgroundReadinessProbe: registerProbe } as never,
    );

    module.onModuleInit();

    expect(registerProbe).not.toHaveBeenCalled();
  });

  it('keeps a readiness probe for a dispatcher process', () => {
    vi.stubEnv('AI_PROCESS_ROLE', 'dispatcher');
    const registerProbe = vi.fn((probe: () => boolean) => {
      registeredProbe = probe;
      return () => undefined;
    });
    let registeredProbe: (() => boolean) | undefined;
    const module = new BackgroundJobsModule(
      { notifyDue: vi.fn(), isReady: () => false } as never,
      undefined,
      undefined,
      undefined,
      { registerBackgroundReadinessProbe: registerProbe } as never,
    );

    module.onModuleInit();

    expect(registerProbe).toHaveBeenCalledOnce();
    expect(registeredProbe?.()).toBe(false);
  });
});
