import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { BackgroundJobsModule } from '../../../src/learning-operator/jobs/background-jobs.module.js';
import { BackgroundWorkerReadiness } from '../../../src/learning-operator/jobs/background-worker-readiness.js';
import { AiCapabilityService } from '../../../src/capabilities/ai-capability.service.js';

describe('BackgroundJobsModule readiness registration', () => {
  beforeEach(() => vi.stubEnv('AI_PROCESS_ROLE', 'api'));
  afterEach(() => { vi.unstubAllEnvs(); vi.restoreAllMocks(); vi.useRealTimers(); });

  it('reads external worker evidence for the current generation in an API process', async () => {
    const healthy = vi.spyOn(BackgroundWorkerReadiness.prototype, 'hasHealthyWorker').mockResolvedValue(true);
    const service = new AiCapabilityService({} as never);
    await expect((service as any).backgroundWorkerReady(7)).resolves.toBe(true);
    expect(healthy).toHaveBeenCalledWith(7);
    service.registerBackgroundReadinessProbe(() => false);
    await expect((service as any).backgroundWorkerReady(7)).resolves.toBe(false);
  });

  it('publishes only healthy workers and removes evidence on shutdown', async () => {
    vi.useFakeTimers();
    vi.stubEnv('AI_PROCESS_ROLE', 'worker');
    const heartbeat = vi.spyOn(BackgroundWorkerReadiness.prototype, 'heartbeat').mockResolvedValue(true);
    const remove = vi.spyOn(BackgroundWorkerReadiness.prototype, 'remove').mockResolvedValue(true);
    let ready = true;
    const module = new BackgroundJobsModule({ notifyDue: vi.fn() } as never, undefined, undefined,
      { isReady: () => ready } as never, undefined, undefined,
      { aiRuntimeAuthority: { findUnique: async () => ({ generation: 7, state: 'ACTIVE', backgroundTransportLane: 'KAFKA' }) } } as never);
    await module.onModuleInit();
    await vi.advanceTimersByTimeAsync(5_000);
    expect(heartbeat).toHaveBeenCalledWith(expect.any(String), 7);
    ready = false;
    await vi.advanceTimersByTimeAsync(5_000);
    expect(remove).toHaveBeenCalledWith(expect.any(String), 7);
    await module.onModuleDestroy();
    expect(vi.getTimerCount()).toBe(0);
  });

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
