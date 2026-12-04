import { afterEach, describe, expect, it, vi } from 'vitest';
import { serviceBodyHash } from '@lms/nestjs-common';
import { AGENT_OPERATIONAL_DEVELOPMENT_APPROVAL } from '@lms/types';
import {
  computeDevelopmentSessionApprovalHash,
  developmentSession,
  parseDevelopmentSession,
  reconcileDevelopmentSession,
} from '../../../src/agent-core/policies/development-session.js';
import { QualificationCallLimitError } from '../../../src/capabilities/qualification-call-budget.js';

afterEach(() => {
  vi.unstubAllEnvs();
});

const baseGrantInput = {
  version: 1 as const,
  id: 'a1b2c3d4-1111-4111-8111-111111111111',
  mode: 'INFERENCE_READY' as const,
  startsAt: '2026-11-20T08:00:00.000Z',
  expiresAt: '2026-11-20T16:00:00.000Z',
  allowCompanion: true,
  allowOperator: true,
  allowApply: false,
  caps: {
    maxPhysicalCalls: 4,
    maxCountTokens: 2,
    maxGenerate: 2,
    maxInputTokens: 20_000,
    maxOutputTokens: 5_000,
    maxUsdMicros: 1_000,
  },
};

function makeSignedGrant(overrides: Partial<typeof baseGrantInput> & { nativeCreate?: { maxEffects: number } } = {}) {
  const payload = { ...baseGrantInput, ...overrides };
  return {
    ...payload,
    approvalHash: computeDevelopmentSessionApprovalHash(payload),
  };
}

describe('DevelopmentSession & Zero-Migration AI Journal Recovery', () => {
  it('bounds a pricing-agnostic evaluation by calls, tokens and time without a dollar ceiling', () => {
    const { maxUsdMicros: _legacyCeiling, ...caps } = baseGrantInput.caps;
    const payload = { ...baseGrantInput, caps: { ...caps, maxOutputTokens: 40_000 } };
    const session = parseDevelopmentSession(JSON.stringify({ ...payload, approvalHash: computeDevelopmentSessionApprovalHash(payload) }));
    expect(session.budget?.limits).toMatchObject({ maxPhysicalCalls: 4, maxInputTokens: 20_000, maxOutputTokens: 40_000 });
    expect(session.budget?.limits.maxUsdMicros).toBeUndefined();
    expect(session.budget?.limits.maxDecisionOutputTokens).toBeGreaterThanOrEqual(8_000);
  });
  it('restores the same non-expiring authorization without evaluation meter or cross-scope fencing', async () => {
    const approval = AGENT_OPERATIONAL_DEVELOPMENT_APPROVAL;
    const route = { projectId: approval.projectId, model: 'gemini-3.5-flash-lite' as const };
    const { caps: _evaluationCaps, ...base } = baseGrantInput;
    const payload = { ...base, id: approval.id, mode: 'CREATE_AUTHORIZED' as const,
      allowApply: true, expiresAt: null, operational: { companion: { ...route, ...approval.companion }, operator: { ...route, ...approval.operator } } };
    const raw = JSON.stringify({ ...payload, approvalHash: computeDevelopmentSessionApprovalHash(payload) });
    const session = parseDevelopmentSession(raw);
    const now = Date.parse('2027-11-21T10:00:00.000Z');
    expect(session.allows('learner-1', now, 'OPERATOR')).toBe(false);
    const findMany = vi.fn().mockResolvedValue([]);
    const cache = { get: vi.fn().mockResolvedValue(null), set: vi.fn().mockResolvedValue('OK') };
    const prisma = { $transaction: async (run: (tx: any) => any) => run({ $queryRaw: vi.fn(), aiProviderAttempt: { findMany } }) };
    await reconcileDevelopmentSession(prisma, cache, session, now, { persistBindingFile: false });
    expect(cache.set).toHaveBeenCalledWith(expect.any(String), expect.any(String), { NX: true });
    expect(findMany).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ where: expect.objectContaining({
      request: { routingSnapshot: { path: ['developmentAuthorizationId'], equals: payload.id } },
    }) }));
    expect(session.budget).toBeUndefined();
    expect(session.allows('learner-1', now, 'OPERATOR')).toBe(true);
    expect(session.allows('learner-2', now, 'OPERATOR')).toBe(true);
    const finite = parseDevelopmentSession(JSON.stringify(makeSignedGrant()));
    finite.activate();
    expect(finite.allows('learner-2', Date.parse('2026-11-20T10:00:00.000Z'), 'OPERATOR')).toBe(true);
  });

  it('refreshes active operational binding when approvalHash changes while keeping STOPPED and finite hash checks fail-closed', async () => {
    const approval = AGENT_OPERATIONAL_DEVELOPMENT_APPROVAL;
    const route = { projectId: approval.projectId, model: 'gemini-3.5-flash-lite' as const };
    const { caps: _evaluationCaps, ...base } = baseGrantInput;
    const operationalPayload = {
      ...base,
      id: approval.id,
      mode: 'CREATE_AUTHORIZED' as const,
      allowApply: true,
      expiresAt: null,
      operational: { companion: { ...route, ...approval.companion }, operator: { ...route, ...approval.operator } },
    };
    const operationalHash = computeDevelopmentSessionApprovalHash(operationalPayload);
    const operationalSession = parseDevelopmentSession(JSON.stringify({ ...operationalPayload, approvalHash: operationalHash }));
    const now = Date.parse('2027-11-21T10:00:00.000Z');
    const prisma = {
      $transaction: async (run: (tx: any) => any) => run({
        $queryRaw: vi.fn(),
        aiProviderAttempt: { findMany: vi.fn().mockResolvedValue([]) },
      }),
    };

    const activeStaleCache = {
      get: vi.fn().mockResolvedValue(JSON.stringify({
        id: operationalPayload.id,
        approvalHash: 'stale-hash-before-allowlist-removal',
        startsAt: operationalPayload.startsAt,
        expiresAt: null,
        status: 'ACTIVE',
      })),
      set: vi.fn().mockResolvedValue('OK'),
    };
    const reconciled = await reconcileDevelopmentSession(prisma, activeStaleCache, operationalSession, now, { persistBindingFile: false });
    expect(reconciled.status).toBe('ACTIVE');
    expect(operationalSession.isActive()).toBe(true);
    expect(activeStaleCache.set).toHaveBeenCalledWith(
      `nexedu:ai:dev-session:${operationalPayload.id}`,
      JSON.stringify({
        id: operationalPayload.id,
        approvalHash: operationalHash,
        startsAt: operationalPayload.startsAt,
        expiresAt: null,
        status: 'ACTIVE',
      }),
    );

    const stoppedOperational = parseDevelopmentSession(JSON.stringify({ ...operationalPayload, approvalHash: operationalHash }));
    const stoppedCache = {
      get: vi.fn().mockResolvedValue(JSON.stringify({
        id: operationalPayload.id,
        approvalHash: operationalHash,
        startsAt: operationalPayload.startsAt,
        expiresAt: null,
        status: 'STOPPED',
      })),
      set: vi.fn().mockResolvedValue('OK'),
    };
    await expect(
      reconcileDevelopmentSession(prisma, stoppedCache, stoppedOperational, now, { persistBindingFile: false }),
    ).rejects.toThrow('DEVELOPMENT_SESSION_TAMPERED_OR_STOPPED');
    expect(stoppedOperational.isStopped()).toBe(true);

    const finiteGrant = makeSignedGrant();
    const finiteSession = parseDevelopmentSession(JSON.stringify(finiteGrant));
    const mismatchedFiniteCache = {
      get: vi.fn().mockResolvedValue(JSON.stringify({
        id: finiteGrant.id,
        approvalHash: 'tampered-finite-hash',
        startsAt: finiteGrant.startsAt,
        expiresAt: finiteGrant.expiresAt,
        status: 'ACTIVE',
      })),
      set: vi.fn().mockResolvedValue('OK'),
    };
    await expect(
      reconcileDevelopmentSession(prisma, mismatchedFiniteCache, finiteSession, Date.parse('2026-11-20T10:00:00.000Z'), { persistBindingFile: false }),
    ).rejects.toThrow('DEVELOPMENT_SESSION_TAMPERED_OR_STOPPED');
    expect(finiteSession.isStopped()).toBe(true);
  });
  it('validates approvalHash and rejects tampered or expired development grants', () => {
    const valid = makeSignedGrant();
    const session = parseDevelopmentSession(JSON.stringify(valid));
    expect(session.definition.id).toBe(valid.id);
    expect(session.withinWindow(Date.parse('2026-11-20T10:00:00.000Z'))).toBe(true);
    expect(session.withinWindow(Date.parse('2026-11-20T17:00:00.000Z'))).toBe(false);

    expect(() => parseDevelopmentSession(JSON.stringify({
      ...valid,
      caps: { ...valid.caps, maxPhysicalCalls: 99 },
    }))).toThrow('INVALID_DEVELOPMENT_SESSION');

    expect(() => parseDevelopmentSession(JSON.stringify({
      ...valid,
      expiresAt: '2026-11-20T07:00:00.000Z',
    }))).toThrow('INVALID_DEVELOPMENT_SESSION');
  });

  it('refuses coexistence with browserLiveSession', () => {
    const grant = makeSignedGrant();
    vi.stubEnv('NODE_ENV', 'development');
    vi.stubEnv('AI_PROCESS_ROLE', 'combined');
    vi.stubEnv('NEXEDU_AGENT_DEVELOPMENT_SESSION_JSON', JSON.stringify(grant));
    vi.stubEnv('NEXEDU_AGENT_BROWSER_LIVE_JSON', JSON.stringify({
      id: 'b2b2b2b2-2222-4222-8222-222222222222',
      actorId: 'learner-1',
      startsAt: '2026-11-20T08:00:00.000Z',
      expiresAt: '2026-11-20T08:30:00.000Z',
      companion: { model: 'gemini-3.5-flash-lite', projectId: 'proj-abc-123', profileVersion: 'p1', termsVersion: 't1' },
      publicRoadmapIds: ['roadmap.sql'],
      maxCount: 2,
      maxGenerate: 2,
      maxInputTokens: 10000,
      maxOutputTokens: 2000,
      maxUsdMicros: 500,
    }));
    expect(() => developmentSession()).toThrow('CONFLICTING_DEVELOPMENT_SESSION_MODES');
  });

  it('fences stale in-flight attempts to UNKNOWN without releasing budget and reconstructs remaining allowance from AiProviderAttempt', async () => {
    const grant = makeSignedGrant();
    const session = parseDevelopmentSession(JSON.stringify(grant));
    const nowMs = Date.parse('2026-11-20T10:00:00.000Z');
    const preSessionDate = new Date('2026-11-20T07:55:00.000Z');
    const inSessionDate = new Date('2026-11-20T09:00:00.000Z');

    const attempts: any[] = [
      // Historical pre-session settled call must NOT consume current session allowance
      {
        id: 'att-old',
        attemptId: 'att-old-1',
        phase: 'GENERATE',
        dispatchState: 'SETTLED',
        reservationId: 'res-old',
        reservedInputTokens: 9000,
        observedInputTokens: 9000,
        reservedOutputTokens: 2000,
        observedOutputTokens: 2000,
        reservedUsdMicros: 500n,
        observedUsdMicros: 500n,
        outcome: 'OK',
        settledAt: preSessionDate,
        createdAt: preSessionDate,
        requestRowId: 'req-old',
        request: { id: 'req-old', requestId: '11111111-1111-4111-8111-111111111110', status: 'SETTLED', provider: 'gemini' },
      },
      // In-session settled call (1 GENERATE)
      {
        id: 'att-1',
        attemptId: 'att-uuid-1',
        phase: 'GENERATE',
        dispatchState: 'SETTLED',
        reservationId: 'res-1',
        reservedInputTokens: 1000,
        observedInputTokens: 800,
        reservedOutputTokens: 500,
        observedOutputTokens: 300,
        reservedUsdMicros: 100n,
        observedUsdMicros: 60n,
        outcome: 'OK',
        settledAt: inSessionDate,
        createdAt: inSessionDate,
        requestRowId: 'req-1',
        request: { id: 'req-1', requestId: '11111111-1111-4111-8111-111111111111', status: 'SETTLED', provider: 'gemini' },
      },
      // In-session mid-flight DISPATCHING call before process restart -> must fence to UNKNOWN + reserve worst-case
      {
        id: 'att-2',
        attemptId: 'att-uuid-2',
        phase: 'GENERATE',
        dispatchState: 'DISPATCHING',
        reservationId: 'res-2',
        reservedInputTokens: 2000,
        observedInputTokens: 2500, // OVER_RESERVATION worst case must take max(2000, 2500)
        reservedOutputTokens: 1000,
        observedOutputTokens: null,
        reservedUsdMicros: 200n,
        observedUsdMicros: 250n,
        outcome: null,
        settledAt: null,
        createdAt: inSessionDate,
        requestRowId: 'req-2',
        request: { id: 'req-2', requestId: '22222222-2222-4222-8222-222222222222', status: 'RUNNING', provider: 'gemini' },
      },
      // Pre-dispatch NOT_SENT with no reservation must NOT count as physical call
      {
        id: 'att-3',
        attemptId: 'att-uuid-3',
        phase: 'GENERATE',
        dispatchState: 'NOT_SENT',
        reservationId: null,
        reservedInputTokens: null,
        observedInputTokens: null,
        reservedOutputTokens: null,
        observedOutputTokens: null,
        reservedUsdMicros: 0n,
        observedUsdMicros: null,
        outcome: 'GEMINI_PRE_DISPATCH_PROVIDER_HOLD',
        settledAt: inSessionDate,
        createdAt: inSessionDate,
        requestRowId: 'req-3',
        request: { id: 'req-3', requestId: '33333333-3333-4333-8333-333333333333', status: 'FAILED', provider: 'gemini' },
      },
    ];

    const tx = {
      $queryRaw: vi.fn(async () => [{ id: 'ai' }]),
      aiProviderAttempt: {
        findMany: vi.fn(async ({ where }: any) => {
          return attempts.filter((row) => {
            if (where.createdAt?.gte && row.createdAt < where.createdAt.gte) return false;
            if (where.dispatchState?.in && !where.dispatchState.in.includes(row.dispatchState)) return false;
            if (where.OR) {
              return where.OR.some((cond: any) => {
                if (cond.dispatchState?.in) return cond.dispatchState.in.includes(row.dispatchState);
                if (cond.reservationId?.not === null) return row.reservationId !== null;
                if (cond.outcome) return row.outcome === cond.outcome;
                return false;
              });
            }
            return true;
          });
        }),
        updateMany: vi.fn(async ({ where, data }: any) => {
          let count = 0;
          for (const row of attempts) {
            if (where.id?.in?.includes(row.id) && where.dispatchState?.in?.includes(row.dispatchState)) {
              Object.assign(row, data);
              count += 1;
            }
          }
          return { count };
        }),
      },
      aiProviderRequest: {
        updateMany: vi.fn(async ({ where, data }: any) => {
          let count = 0;
          for (const row of attempts) {
            if (where.id?.in?.includes(row.requestRowId) && where.status?.in?.includes(row.request.status)) {
              row.request.status = data.status;
              count += 1;
            }
          }
          return { count };
        }),
      },
    };
    const prisma: any = {
      $transaction: vi.fn(async (fn: any) => fn(tx)),
    };

    const cacheStore = new Map<string, string>();
    const cache = {
      get: vi.fn(async (key: string) => cacheStore.get(key) ?? null),
      set: vi.fn(async (key: string, val: string) => {
        if (cacheStore.has(key)) return null;
        cacheStore.set(key, val);
        return 'OK';
      }),
    };

    await reconcileDevelopmentSession(prisma, cache, session, nowMs, { persistBindingFile: false });

    // Stale DISPATCHING attempt was fenced to UNKNOWN without releasing reservation
    expect(attempts[2].dispatchState).toBe('UNKNOWN');
    expect(attempts[2].outcome).toBe('DEV_SESSION_RESTART_FENCED|CERTAINTY=UNKNOWN');
    expect(attempts[2].request.status).toBe('UNKNOWN');

    // Remaining budget reflects 2 GENERATE calls (used=60 + reserved=250 = 310 usdMicros out of 1000)
    expect(session.budget.physicalCalls).toBe(2);
    expect(session.budget.generateCalls).toBe(2); // cap maxGenerate is 2!

    // No-retry prevents replaying request req-2 phase GENERATE
    const replayReq = {
      requestId: '22222222-2222-4222-8222-222222222222',
      purpose: 'companion-text' as const,
      provenance: { source: 'SYSTEM' as const },
      inputHash: serviceBodyHash({ text: 'hi' }),
      inputSchema: 'companion.generation.v1',
      dataPolicy: 'GENERAL' as const,
      consent: { termsVersion: 't', profileVersion: 'p', accepted: true as const },
      input: { text: 'hi' },
      options: { maxOutputTokens: 100 },
      deadlineAt: '2026-11-20T12:00:00.000Z',
    };
    expect(() => session.budget.reserve(replayReq, 'GENERATE', { inputTokens: 100, outputTokens: 100, usdMicros: 50 }, nowMs))
      .toThrow(QualificationCallLimitError);

    // CountTokens still has remaining slots (2 allowed, 0 used), so 2 COUNT_TOKENS calls succeed, 3rd fails
    const ctReq1 = { ...replayReq, requestId: '44444444-4444-4444-8444-444444444444' };
    const ctReq2 = { ...replayReq, requestId: '55555555-5555-4555-8555-555555555555' };
    const ctReq3 = { ...replayReq, requestId: '66666666-6666-4666-8666-666666666666' };
    expect(() => session.budget.reserve(ctReq1, 'COUNT_TOKENS', { inputTokens: 0, outputTokens: 0, usdMicros: 0 }, nowMs)).not.toThrow();
    expect(() => session.budget.reserve(ctReq2, 'COUNT_TOKENS', { inputTokens: 0, outputTokens: 0, usdMicros: 0 }, nowMs)).not.toThrow();
    expect(() => session.budget.reserve(ctReq3, 'COUNT_TOKENS', { inputTokens: 0, outputTokens: 0, usdMicros: 0 }, nowMs)).toThrow(QualificationCallLimitError);
  });
});
