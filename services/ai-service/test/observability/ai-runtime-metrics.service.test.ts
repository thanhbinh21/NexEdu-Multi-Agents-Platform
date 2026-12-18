import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  AiRuntimeMetricsService,
  dedupeUnresolvedUnknownRequests,
  isAiTelemetryEnabled,
  normalizeProviderAlias,
} from '../../src/observability/ai-runtime-metrics.service.js';

describe('AiRuntimeMetricsService', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('starts no timer and queries no DB when telemetry is disabled', () => {
    vi.stubEnv('OTEL_EXPORTER_OTLP_ENDPOINT', '');
    vi.stubEnv('OTEL_SDK_DISABLED', 'true');
    const prisma = {
      learningOperatorTask: { count: vi.fn(), findFirst: vi.fn() },
      researchTask: { count: vi.fn(), findFirst: vi.fn() },
      aiRuntimeAuthority: { findUnique: vi.fn() },
      aiProviderRequest: { findMany: vi.fn() },
    };

    const service = new AiRuntimeMetricsService(prisma as never);
    service.onModuleInit();

    expect(isAiTelemetryEnabled()).toBe(false);
    expect(service.getCachedSnapshot()).toBeNull();
    expect(prisma.learningOperatorTask.count).not.toHaveBeenCalled();
    expect(prisma.aiProviderRequest.findMany).not.toHaveBeenCalled();
    service.onModuleDestroy();
  });

  it('dedupes unresolved UNKNOWN provider requests by logical root instead of counting all attempts', () => {
    const now = Date.parse('2026-12-06T10:00:00.000Z');
    const summary = dedupeUnresolvedUnknownRequests([
      {
        callerService: 'learning-service',
        requestId: 'req-1',
        createdAt: new Date('2026-12-06T09:58:00.000Z'),
        routingSnapshot: null,
      },
      {
        callerService: 'learning-service',
        requestId: 'req-1-fallback',
        createdAt: new Date('2026-12-06T09:59:00.000Z'),
        routingSnapshot: { fallbackRootRequestId: 'req-1' },
      },
      {
        callerService: 'ai-service',
        requestId: 'req-2',
        createdAt: new Date('2026-12-06T09:59:30.000Z'),
        routingSnapshot: null,
      },
    ], now);

    expect(summary).toEqual({ count: 2, oldestAgeSeconds: 120 });
  });

  it('retains prior snapshot rather than resetting to zero when a snapshot refresh fails', async () => {
    const prisma = {
      $queryRaw: vi.fn().mockResolvedValue([{ lane: 'root', state: 'open', total: 2, oldest: 0 },
        { lane: 'child', state: 'running', total: 1, oldest: 0 }]),
      learningOperatorTask: {
        count: vi.fn().mockResolvedValueOnce(2).mockResolvedValueOnce(1),
        findFirst: vi.fn().mockResolvedValueOnce({ acceptedAt: new Date('2026-12-06T09:59:00.000Z') }),
      },
      researchTask: {
        count: vi.fn().mockResolvedValueOnce(1).mockResolvedValueOnce(1),
        findFirst: vi.fn().mockResolvedValueOnce(null),
      },
      aiRuntimeAuthority: {
        findUnique: vi.fn().mockResolvedValueOnce({ generation: 1, capacityRevision: 1, capacityPolicy: null }),
      },
      aiProviderRequest: {
        findMany: vi.fn().mockResolvedValueOnce([]),
      },
    };

    const service = new AiRuntimeMetricsService(prisma as never);
    const first = await service.refreshSnapshot(new Date('2026-12-06T10:00:00.000Z'));
    expect(first).toMatchObject({
      queueDepth: 3,
      unified: [{ lane: 'root', state: 'open', total: 2, oldest: 0 },
        { lane: 'child', state: 'running', total: 1, oldest: 0 }],
      queueOldestAgeSeconds: 60,
      executionActive: 2,
      capacityLimit: 4,
      unknownUnresolvedRequests: 0,
      unknownOldestAgeSeconds: 0,
    });

    prisma.learningOperatorTask.count.mockRejectedValueOnce(new Error('DB_UNAVAILABLE'));
    const afterFailure = await service.refreshSnapshot(new Date('2026-12-06T10:00:30.000Z'));
    expect(afterFailure).toEqual(first);
  });

  it('normalizes provider aliases to finite allowlist', () => {
    expect(normalizeProviderAlias('DeepSeek')).toBe('deepseek');
    expect(normalizeProviderAlias('unknown-custom-vendor')).toBe('other');
  });
});
