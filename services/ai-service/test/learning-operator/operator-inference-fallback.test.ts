import { afterEach, describe, expect, it, vi } from 'vitest';
import { createHash } from 'node:crypto';
import { OperatorTaskService } from '../../src/learning-operator/operator-task.service.js';
import { OperatorRunnerService } from '../../src/learning-operator/operator-runner.service.js';

afterEach(() => vi.unstubAllEnvs());
const sourceId = '00000000-0000-4000-8000-000000000001';
const taskId = '00000000-0000-4000-8000-000000000002';
const profile = { profileVersion: 'backup@' + 'b'.repeat(32), termsVersion: 'backup-terms', disclosure: 'Public only' };
function fixture() {
  vi.stubEnv('NEXEDU_INFERENCE_FALLBACK_ENABLED', 'true');
  const lease = { taskId, ownerId: 'learner', leaseToken: 1, workerSlot: 1, writerGeneration: 1 };
  const task: any = { id: taskId, ownerId: 'learner', kind: 'GOAL_TO_SKILLS', status: 'RUNNING', taskRevision: 2,
    writerGeneration: 1, leaseToken: 1, workerSlot: 1, leaseUntil: new Date(Date.now() + 60_000),
    expiresAt: new Date(Date.now() + 120_000), workingExpiresAt: new Date(Date.now() + 120_000),
    activeUsedMs: 0, segmentStartedAt: new Date(), decisionCount: 1, toolCount: 2, profileVersion: 'primary',
    currentOperationId: null, payload: { goal: 'Learn SQL', backupConsent: { accepted: true, ...profile } },
    checkpoint: { pendingAiRequestId: sourceId, observations: [], context: {} } };
  delete task.payload.backupConsent.disclosure;
  const source = { requestId: sourceId, provider: 'groq', profileVersion: 'primary', inputHash: 'a'.repeat(64),
    ownerResourceRef: 'OPERATOR_TASK:' + createHash('sha256').update(taskId).digest('hex') + ':2', result: null };
  const tx: any = { $executeRaw: vi.fn(), $queryRaw: vi.fn(async () => [{ generation: 1, state: 'ACTIVE' }]),
    learningOperatorTask: { findUnique: vi.fn(async () => task), updateMany: vi.fn(async ({ data }: any) => {
      const decisions = task.decisionCount;
      Object.assign(task, data);
      if (data.decisionCount?.increment) task.decisionCount = decisions + data.decisionCount.increment;
      return { count: 1 };
    }) },
    learningOperatorOperation: { count: vi.fn(async () => 0) },
    learningOperatorUsageAttempt: { findMany: vi.fn(async () => [{ requestId: sourceId, status: 'FAILED' }]) },
    aiProviderRequest: { findUnique: vi.fn(async () => source) } };
  const lookup = vi.fn(async () => ({ provider: 'groq', attemptIds: [sourceId], reservedUsdMicros: '4', actualUsdMicros: '0',
    dispatchCertainty: 'NOT_SENT', generateDispatchState: 'NOT_SENT', providerFailure: { provider: 'groq',
      phase: 'GENERATE', errorOrigin: 'PROVIDER', category: 'TRANSIENT_SERVER_ERROR', providerStatus: 503 } }));
  const service = new OperatorTaskService({ $transaction: async (work: any) => work(tx) } as any,
    { maxCalls: 8, maxTools: 12, maxActiveMs: 120_000 } as any, async () => {}, lookup as any);
  return { service, task, source, tx, lease, lookup };
}

describe('Operator independent inference claim', () => {
  it('burns one same-task claim only for a proven pre-send failure without resetting budgets', async () => {
    const { service, task, source, tx, lease } = fixture();
    const result = await service.claimInferenceFallback(lease, sourceId, profile);
    expect(result?.switchConsumed).toBe(true);
    expect(result?.backupRootRequestId).not.toBe(sourceId);
    expect(task.decisionCount).toBe(2);
    expect(task.toolCount).toBe(2);
    expect(task.checkpoint.observations).toEqual([]);
    expect(task.checkpoint.context.observedRefs).toEqual([]);
    expect(task.checkpoint.workflowSelectionAttempted).toBe(false);
    expect(source.provider).toBe('groq');
    expect(tx.learningOperatorTask.updateMany).toHaveBeenCalledOnce();
    expect(await service.claimInferenceFallback(lease, sourceId, profile)).toBeUndefined();
  });

  it('uses the last already-reserved backup decision slot exactly once', async () => {
    const f = fixture();
    const claim = await f.service.claimInferenceFallback(f.lease, sourceId, profile);
    const runner = new OperatorRunnerService({ policy: { maxCalls: 2, maxTools: 12, maxActiveMs: 120_000 } } as any,
      {} as any, {} as any, {} as any, {} as any, async () => {});
    expect(() => (runner as any).assertEvaluationDecisionBudget(f.task, f.task.checkpoint)).not.toThrow();
    expect(() => (runner as any).assertEvaluationDecisionBudget(f.task, { ...f.task.checkpoint, pendingAiRequestId: undefined })).toThrow();
    expect(() => (runner as any).assertEvaluationDecisionBudget(f.task, { ...f.task.checkpoint, pendingAiRequestId: sourceId })).toThrow();
    expect(claim?.activeRequestId).not.toBe(sourceId);
  });

  it('blocks pending Owner work, stale consent, foreign source and missing provider proof', async () => {
    for (const change of [
      (f: ReturnType<typeof fixture>) => { f.task.currentOperationId = 'owner-operation'; },
      (f: ReturnType<typeof fixture>) => { f.task.checkpoint.pendingOwnerPrepare = {}; },
      (f: ReturnType<typeof fixture>) => { f.task.payload.backupConsent.termsVersion = 'stale'; },
      (f: ReturnType<typeof fixture>) => { f.source.ownerResourceRef = 'foreign-task'; },
      (f: ReturnType<typeof fixture>) => { f.lookup.mockResolvedValueOnce(undefined as never); },
      (f: ReturnType<typeof fixture>) => { f.tx.learningOperatorOperation.count.mockResolvedValueOnce(1); },
      (f: ReturnType<typeof fixture>) => { f.task.controls = { compositionChild: { version: 1 } }; },
    ]) {
      const f = fixture(); change(f);
      expect(await f.service.claimInferenceFallback(f.lease, sourceId, profile)).toBeUndefined();
      expect(f.tx.learningOperatorTask.updateMany).not.toHaveBeenCalled();
    }
  });

  it('restarts reads from original intent with the same counters and rejects a late primary publisher', async () => {
    const f = fixture();
    const checkpoint = f.task.checkpoint;
    checkpoint.context = { actorId: 'learner', taskId, ownerControlEpoch: 1, nextProposalRevision: 1,
      observedRefs: ['ROADMAP:sql'], observedSkills: { sql: {} }, observedItems: [], readSkills: ['sql'], candidates: {} };
    checkpoint.observations = [{ name: 'search_skills', observation: { status: 'data' } }];
    checkpoint.conversation = [{ question: 'Which technology?', answer: 'SQL' }];
    const tasks: any = { claimInferenceFallback: f.service.claimInferenceFallback.bind(f.service),
      get: async () => f.task, updateLease: async (_lease: unknown, patch: any) => Object.assign(f.task, patch) };
    const runner = new OperatorRunnerService(tasks, {} as any,
      { getBackupConsentProfile: async () => profile } as any, {} as any, {} as any, async () => {});
    const restarted = vi.spyOn(runner as any, 'runEvaluationBaseline').mockResolvedValue(undefined);
    expect(await (runner as any).restartInference({ userId: 'learner' }, f.lease, checkpoint, sourceId, new AbortController().signal)).toBe(true);
    const branch = restarted.mock.calls[0]![3] as any;
    expect(branch.context.observedRefs).toEqual([]);
    expect(branch.observations).toEqual([]);
    expect(branch.conversation).toEqual(checkpoint.conversation);
    expect(f.task.toolCount).toBe(2);
    expect(f.task.decisionCount).toBe(2);
    expect(() => (runner as any).assertInferenceWinner(f.task, checkpoint, sourceId)).toThrow();
    expect(() => (runner as any).assertInferenceWinner(f.task, branch, branch.inferenceFallback.activeRequestId)).not.toThrow();
    expect(await (runner as any).restartInference({ userId: 'learner' }, f.lease, branch, sourceId, new AbortController().signal)).toBe(false);
  });

  it('blocks SENT quota errors rather than replaying them through a different provider', async () => {
    const f = fixture();
    f.lookup.mockResolvedValueOnce({
      provider: 'groq', attemptIds: [sourceId], reservedUsdMicros: '4', actualUsdMicros: '0',
      dispatchCertainty: 'SENT', generateDispatchState: 'SENT',
      providerFailure: { provider: 'groq', phase: 'GENERATE', errorOrigin: 'PROVIDER', category: 'RATE_LIMIT_EXCEEDED', providerStatus: 429 },
    });
    const claim = await f.service.claimInferenceFallback(f.lease, sourceId, profile);
    expect(claim).toBeUndefined();
    expect(f.tx.learningOperatorTask.updateMany).not.toHaveBeenCalled();
  });

  it('selects authorized DeepSeek fallback for a pre-send Groq failure and keeps UNKNOWN blocked', async () => {
    const f = fixture();
    f.source.provider = 'groq';
    f.lookup.mockResolvedValue({ provider: 'groq', attemptIds: [], reservedUsdMicros: '4', actualUsdMicros: '0',
      dispatchCertainty: 'NOT_SENT', generateDispatchState: 'NOT_SENT', providerFailure: { provider: 'groq', phase: 'GENERATE',
        errorOrigin: 'PROVIDER', category: 'PROVIDER_HOLD' } } as never);
    const claim = await f.service.claimInferenceFallback(f.lease, sourceId, { ...profile, provider: 'deepseek' });
    expect(claim?.activeProvider).toBe('deepseek');
    const unknown = fixture();
    unknown.lookup.mockResolvedValue({ provider: 'groq', attemptIds: [], reservedUsdMicros: '4', actualUsdMicros: '0',
      dispatchCertainty: 'UNKNOWN', generateDispatchState: 'UNKNOWN', providerFailure: { provider: 'groq', phase: 'GENERATE',
        errorOrigin: 'PROVIDER', category: 'PROVIDER_HOLD' } } as never);
    expect(await unknown.service.claimInferenceFallback(unknown.lease, sourceId, { ...profile, provider: 'deepseek' })).toBeUndefined();
  });

  it('blocks legacy gemini source under current approved route classifier', async () => {
    const f = fixture();
    f.source.provider = 'gemini';
    f.lookup.mockResolvedValueOnce({ provider: 'gemini', attemptIds: [sourceId], reservedUsdMicros: '4', actualUsdMicros: '0',
      dispatchCertainty: 'NOT_SENT', generateDispatchState: 'NOT_SENT', providerFailure: { provider: 'gemini',
        phase: 'GENERATE', errorOrigin: 'PROVIDER', category: 'TRANSIENT_SERVER_ERROR', providerStatus: 503 } } as never);
    expect(await f.service.claimInferenceFallback(f.lease, sourceId, profile)).toBeUndefined();
    expect(f.tx.learningOperatorTask.updateMany).not.toHaveBeenCalled();
  });
});
