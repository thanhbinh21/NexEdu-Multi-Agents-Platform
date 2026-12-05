import { describe, expect, it, vi } from 'vitest';
import { serviceBodyHash } from '@lms/nestjs-common';
import { UnifiedRunLedger } from '../../src/agent-core/unified-run.js';

// Unit transaction model; real PostgreSQL/CAS enforcement is a separate runtime gate.
function fixture() {
  const run = { id: 'run-1', ownerId: 'learner-1', revision: 1, workflowEpoch: 1, status: 'RUNNING',
    deadlineAt: new Date(Date.now() + 60_000), tombstonedAt: null, maxGenerates: 2, reservedGenerates: 0, usedGenerates: 0, sessionId: null };
  const steps: any[] = [];
  const apply = (row: any, data: any) => { for (const [key, value] of Object.entries(data)) {
    if (value && typeof value === 'object' && 'increment' in value) row[key] += (value as any).increment;
    else if (value && typeof value === 'object' && 'decrement' in value) row[key] -= (value as any).decrement;
    else row[key] = value;
  } return row; };
  const tx = { $queryRaw: vi.fn(), aiUnifiedRun: { findUnique: vi.fn(async () => run), update: vi.fn(async ({ data }) => apply(run, data)) },
    aiRunStepReservation: {
      findUnique: vi.fn(async ({ where }) => steps.find(step => where.providerRequestId ? step.providerRequestId === where.providerRequestId
        : where.id ? step.id === where.id : step.runId === where.runId_logicalStepId.runId && step.logicalStepId === where.runId_logicalStepId.logicalStepId) ?? null),
      create: vi.fn(async ({ data }) => { const row = { ...data }; steps.push(row); return row; }),
      updateMany: vi.fn(async ({ where, data }) => { const row = steps.find(step => step.id === where.id && step.status === where.status);
        if (!row) return { count: 0 }; apply(row, data); return { count: 1 }; }),
    },
  };
  const db = { ...tx, $transaction: async (fn: any) => fn(tx) };
  return { run, steps, db, ledger: new UnifiedRunLedger(db as any) };
}
const intent = { requestId: 'request-1', runId: 'run-1', logicalStepId: 'main.1', ownerId: 'learner-1', runRevision: 1, workflowEpoch: 1 };

describe('Unified aggregate inference reservations', () => {
  it('reconciles an owned failed Coach request from original settled CPM usage once without resuming the session', async () => {
    const { ledger, run, steps, db } = fixture();
    Object.assign(run, { conversationId: 'conversation-1', turnId: 'turn-1', purpose: 'STUDY', sessionId: null });
    await ledger.reserveInference(intent);
    await ledger.settleInference(intent.requestId, 'UNKNOWN');
    Object.assign(run, { status: 'UNKNOWN', sessionId: 'session-1' });
    const session = { id: 'session-1', ownerId: intent.ownerId, conversationId: 'conversation-1', status: 'CANCELLED', reservedGenerates: 1, usedGenerates: 1 };
    const turn = { id: 'turn-1', ownerId: intent.ownerId, conversationId: 'conversation-1', status: 'UNKNOWN', dispatchState: 'UNKNOWN' };
    const provider = { status: 'FAILED', inputHash: steps[0].requestHash, result: { reason: 'PROVIDER_RESPONSE_INVALID', usage: { inputTokens: 29, outputTokens: 31 } },
      attempts: [{ phase: 'GENERATE', dispatchState: 'SETTLED', observedInputTokens: 29, observedOutputTokens: 31 }] };
    const apply = (row: any, data: any) => { for (const [key, value] of Object.entries(data)) {
      if (value && typeof value === 'object' && 'increment' in value) row[key] += (value as any).increment;
      else if (value && typeof value === 'object' && 'decrement' in value) row[key] -= (value as any).decrement;
      else row[key] = value;
    } return row; };
    Object.assign(db.aiRunStepReservation, { findMany: async () => steps });
    const extra = { aiProviderRequest: { findUnique: async () => provider },
      aiStudySession: { findUnique: async () => session, update: async ({ data }: any) => apply(session, data) },
      learningCompanionTurn: { findUnique: async () => turn, update: async ({ data }: any) => apply(turn, data) } };
    // The transaction stub must expose the same stores as the production transaction.
    const originalTransaction = db.$transaction;
    db.$transaction = (fn: any) => originalTransaction((tx: any) => fn(Object.assign(tx, extra)));
    const reconcile = () => ledger.reconcileKnownStudyFailure(intent.ownerId, 'conversation-1', 'turn-1');
    for (const mutation of [() => { provider.inputHash = 'foreign-hash'; },
      () => { provider.attempts[0].dispatchState = 'UNKNOWN'; },
      () => { provider.attempts[0].observedOutputTokens = -1; }]) {
      const saved = structuredClone(provider); mutation();
      expect(await reconcile()).toBe(false);
      Object.assign(provider, saved);
      expect(run.reservedGenerates).toBe(1);
    }
    expect(await ledger.reconcileKnownStudyFailure('foreign-owner', 'conversation-1', 'turn-1')).toBe(false);
    expect(await reconcile()).toBe(true);
    expect(await reconcile()).toBe(false);
    expect(run).toMatchObject({ status: 'FAILED', reservedGenerates: 0, usedGenerates: 1 });
    expect(session).toMatchObject({ status: 'CANCELLED', reservedGenerates: 0, usedGenerates: 2 });
    expect(turn).toMatchObject({ status: 'FAILED', dispatchState: 'SENT', reason: 'PROVIDER_RESPONSE_INVALID' });
    expect(steps[0].status).toBe('SETTLED');
  });
  it('reserves once for an identical logical step and rejects payload reuse', async () => {
    const { ledger, run, steps } = fixture();
    const first = await ledger.reserveInference(intent);
    const replay = await ledger.reserveInference(intent);
    expect(replay.id).toBe(first.id);
    expect(run.reservedGenerates).toBe(1);
    expect(steps[0].providerRequestId).toBe(intent.requestId);
    expect(steps[0].requestHash).toBe(serviceBodyHash(intent));
    await expect(ledger.reserveInference({ ...intent, requestId: 'different' })).rejects.toMatchObject({ code: 'REQUEST_MISMATCH' });
  });

  it('does not free an UNKNOWN allocation or debit settlement twice', async () => {
    const { ledger, run } = fixture();
    await ledger.reserveInference(intent);
    await ledger.settleInference(intent.requestId, 'UNKNOWN');
    expect(run.reservedGenerates).toBe(1);
    expect(run.usedGenerates).toBe(0);
    await ledger.settleInference(intent.requestId, 'NOT_SENT');
    expect(run.reservedGenerates).toBe(1);
    const next = { ...intent, requestId: 'request-2', logicalStepId: 'main.2' };
    await ledger.reserveInference(next);
    await ledger.settleInference(next.requestId, 'SETTLED');
    await ledger.settleInference(next.requestId, 'SETTLED');
    expect(run.usedGenerates).toBe(1);
    expect(run.reservedGenerates).toBe(1);
    await expect(ledger.reserveInference({ ...intent, logicalStepId: 'main.3', requestId: 'request-3' })).rejects.toMatchObject({ code: 'QUOTA_EXCEEDED' });
  });

  it('rejects a foreign owner, stale workflow or expired run before reserving', async () => {
    const { ledger, run, steps } = fixture();
    await expect(ledger.reserveInference({ ...intent, ownerId: 'learner-2' })).rejects.toMatchObject({ code: 'NOT_FOUND' });
    await expect(ledger.reserveInference({ ...intent, workflowEpoch: 2 })).rejects.toMatchObject({ code: 'STALE_TASK' });
    run.deadlineAt = new Date(0);
    await expect(ledger.reserveInference(intent)).rejects.toMatchObject({ code: 'EXPIRED' });
    expect(steps).toHaveLength(0);
  });

  it('settles CPM SENT once and never releases a SENT reservation as NOT_SENT', async () => {
    const settled = fixture();
    await settled.ledger.reserveInference(intent);
    settled.steps[0].status = 'SENT';
    await settled.ledger.settleInference(intent.requestId, 'SETTLED');
    expect(settled.run.usedGenerates).toBe(1);
    expect(settled.run.reservedGenerates).toBe(0);
    const uncertain = fixture();
    await uncertain.ledger.reserveInference(intent);
    uncertain.steps[0].status = 'SENT';
    await uncertain.ledger.settleInference(intent.requestId, 'NOT_SENT');
    expect(uncertain.run.reservedGenerates).toBe(1);
    expect(uncertain.steps[0].status).toBe('UNKNOWN');
  });

  it('persists inputSnapshot before inference when reserving with messages', async () => {
    const { ledger, steps } = fixture();
    await ledger.reserveInference({
      ...intent,
      purpose: 'MAIN',
      taskClass: 'GROUNDED_CHAT',
      outputSchemaRef: 'ai.main.decision.v1',
      contextHash: 'a'.repeat(64),
      messages: [{ role: 'user', content: 'Explain SQL JOIN' }],
    });
    expect(steps[0].inputSnapshot).toMatchObject({
      purpose: 'MAIN',
      taskClass: 'GROUNDED_CHAT',
      outputSchemaRef: 'ai.main.decision.v1',
      contextHash: 'a'.repeat(64),
      messages: [{ role: 'user', content: 'Explain SQL JOIN' }],
    });
  });
});
