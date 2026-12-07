import { isIP } from 'node:net';
import { Injectable, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { getObservabilityMeter } from '@lms/nestjs-common';
import { getCacheClient } from '@lms/cache';
import { PrismaService } from '../infrastructure/prisma/prisma.service.js';
import { loadAuthorityCapacityPolicy } from '../learning-research/research-scheduling.js';

const SNAPSHOT_INTERVAL_MS = 30_000;
const SNAPSHOT_TIMEOUT_MS = 2_000;
const PERMIT_V1_KEY = 'nexedu:ai:background-worker-permits:v1:{global}';
const PERMIT_V2_PREFIX = 'nexedu:ai:background-worker-permits:v2';

const PROVIDER_ALIASES = new Set([
  'gemini',
  'openrouter',
  'deepseek',
  'groq',
  'vibi',
  'openai-compatible',
]);

export type AiTaskTerminalOutcome = 'completed' | 'failed' | 'cancelled';
export type AiProviderAttemptOutcome = 'settled' | 'unknown' | 'failed' | 'not_sent';

export interface AiRuntimeMetricsSnapshot {
  queueDepth: number;
  queueOldestAgeSeconds: number;
  executionActive: number;
  capacityLimit: number;
  capacityInUse: number | null;
  unknownUnresolvedRequests: number;
  unknownOldestAgeSeconds: number;
  lastSuccessEpochSeconds: number;
}

function isPrivateOtlpEndpoint(value: string | undefined): boolean {
  if (!value?.trim()) return false;
  try {
    const endpoint = new URL(value.trim());
    const host = endpoint.hostname;
    const ip = host.replace(/^\[|\]$/g, '');
    const privateHost = ['localhost', 'otel-collector', 'opentelemetry-collector', '[::1]'].includes(host)
      || (isIP(ip) === 4 && (/^127\./.test(ip) || /^10\./.test(ip) || /^192\.168\./.test(ip) || /^172\.(1[6-9]|2\d|3[01])\./.test(ip)))
      || (isIP(ip) === 6 && /^f[cd]/i.test(ip));
    return privateHost && ['http:', 'https:'].includes(endpoint.protocol)
      && endpoint.pathname === '/' && !endpoint.username && !endpoint.password && !endpoint.search && !endpoint.hash;
  } catch {
    return false;
  }
}

export function isAiTelemetryEnabled(): boolean {
  return isPrivateOtlpEndpoint(process.env.OTEL_EXPORTER_OTLP_ENDPOINT)
    && process.env.OTEL_SDK_DISABLED?.toLowerCase() !== 'true';
}

export function normalizeProviderAlias(provider: string | null | undefined): string {
  const normalized = (provider ?? '').trim().toLowerCase();
  return PROVIDER_ALIASES.has(normalized) ? normalized : 'other';
}

const aiMeter = getObservabilityMeter('nexedu.ai');
const taskTerminalCounter = aiMeter.createCounter('nexedu.ai.task.terminal', {
  unit: '{task}',
  description: 'Terminal outcomes for AI operator and research tasks.',
});
const providerAttemptsCounter = aiMeter.createCounter('nexedu.ai.provider.attempts', {
  unit: '{attempt}',
  description: 'Settled or uncertain AI provider attempt transitions.',
});
const providerDurationHistogram = aiMeter.createHistogram('nexedu.ai.provider.duration', {
  unit: 's',
  description: 'Observed AI provider attempt duration in seconds.',
});

export function recordAiTaskTerminal(outcome: AiTaskTerminalOutcome): void {
  try {
    taskTerminalCounter.add(1, { outcome });
  } catch {
    // Telemetry is best-effort and never blocks business transitions.
  }
}

export function recordAiProviderAttempt(
  provider: string | null | undefined,
  outcome: AiProviderAttemptOutcome,
  durationSeconds?: number,
): void {
  try {
    const attributes = {
      provider_alias: normalizeProviderAlias(provider),
      outcome,
    };
    providerAttemptsCounter.add(1, attributes);
    if (durationSeconds !== undefined && Number.isFinite(durationSeconds) && durationSeconds >= 0) {
      providerDurationHistogram.record(durationSeconds, attributes);
    }
  } catch {
    // Telemetry is best-effort and never blocks provider accounting.
  }
}

export function dedupeUnresolvedUnknownRequests(
  rows: ReadonlyArray<{
    callerService: string;
    requestId: string;
    createdAt: Date;
    routingSnapshot: unknown;
  }>,
  nowMs: number,
): { count: number; oldestAgeSeconds: number } {
  const roots = new Map<string, number>();
  for (const row of rows) {
    const snapshot = row.routingSnapshot && typeof row.routingSnapshot === 'object' && !Array.isArray(row.routingSnapshot)
      ? (row.routingSnapshot as Record<string, unknown>)
      : {};
    const rootId = typeof snapshot.fallbackRootRequestId === 'string' && snapshot.fallbackRootRequestId
      ? snapshot.fallbackRootRequestId
      : row.requestId;
    const key = `${row.callerService}:${rootId}`;
    const createdMs = row.createdAt.getTime();
    const prev = roots.get(key);
    if (prev === undefined || createdMs < prev) roots.set(key, createdMs);
  }
  if (roots.size === 0) return { count: 0, oldestAgeSeconds: 0 };
  const oldestMs = Math.min(...roots.values());
  return {
    count: roots.size,
    oldestAgeSeconds: Math.max(0, Math.floor((nowMs - oldestMs) / 1_000)),
  };
}

@Injectable()
export class AiRuntimeMetricsService implements OnModuleInit, OnModuleDestroy {
  private timer: NodeJS.Timeout | undefined;
  private sampling = false;
  private snapshot: AiRuntimeMetricsSnapshot | null = null;
  private callbacksRegistered = false;

  constructor(private readonly prisma: PrismaService) {}

  onModuleInit(): void {
    if (!isAiTelemetryEnabled()) return;
    this.registerCallbacks();
    void this.refreshSnapshot();
    this.timer = setInterval(() => {
      void this.refreshSnapshot();
    }, SNAPSHOT_INTERVAL_MS);
    this.timer.unref();
  }

  onModuleDestroy(): void {
    if (this.timer) clearInterval(this.timer);
    this.timer = undefined;
  }

  getCachedSnapshot(): AiRuntimeMetricsSnapshot | null {
    return this.snapshot;
  }

  private registerCallbacks(): void {
    if (this.callbacksRegistered) return;
    this.callbacksRegistered = true;

    aiMeter.createObservableGauge('nexedu.ai.queue.depth', {
      unit: '{task}',
      description: 'Queued AI operator and research tasks.',
    }).addCallback((result) => {
      if (this.snapshot) result.observe(this.snapshot.queueDepth);
    });

    aiMeter.createObservableGauge('nexedu.ai.queue.oldest_age', {
      unit: 's',
      description: 'Age in seconds of the oldest queued AI task.',
    }).addCallback((result) => {
      if (this.snapshot) result.observe(this.snapshot.queueOldestAgeSeconds);
    });

    aiMeter.createObservableGauge('nexedu.ai.execution.active', {
      unit: '{task}',
      description: 'Currently active AI operator and research tasks.',
    }).addCallback((result) => {
      if (this.snapshot) result.observe(this.snapshot.executionActive);
    });

    aiMeter.createObservableGauge('nexedu.ai.capacity.limit', {
      unit: '{slot}',
      description: 'Configured background worker permit capacity limit.',
    }).addCallback((result) => {
      if (this.snapshot) result.observe(this.snapshot.capacityLimit);
    });

    aiMeter.createObservableGauge('nexedu.ai.capacity.in_use', {
      unit: '{slot}',
      description: 'Active Redis background worker permits currently held.',
    }).addCallback((result) => {
      if (this.snapshot && this.snapshot.capacityInUse !== null) {
        result.observe(this.snapshot.capacityInUse);
      }
    });

    aiMeter.createObservableGauge('nexedu.ai.provider.unknown', {
      unit: '{request}',
      description: 'Deduped unresolved AI provider requests in UNKNOWN state.',
    }).addCallback((result) => {
      if (this.snapshot) result.observe(this.snapshot.unknownUnresolvedRequests);
    });

    aiMeter.createObservableGauge('nexedu.ai.unknown.oldest_age', {
      unit: 's',
      description: 'Age in seconds of the oldest unresolved UNKNOWN AI provider request.',
    }).addCallback((result) => {
      if (this.snapshot) result.observe(this.snapshot.unknownOldestAgeSeconds);
    });

    aiMeter.createObservableGauge('nexedu.telemetry.snapshot.last_success', {
      unit: 's',
      description: 'Unix epoch seconds of the most recent successful AI runtime snapshot.',
    }).addCallback((result) => {
      if (this.snapshot) {
        result.observe(this.snapshot.lastSuccessEpochSeconds, { capability: 'ai_runtime' });
      }
    });
  }

  async refreshSnapshot(now = new Date()): Promise<AiRuntimeMetricsSnapshot | null> {
    if (this.sampling) return this.snapshot;
    this.sampling = true;
    let timeout: NodeJS.Timeout | undefined;
    try {
      const next = await Promise.race([
        this.readSnapshot(now),
        new Promise<never>((_, reject) => {
          timeout = setTimeout(() => reject(new Error('AI_METRICS_SNAPSHOT_TIMEOUT')), SNAPSHOT_TIMEOUT_MS);
          timeout.unref();
        }),
      ]);
      this.snapshot = next;
      return next;
    } catch {
      // Retain prior snapshot (or null) on error/timeout so freshness indicates stale/unavailable.
      return this.snapshot;
    } finally {
      if (timeout) clearTimeout(timeout);
      this.sampling = false;
    }
  }

  private async readSnapshot(now: Date): Promise<AiRuntimeMetricsSnapshot> {
    const nowMs = now.getTime();
    const [
      opQueuedCount,
      resQueuedCount,
      opOldestQueued,
      resOldestQueued,
      opActiveCount,
      resActiveCount,
      authority,
      unknownRows,
    ] = await Promise.all([
      this.prisma.learningOperatorTask.count({ where: { status: 'QUEUED' } }),
      this.prisma.researchTask.count({ where: { status: 'QUEUED' } }),
      this.prisma.learningOperatorTask.findFirst({
        where: { status: 'QUEUED' },
        orderBy: { acceptedAt: 'asc' },
        select: { acceptedAt: true },
      }),
      this.prisma.researchTask.findFirst({
        where: { status: 'QUEUED' },
        orderBy: { acceptedAt: 'asc' },
        select: { acceptedAt: true },
      }),
      this.prisma.learningOperatorTask.count({
        where: { status: { in: ['RUNNING', 'APPLY_QUEUED', 'VERIFYING'] } },
      }),
      this.prisma.researchTask.count({
        where: { status: { in: ['PLANNING', 'COLLECTING', 'VERIFYING', 'SYNTHESIZING'] } },
      }),
      this.prisma.aiRuntimeAuthority.findUnique({
        where: { id: 'ai' },
        select: { generation: true, capacityPolicy: true, capacityRevision: true },
      }),
      this.prisma.aiProviderRequest.findMany({
        where: { status: 'UNKNOWN' },
        orderBy: { createdAt: 'asc' },
        select: { callerService: true, requestId: true, createdAt: true, routingSnapshot: true },
        take: 500,
      }),
    ]);

    const policy = loadAuthorityCapacityPolicy(authority);
    const capacityLimit = policy.researchSlots + policy.interactiveReservedSlots;
    const capacityInUse = await this.readPermitCount(authority?.generation ?? 1, policy.revision, nowMs);

    const oldestQueuedTimes = [opOldestQueued?.acceptedAt.getTime(), resOldestQueued?.acceptedAt.getTime()]
      .filter((value): value is number => typeof value === 'number' && Number.isFinite(value));
    const queueOldestAgeSeconds = oldestQueuedTimes.length > 0
      ? Math.max(0, Math.floor((nowMs - Math.min(...oldestQueuedTimes)) / 1_000))
      : 0;

    const unknownSummary = dedupeUnresolvedUnknownRequests(unknownRows, nowMs);

    return {
      queueDepth: opQueuedCount + resQueuedCount,
      queueOldestAgeSeconds,
      executionActive: opActiveCount + resActiveCount,
      capacityLimit,
      capacityInUse,
      unknownUnresolvedRequests: unknownSummary.count,
      unknownOldestAgeSeconds: unknownSummary.oldestAgeSeconds,
      lastSuccessEpochSeconds: Math.floor(nowMs / 1_000),
    };
  }

  private async readPermitCount(generation: number, capacityRevision: number, nowMs: number): Promise<number | null> {
    try {
      const client = getCacheClient() as {
        zCount?: (key: string, min: number | string, max: number | string) => Promise<number>;
      } | null;
      if (!client || typeof client.zCount !== 'function') return null;
      const v2TotalKey = `${PERMIT_V2_PREFIX}:{gen:${generation}:cap:${capacityRevision}}:total`;
      const [v2Count, v1Count] = await Promise.all([
        client.zCount(v2TotalKey, nowMs, '+inf'),
        client.zCount(PERMIT_V1_KEY, nowMs, '+inf'),
      ]);
      return Math.max(Number(v2Count) || 0, Number(v1Count) || 0);
    } catch {
      return null;
    }
  }
}
