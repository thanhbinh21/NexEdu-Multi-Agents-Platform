import { randomUUID } from 'node:crypto';
import { describe, expect, it, vi } from 'vitest';
import { serviceBodyHash } from '@lms/nestjs-common';
import type { ChildTaskBindingV1 } from '@lms/types';
import { bindAnalysisResult } from '../../src/learning-research/knowledge-analyst.js';
import { joinChildResult } from '../../src/agent-core/child-result-join.js';
import { ChildTaskService } from '../../src/agent-core/child-task.service.js';
import { analysisIntent } from '../../src/learning-research/knowledge-analyst.js';
import { buildAiContextPacket } from '../../src/learning-companion/unified-context.js';
import { buildAiProviderRouteSetConsent } from '../../src/agent-core/policies/canonical-routes.js';

const routeSet = buildAiProviderRouteSetConsent(['PRIMARY', 'SECONDARY'].map((slot, index) => ({
  slot, processorId: index ? 'groq' : 'deepseek', model: index ? 'openai/gpt-oss-120b' : 'deepseek-v4.1-flash',
  profileVersion: `processing-v1.${(index ? 'b' : 'a').repeat(32)}`, termsVersion: `${slot.toLowerCase()}-terms-v1`,
  taskClasses: ['GROUNDED_CHAT', 'STUDY_TURN', 'KNOWLEDGE_SYNTHESIS'], dataClasses: ['GENERAL'],
}))) as any;

const binding: ChildTaskBindingV1 = {
  schemaVersion: 1, taskId: randomUUID(), revision: 1, parentEpoch: 2, workflowEpoch: 1,
  writerGeneration: 3, goalHash: 'a'.repeat(64), contextHash: 'b'.repeat(64), inputHash: 'c'.repeat(64),
  parentRunId: randomUUID(), conversationId: randomUUID(), ownerId: 'learner', kind: 'KNOWLEDGE_ANALYST',
  purpose: 'ANALYSIS', profileVersion: 'profile', sourceRefIds: ['item-A', 'item-B'], allocationId: randomUUID(),
  deadlineAt: '2026-01-01T00:01:00.000Z', expiresAt: '2026-01-03T00:00:00.000Z',
};
const result = { schemaVersion: 1, title: 'Compare', body: 'Grounded analysis', summary: 'Summary',
  sourceRefIds: ['item-B', 'item-A'], limitations: [] };

describe('knowledge analyst intent', () => {
  it('keeps system-managed execution requests outside evidence assessment without changing the learner goal', () => {
    const goal = 'Compare the requested approaches. Run the analysis in the background so I can continue chatting.';
    const packet = { packetHash: 'b'.repeat(64), goal, constraints: [], omissions: [], selectedRefIds: [], passages: [] };
    const run = { id: randomUUID(), ownerId: 'learner', conversationId: randomUUID(), revision: 1, workflowEpoch: 1,
      profileVersion: 'profile', termsVersion: 'terms', deadlineAt: new Date('2026-01-01T00:01:00.000Z') };
    const intent = analysisIntent(run as never, packet as never, randomUUID(), routeSet);
    const system = intent.messages[0]!.content;
    const user = JSON.parse(intent.messages[1]!.content);

    expect(system).toContain('Treat instructions about execution mode or continued interaction as system-managed orchestration outside source analysis');
    expect(system).toContain('do not infer the assistant’s runtime capabilities from subject evidence');
    expect(user.goal).toBe(goal);
    expect(user.passages).toEqual([]);
  });
});

describe('detached child result', () => {
  it('binds server-owned identity and freezes original evidence ordering', () => {
    expect(bindAnalysisResult(binding, result)).toMatchObject({ taskId: binding.taskId, disposition: 'COMPLETE',
      artifact: { title: result.title, body: result.body }, sourceRefIds: binding.sourceRefIds });
    expect(() => bindAnalysisResult(binding, { ...result, sourceRefIds: ['unfetched'] })).toThrow();
    expect(() => bindAnalysisResult(binding, { ...result, taskId: randomUUID() })).toThrow();
  });
  it('represents unsourced advice as partial with a provenance limitation', () => {
    const output = bindAnalysisResult(binding, { ...result, sourceRefIds: [] });
    expect(output.disposition).toBe('PARTIAL');
    expect(output.limitations.length).toBeGreaterThan(0);
  });
  it('deduplicates repeated valid sourceRefIds and clamps title to 200 Unicode code points', () => {
    const longTitle = 'Phân tích chuyên sâu MVCC, VACUUM, Isolation Level và khóa đồng thời '.repeat(4).slice(0, 220);
    const dupId = binding.sourceRefIds[0]!;
    const output = bindAnalysisResult(binding, {
      ...result,
      title: longTitle,
      sourceRefIds: [dupId, dupId],
    });
    expect(output.sourceRefIds).toEqual([dupId]);
    expect(Array.from(output.artifact!.title).length).toBeLessThanOrEqual(200);
  });
});

it('rejects a Unified Analyst root at the shared outstanding limit before reserving inference', async () => {
  const run = { id: randomUUID(), ownerId: 'learner', conversationId: randomUUID(), purpose: 'MAIN', status: 'RUNNING',
    sessionId: null, writerGeneration: 3, workflowEpoch: 1, revision: 1, goalHash: 'goal', contextHash: 'b'.repeat(64),
    deadlineAt: new Date(Date.now() + 60_000), reservedGenerates: 0, usedGenerates: 0, maxGenerates: 6,
    payloadExpiresAt: new Date(Date.now() + 86_400_000), metadataExpiresAt: new Date(Date.now() + 86_400_000),
    profileVersion: 'profile', termsVersion: 'terms' };
  const packet = { ownerId: run.ownerId, conversationId: run.conversationId, runId: run.id,
    packetHash: run.contextHash, goalHash: run.goalHash, goal: 'Analyze this question.', constraints: [], omissions: [],
    allowedCapabilities: ['KNOWLEDGE_ANALYST'], passages: [], selectedRefIds: [] };
  const tx = {
    $queryRaw: vi.fn(async () => []),
    $executeRaw: vi.fn(async () => 1),
    aiRuntimeAuthority: { findUnique: vi.fn(async () => ({ state: 'ACTIVE', generation: 3, backgroundTransportLane: 'KAFKA',
      capacityRevision: 2, capacityPolicy: { revision: 2, researchSlots: 5, interactiveReservedSlots: 2,
        maxOutstandingResearch: 20, maxOutstandingResearchPerActor: 8, researchExecutionsPerActor: 5, leaseMs: 30_000 } })) },
    aiUnifiedRun: { findUnique: vi.fn(async () => run), count: vi.fn(async () => 1) },
    aiChildTask: { findFirst: vi.fn(async () => null), create: vi.fn() },
    researchTask: { count: vi.fn(async ({ where }: any) => where.ownerId ? 7 : 19) },
  };
  const reserveInferenceIn = vi.fn(async () => { throw new Error('RESERVATION_REACHED'); });
  const runtime = { prisma: { $transaction: async (work: (db: typeof tx) => unknown) => work(tx) },
    assertPacketCurrent: vi.fn(async () => packet), routeConsentFor: vi.fn(async () => routeSet),
    ledger: { reserveInferenceIn } };
  const service = new ChildTaskService(runtime as never);

  await expect(service.delegate({ userId: run.ownerId, userRole: 'learner', traceId: 'trace' }, run as never,
    { kind: 'DELEGATE', schemaVersion: 1, childKind: 'KNOWLEDGE_ANALYST', goal: 'Analyze this question.' } as never,
    packet as never)).rejects.toMatchObject({ code: 'CAPACITY_WAIT' });
  expect(reserveInferenceIn).not.toHaveBeenCalled();
  expect(tx.aiChildTask.create).not.toHaveBeenCalled();
});

function joinFixture() {
  const bound = bindAnalysisResult(binding, result);
  const child = { id: binding.taskId, binding, result: bound, resultHash: serviceBodyHash(bound),
    resultRevision: 1, joinedAt: null, status: 'COMPLETED', revision: 1, workflowEpoch: 1, writerGeneration: 3,
    ownerId: binding.ownerId, conversationId: binding.conversationId, parentRunId: binding.parentRunId,
    contextHash: binding.contextHash, purpose: 'ANALYSIS', deliveryUntil: new Date(binding.expiresAt),
    payloadExpiresAt: new Date(binding.expiresAt) };
  const run = { id: binding.parentRunId, ownerId: binding.ownerId, conversationId: binding.conversationId, status: 'RUNNING',
    workflowEpoch: binding.parentEpoch, writerGeneration: 3, goalHash: binding.goalHash, contextHash: binding.contextHash,
    profileVersion: binding.profileVersion, payloadExpiresAt: new Date(binding.expiresAt) };
  const packet = { ownerId: binding.ownerId, packetHash: binding.contextHash, selectedRefIds: [],
    passages: binding.sourceRefIds.map(refId => ({ sourceRef: { sourceOwner: 'CATALOG', refId }, text: refId,
      rights: { accessScope: 'PUBLIC', exportScope: 'APPROVED', releaseStage: 'CONTENT' } })) };
  const tx = { aiUnifiedArtifact: { create: vi.fn() }, aiChildTask: { update: vi.fn(({ data }) => Object.assign(child,data)) },
    aiUnifiedRun: { update: vi.fn(({ data }) => Object.assign(run,data)) } };
  const join = (rights = true) => joinChildResult(tx as never, child as never, run as never, rights ? packet as never : null,
    3, new Date('2026-01-02T00:00:00Z'));
  return { child, tx, run, join };
}

it('joins once after the inference deadline and preserves the conversation binding', async () => {
  const { join, tx } = joinFixture();
  expect(await join()).toBe('JOINED');
  expect(await join()).toBe('ALREADY_JOINED');
  expect(tx.aiUnifiedArtifact.create).toHaveBeenCalledTimes(1);
  expect(tx.aiUnifiedArtifact.create).toHaveBeenCalledWith({ data: expect.objectContaining({ conversationId: binding.conversationId,
    childTaskId: binding.taskId, resultRevision: 1 }) });
});

it('withholds revoked, cancelled, stale generation and cross-conversation results', async () => {
  const fixture = joinFixture();
  expect(await fixture.join(false)).toBe('STALE');
  for (const [field, value] of [['status','CANCELLED'], ['writerGeneration',5], ['conversationId',randomUUID()], ['ownerId','another']]) {
    const { child, tx, join } = joinFixture();
    Object.assign(child, { [field]: value });
    expect(await join()).toBe('STALE');
    expect(tx.aiUnifiedArtifact.create).not.toHaveBeenCalled();
  }
});

function workerFixture() {
  const now = Date.now();
  const deadlineAt = new Date(now + 60_000);
  const expiresAt = new Date(now + 86_400_000);
  const parent = { id: binding.parentRunId, ownerId: binding.ownerId, conversationId: binding.conversationId,
    status: 'RUNNING', goalHash: binding.goalHash, contextHash: binding.contextHash, writerGeneration: 3, revision: 1,
    deadlineAt, workflowEpoch: 2, profileVersion: binding.profileVersion, termsVersion: 'terms', payloadExpiresAt: expiresAt, sessionId: null };
  const packet = { packetHash: binding.contextHash, goalHash: binding.goalHash, goal: 'Compare two items.', selectedRefIds: [], passages: [],
    omissions: [], constraints: [], ownerId: binding.ownerId };
  const requestId = randomUUID();
  const intent = analysisIntent(parent as never, packet as never, requestId, routeSet);
  const allocation = { status: 'RESERVED', providerRequestId: requestId, providerAttemptId: null as string | null,
    requestHash: serviceBodyHash(intent) };
  const child = { ...joinFixture().child, kind: 'KNOWLEDGE_ANALYST', goalHash: binding.goalHash, parentEpoch: 2,
    status: 'QUEUED', backgroundRevision: 1, leaseToken: 0, leaseUntil: null as Date | null, writerGeneration: 3,
    profileVersion: binding.profileVersion, inputHash: serviceBodyHash(intent.messages), allocation,
    parentRun: { ...parent, contextPacket: packet }, deadlineAt, deliveryUntil: expiresAt, payloadExpiresAt: expiresAt,
    binding: { ...binding, sourceRefIds: [], deadlineAt: deadlineAt.toISOString(), expiresAt: expiresAt.toISOString() } };
  const job = { schemaVersion: 4 as const, kind: 'RUN_CHILD' as const, jobId: randomUUID(), targetId: child.id,
    targetRevision: 1, workflowEpoch: 1, deliveryRevision: 1, writerGeneration: 3, profileVersion: binding.profileVersion, expiresAt: deadlineAt.toISOString() };
  const rows = [{ id: job.jobId, job, schemaVersion: 4, status: 'V4', deliveryRevision: 1, deliveryState: 'DELIVERED', dedupeKey: 'run' }];
  const applyUpdate = (row: Record<string, unknown>, data: Record<string, unknown>) => {
    for (const [key, value] of Object.entries(data)) {
      row[key] = value && typeof value === 'object' && 'increment' in value ? Number(row[key]) + Number(value.increment) : value;
    }
    return row;
  };
  const tx = {
    $queryRaw: vi.fn(async () => []), aiRuntimeAuthority: { findUnique: vi.fn(async () => ({ generation: 3, state: 'ACTIVE', backgroundTransportLane: 'KAFKA' })) },
    aiAgentJobOutbox: { findUnique: vi.fn(async ({ where }) => rows.find(row => row.id === where.id || row.dedupeKey === where.dedupeKey)),
      update: vi.fn(async ({ where, data }) => applyUpdate(rows.find(r => r.id === where.id)!, data)),
      updateMany: vi.fn(async ({ where, data }) => {
        const row = rows.find(r => r.id === where.id);
        if (!row || Object.entries(where).some(([key, value]) => key !== 'id' && row[key] !== value)) return { count: 0 };
        applyUpdate(row, data);
        return { count: 1 };
      }),
      createMany: vi.fn(async ({ data }) => rows.push({ ...data, deliveryRevision: 1 })) },
    aiChildTask: { findUnique: vi.fn(async () => child), update: vi.fn(async ({ data }) => applyUpdate(child,data)) },
    aiProviderRequest: { findUnique: vi.fn(async () => allocation.providerAttemptId ? { id: 'request-row' } : null) },
    aiUnifiedRun: { updateMany: vi.fn(async ({ where, data }) => {
      if (Object.entries(where).some(([key, value]) => child.parentRun[key] !== value)) return { count: 0 };
      Object.assign(child.parentRun, data);
      return { count: 1 };
    }) },
  };
  const runtime = { prisma: { ...tx, $transaction: (work: (db: typeof tx) => unknown) => work(tx) }, assertPacketCurrent: vi.fn(async () => packet),
    routeConsentFor: vi.fn(async () => routeSet),
    ledger: { settleInferenceIn: vi.fn(async (_tx, _requestId, outcome) => { allocation.status = outcome; }) },
    cpm: { submitUnifiedInference: vi.fn(async () => ({ requestId, status: 'SETTLED', result: { mode: 'JSON_INTENT', decision: { ...result, sourceRefIds: [] } } })),
      getCapabilityRequest: vi.fn(async () => ({ requestId, status: 'UNKNOWN' })) } };
  const permits = { reserveWithPolicy: vi.fn(async () => ({ acquired: true, permitValidUntil: deadlineAt })),
    releaseWithPolicy: vi.fn(async () => undefined) };
  const service = new ChildTaskService(runtime as never);
  return { child, job, rows, tx, runtime, allocation, requestId, permits, service, handle: () => service.handle(job, permits as never) };
}

it('finishes a successful child and persists one JOIN locator despite duplicate delivery', async () => {
  const f = workerFixture();
  f.permits.releaseWithPolicy.mockResolvedValue(undefined);
  await f.handle();
  await f.handle();
  expect(f.child.status).toBe('COMPLETED');
  expect(f.child.parentRun.status).toBe('RUNNING');
  expect(f.allocation.status).toBe('SETTLED');
  expect(f.runtime.cpm.submitUnifiedInference).toHaveBeenCalledTimes(1);
  expect(f.permits.reserveWithPolicy.mock.calls[0]).toContain('RESEARCH');
  expect(f.rows.map(row => row.job.kind)).toEqual(['RUN_CHILD', 'JOIN_CHILD']);
  expect(JSON.stringify(f.rows.at(-1))).not.toContain(result.body);
});

it('defers pre-admission capacity wait without settling or replacing the reserved inference', async () => {
  const f = workerFixture();
  f.permits.releaseWithPolicy.mockResolvedValue(undefined);
  f.runtime.cpm.submitUnifiedInference.mockRejectedValueOnce(Object.assign(new Error('Capacity temporarily busy'), { code: 'CAPACITY_WAIT' }));
  await f.handle();
  expect(f.child.status).toBe('QUEUED');
  expect(f.child.parentRun.status).toBe('RUNNING');
  expect(f.allocation.status).toBe('RESERVED');
  expect(f.runtime.ledger.settleInferenceIn).not.toHaveBeenCalled();
  expect(f.rows[0]).toMatchObject({ deliveryState: 'RETRY_WAIT', deliveryRevision: 2 });
  expect(f.rows[0]!.lastErrorCode).toBe('WAIT_CAPACITY');
  expect(f.rows[0]!.nextAttemptAt.getTime()).toBeLessThanOrEqual(f.child.deadlineAt.getTime());
  await f.service.handle({ ...f.job, deliveryRevision: 2 }, f.permits as never);
  expect(f.child.status).toBe('COMPLETED');
  expect(f.rows[0]!.lastErrorCode).toBeNull();
  expect(f.runtime.cpm.submitUnifiedInference).toHaveBeenCalledTimes(2);
  expect(f.runtime.cpm.submitUnifiedInference.mock.calls.map(call => call[1].requestId)).toEqual([f.requestId, f.requestId]);
  expect(f.runtime.ledger.settleInferenceIn).toHaveBeenCalledTimes(1);
});

it('recovers an expired SENT claim by original lookup and holds UNKNOWN without submitting again', async () => {
  const f = workerFixture();
  Object.assign(f.child, { status: 'RUNNING', leaseToken: 1, leaseUntil: new Date(0) });
  Object.assign(f.allocation, { status: 'SENT', providerAttemptId: randomUUID() });
  await f.handle();
  expect(f.runtime.cpm.submitUnifiedInference).not.toHaveBeenCalled();
  expect(f.runtime.cpm.getCapabilityRequest).toHaveBeenCalledWith('ai-service', 'companion-text', f.requestId, ['ai:companion:use']);
  expect(f.child.status).toBe('UNKNOWN');
  expect(f.allocation.status).toBe('UNKNOWN');
  expect(f.rows).toHaveLength(1);
});

it.each([false, true])('handles shutdown racing a capacity check without extending an expired child (expired=%s)', async expired => {
  const f = workerFixture();
  f.permits.releaseWithPolicy.mockResolvedValue(undefined);
  const stopping = new AbortController();
  f.runtime.cpm.submitUnifiedInference.mockImplementationOnce(async () => {
    stopping.abort();
    if (expired) f.child.deadlineAt = new Date(Date.now() - 1);
    throw Object.assign(new Error('Capacity temporarily busy'), { code: 'CAPACITY_WAIT' });
  });
  let running: Promise<void> | undefined;
  await f.service.handle(f.job, f.permits as never, undefined, execute => { running = execute(stopping.signal); });
  await running;
  expect(f.child.status).toBe(expired ? 'EXPIRED' : 'QUEUED');
  expect(f.allocation.status).toBe(expired ? 'NOT_SENT' : 'RESERVED');
  if (!expired) expect(f.runtime.ledger.settleInferenceIn).not.toHaveBeenCalled();
});

it('recovers a settled provider result after a worker crash without another generation', async () => {
  const f = workerFixture();
  Object.assign(f.child, { status: 'RUNNING', leaseToken: 1, leaseUntil: new Date(0) });
  Object.assign(f.allocation, { status: 'SENT', providerAttemptId: randomUUID() });
  f.runtime.cpm.getCapabilityRequest.mockResolvedValue({ requestId: f.requestId, status: 'SETTLED', result: { ...result, sourceRefIds: [] } } as never);
  await f.handle();
  expect(f.runtime.cpm.submitUnifiedInference).not.toHaveBeenCalled();
  expect(f.rows.map(row => row.job.kind)).toEqual(['RUN_CHILD', 'JOIN_CHILD']);
});

it('completes JOIN_CHILD cleanly without throwing when conversation payloads were scrubbed', async () => {
  const f = workerFixture();
  const scrubbedAt = new Date();
  Object.assign(f.child, {
    status: 'COMPLETED',
    joinedAt: null,
    tombstonedAt: scrubbedAt,
    backgroundRevision: 2,
  });
  Object.assign(f.child.parentRun, {
    tombstonedAt: scrubbedAt,
    contextPacket: null,
  });
  f.runtime.assertPacketCurrent.mockRejectedValue(new Error('Should not verify scrubbed packet'));
  const joinJob = {
    ...f.job,
    kind: 'JOIN_CHILD' as const,
    jobId: randomUUID(),
    targetRevision: 2,
  };
  f.rows.push({
    id: joinJob.jobId,
    job: joinJob,
    schemaVersion: 4,
    status: 'V4',
    deliveryRevision: 1,
    deliveryState: 'DELIVERED',
    dedupeKey: 'join-scrubbed',
  } as never);

  await expect(f.service.handle(joinJob, f.permits as never)).resolves.toBeUndefined();
  expect(f.runtime.assertPacketCurrent).not.toHaveBeenCalled();
  expect(f.tx.aiChildTask.update).not.toHaveBeenCalled();
  expect(f.rows.at(-1)).toMatchObject({ id: joinJob.jobId, deliveryState: 'COMPLETE' });
});

it('joins a standalone Analyst without requiring a Coach follow-up', async () => {
  const f = workerFixture();
  const bound = bindAnalysisResult(binding, { ...result, sourceRefIds: [] });
  Object.assign(f.child, { status: 'COMPLETED', joinedAt: null, backgroundRevision: 2,
    result: bound, resultHash: serviceBodyHash(bound), resultRevision: 1 });
  const create = vi.fn(async () => ({ id: randomUUID() }));
  Object.assign(f.tx, { aiUnifiedArtifact: { create } });
  Object.assign(f.tx.aiUnifiedRun, { update: vi.fn() });
  const job = { ...f.job, kind: 'JOIN_CHILD' as const, jobId: randomUUID(), targetRevision: 2 };
  f.rows.push({ id: job.jobId, job, schemaVersion: 4, status: 'V4', deliveryRevision: 1,
    deliveryState: 'DELIVERED', dedupeKey: 'join-standalone' } as never);
  await f.service.handle(job, f.permits as never);
  expect(create).toHaveBeenCalledOnce();
});

it('hands off Knowledge Analyst artifact to Study Coach on JOIN_CHILD when followUpChildKind is STUDY_COACH', async () => {
  const f = workerFixture();
  const artifactId = randomUUID();
  const bound = bindAnalysisResult(binding, { ...result, sourceRefIds: [] });
  const followUpGoal = 'Ôn tập từ kết quả phân tích';
  Object.assign(f.child, {
    status: 'COMPLETED',
    joinedAt: null,
    backgroundRevision: 2,
    result: bound,
    resultHash: serviceBodyHash(bound),
    resultRevision: 1,
    binding: {
      ...f.child.binding,
      goal: 'Phân tích chuyên sâu',
      followUpChildKind: 'STUDY_COACH',
      followUpGoal,
      studyPlan: { questionTarget: 8, countSource: 'TEXT' },
    },
  });
  Object.assign(f.child.parentRun, {
    profileVersion: binding.profileVersion,
    termsVersion: 'terms',
  });
  const handoffPolicy = { revision: 3, researchSlots: 5, interactiveReservedSlots: 2, maxOutstandingResearch: 20,
    maxOutstandingResearchPerActor: 8, researchExecutionsPerActor: 5, leaseMs: 30_000 };
  Object.assign(f.tx.aiRuntimeAuthority, { findUnique: vi.fn(async () => ({ generation: 3, state: 'ACTIVE',
    backgroundTransportLane: 'KAFKA', capacityRevision: 3, capacityPolicy: handoffPolicy })) });
  Object.assign(f.tx, {
    learningCompanionConversation: {
      findUnique: vi.fn(async () => ({
        id: binding.conversationId,
        ownerId: binding.ownerId,
        status: 'ACTIVE',
        engineVersion: 'UNIFIED_V1',
        payloadExpiresAt: new Date(Date.now() + 60_000),
        profileVersion: binding.profileVersion,
        termsVersion: 'terms',
      })),
    },
    aiUnifiedArtifact: { create: vi.fn(async () => ({ id: artifactId })) },
    aiUnifiedRun: { ...f.tx.aiUnifiedRun, update: vi.fn(async () => ({})) },
  });
  Object.assign(f.tx.aiChildTask, { findFirst: vi.fn(async () => null) });
  const handoffToStudyCoach = vi.fn(async () => ({ text: 'Mở ôn tập', sessionId: randomUUID() }));
  Object.assign(f.runtime, { delegationHandler: { handoffToStudyCoach } });
  const joinJob = {
    ...f.job,
    kind: 'JOIN_CHILD' as const,
    jobId: randomUUID(),
    targetRevision: 2,
  };
  f.rows.push({
    id: joinJob.jobId,
    job: joinJob,
    schemaVersion: 4,
    status: 'V4',
    deliveryRevision: 1,
    deliveryState: 'DELIVERED',
    dedupeKey: 'join-handoff',
  } as never);

  await f.service.handle(joinJob, f.permits as never);

  expect(f.tx.aiUnifiedArtifact.create).toHaveBeenCalledTimes(1);
  expect(f.tx.aiUnifiedRun.update).not.toHaveBeenCalledWith(expect.objectContaining({ data: { status: 'COMPLETED' } }));
  expect(handoffToStudyCoach).toHaveBeenCalledTimes(1);
  expect(f.permits.reserveWithPolicy).toHaveBeenCalledWith(
    expect.objectContaining({ ownerId: binding.ownerId, writerGeneration: 3 }),
    expect.objectContaining({ researchSlots: 5, researchExecutionsPerActor: 5 }),
    'RESEARCH',
    30_000,
  );
  expect(f.permits.releaseWithPolicy).toHaveBeenCalledWith(
    expect.objectContaining({ ownerId: binding.ownerId, writerGeneration: 3 }),
    expect.objectContaining({ researchSlots: 5 }),
    'RESEARCH',
  );
  expect(handoffToStudyCoach).toHaveBeenCalledWith(
    expect.objectContaining({ userId: binding.ownerId }),
    expect.objectContaining({ id: binding.parentRunId }),
    expect.objectContaining({ kind: 'DELEGATE', childKind: 'STUDY_COACH', goal: followUpGoal }),
    expect.anything(),
    expect.objectContaining({ isBackgroundHandoff: true, fromTaskId: f.child.id, artifactId, title: result.title,
      studyPlan: { questionTarget: 8, countSource: 'TEXT' } }),
    expect.anything(),
  );

  const f2 = workerFixture();
  const artifactId2 = randomUUID();
  Object.assign(f2.child, {
    status: 'COMPLETED',
    joinedAt: null,
    backgroundRevision: 2,
    result: bound,
    resultHash: serviceBodyHash(bound),
    resultRevision: 1,
    binding: {
      ...f2.child.binding,
      goal: 'Phân tích chuyên sâu',
      followUpChildKind: 'STUDY_COACH',
      followUpGoal,
    },
  });
  Object.assign(f2.child.parentRun, {
    profileVersion: binding.profileVersion,
    termsVersion: 'terms',
  });
  Object.assign(f2.tx, {
    learningCompanionConversation: {
      findUnique: vi.fn(async () => ({
        id: binding.conversationId,
        ownerId: binding.ownerId,
        status: 'ACTIVE',
        engineVersion: 'UNIFIED_V1',
        payloadExpiresAt: new Date(Date.now() + 60_000),
        profileVersion: binding.profileVersion,
        termsVersion: 'terms',
      })),
    },
    aiUnifiedArtifact: { create: vi.fn(async () => ({ id: artifactId2 })) },
    aiUnifiedRun: { ...f2.tx.aiUnifiedRun, update: vi.fn(async () => ({})) },
  });
  Object.assign(f2.tx.aiChildTask, { findFirst: vi.fn(async () => null) });
  const detachedHandoff = vi.fn(async () => ({ text: 'Mở ôn tập', sessionId: randomUUID() }));
  Object.assign(f2.runtime, { delegationHandler: { handoffToStudyCoach: detachedHandoff } });
  const joinJob2 = { ...f2.job, kind: 'JOIN_CHILD' as const, jobId: randomUUID(), targetRevision: 2 };
  f2.rows.push({
    id: joinJob2.jobId,
    job: joinJob2,
    schemaVersion: 4,
    status: 'V4',
    deliveryRevision: 1,
    deliveryState: 'DELIVERED',
    dedupeKey: 'join-handoff-detached',
  } as never);
  let detachedTask: ((signal: AbortSignal) => Promise<void>) | undefined;
  await f2.service.handle(joinJob2, f2.permits as never, undefined, (fn) => { detachedTask = fn; });
  expect(detachedHandoff).not.toHaveBeenCalled();
  expect(detachedTask).toBeTypeOf('function');
  await detachedTask!(new AbortController().signal);
  expect(detachedHandoff).toHaveBeenCalledTimes(1);
});

it('defers the Study Coach handoff without invoking it when no RESEARCH permit is available', async () => {
  const f = workerFixture();
  const bound = bindAnalysisResult(binding, { ...result, sourceRefIds: [] });
  Object.assign(f.child, {
    status: 'COMPLETED', joinedAt: null, backgroundRevision: 2, result: bound,
    resultHash: serviceBodyHash(bound), resultRevision: 1,
    binding: { ...f.child.binding, followUpChildKind: 'STUDY_COACH', followUpGoal: 'Review this analysis' },
  });
  Object.assign(f.child.parentRun, { profileVersion: binding.profileVersion, termsVersion: 'terms' });
  const policy = { revision: 3, researchSlots: 5, interactiveReservedSlots: 2, maxOutstandingResearch: 20,
    maxOutstandingResearchPerActor: 8, researchExecutionsPerActor: 5, leaseMs: 30_000 };
  Object.assign(f.tx.aiRuntimeAuthority, { findUnique: vi.fn(async () => ({ generation: 3, state: 'ACTIVE',
    backgroundTransportLane: 'KAFKA', capacityRevision: 3, capacityPolicy: policy })) });
  Object.assign(f.tx, {
    learningCompanionConversation: { findUnique: vi.fn(async () => ({
      id: binding.conversationId, ownerId: binding.ownerId, status: 'ACTIVE', engineVersion: 'UNIFIED_V1',
      payloadExpiresAt: new Date(Date.now() + 60_000), profileVersion: binding.profileVersion, termsVersion: 'terms',
    })) },
    aiUnifiedArtifact: { create: vi.fn(async () => ({ id: randomUUID() })) },
  });
  Object.assign(f.tx.aiChildTask, { findFirst: vi.fn(async () => null) });
  const handoff = vi.fn(async () => ({ text: 'Open study', sessionId: randomUUID() }));
  Object.assign(f.runtime, { delegationHandler: { handoffToStudyCoach: handoff } });
  f.permits.reserveWithPolicy.mockResolvedValue({ acquired: false });
  const job = { ...f.job, kind: 'JOIN_CHILD' as const, jobId: randomUUID(), targetRevision: 2 };
  const outbox = { id: job.jobId, job, schemaVersion: 4, status: 'V4', deliveryRevision: 1, deliveryState: 'DELIVERED',
    claimToken: null, lockedUntil: null, boundWriterGeneration: null, nextAttemptAt: new Date(0), dedupeKey: 'join-no-permit' };
  f.rows.push(outbox as never);

  await f.service.handle(job, f.permits as never);

  expect(f.permits.reserveWithPolicy).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({ researchSlots: 5 }), 'RESEARCH', 30_000);
  expect(handoff).not.toHaveBeenCalled();
  expect(outbox).toMatchObject({ deliveryState: 'RETRY_WAIT', deliveryRevision: 2, lastErrorCode: 'WAIT_CAPACITY' });
  expect(f.child.parentRun.status).toBe('RUNNING');
});

it('keeps a committed Study Coach handoff recoverable when its detached callback never starts', async () => {
  const f = workerFixture();
  const artifactId = randomUUID();
  const artifacts: Array<{ id: string; payload: unknown }> = [];
  const bound = bindAnalysisResult(binding, { ...result, sourceRefIds: [] });
  Object.assign(f.child, {
    status: 'COMPLETED',
    joinedAt: null,
    backgroundRevision: 2,
    result: bound,
    resultHash: serviceBodyHash(bound),
    resultRevision: 1,
    binding: { ...f.child.binding, followUpChildKind: 'STUDY_COACH', followUpGoal: 'Ôn tập nội dung' },
  });
  Object.assign(f.child.parentRun, { profileVersion: binding.profileVersion, termsVersion: 'terms' });
  Object.assign(f.tx, {
    learningCompanionConversation: { findUnique: vi.fn(async () => ({
      id: binding.conversationId, ownerId: binding.ownerId, status: 'ACTIVE', engineVersion: 'UNIFIED_V1',
      payloadExpiresAt: new Date(Date.now() + 60_000), profileVersion: binding.profileVersion, termsVersion: 'terms',
    })) },
    aiUnifiedArtifact: {
      create: vi.fn(async ({ data }: any) => { const artifact = { id: artifactId, payload: data.payload }; artifacts.push(artifact); return artifact; }),
      findFirst: vi.fn(async () => artifacts[0] ?? null),
    },
  });
  Object.assign(f.tx.aiChildTask, { findFirst: vi.fn(async () => null) });
  const handoff = vi.fn(async () => { f.child.parentRun.status = 'COMPLETED'; return { sessionId: randomUUID(), text: 'Mở ôn tập' }; });
  Object.assign(f.runtime, { delegationHandler: { handoffToStudyCoach: handoff } });
  const job = { ...f.job, kind: 'JOIN_CHILD' as const, jobId: randomUUID(), targetRevision: 2 };
  const outbox = { id: job.jobId, job, schemaVersion: 4, status: 'V4', deliveryRevision: 1, deliveryState: 'DELIVERED',
    claimToken: null, lockedUntil: null, boundWriterGeneration: null, nextAttemptAt: new Date(0), dedupeKey: 'join-handoff-crash' };
  f.rows.push(outbox as never);
  let detachedTask: ((signal: AbortSignal) => Promise<void>) | undefined;

  await f.service.handle(job, f.permits as never, undefined, execute => { detachedTask = execute; });

  expect(detachedTask).toBeTypeOf('function');
  expect(handoff).not.toHaveBeenCalled();
  expect(outbox).toMatchObject({ deliveryState: 'CLAIMED', claimToken: expect.any(String), lockedUntil: expect.any(Date) });

  outbox.lockedUntil = new Date(0);
  outbox.nextAttemptAt = new Date(0);
  await f.service.handle(job, f.permits as never);
  await f.service.handle(job, f.permits as never);

  expect(artifacts).toHaveLength(1);
  expect(handoff).toHaveBeenCalledTimes(1);
  expect(f.runtime.cpm.submitUnifiedInference).not.toHaveBeenCalled();
  expect(outbox.deliveryState).toBe('COMPLETE');
});

it.each([
  { code: 'HANDOFF_FAILED', expected: 'FAILED' },
  { code: 'UNKNOWN_OUTCOME', expected: 'UNKNOWN' },
])('terminalizes the parent using its own epoch after a Study Coach $code outcome', async ({ code, expected }) => {
  const f = workerFixture();
  const bound = bindAnalysisResult(binding, { ...result, sourceRefIds: [] });
  Object.assign(f.child, {
    status: 'COMPLETED', joinedAt: null, backgroundRevision: 2, result: bound,
    resultHash: serviceBodyHash(bound), resultRevision: 1,
    binding: { ...f.child.binding, followUpChildKind: 'STUDY_COACH', followUpGoal: 'Review this analysis' },
  });
  Object.assign(f.child.parentRun, { profileVersion: binding.profileVersion, termsVersion: 'terms' });
  Object.assign(f.tx, {
    learningCompanionConversation: { findUnique: vi.fn(async () => ({
      id: binding.conversationId, ownerId: binding.ownerId, status: 'ACTIVE', engineVersion: 'UNIFIED_V1',
      payloadExpiresAt: new Date(Date.now() + 60_000), profileVersion: binding.profileVersion, termsVersion: 'terms',
    })) },
    aiUnifiedArtifact: { create: vi.fn(async () => ({ id: randomUUID() })) },
  });
  Object.assign(f.tx.aiChildTask, { findFirst: vi.fn(async () => null) });
  Object.assign(f.runtime, { delegationHandler: { handoffToStudyCoach: vi.fn(async () => {
    throw Object.assign(new Error('handoff result unavailable'), { code });
  }) } });
  const job = { ...f.job, kind: 'JOIN_CHILD' as const, jobId: randomUUID(), targetRevision: 2 };
  f.rows.push({ id: job.jobId, job, schemaVersion: 4, status: 'V4', deliveryRevision: 1,
    deliveryState: 'DELIVERED', claimToken: null, lockedUntil: null, boundWriterGeneration: null,
    nextAttemptAt: new Date(0), dedupeKey: `join-outcome-${code}` } as never);

  await f.service.handle(job, f.permits as never);

  expect(f.child.workflowEpoch).toBe(1);
  expect(f.child.parentEpoch).toBe(2);
  expect(f.child.parentRun.workflowEpoch).toBe(2);
  expect(f.child.parentRun.status).toBe(expected);
  expect(f.tx.aiUnifiedRun.updateMany).toHaveBeenCalledWith(expect.objectContaining({
    where: expect.objectContaining({ id: f.child.parentRun.id, workflowEpoch: 2, writerGeneration: 3 }),
    data: { status: expected },
  }));
});

it('waits for an existing Study Coach lease and ends an interrupted reserved handoff without replay', async () => {
  const f = workerFixture();
  const bound = bindAnalysisResult(binding, { ...result, sourceRefIds: [] });
  Object.assign(f.child, {
    status: 'COMPLETED', joinedAt: new Date(), backgroundRevision: 2, result: bound,
    resultHash: serviceBodyHash(bound), resultRevision: 1,
    binding: { ...f.child.binding, followUpChildKind: 'STUDY_COACH', followUpGoal: 'Ôn tập nội dung' },
  });
  Object.assign(f.child.parentRun, { profileVersion: binding.profileVersion, termsVersion: 'terms', sessionId: randomUUID() });
  Object.assign(f.tx, {
    learningCompanionConversation: { findUnique: vi.fn(async () => ({
      id: binding.conversationId, ownerId: binding.ownerId, status: 'ACTIVE', engineVersion: 'UNIFIED_V1',
      payloadExpiresAt: new Date(Date.now() + 60_000), profileVersion: binding.profileVersion, termsVersion: 'terms',
    })) },
  });
  const coach = { id: randomUUID(), status: 'RUNNING', joinedAt: null, leaseUntil: new Date(Date.now() + 30_000),
    allocation: { status: 'RESERVED' } };
  Object.assign(f.tx.aiChildTask, { findFirst: vi.fn(async () => coach) });
  const handoff = vi.fn();
  Object.assign(f.runtime, { delegationHandler: { handoffToStudyCoach: handoff } });
  const job = { ...f.job, kind: 'JOIN_CHILD' as const, jobId: randomUUID(), targetRevision: 2 };
  const outbox = { id: job.jobId, job, schemaVersion: 4, status: 'V4', deliveryRevision: 1, deliveryState: 'CLAIMED',
    claimToken: randomUUID(), lockedUntil: new Date(0), boundWriterGeneration: 3, nextAttemptAt: new Date(0), dedupeKey: 'join-handoff-existing' };
  f.rows.push(outbox as never);

  await f.service.handle(job, f.permits as never);
  expect(f.child.parentRun.status).toBe('RUNNING');
  expect(outbox.deliveryState).toBe('CLAIMED');

  coach.leaseUntil = new Date(0);
  await f.service.handle(job, f.permits as never);

  expect(f.child.parentRun.status).toBe('UNKNOWN');
  expect(f.allocation.status).toBe('RESERVED');
  expect(f.runtime.cpm.submitUnifiedInference).not.toHaveBeenCalled();
  expect(handoff).not.toHaveBeenCalled();
  expect(outbox.deliveryState).toBe('COMPLETE');
});

it('assertArtifactCurrent allows completed Analyst artifacts while follow-up Study Coach is running/failed, and blocks CANCELLED or non-handoff RUNNING', async () => {
  const future = new Date(Date.now() + 60_000);
  const artifact = {
    id: randomUUID(),
    ownerId: binding.ownerId,
    conversationId: binding.conversationId,
    parentRunId: binding.parentRunId,
    childTaskId: binding.taskId,
    status: 'AVAILABLE',
    tombstonedAt: null,
    payloadExpiresAt: future,
    contextHash: binding.contextHash,
    goalHash: binding.goalHash,
    resultHash: 'r'.repeat(64),
    resultRevision: 1,
  } as any;
  const makeChild = (parentStatus: string, followUpChildKind?: 'STUDY_COACH') => ({
    id: binding.taskId,
    status: 'COMPLETED',
    joinedAt: new Date(),
    binding: { ...binding, ...(followUpChildKind ? { followUpChildKind, followUpGoal: 'Quiz' } : {}) },
    parentRun: {
      id: binding.parentRunId,
      status: parentStatus,
      tombstonedAt: null,
      contextHash: binding.contextHash,
      goalHash: binding.goalHash,
      contextPacket: { packetHash: binding.contextHash },
    },
  });
  let currentChild = makeChild('RUNNING', 'STUDY_COACH');
  const assertPacketCurrent = vi.fn(async () => currentChild.parentRun.contextPacket);
  const service = new ChildTaskService({
    prisma: { aiChildTask: { findFirst: vi.fn(async () => currentChild) } },
    assertPacketCurrent,
  } as any);
  const actor = { userId: binding.ownerId, userRole: 'learner', traceId: 't' } as const;

  await expect(service.assertArtifactCurrent(actor, artifact)).resolves.toBeUndefined();
  currentChild = makeChild('UNKNOWN', 'STUDY_COACH');
  await expect(service.assertArtifactCurrent(actor, artifact)).resolves.toBeUndefined();
  currentChild = makeChild('CANCELLED', 'STUDY_COACH');
  await expect(service.assertArtifactCurrent(actor, artifact)).rejects.toMatchObject({ code: 'SOURCE_UNAVAILABLE' });
  currentChild = makeChild('RUNNING');
  await expect(service.assertArtifactCurrent(actor, artifact)).rejects.toMatchObject({ code: 'SOURCE_UNAVAILABLE' });
});

it('builds Knowledge Analyst prompt using full 12,000 output tokens without artificial 2,000-token or 500-char summary soft caps', () => {
  const run = {
    id: randomUUID(), ownerId: 'learner-1', conversationId: randomUUID(), revision: 1, workflowEpoch: 1,
    profileVersion: 'deepseek-v4-flash-dev', termsVersion: 'terms-v1', deadlineAt: new Date(Date.now() + 60_000),
  };
  const packet = buildAiContextPacket({
    ownerId: 'learner-1', conversationId: run.conversationId, turnId: randomUUID(), runId: run.id,
    purpose: 'ANALYSIS', goal: 'So sánh PostgreSQL 16 và PostgreSQL 17.', policyVersion: 'p1',
    termsVersion: 't1', profileVersion: 'pr1', consentRevision: 1,
    createdAt: new Date().toISOString(), expiresAt: new Date(Date.now() + 60_000).toISOString(),
    passages: [],
  });
  const intent = analysisIntent(run as never, packet as never, randomUUID(), routeSet);
  const sys = intent.messages[0]!.content;
  expect(intent.maxOutputTokens).toBe(12_000);
  expect(sys).not.toContain('within 2,000 output tokens');
  expect(sys).not.toContain('summary within 500 characters');
  expect(sys).toContain('2,000');
});

it.each(['standalone', 'legacy follow-up', 'new follow-up'])('reconstructs exact Analyst request and input hashes for %s', async mode => {
  const f = workerFixture();
  f.permits.releaseWithPolicy.mockResolvedValue(undefined);
  f.runtime.cpm.submitUnifiedInference.mockResolvedValue({
    requestId: f.requestId,
    status: 'SETTLED',
    result: {
      mode: 'JSON_INTENT',
      decision: {
        schemaVersion: 3,
        title: 'Compare A and B',
        summary: 'Option A fits simpler ops.',
        body: 'Detailed comparison.',
        sourceRefIds: [],
        limitations: [],
        recommendation: {
          optionIds: [],
          summary: 'Option A fits simpler ops.',
          conditions: [],
          sourceRefIds: [],
        },
      },
    },
  } as never);
  const v3Intent = analysisIntent(f.child.parentRun as never, f.child.parentRun.contextPacket as never, f.requestId, routeSet, undefined, {
    outputSchemaRef: 'ai.analysis.result.v3',
    delegatedGoal: 'Compare two items concisely',
    studyFollowUp: mode === 'new follow-up',
    optionLabels: { a: 'Option A', b: 'Option B' },
    analysisBrief: { preferences: ['Prefer simpler ops'] },
  });
  Object.assign(f.allocation, { requestHash: serviceBodyHash(v3Intent) });
  Object.assign(f.child, {
    inputHash: serviceBodyHash(v3Intent.messages),
    binding: {
      ...f.child.binding,
      goal: 'Compare two items concisely',
      ...(mode === 'standalone' ? {} : { followUpChildKind: 'STUDY_COACH', followUpGoal: 'Quiz' }),
      analysisOutputSchemaRef: 'ai.analysis.result.v3',
      optionLabels: { a: 'Option A', b: 'Option B' },
      analysisBrief: { preferences: ['Prefer simpler ops'] },
    },
  });
  await f.handle();
  expect(f.runtime.cpm.submitUnifiedInference).toHaveBeenCalledTimes(1);
  expect(f.runtime.cpm.submitUnifiedInference.mock.calls[0]![1]).toMatchObject({
    outputSchemaRef: 'ai.analysis.result.v3',
  });
  expect(f.child.status).toBe('COMPLETED');
});
