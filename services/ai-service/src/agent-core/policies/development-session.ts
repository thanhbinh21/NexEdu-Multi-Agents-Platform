import { createHash } from 'node:crypto';
import fs from 'node:fs/promises';
import { existsSync, readFileSync } from 'node:fs';
import { agentDevelopmentSessionSchema, type AgentDevelopmentSession } from '@lms/types';
import { QualificationCallBudget, type QualificationBudgetUsageSnapshot } from '../../capabilities/qualification-call-budget.js';

export type DevelopmentSessionRuntime = {
  definition: AgentDevelopmentSession;
  startsAt: number;
  expiresAt: number;
  budget: QualificationCallBudget | undefined;
  withinWindow: (now?: number) => boolean;
  isActive: () => boolean;
  isStopped: () => boolean;
  hasRemainingBudget: () => boolean;
  allows: (actorId: string, now?: number, lane?: 'COMPANION' | 'OPERATOR') => boolean;
  applyRecoverySnapshot: (snapshot: Partial<QualificationBudgetUsageSnapshot>) => void;
  activate: () => void;
  stop: () => void;
};

type DevelopmentSessionBindingRecord = {
  id: string;
  approvalHash: string;
  startsAt: string;
  expiresAt: string | null;
  status: 'ACTIVE' | 'STOPPED';
};

export function computeDevelopmentSessionApprovalHash(
  session: Omit<AgentDevelopmentSession, 'approvalHash'>,
): string {
  const canonical = {
    version: 1,
    id: session.id,
    mode: session.mode,
    startsAt: session.startsAt,
    expiresAt: session.expiresAt,
    ...(session.operational ? { operational: session.operational } : {}),
    allowCompanion: session.allowCompanion,
    allowOperator: session.allowOperator,
    allowApply: session.allowApply,
    ...(session.caps ? { caps: {
      maxPhysicalCalls: session.caps.maxPhysicalCalls,
      maxCountTokens: session.caps.maxCountTokens,
      maxGenerate: session.caps.maxGenerate,
      maxInputTokens: session.caps.maxInputTokens,
      maxOutputTokens: session.caps.maxOutputTokens,
      maxUsdMicros: session.caps.maxUsdMicros,
    } } : {}),
    ...(session.nativeCreate ? { nativeCreate: { maxEffects: session.nativeCreate.maxEffects } } : {}),
  };
  return createHash('sha256')
    .update(`nexedu.agent-development-session.v1\0${JSON.stringify(canonical)}`)
    .digest('hex');
}

export function parseDevelopmentSession(raw: string): DevelopmentSessionRuntime {
  let definition: AgentDevelopmentSession;
  try {
    definition = agentDevelopmentSessionSchema.parse(JSON.parse(raw));
  } catch {
    throw new Error('INVALID_DEVELOPMENT_SESSION');
  }
  const { approvalHash, ...unsigned } = definition;
  if (computeDevelopmentSessionApprovalHash(unsigned) !== approvalHash) {
    throw new Error('INVALID_DEVELOPMENT_SESSION');
  }
  const startsAt = Date.parse(definition.startsAt);
  const expiresAt = definition.expiresAt === null ? Infinity : Date.parse(definition.expiresAt);
  if (!Number.isFinite(startsAt) || Number.isNaN(expiresAt) || expiresAt <= startsAt) {
    throw new Error('INVALID_DEVELOPMENT_SESSION');
  }

  let state: 'UNBOUND' | 'ACTIVE' | 'STOPPED' = 'UNBOUND';
  const budget = definition.caps ? new QualificationCallBudget(
    {
      expiresAtMs: definition.operational ? undefined : expiresAt,
      noRetry: true,
      maxPhysicalCalls: definition.caps.maxPhysicalCalls,
      maxCountTokensCalls: definition.caps.maxCountTokens,
      maxGenerateCalls: definition.caps.maxGenerate,
      maxInputTokens: definition.caps.maxInputTokens,
      maxOutputTokens: definition.caps.maxOutputTokens,
      maxUsdMicros: definition.caps.maxUsdMicros,
      maxDecisionInputTokens: 12_000,
      maxDecisionOutputTokens: definition.caps.maxOutputTokens,
      maxOperatorCalls: 6,
      maxOperatorTools: 8,
      maxCompanionGenerationsPerTurn: 3,
    },
    definition.mode !== 'SAFE_OFF',
  ) : undefined;

  return {
    definition,
    startsAt,
    expiresAt,
    budget,
    withinWindow(now = Date.now()) {
      return now >= startsAt && now < expiresAt;
    },
    isStopped() {
      return state === 'STOPPED';
    },
    isActive() {
      return state === 'ACTIVE';
    },
    hasRemainingBudget() {
      return budget?.hasRemainingBudget() ?? true;
    },
    allows(_actorId: string, now = Date.now(), lane?: 'COMPANION' | 'OPERATOR') {
      if (state !== 'ACTIVE') return false;
      if (lane === 'COMPANION' && !definition.allowCompanion) return false;
      if (lane === 'OPERATOR' && !definition.allowOperator) return false;
      return now >= startsAt && now < expiresAt && (budget?.hasRemainingBudget() ?? true);
    },
    applyRecoverySnapshot(snapshot) {
      budget?.applyRecoverySnapshot(snapshot);
    },
    activate() {
      if (state !== 'STOPPED') state = 'ACTIVE';
    },
    stop() {
      state = 'STOPPED';
    },
  };
}

let cached: { raw: string; session: DevelopmentSessionRuntime } | undefined;

export function developmentSession(): DevelopmentSessionRuntime | undefined {
  const raw = process.env.NEXEDU_AGENT_DEVELOPMENT_SESSION_JSON;
  if (raw === undefined) return undefined;
  if (
    process.env.NEXEDU_AGENT_BROWSER_LIVE_JSON !== undefined
    || process.env.AI_QUALIFICATION_MODE === 'CHECK'
    || process.env.AI_QUALIFICATION_MODE === 'LIVE'
  ) {
    throw new Error('CONFLICTING_DEVELOPMENT_SESSION_MODES');
  }
  if (process.env.NODE_ENV !== 'development' || process.env.AI_PROCESS_ROLE !== 'combined') {
    throw new Error('INVALID_DEVELOPMENT_SESSION_RUNTIME');
  }
  if (cached?.raw !== raw) {
    const session = parseDevelopmentSession(raw);
    if (session.definition.operational && process.env.NEXEDU_DEV_LOOPBACK_ONLY !== 'true') {
      throw new Error('INVALID_DEVELOPMENT_SESSION_RUNTIME');
    }
    cached = { raw, session };
  }
  return cached.session;
}

export function resetDevelopmentSessionCacheForTest(): void {
  cached = undefined;
}

type BindingCacheClient = {
  get?: (key: string) => Promise<string | null>;
  set?: (key: string, value: string, options?: Record<string, unknown>) => Promise<unknown>;
};

export async function reconcileDevelopmentSession(
  prisma: {
    $transaction: <T>(fn: (tx: any) => Promise<T>, options?: Record<string, unknown>) => Promise<T>;
  },
  cache: BindingCacheClient | null | undefined,
  session: DevelopmentSessionRuntime,
  nowMs = Date.now(),
  options: { persistBindingFile?: boolean } = {},
): Promise<{ status: 'ACTIVE' | 'EXPIRED' | 'STOPPED'; recoveredCalls: number; fencedAttempts: number }> {
  const { definition } = session;
  if (!session.withinWindow(nowMs)) {
    session.stop();
    return { status: 'EXPIRED', recoveredCalls: 0, fencedAttempts: 0 };
  }

  const redisKey = `nexedu:ai:dev-session:${definition.id}`;
  const expectedRecord: DevelopmentSessionBindingRecord = {
    id: definition.id,
    approvalHash: definition.approvalHash,
    startsAt: definition.startsAt,
    expiresAt: definition.expiresAt,
    status: 'ACTIVE',
  };

  const needsBindingRefresh = (prior: Partial<DevelopmentSessionBindingRecord>): boolean => {
    if (prior.status === 'STOPPED') {
      session.stop();
      throw new Error('DEVELOPMENT_SESSION_TAMPERED_OR_STOPPED');
    }
    if (prior.approvalHash === definition.approvalHash) {
      return false;
    }
    if (!definition.operational) {
      session.stop();
      throw new Error('DEVELOPMENT_SESSION_TAMPERED_OR_STOPPED');
    }
    return true;
  };

  if (options.persistBindingFile !== false) {
    const dirUrl = new URL('../../../../.tmp/agent1-dev-session/', import.meta.url);
    const fileUrl = new URL(`${definition.id}.json`, dirUrl);
    if (existsSync(fileUrl)) {
      const priorFile = JSON.parse(readFileSync(fileUrl, 'utf8')) as Partial<DevelopmentSessionBindingRecord>;
      if (needsBindingRefresh(priorFile)) {
        await fs.writeFile(fileUrl, JSON.stringify(expectedRecord), { flush: true });
      }
    } else {
      await fs.mkdir(dirUrl, { recursive: true });
      await fs.writeFile(fileUrl, JSON.stringify(expectedRecord), { flag: 'wx', flush: true }).catch(async () => {
        const retry = JSON.parse(await fs.readFile(fileUrl, 'utf8')) as Partial<DevelopmentSessionBindingRecord>;
        if (needsBindingRefresh(retry)) {
          await fs.writeFile(fileUrl, JSON.stringify(expectedRecord), { flush: true });
        }
      });
    }
  }

  if (cache?.get && cache?.set) {
    const rawCached = await cache.get(redisKey);
    if (rawCached) {
      const priorCached = JSON.parse(rawCached) as Partial<DevelopmentSessionBindingRecord>;
      if (needsBindingRefresh(priorCached)) {
        await cache.set(redisKey, JSON.stringify(expectedRecord));
      }
    } else {
      await cache.set(redisKey, JSON.stringify(expectedRecord), definition.operational ? { NX: true } : { NX: true, PXAT: session.expiresAt });
    }
  }

  const startsAtDate = new Date(session.startsAt);
  const settledAtDate = new Date(nowMs);
  const requestScope = definition.operational
    ? { request: { routingSnapshot: { path: ['developmentAuthorizationId'], equals: definition.id } } }
    : {};
  const { fencedAttempts, snapshot } = await prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT id FROM ai_runtime_authorities WHERE id = 'ai' FOR UPDATE`;
    const inFlight = await tx.aiProviderAttempt.findMany({
      where: {
        createdAt: { gte: startsAtDate },
        ...requestScope,
        dispatchState: { in: ['RESERVED', 'DISPATCHING'] },
      },
      select: { id: true, requestRowId: true },
    });

    if (inFlight.length > 0) {
      await tx.aiProviderAttempt.updateMany({
        where: {
          id: { in: inFlight.map((row: { id: string }) => row.id) },
          dispatchState: { in: ['RESERVED', 'DISPATCHING'] },
        },
        data: {
          dispatchState: 'UNKNOWN',
          outcome: 'DEV_SESSION_RESTART_FENCED|CERTAINTY=UNKNOWN',
          settledAt: settledAtDate,
        },
      });
      await tx.aiProviderRequest.updateMany({
        where: {
          id: { in: [...new Set(inFlight.map((row: { requestRowId: string }) => row.requestRowId))] },
          status: { in: ['ADMITTED', 'PENDING', 'RUNNING'] },
        },
        data: { status: 'UNKNOWN' },
      });
    }

    const attempts = definition.operational ? [] : await tx.aiProviderAttempt.findMany({
      where: {
        createdAt: { gte: startsAtDate },
        ...requestScope,
        OR: [
          { dispatchState: { in: ['RESERVED', 'DISPATCHING', 'SETTLED', 'UNKNOWN'] } },
          { reservationId: { not: null } },
          { outcome: 'QUOTA_PENDING' },
        ],
      },
      include: { request: { select: { requestId: true, provider: true } } },
    });

    let calls = 0;
    let countTokensCalls = 0;
    let generateCalls = 0;
    let inputTokens = 0;
    let outputTokens = 0;
    let usdMicros = 0;
    const reserved = { inputTokens: 0, outputTokens: 0, usdMicros: 0 };
    const seenRequestPhases: string[] = [];
    const providerPhaseCalls = { geminiCountTokensCalls: 0, geminiGenerateCalls: 0, openRouterGenerateCalls: 0 };

    for (const attempt of attempts) {
      calls += 1;
      const isOpenRouter = attempt.request?.provider === 'openrouter';
      if (attempt.request?.requestId) {
        seenRequestPhases.push(`${attempt.request.requestId}:${attempt.phase}`);
      }
      if (attempt.phase === 'COUNT_TOKENS') {
        countTokensCalls += 1;
        providerPhaseCalls.geminiCountTokensCalls += 1;
        continue;
      }
      generateCalls += 1;
      if (isOpenRouter) providerPhaseCalls.openRouterGenerateCalls += 1;
      else providerPhaseCalls.geminiGenerateCalls += 1;

      if (attempt.dispatchState === 'SETTLED') {
        inputTokens += attempt.observedInputTokens ?? attempt.reservedInputTokens ?? 0;
        outputTokens += attempt.observedOutputTokens ?? attempt.reservedOutputTokens ?? 0;
        usdMicros += Number(attempt.observedUsdMicros ?? attempt.reservedUsdMicros ?? 0n);
      } else {
        reserved.inputTokens += Math.max(attempt.reservedInputTokens ?? 0, attempt.observedInputTokens ?? 0);
        reserved.outputTokens += Math.max(attempt.reservedOutputTokens ?? 0, attempt.observedOutputTokens ?? 0);
        reserved.usdMicros += Math.max(Number(attempt.reservedUsdMicros ?? 0n), Number(attempt.observedUsdMicros ?? 0n));
      }
    }

    return {
      fencedAttempts: inFlight.length,
      snapshot: {
        calls,
        countTokensCalls,
        generateCalls,
        inputTokens,
        outputTokens,
        usdMicros,
        reserved,
        seenRequestPhases,
        providerPhaseCalls,
      } satisfies Partial<QualificationBudgetUsageSnapshot>,
    };
  }, { timeout: 15_000 });

  session.applyRecoverySnapshot(snapshot);
  session.activate();
  return { status: 'ACTIVE', recoveredCalls: snapshot.calls ?? 0, fencedAttempts };
}
