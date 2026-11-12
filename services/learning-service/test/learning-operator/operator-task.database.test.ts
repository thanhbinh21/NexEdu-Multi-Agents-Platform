import { randomUUID } from 'node:crypto';
import { monitorEventLoopDelay, performance } from 'node:perf_hooks';
import { loadDevelopmentIdentityEnv } from '../../../../scripts/lib/development-identities.cjs.cjs';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { PrismaService } from '../../src/prisma/prisma.service.js';
import { appendOperatorTaskMessage, OperatorTaskService, operatorRequestHash, type TaskPolicy } from '../../src/modules/agent-owner/operator/operator-task.service.js';
import { PersonalRoadmapService } from '../../src/modules/roadmap-knowledge/roadmap/personal-roadmap.service.js';
import { OperatorRunnerService } from '../../src/modules/agent-owner/operator/operator-runner.service.js';
import { OperatorTools } from '../../src/modules/agent-owner/operator/operator-tools.js';
import { OperatorWriteBoundary } from '../../src/modules/agent-owner/operator/operator-write-boundary.js';
import { operatorTaskView } from '../../src/modules/agent-owner/operator/operator.controller.js';

export function fixturePolicy(actors: string[]): TaskPolicy {
  return { enabled: true, allowApply: true, version: 'technical-fixture-v1', manifestVersion: 'fixture-v1', profileVersion: 'scripted-v1',
    allowedActors: actors, maxLiveTasks: 20, maxActorTasks: 1, maxSlots: 2,
    taskTtlMs: 86_400_000, workingTtlMs: 604_800_000, metadataTtlMs: 2_592_000_000,
    maxActiveMs: 120_000, maxCalls: 8, maxTools: 12, leaseMs: 30_000 };
}

describe.skipIf(process.env.RUN_DATABASE_TESTS !== 'true')('operator real database admission and fencing', () => {
  const owners = Array.from({ length: 21 }, () => `operator-fixture-${randomUUID()}`);
  let prisma: PrismaService;
  let tasks: OperatorTaskService;
  let owner: PersonalRoadmapService;
  let latencyPlanId: string | undefined;
  const actor = (index: number) => ({ userId: owners[index], userRole: 'learner', traceId: 'technical-fixture' });
  const liveAdmissionCount = async () => {
    const now = new Date();
    const [operatorTasks, companionTurns] = await Promise.all([
      prisma.learningOperatorTask.count({ where: { status: { in: ['QUEUED', 'RUNNING', 'WAITING_INPUT', 'WAITING_CONFIRMATION', 'APPLY_QUEUED', 'VERIFYING'] }, expiresAt: { gt: now } } }),
      prisma.learningCompanionTurn.count({ where: { status: { in: ['QUEUED', 'RUNNING'] } } }),
    ]);
    return operatorTasks + companionTurns;
  };
  const remainingLiveCapacity = async () => Math.max(0, fixturePolicy(owners).maxLiveTasks - await liveAdmissionCount());
  beforeAll(async () => { prisma = new PrismaService(); owner = new PersonalRoadmapService(prisma); tasks = new OperatorTaskService(prisma, fixturePolicy(owners)); });
  afterEach(async () => {
    if (!prisma) return;
    await prisma.learningOperatorTask.deleteMany({ where: { ownerId: { in: owners } } });
    if (latencyPlanId) {
      const plan = await prisma.personalRoadmap.findFirst({ where: { id: latencyPlanId, ownerId: owners[0] } });
      if (plan?.status === 'ACTIVE') await owner.archive(owners[0]!, plan.id, { commandId: randomUUID(), expectedRevision: plan.revision });
      latencyPlanId = undefined;
    }
  });
  afterAll(async () => { if (prisma) await prisma.$disconnect(); });

  it('replays before capacity, detects changed input, protects foreign reads', async () => {
    const input = { requestId: randomUUID(), kind: 'GOAL_TO_SKILLS', goal: 'Synthetic fixture goal', consent: { termsVersion: 'terms-v1', profileVersion: 'scripted-v1', accepted: true } };
    await expect(tasks.start(actor(0), { ...input, actorId: owners[0] })).rejects.toMatchObject({ code: 'INVALID_INPUT' });
    await expect(tasks.start(actor(0), { ...input, consent: { ...input.consent, profileVersion: 'stale-profile' } })).rejects.toMatchObject({ code: 'CONSENT_STALE' });
    const first = await tasks.start(actor(0), input);
    expect(first.consentVersion).toBe('terms-v1');
    expect((await tasks.start(actor(0), input)).id).toBe(first.id);
    await expect(tasks.start(actor(0), { ...input, goal: 'Changed' })).rejects.toMatchObject({ code: 'REQUEST_MISMATCH' });
    await expect(tasks.start(actor(0), { ...input, requestId: randomUUID() })).rejects.toMatchObject({ code: 'BUSY' });
    await expect(tasks.get(actor(1), first.id)).rejects.toMatchObject({ statusCode: 404 });
    const before = await tasks.get(actor(0), first.id);
    await tasks.get(actor(0), first.id);
    expect((await tasks.get(actor(0), first.id)).updatedAt).toEqual(before.updatedAt);
  });

  it('recovers an accepted task by owner and request ID without mutating it or exposing foreign requests', async () => {
    const input = { requestId: randomUUID(), kind: 'GOAL_TO_SKILLS', goal: 'Synthetic recovery fixture', consent: { termsVersion: 'terms-v1', profileVersion: 'scripted-v1', accepted: true } };
    const created = await tasks.start(actor(0), input);
    const before = await tasks.get(actor(0), created.id);
    expect((await tasks.getByRequestId(actor(0), input.requestId)).id).toBe(created.id);
    await expect(tasks.getByRequestId(actor(1), input.requestId)).rejects.toMatchObject({ statusCode: 404 });
    expect((await tasks.get(actor(0), created.id)).updatedAt).toEqual(before.updatedAt);
  });

  it('accepts one owner message at the current waiting revision and replays it exactly once', async () => {
    const startInput = { requestId: randomUUID(), kind: 'GOAL_TO_SKILLS', goal: 'Synthetic chat fixture',
      consent: { termsVersion: 'terms-v1', profileVersion: 'scripted-v1', accepted: true } };
    const task = await tasks.start(actor(0), startInput);
    await prisma.learningOperatorTask.update({ where: { id: task.id }, data: { status: 'WAITING_INPUT', taskRevision: 2,
      checkpoint: { question: 'Java or SQL?' } } });
    const message = { requestId: randomUUID(), expectedTaskRevision: 2, text: 'Java; learner@example.com' };
    const accepted = await tasks.control(actor(0), task.id, message.requestId, message, 'message');
    const replay = await tasks.control(actor(0), task.id, message.requestId, message, 'message');
    const acceptedMessages = (accepted.payload as { messages: Array<{ id: string; role: string; text: string; createdAt: string }> }).messages;
    expect(replay.id).toBe(accepted.id);
    expect((replay.payload as { messages: Array<{ id: string; role: string; text: string; createdAt: string }> }).messages).toEqual(acceptedMessages);
    expect(accepted.status).toBe('QUEUED');
    expect(accepted.taskRevision).toBe(3);
    expect(acceptedMessages).toEqual([
      { id: `${task.id}:question:current`, role: 'assistant', text: 'Java or SQL?', createdAt: task.acceptedAt.toISOString() },
      expect.objectContaining({ id: message.requestId, role: 'user', text: 'Java; [email]' }),
    ]);
    expect(acceptedMessages.filter(row => row.id === message.requestId)).toHaveLength(1);
    await expect(tasks.control(actor(0), task.id, message.requestId, { ...message, text: 'Python instead' }, 'message'))
      .rejects.toMatchObject({ code: 'REQUEST_MISMATCH' });

    await prisma.learningOperatorTask.update({ where: { id: task.id }, data: { status: 'RUNNING' } });
    await expect(tasks.control(actor(0), task.id, randomUUID(), { expectedTaskRevision: 3, text: 'another turn' }, 'message'))
      .rejects.toMatchObject({ code: 'STALE_TASK' });
    const afterStale = (await tasks.get(actor(0), task.id)).payload as { messages: Array<{ id: string; role: string; text: string; createdAt: string }> };
    expect(afterStale.messages).toEqual(acceptedMessages);
    expect(afterStale.messages.filter(row => row.id === message.requestId)).toHaveLength(1);
  });

  it('seeds legacy clarification history into the transcript before accepting the first message', async () => {
    const task = await tasks.start(actor(0), { requestId: randomUUID(), kind: 'GOAL_TO_SKILLS', goal: 'Synthetic legacy transcript fixture',
      consent: { termsVersion: 'terms-v1', profileVersion: 'scripted-v1', accepted: true } });
    await prisma.learningOperatorTask.update({ where: { id: task.id }, data: { status: 'WAITING_INPUT', taskRevision: 2,
      payload: { goal: 'Synthetic legacy transcript fixture' },
      checkpoint: { question: 'Which Skill, learner@example.com?', conversation: [
        { question: 'Earlier question learner@example.com?', answer: 'Known answer +1 (415) 555-0100' },
      ] } } });

    const requestId = randomUUID();
    const accepted = await tasks.control(actor(0), task.id, requestId,
      { expectedTaskRevision: 2, text: 'Choose SQL' }, 'message');
    const refreshed = operatorTaskView(accepted);

    expect(refreshed.messages).toEqual([
      { id: task.id, role: 'user', text: 'Synthetic legacy transcript fixture', createdAt: task.acceptedAt.toISOString() },
      { id: `${task.id}:question:0`, role: 'assistant', text: 'Earlier question [email]?', createdAt: task.acceptedAt.toISOString() },
      { id: `${task.id}:answer:0`, role: 'user', text: 'Known answer [phone]', createdAt: task.acceptedAt.toISOString() },
      { id: `${task.id}:question:current`, role: 'assistant', text: 'Which Skill, [email]?', createdAt: task.acceptedAt.toISOString() },
      { id: requestId, role: 'user', text: 'Choose SQL', createdAt: expect.any(String) },
    ]);
  });

  it('keeps the owned proposal context when a legacy checkpoint has no currentProposal', async () => {
    const testActor = actor(2);
    const task = await tasks.start(testActor, { requestId: randomUUID(), kind: 'GOAL_TO_SKILLS', goal: 'Synthetic legacy proposal fixture',
      consent: { termsVersion: 'terms-v1', profileVersion: 'scripted-v1', accepted: true } });
    const operationId = randomUUID();
    await prisma.learningOperatorOperation.create({ data: { id: operationId, taskId: task.id, ownerId: testActor.userId,
      proposalRevision: 1, kind: 'GOAL_TO_SKILLS', recipeHash: 'a'.repeat(64), effectiveHash: 'b'.repeat(64),
      sourceFingerprint: 'c'.repeat(64), documentHash: 'd'.repeat(64), initStateHash: 'e'.repeat(64), commandId: randomUUID(),
      status: 'DRAFT', payload: { title: 'Existing SQL plan', skills: [{ catalogRef: { kind: 'ROADMAP', id: 'roadmap.sql' } }] },
      projection: { title: 'Existing SQL plan' } } });
    await prisma.learningOperatorTask.update({ where: { id: task.id }, data: { status: 'WAITING_CONFIRMATION', taskRevision: 2,
      currentOperationId: operationId, payload: { goal: 'Synthetic legacy proposal fixture' }, checkpoint: { observations: [] } } });
    const plansBefore = await prisma.personalRoadmap.count({ where: { ownerId: testActor.userId } });

    const updated = await tasks.control(testActor, task.id, randomUUID(), { expectedTaskRevision: 2, text: 'Please revise it' }, 'message');

    expect(updated.status).toBe('QUEUED');
    expect(updated.checkpoint).toMatchObject({ currentProposal: { title: 'Existing SQL plan', skillRoadmapIds: ['roadmap.sql'] } });
    expect((await prisma.learningOperatorOperation.findUnique({ where: { id: operationId } }))?.status).toBe('REJECTED');
    expect(await prisma.personalRoadmap.count({ where: { ownerId: testActor.userId } })).toBe(plansBefore);
  });

  it('reserves enough UTF-8 transcript space for a maximum-length assistant reply', async () => {
    const task = await tasks.start(actor(0), { requestId: randomUUID(), kind: 'GOAL_TO_SKILLS', goal: 'Synthetic transcript capacity fixture',
      consent: { termsVersion: 'terms-v1', profileVersion: 'scripted-v1', accepted: true } });
    const createdAt = new Date().toISOString();
    const priorMessages = Array.from({ length: 3 }, (_, turn) => [
      { id: randomUUID(), role: 'user', text: `User ${turn} ${'u'.repeat(700)}`, createdAt },
      { id: randomUUID(), role: 'assistant', text: `Assistant ${turn} ${'a'.repeat(700)}`, createdAt },
    ]).flat();
    await prisma.learningOperatorTask.update({ where: { id: task.id }, data: { status: 'WAITING_INPUT', taskRevision: 2,
      payload: { goal: 'Synthetic transcript capacity fixture', messages: priorMessages }, checkpoint: { question: 'Continue?' } } });

    await expect(tasks.control(actor(0), task.id, randomUUID(), { expectedTaskRevision: 2, text: 'Continue '.repeat(50) }, 'message'))
      .rejects.toMatchObject({ code: 'QUOTA_EXCEEDED' });
    expect(await tasks.get(actor(0), task.id)).toMatchObject({ status: 'WAITING_INPUT', taskRevision: 2 });

    const safeTask = await tasks.start(actor(1), { requestId: randomUUID(), kind: 'GOAL_TO_SKILLS', goal: 'Small transcript fixture',
      consent: { termsVersion: 'terms-v1', profileVersion: 'scripted-v1', accepted: true } });
    await prisma.learningOperatorTask.update({ where: { id: safeTask.id }, data: { status: 'WAITING_INPUT', taskRevision: 2 } });
    const accepted = await tasks.control(actor(1), safeTask.id, randomUUID(), { expectedTaskRevision: 2, text: 'Continue' }, 'message');
    const withMaximumReply = appendOperatorTaskMessage(accepted.payload as Record<string, unknown>, {
      id: randomUUID(), role: 'assistant', text: '界'.repeat(1000), createdAt: new Date().toISOString(),
    });
    expect(Buffer.byteLength(JSON.stringify(withMaximumReply.messages))).toBeLessThanOrEqual(8_000);
  });

  it('rejects confirmation of a draft that is no longer the task current proposal', async () => {
    const task = await tasks.start(actor(0), { requestId: randomUUID(), kind: 'GOAL_TO_SKILLS', goal: 'Synthetic stale proposal fixture',
      consent: { termsVersion: 'terms-v1', profileVersion: 'scripted-v1', accepted: true } });
    const oldOperationId = randomUUID(), currentOperationId = randomUUID();
    const createDraft = (id: string, revision: number, recipeHash: string) => prisma.learningOperatorOperation.create({ data: { id, taskId: task.id,
      ownerId: owners[0]!, proposalRevision: revision, kind: 'GOAL_TO_SKILLS', recipeHash, effectiveHash: 'b'.repeat(64), sourceFingerprint: 'c'.repeat(64),
      documentHash: 'd'.repeat(64), initStateHash: 'e'.repeat(64), commandId: randomUUID(), status: 'DRAFT', payload: { title: 'Draft' }, projection: { title: 'Draft' } } });
    await createDraft(oldOperationId, 1, 'a'.repeat(64));
    await createDraft(currentOperationId, 2, 'f'.repeat(64));
    await prisma.learningOperatorTask.update({ where: { id: task.id }, data: { status: 'WAITING_CONFIRMATION', taskRevision: 2, currentOperationId } });

    await expect(tasks.control(actor(0), task.id, randomUUID(), { expectedTaskRevision: 2, operationId: oldOperationId, proposalRevision: 1,
      recipeHash: 'a'.repeat(64), effectiveHash: 'b'.repeat(64) }, 'confirm')).rejects.toMatchObject({ code: 'STALE_PROPOSAL' });
    expect((await tasks.get(actor(0), task.id)).status).toBe('WAITING_CONFIRMATION');
    expect((await prisma.learningOperatorOperation.findUnique({ where: { id: oldOperationId } }))?.status).toBe('DRAFT');
  });

  it('resumes only a safe unavailable turn without refreshing task budgets or expiry', async () => {
    const task = await tasks.start(actor(0), { requestId: randomUUID(), kind: 'GOAL_TO_SKILLS', goal: 'Synthetic recovery fixture',
      consent: { termsVersion: 'terms-v1', profileVersion: 'scripted-v1', accepted: true } });
    const expiry = new Date(Date.now() + 60_000);
    await prisma.learningOperatorTask.update({ where: { id: task.id }, data: { status: 'PARTIAL', taskRevision: 2,
      decisionCount: 3, toolCount: 2, activeUsedMs: 7_000, expiresAt: expiry, outcome: { reason: 'UNAVAILABLE' } } });
    const input = { requestId: randomUUID(), expectedTaskRevision: 2 };

    const recovered = await tasks.recover(actor(0), task.id, input, async () => { throw new Error('No owner effect to verify'); });
    const replay = await tasks.recover(actor(0), task.id, input, async () => { throw new Error('Idempotent replay must not read back again'); });

    expect(recovered.action).toBe('RESUMED');
    expect(recovered.task.status).toBe('QUEUED');
    expect(replay.task.taskRevision).toBe(recovered.task.taskRevision);
    expect(recovered.task).toMatchObject({ decisionCount: 3, toolCount: 2, activeUsedMs: 7_000, expiresAt: expiry });
  });

  it('reconciles an owner-unknown operation read-only and blocks replacement creation until resolved', async () => {
    const task = await tasks.start(actor(0), { requestId: randomUUID(), kind: 'GOAL_TO_SKILLS', goal: 'Synthetic owner recovery fixture',
      consent: { termsVersion: 'terms-v1', profileVersion: 'scripted-v1', accepted: true } });
    const operationId = randomUUID();
    await prisma.learningOperatorOperation.create({ data: { id: operationId, taskId: task.id, ownerId: owners[0]!, proposalRevision: 1,
      kind: 'GOAL_TO_SKILLS', recipeHash: 'a'.repeat(64), effectiveHash: 'b'.repeat(64), sourceFingerprint: 'c'.repeat(64),
      documentHash: 'd'.repeat(64), initStateHash: 'e'.repeat(64), commandId: randomUUID(), status: 'UNKNOWN', receiptKey: 'fixture-unknown' } });
    await prisma.learningOperatorTask.update({ where: { id: task.id }, data: { status: 'PARTIAL', taskRevision: 2,
      currentOperationId: operationId, outcome: { kind: 'UNKNOWN', reason: 'NO_OWNER_RECEIPT' } } });

    const recovered = await tasks.recover(actor(0), task.id, { requestId: randomUUID(), expectedTaskRevision: 2 }, async () => ({ kind: 'UNKNOWN', reason: 'NO_OWNER_RECEIPT' }));

    expect(recovered.action).toBe('UNRESOLVED');
    expect(recovered.task.status).toBe('PARTIAL');
    await expect(tasks.start(actor(0), { requestId: randomUUID(), kind: 'GOAL_TO_SKILLS', goal: 'Do not duplicate an unknown write',
      consent: { termsVersion: 'terms-v1', profileVersion: 'scripted-v1', accepted: true } })).rejects.toMatchObject({ code: 'UNKNOWN_OUTCOME' });
  });

  it('pins the server evaluation mode and batch and never accepts a client mode override', async () => {
    const evaluationPolicy = { ...fixturePolicy(owners), providerEnabled: false, evaluationProfile: {
      mode: 'DETERMINISTIC' as const, batchId: 'batch-fixture', batchStartDay: new Date('2026-10-20T00:00:00.000Z'),
      profileVersion: 'scripted-v1', allowedActors: [owners[0]!],
    } };
    const evaluated = new OperatorTaskService(prisma, evaluationPolicy);
    const input = { requestId: randomUUID(), kind: 'GOAL_TO_SKILLS', goal: 'Learn SQL learner@example.com', consent: { termsVersion: evaluationPolicy.version, profileVersion: 'scripted-v1', accepted: true } };
    const disabledProvider = new OperatorTaskService(prisma, { ...fixturePolicy(owners), providerEnabled: false });
    await expect(disabledProvider.start(actor(0), input)).rejects.toMatchObject({ code: 'UNAVAILABLE' });
    await expect(evaluated.start(actor(0), { ...input, consent: { ...input.consent, termsVersion: 'stale-terms' } })).rejects.toMatchObject({ code: 'CONSENT_STALE' });
    const task = await evaluated.start(actor(0), input);
    expect(task).toMatchObject({ executionMode: 'DETERMINISTIC', evalBatchId: 'batch-fixture',
      evalBatchStartDay: new Date('2026-10-20T00:00:00.000Z') });
    expect((task.payload as { goal: string }).goal).toBe('Learn SQL [email]');
    evaluationPolicy.version = 'technical-fixture-v2';
    expect((await evaluated.start(actor(0), input)).id).toBe(task.id);
    await expect(evaluated.start(actor(1), { ...input, requestId: randomUUID() })).rejects.toMatchObject({ code: 'UNAVAILABLE' });
    await expect(evaluated.start(actor(0), { ...input, requestId: randomUUID(), executionMode: 'AI_WORKFLOW' } as any))
      .rejects.toMatchObject({ code: 'INVALID_INPUT' });
    const waiting = await prisma.learningOperatorTask.update({ where: { id: task.id }, data: {
      status: 'WAITING_INPUT', taskRevision: { increment: 1 }, leaseToken: { increment: 1 }, workerSlot: null, leaseUntil: null,
    } });
    evaluationPolicy.evaluationProfile.allowedActors = [];
    await expect(evaluated.control(actor(0), task.id, randomUUID(), { expectedTaskRevision: waiting.taskRevision, text: 'Continue' }, 'message'))
      .rejects.toMatchObject({ code: 'UNAVAILABLE' });
    await expect(evaluated.control(actor(0), task.id, randomUUID(), { expectedTaskRevision: waiting.taskRevision }, 'cancel'))
      .resolves.toMatchObject({ status: 'CANCELLED' });
  });

  it('rejects arbitrary goals and answers before storage in the free-fixture lane', async () => {
    const fixtureTasks = new OperatorTaskService(prisma, { ...fixturePolicy(owners), fixtureTextHashes: [operatorRequestHash('Approved synthetic SQL goal')] });
    const input = { requestId: randomUUID(), kind: 'GOAL_TO_SKILLS', goal: 'Approved synthetic SQL goal',
      consent: { termsVersion: 'terms-v1', profileVersion: 'scripted-v1', accepted: true } };
    await expect(fixtureTasks.start(actor(0), { ...input, goal: 'Unapproved private learner context' })).rejects.toMatchObject({ code: 'OUTSIDE_SCOPE' });
    const task = await fixtureTasks.start(actor(0), input);
    await expect(fixtureTasks.control(actor(0), task.id, randomUUID(), { expectedTaskRevision: task.taskRevision, answer: 'Unapproved private response' }, 'input'))
      .rejects.toMatchObject({ code: 'OUTSIDE_SCOPE' });
    expect((await fixtureTasks.get(actor(0), task.id)).payload).toMatchObject({ goal: input.goal });
    expect(await prisma.learningOperatorTask.count({ where: { ownerId: owners[0] } })).toBe(1);
  });

  it('enforces remaining global admission capacity; cancellation fences old leases', async () => {
    const available = await remainingLiveCapacity();
    expect(available, 'the shared database must have two global slots for worker-lease fencing').toBeGreaterThanOrEqual(2);
    const results = await Promise.allSettled(owners.map((_, i) => tasks.start(actor(i), { requestId: randomUUID(), kind: 'GOAL_TO_SKILLS', goal: 'Synthetic capacity fixture',
      consent: { termsVersion: 'terms-v1', profileVersion: 'scripted-v1', accepted: true } })));
    const fulfilled = results.filter((result): result is PromiseFulfilledResult<Awaited<ReturnType<typeof tasks.start>>> => result.status === 'fulfilled');
    const rejected = results.filter((result): result is PromiseRejectedResult => result.status === 'rejected');
    expect(fulfilled.length).toBe(Math.min(available, owners.length));
    expect(rejected.length).toBe(owners.length - Math.min(available, owners.length));
    expect(rejected.every(result => result.reason?.code === 'BUSY')).toBe(true);
    expect(await liveAdmissionCount()).toBeLessThanOrEqual(fixturePolicy(owners).maxLiveTasks);
    const claims = await Promise.all([tasks.claim(), tasks.claim(), tasks.claim()]);
    expect(claims.filter(Boolean)).toHaveLength(2);
    const lease = claims.find(Boolean)!;
    const a = { userId: lease.ownerId, userRole: 'learner', traceId: 'fixture' };
    await tasks.control(a, lease.taskId, randomUUID(), { expectedTaskRevision: 1 }, 'cancel');
    await expect(tasks.updateLease(lease, { status: 'COMPLETED' })).rejects.toMatchObject({ code: 'STALE_TASK' });
    expect((await tasks.get(a, lease.taskId)).status).toBe('CANCELLED');
  }, 60_000);

  it('keeps owner read paths error-free with two active tasks and the remaining capacity queued', async () => {
    const available = await remainingLiveCapacity();
    expect(available, 'the shared database must have at least three global slots for two workers and a queued backlog').toBeGreaterThanOrEqual(3);
    let fixtureOwners = owners.slice(0, available);
    const ownerId = owners[0]!;
    const plan = await owner.create(ownerId, { commandId: randomUUID(), mode: 'BLANK', title: `Latency fixture ${ownerId}` });
    latencyPlanId = plan.planId;
    const readPaths = {
      list: async () => { expect((await owner.list(ownerId)).entries.some(entry => entry.id === plan.planId)).toBe(true); },
      get: async () => { expect((await owner.get(ownerId, plan.planId)).id).toBe(plan.planId); },
      progress: async () => { expect((await owner.getProgress(ownerId, plan.planId)).planId).toBe(plan.planId); },
    };
    const summarize = (durations: number[]) => {
      const sorted = [...durations].sort((a, b) => a - b);
      const percentile = (fraction: number) => sorted[Math.max(0, Math.ceil(sorted.length * fraction) - 1)] ?? 0;
      return { sampleCount: sorted.length, p50: percentile(0.5), p90: percentile(0.9), p95: percentile(0.95), max: sorted.at(-1) ?? 0 };
    };
    const measure = async (phase: 'baseline' | 'loaded') => {
      const startedAt = new Date().toISOString();
      const started = performance.now();
      const metrics: Record<string, { summary: ReturnType<typeof summarize>; durationsMs: number[]; errors: string[] }> = {};
      for (const [name, read] of Object.entries(readPaths)) {
        const results = await Promise.all(Array.from({ length: 30 }, async () => {
          const started = performance.now();
          try { await read(); return { durationMs: performance.now() - started }; }
          catch (error) { return { durationMs: performance.now() - started, error: error instanceof Error ? error.message : 'owner read failed' }; }
        }));
        const durationsMs = results.map(result => result.durationMs);
        metrics[name] = { summary: summarize(durationsMs), durationsMs, errors: results.flatMap(result => 'error' in result ? [result.error] : []) };
      }
      return { phase, startedAt, endedAt: new Date().toISOString(), wallMs: performance.now() - started, metrics };
    };
    const measureHttp = async (phase: 'baseline' | 'loaded') => {
      if (process.env.RUN_OPERATOR_HTTP_CAPACITY !== 'true') return undefined;
      const { loadLocalEnv } = await import('../../src/infrastructure/runtime/load-env.js');
      loadLocalEnv();
      loadDevelopmentIdentityEnv();
      const email = process.env.E2E_STUDENT_FREE_EMAIL;
      const password = process.env.E2E_PASSWORD;
      const planId = process.env.OPERATOR_HTTP_CAPACITY_PLAN_ID;
      if (!email || !password || !planId) throw new Error('HTTP capacity measurement requires development login and an existing archived owner plan');
      const webOrigin = process.env.E2E_BASE_URL ?? 'http://localhost:3000';
      const gateway = process.env.KONG_BASE_URL ?? process.env.GATEWAY_URL ?? 'http://localhost:8000';
      const login = await fetch(`${gateway.replace(/\/$/, '')}/auth/login`, {
        method: 'POST', headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ email, password }), cache: 'no-store', signal: AbortSignal.timeout(15_000),
      });
      const loginBody = await login.json() as { data?: { accessToken?: unknown } };
      const accessToken = loginBody.data?.accessToken;
      if (!login.ok || typeof accessToken !== 'string') throw new Error(`HTTP capacity login failed with ${login.status}`);
      const payload = accessToken.split('.')[1];
      const identity = payload ? JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as { userId?: unknown } : null;
      if (!identity || typeof identity.userId !== 'string') throw new Error('HTTP capacity login token did not contain a user ID');
      const headers = {
        cookie: `accessToken=${accessToken}`,
        origin: webOrigin,
        'x-expected-user-id': identity.userId,
      };
      const paths = {
        list: '/api/my-roadmaps?status=ARCHIVED',
        get: `/api/my-roadmaps/${encodeURIComponent(planId)}`,
        progress: `/api/my-roadmaps/${encodeURIComponent(planId)}/progress`,
      };
      const startedAt = new Date().toISOString();
      const started = performance.now();
      const metrics: Record<string, { summary: ReturnType<typeof summarize>; durationsMs: number[]; errors: string[] }> = {};
      for (const [name, path] of Object.entries(paths)) {
        const sample = async () => {
          const started = performance.now();
          const errors: string[] = [];
          try {
            const response = await fetch(new URL(path, webOrigin), { headers, cache: 'no-store', signal: AbortSignal.timeout(15_000) });
            const body = await response.json() as { success?: unknown; data?: unknown };
            if (!response.ok || body.success !== true) errors.push(`HTTP ${response.status} or unsuccessful envelope`);
            if (name === 'list') {
              const entries = (body.data as { entries?: Array<{ id?: unknown }> } | undefined)?.entries;
              if (!entries?.some(entry => entry.id === planId)) errors.push('archived list omitted supplied owner plan');
            } else if (name === 'get') {
              if ((body.data as { id?: unknown } | undefined)?.id !== planId) errors.push('get returned a different owner plan');
            } else if ((body.data as { planId?: unknown } | undefined)?.planId !== planId) {
              errors.push('progress returned a different owner plan');
            }
          } catch (error) {
            errors.push(error instanceof Error ? error.message : 'HTTP read failed');
          }
          const elapsed = performance.now() - started;
          // Stay below Kong's existing 100/min cap; pacing is excluded from measured latency.
          await new Promise(resolve => setTimeout(resolve, Math.max(0, 700 - elapsed)));
          return { elapsed, errors };
        };
        await sample(); // warm the same route before collecting sequential samples
        const samples: Awaited<ReturnType<typeof sample>>[] = [];
        for (let index = 0; index < 30; index += 1) {
          const result = await sample();
          samples.push(result);
          if (result.errors.length) break;
        }
        const durationsMs = samples.map(result => result.elapsed);
        metrics[name] = { summary: summarize(durationsMs), durationsMs, errors: samples.flatMap(result => result.errors) };
      }
      return { phase, startedAt, endedAt: new Date().toISOString(), wallMs: performance.now() - started, metrics };
    };
    const baseline = await measure('baseline');
    const baselineHttp = await measureHttp('baseline');
    const httpMode = process.env.RUN_OPERATOR_HTTP_CAPACITY === 'true';
    const capacityTasks = httpMode ? new OperatorTaskService(prisma, { ...fixturePolicy(owners), manifestVersion: 'operator-http-capacity-v1' }) : tasks;
    if (httpMode) tasks = capacityTasks;
    const admissions = await Promise.all(fixtureOwners.map((_, index) => tasks.start(actor(index), {
      requestId: randomUUID(), kind: 'GOAL_TO_SKILLS', goal: httpMode ? `Synthetic SQL capacity track ${index}` : 'Synthetic capacity fixture',
      consent: { termsVersion: 'terms-v1', profileVersion: 'scripted-v1', accepted: true },
    })));
    expect(admissions).toHaveLength(fixtureOwners.length);
    fixtureOwners = admissions.map(admission => admission.ownerId);

    let releaseProvider!: () => void;
    let activeWorkersReady!: () => void;
    let activeCount = 0;
    const providerGate = new Promise<void>(resolve => { releaseProvider = resolve; });
    const activeWorkers = new Promise<void>(resolve => { activeWorkersReady = resolve; });
    const scripted = { decide: async (input: any, signal?: AbortSignal) => {
      if (httpMode) {
        const observations = input.checkpoint?.observations ?? [];
        const last = observations.at(-1);
        let decision: any;
        if (!last) decision = { kind: 'tool', name: 'search_skills', args: { query: 'SQL', page: 1, limit: 8 } };
        else if (last.name === 'search_skills') {
          const roadmapId = last.observation?.data?.results?.[0]?.roadmapId;
          decision = roadmapId ? { kind: 'tool', name: 'read_skill', args: { roadmapId, page: 1, limit: 2 } } : { kind: 'stop', reason: 'OUTSIDE_SCOPE' };
        } else if (last.name === 'read_skill') {
          const roadmapId = last.observation?.sourceRefs?.find((ref: string) => ref.startsWith('ROADMAP:'))?.slice('ROADMAP:'.length);
          decision = last.observation?.nextPage !== undefined
            ? { kind: 'tool', name: 'read_skill', args: { roadmapId, page: last.observation.nextPage, limit: 2 } }
            : { kind: 'tool', name: 'preview_skills', args: { roadmapIds: [roadmapId] } };
        } else if (last.name === 'preview_skills') decision = { kind: 'present', candidateId: last.observation?.candidateId,
          reasonClaims: [{ text: 'The reviewed SQL Skill matches the synthetic goal.', sourceRefs: ['ROADMAP:roadmap.sql'] }] };
        else decision = { kind: 'stop', reason: 'OUTSIDE_SCOPE' };
        activeCount += 1;
        try {
          if (activeCount === 2) activeWorkersReady();
          if (activeCount > 2) throw new Error('Operator capacity fixture exceeded two active workers');
          await new Promise<void>((resolve, reject) => {
            if (signal?.aborted) { reject(new Error('scripted decision aborted')); return; }
            const timer = setTimeout(done, 10_000);
            function done() { signal?.removeEventListener('abort', abort); resolve(); }
            function abort() { clearTimeout(timer); signal?.removeEventListener('abort', abort); reject(new Error('scripted decision aborted')); }
            signal?.addEventListener('abort', abort, { once: true });
          });
          return { decision, providerStatus: 'SCRIPTED_CAPACITY_FIXTURE', rawResponseHash: 'fixture' };
        } finally { activeCount -= 1; }
      }
      activeCount += 1;
      try {
        if (activeCount === 2) activeWorkersReady();
        await providerGate;
        return { decision: { kind: 'stop', reason: 'OUTSIDE_SCOPE' }, providerStatus: 'SCRIPTED_CAPACITY_FIXTURE', rawResponseHash: 'fixture' };
      } finally { activeCount -= 1; }
    } };
    const runner = new OperatorRunnerService(tasks, new OperatorTools(owner), scripted, new OperatorWriteBoundary(prisma, owner, tasks.policy, async () => {}), async () => {});
    const running = runner.tick();
    let readinessTimer: ReturnType<typeof setTimeout> | undefined;
    const occupancySamples: Array<{ at: string; running: number; queued: number; maxQueueAgeMs: number; decisions: number; tools: number }> = [];
    let sampling = false;
    const sampleOccupancy = async () => {
      if (sampling) return;
      sampling = true;
      try {
      const rows = await prisma.learningOperatorTask.findMany({ where: { ownerId: { in: fixtureOwners } },
          select: { status: true, acceptedAt: true, decisionCount: true, toolCount: true } });
        const queued = rows.filter(row => row.status === 'QUEUED');
        occupancySamples.push({ at: new Date().toISOString(), running: rows.filter(row => row.status === 'RUNNING').length, queued: queued.length,
          maxQueueAgeMs: Math.max(0, ...queued.map(row => Date.now() - row.acceptedAt.getTime())),
          decisions: rows.reduce((total, row) => total + row.decisionCount, 0), tools: rows.reduce((total, row) => total + row.toolCount, 0) });
      } finally { sampling = false; }
    };
    const loadSampler = httpMode ? setInterval(() => { void sampleOccupancy(); }, 5_000) : undefined;
    let loaded: Awaited<ReturnType<typeof measure>> | undefined;
    let loadedHttp: Awaited<ReturnType<typeof measureHttp>> = undefined;
    let cpuStart: NodeJS.CpuUsage | undefined;
    let cpuEnd: NodeJS.CpuUsage | undefined;
    let memoryStart: NodeJS.MemoryUsage | undefined;
    let memoryEnd: NodeJS.MemoryUsage | undefined;
    let eventLoop: ReturnType<typeof monitorEventLoopDelay> | undefined;
    const loadStarted = performance.now();
    let initialOccupancy: typeof occupancySamples[number] | undefined;
    let thirdClaimRefused = false;
    try {
      await Promise.race([activeWorkers, new Promise<never>((_, reject) => {
        readinessTimer = setTimeout(() => reject(new Error('Two capacity workers did not enter the provider barrier')), 10_000);
      })]);
      clearTimeout(readinessTimer);
      const counts = await prisma.learningOperatorTask.groupBy({ by: ['status'], where: { ownerId: { in: fixtureOwners } }, _count: { _all: true } });
      const initialCounts = Object.fromEntries(counts.map(row => [row.status, row._count._all]));
      const thirdClaim = await tasks.claim();
      thirdClaimRefused = thirdClaim === null;
      await sampleOccupancy();
      initialOccupancy = occupancySamples.at(-1);
      if (httpMode) {
        cpuStart = process.cpuUsage(); memoryStart = process.memoryUsage();
        eventLoop = monitorEventLoopDelay({ resolution: 20 }); eventLoop.enable();
      }
      loaded = await measure('loaded');
      loadedHttp = await measureHttp('loaded');
      await sampleOccupancy();
      initialOccupancy = { ...initialOccupancy!, running: initialCounts.RUNNING ?? 0, queued: initialCounts.QUEUED ?? 0 };
    } finally {
      clearTimeout(readinessTimer);
      if (loadSampler) clearInterval(loadSampler);
      await sampleOccupancy();
      cpuEnd = httpMode ? process.cpuUsage(cpuStart) : undefined;
      memoryEnd = httpMode ? process.memoryUsage() : undefined;
      eventLoop?.disable();
      releaseProvider();
      runner.onModuleDestroy();
      await running;
    }
    const finalRows = await prisma.learningOperatorTask.findMany({ where: { ownerId: { in: fixtureOwners } },
      select: { status: true, decisionCount: true, toolCount: true, workerSlot: true, acceptedAt: true } });
    const finalCounts = Object.fromEntries([...new Set(finalRows.map(row => row.status))].map(status => [status, finalRows.filter(row => row.status === status).length]));
    const baselineP95Ms = Object.fromEntries(Object.entries(baseline.metrics).map(([name, value]) => [name, value.summary.p95]));
    const loadedP95Ms = Object.fromEntries(Object.entries(loaded?.metrics ?? {}).map(([name, value]) => [name, value.summary.p95]));
    const increasePct = Object.fromEntries(Object.keys(baselineP95Ms).map(name => [name,
      Math.round(((loadedP95Ms[name]! / baselineP95Ms[name]!) - 1) * 1000) / 10]));
    const httpErrors = [...Object.values(baselineHttp?.metrics ?? {}), ...Object.values(loadedHttp?.metrics ?? {})].flatMap(metric => metric.errors);
    const httpIncreasePct = baselineHttp && loadedHttp ? Object.fromEntries(Object.keys(baselineHttp.metrics).map(name => [name,
      Math.round(((loadedHttp.metrics[name]!.summary.p95 / baselineHttp.metrics[name]!.summary.p95) - 1) * 1000) / 10])) : undefined;
    process.stdout.write('Operator development capacity sample ' + JSON.stringify({
      workload: httpMode ? 'SCRIPTED_SQL_TOOL_SEQUENCE' : 'PARKED_SCRIPTED_PROVIDER_BARRIER',
      liveTaskCap: 20, fixtureTaskCount: fixtureOwners.length, initialOccupancy, thirdClaimRefused, finalCounts,
      baselineOwner: baseline, loadedOwner: loaded, ownerIncreasePct: increasePct,
      ...(baselineHttp && loadedHttp ? { baselineHttp, loadedHttp, httpIncreasePct } : {}),
      ownerErrors: Object.values(loaded?.metrics ?? {}).flatMap(metric => metric.errors), httpErrors,
      occupancySamples, finalDecisionCount: finalRows.reduce((total, row) => total + row.decisionCount, 0),
      finalToolCount: finalRows.reduce((total, row) => total + row.toolCount, 0),
      ...(httpMode ? { loadedWallMs: performance.now() - loadStarted, cpuDeltaMicros: cpuEnd,
        memoryStart, memoryEnd, eventLoopDelayMs: eventLoop ? { mean: eventLoop.mean / 1e6, max: eventLoop.max / 1e6 } : undefined,
        externalProviderCalls: 0 } : { externalProviderCalls: 0 }),
    }) + '\n');
    expect(activeCount, 'runner must stay within its two active slots').toBeLessThanOrEqual(2);
    expect(thirdClaimRefused).toBe(true);
    expect(finalRows.filter(row => row.status === 'RUNNING')).toHaveLength(0);
    expect(finalRows.filter(row => row.workerSlot !== null)).toHaveLength(0);
    expect(initialOccupancy).toMatchObject({ running: 2, queued: fixtureOwners.length - 2 });
    expect(Object.values(loaded?.metrics ?? {}).flatMap(metric => metric.errors), 'loaded owner reads must not error').toHaveLength(0);
    expect(Object.values(baseline.metrics).flatMap(metric => metric.errors), 'baseline owner reads must not error').toHaveLength(0);
    expect(httpErrors, 'HTTP capacity reads must not error').toHaveLength(0);
    if (httpMode) {
      const expectedHttpSamples = { list: 30, get: 30, progress: 30 };
      expect(Object.fromEntries(Object.entries(baselineHttp?.metrics ?? {}).map(([name, metric]) => [name, metric.summary.sampleCount])))
        .toEqual(expectedHttpSamples);
      expect(Object.fromEntries(Object.entries(loadedHttp?.metrics ?? {}).map(([name, metric]) => [name, metric.summary.sampleCount])))
        .toEqual(expectedHttpSamples);
    }
    for (const [name, increase] of Object.entries(increasePct)) {
      expect(increase, `${name} owner p95 increase must stay within the 20% capacity gate`).toBeLessThanOrEqual(20);
    }
    for (const [name, increase] of Object.entries(httpIncreasePct ?? {})) {
      expect(increase, `${name} HTTP p95 increase must stay within the 20% capacity gate`).toBeLessThanOrEqual(20);
    }
    expect(finalRows.every(row => row.decisionCount <= 8 && row.toolCount <= 12)).toBe(true);
    if (httpMode) {
      expect(finalRows.filter(row => row.toolCount > 0).length, 'both workers must execute real public tools').toBeGreaterThanOrEqual(2);
      expect(finalRows.reduce((total, row) => total + row.toolCount, 0), 'the active load must advance through the SQL tool sequence').toBeGreaterThanOrEqual(10);
    }
  }, process.env.RUN_OPERATOR_HTTP_CAPACITY === 'true' ? 360_000 : 60_000);

  it('replays cancellation without another revision or fence increment', async () => {
    const input = { requestId: randomUUID(), kind: 'GOAL_TO_SKILLS', goal: 'Cancel replay fixture', consent: { termsVersion: 'terms-v1', profileVersion: 'scripted-v1', accepted: true } };
    const task = await tasks.start(actor(0), input);
    const requestId = randomUUID(), body = { expectedTaskRevision: task.taskRevision };
    const first = await tasks.control(actor(0), task.id, requestId, body, 'cancel');
    const retry = await tasks.control(actor(0), task.id, requestId, body, 'cancel');
    expect(retry.taskRevision).toBe(first.taskRevision);
    expect(retry.leaseToken).toBe(first.leaseToken);
    await expect(tasks.control(actor(0), task.id, requestId, { expectedTaskRevision: task.taskRevision + 1 }, 'cancel')).rejects.toMatchObject({ code: 'REQUEST_MISMATCH' });
  });

  it('returns the truthful terminal state for a later cancel request while preserving bounded first receipt', async () => {
    const task = await tasks.start(actor(0), { requestId: randomUUID(), kind: 'GOAL_TO_SKILLS', goal: 'Second cancel fixture',
      consent: { termsVersion: 'terms-v1', profileVersion: 'scripted-v1', accepted: true } });
    const firstRequestId = randomUUID();
    const first = await tasks.control(actor(0), task.id, firstRequestId, { expectedTaskRevision: task.taskRevision }, 'cancel');
    const second = await tasks.control(actor(0), task.id, randomUUID(), { expectedTaskRevision: task.taskRevision }, 'cancel');
    expect(second.status).toBe('CANCELLED');
    expect(second.taskRevision).toBe(first.taskRevision);
    expect(second.leaseToken).toBe(first.leaseToken);
    expect(Object.keys(second.controls as object)).toEqual(['__cancel']);
  });

  it('preserves an already committed operation when cancellation follows a lost task acknowledgement', async () => {
    const task = await tasks.start(actor(0), { requestId: randomUUID(), kind: 'GOAL_TO_SKILLS', goal: 'Committed cancel fixture',
      consent: { termsVersion: 'terms-v1', profileVersion: 'scripted-v1', accepted: true } });
    const operationId = randomUUID();
    await prisma.learningOperatorOperation.create({ data: { id: operationId, taskId: task.id, ownerId: owners[0]!, proposalRevision: 1,
      kind: 'GOAL_TO_SKILLS', recipeHash: 'a'.repeat(64), effectiveHash: 'b'.repeat(64), sourceFingerprint: 'c'.repeat(64),
      documentHash: 'd'.repeat(64), initStateHash: 'e'.repeat(64), commandId: randomUUID(), status: 'COMMITTED',
      proof: { planId: 'plan-fixture' }, planId: 'plan-fixture' } });
    await prisma.learningOperatorTask.update({ where: { id: task.id }, data: { currentOperationId: operationId, status: 'VERIFYING', workerSlot: 1,
      leaseToken: 1, leaseUntil: new Date(Date.now() + 30_000), segmentStartedAt: new Date() } });
    const result = await tasks.control(actor(0), task.id, randomUUID(), { expectedTaskRevision: task.taskRevision }, 'cancel');
    expect(result.status).toBe('PARTIAL');
    expect(result.outcome).toMatchObject({ status: 'APPLIED_UNVERIFIED', planId: 'plan-fixture' });
    expect(result.workerSlot).toBeNull();
    expect((await prisma.learningOperatorOperation.findUnique({ where: { id: operationId } }))?.status).toBe('COMMITTED');
  });

  it('lets an owner commit win against concurrent expiry cleanup', async () => {
    const task = await tasks.start(actor(0), { requestId: randomUUID(), kind: 'GOAL_TO_SKILLS', goal: 'Expiry commit race fixture',
      consent: { termsVersion: 'terms-v1', profileVersion: 'scripted-v1', accepted: true } });
    const operationId = randomUUID(), old = new Date('2020-01-01T00:00:00.000Z');
    await prisma.learningOperatorOperation.create({ data: { id: operationId, taskId: task.id, ownerId: owners[0]!, proposalRevision: 1,
      kind: 'GOAL_TO_SKILLS', recipeHash: 'a'.repeat(64), effectiveHash: 'b'.repeat(64), sourceFingerprint: 'c'.repeat(64),
      documentHash: 'd'.repeat(64), initStateHash: 'e'.repeat(64), commandId: randomUUID(), status: 'CONFIRMED' } });
    await prisma.learningOperatorTask.update({ where: { id: task.id }, data: { currentOperationId: operationId, status: 'APPLY_QUEUED', expiresAt: old } });
    let release!: () => void, locked!: () => void;
    const lockReady = new Promise<void>(resolve => { locked = resolve; });
    const finishOwner = new Promise<void>(resolve => { release = resolve; });
    const ownerCommit = prisma.$transaction(async tx => {
      await tx.$queryRaw`SELECT id FROM learning_operator_tasks WHERE id = ${task.id} FOR UPDATE`;
      await tx.learningOperatorOperation.update({ where: { id: operationId }, data: { status: 'COMMITTED', receiptKey: 'e'.repeat(64),
        planId: 'owner-committed-plan', proof: { planId: 'owner-committed-plan' } } });
      locked(); await finishOwner;
    });
    await lockReady;
    const cleanup = tasks.cleanupExpired(new Date(), 10, [owners[0]!]);
    await new Promise(resolve => setTimeout(resolve, 150));
    release(); await ownerCommit; await cleanup;
    const saved = await tasks.get(actor(0), task.id);
    expect(saved.status).toBe('PARTIAL');
    expect(saved.outcome).toMatchObject({ status: 'APPLIED_UNVERIFIED', planId: 'owner-committed-plan' });
    expect((await prisma.learningOperatorOperation.findUniqueOrThrow({ where: { id: operationId } })).status).toBe('COMMITTED');
  }, 60_000);

  it('reclaims an expired lease with charged elapsed time and fences the previous lease', async () => {
    const task = await tasks.start(actor(0), { requestId: randomUUID(), kind: 'GOAL_TO_SKILLS', goal: 'Takeover fixture',
      consent: { termsVersion: 'terms-v1', profileVersion: 'scripted-v1', accepted: true } });
    const started = new Date(Date.now() - 3000);
    await prisma.learningOperatorTask.update({ where: { id: task.id }, data: { status: 'RUNNING', workerSlot: 1, leaseToken: 1,
      leaseUntil: new Date(Date.now() - 1000), segmentStartedAt: started } });
    const previous = { taskId: task.id, ownerId: owners[0]!, leaseToken: 1, workerSlot: 1 };
    const next = await tasks.claim();
    expect(next).toMatchObject({ taskId: task.id, leaseToken: 3 });
    expect((await tasks.get(actor(0), task.id)).activeUsedMs).toBeGreaterThanOrEqual(3000);
    await expect(tasks.updateLease(previous, { status: 'COMPLETED' })).rejects.toMatchObject({ code: 'STALE_TASK' });
  });

  it('fails stale work when charged active time exhausts the configured cap', async () => {
    const task = await tasks.start(actor(0), { requestId: randomUUID(), kind: 'GOAL_TO_SKILLS', goal: 'Active cap fixture',
      consent: { termsVersion: 'terms-v1', profileVersion: 'scripted-v1', accepted: true } });
    await prisma.learningOperatorTask.update({ where: { id: task.id }, data: { status: 'RUNNING', workerSlot: 1, leaseToken: 1,
      leaseUntil: new Date(Date.now() - 1000), segmentStartedAt: new Date(Date.now() - 5000), activeUsedMs: 118_000 } });
    expect(await tasks.claim()).toBeNull();
    expect(await tasks.get(actor(0), task.id)).toMatchObject({ status: 'FAILED', activeUsedMs: 120_000, outcome: { reason: 'QUOTA_EXCEEDED' } });
  });

  it('expires and releases stale work, purges payloads after working TTL, then purges metadata after retention', async () => {
    const task = await tasks.start(actor(0), { requestId: randomUUID(), kind: 'GOAL_TO_SKILLS', goal: 'Retention fixture',
      consent: { termsVersion: 'terms-v1', profileVersion: 'scripted-v1', accepted: true } });
    const otherTask = await tasks.start(actor(1), { requestId: randomUUID(), kind: 'GOAL_TO_SKILLS', goal: 'Other owner retention fixture',
      consent: { termsVersion: 'terms-v1', profileVersion: 'scripted-v1', accepted: true } });
    const old = new Date('2020-01-01T00:00:00.000Z');
    await prisma.learningOperatorTask.update({ where: { id: task.id }, data: { status: 'RUNNING', workerSlot: 1, leaseUntil: new Date(Date.now() + 30_000),
      segmentStartedAt: old, expiresAt: old, workingExpiresAt: old, payload: { privateGoal: 'synthetic only' }, checkpoint: { privateAnswer: 'synthetic only' } } });
    await prisma.learningOperatorTask.update({ where: { id: otherTask.id }, data: { workingExpiresAt: old, payload: { privateGoal: 'other fixture' } } });
    const cleanup = await tasks.cleanupExpired(new Date(), 10, [owners[0]!]);
    expect(cleanup).toMatchObject({ expiredTasks: 1, purgedPayloads: 1, releasedSlots: 1, purgedMetadata: 0 });
    const retained = await tasks.get(actor(0), task.id);
    expect(retained.status).toBe('EXPIRED');
    expect(retained.payload).toBeNull();
    expect(retained.checkpoint).toBeNull();
    expect((await tasks.get(actor(1), otherTask.id)).payload).toEqual({ privateGoal: 'other fixture' });
    await prisma.learningOperatorTask.update({ where: { id: task.id }, data: { metadataExpiresAt: old } });
    expect(await tasks.cleanupExpired(new Date(), 10, [owners[0]!])).toMatchObject({ purgedMetadata: 1 });
    await expect(tasks.get(actor(0), task.id)).rejects.toMatchObject({ statusCode: 404 });
  });

  it('retains unknown reservations and commit proof while purging expired private operation payload', async () => {
    const task = await tasks.start(actor(0), { requestId: randomUUID(), kind: 'GOAL_TO_SKILLS', goal: 'Unknown reservation fixture',
      consent: { termsVersion: 'terms-v1', profileVersion: 'scripted-v1', accepted: true } });
    const old = new Date('2020-01-01T00:00:00.000Z'), operationId = randomUUID();
    await prisma.learningOperatorOperation.create({ data: { id: operationId, taskId: task.id, ownerId: owners[0]!, proposalRevision: 1,
      kind: 'GOAL_TO_SKILLS', recipeHash: 'a'.repeat(64), effectiveHash: 'b'.repeat(64), sourceFingerprint: 'c'.repeat(64),
      documentHash: 'd'.repeat(64), initStateHash: 'e'.repeat(64), commandId: randomUUID(), status: 'COMMITTED', payload: { privateGoal: 'fixture' },
      projection: { document: 'fixture' }, proof: { planId: 'plan-fixture' }, planId: 'plan-fixture' } });
    const unknownOperationId = randomUUID();
    await prisma.learningOperatorOperation.create({ data: { id: unknownOperationId, taskId: task.id, ownerId: owners[0]!, proposalRevision: 2,
      kind: 'GOAL_TO_SKILLS', recipeHash: 'f'.repeat(64), effectiveHash: '1'.repeat(64), sourceFingerprint: '2'.repeat(64),
      documentHash: '3'.repeat(64), initStateHash: '4'.repeat(64), commandId: randomUUID(), status: 'UNKNOWN', receiptKey: 'fixture-receipt' } });
    await prisma.learningOperatorUsageAttempt.create({ data: { id: randomUUID(), taskId: task.id, attemptNumber: 1, requestId: randomUUID(),
      profileVersion: 'scripted-v1', pricingVersion: 'fixture-price-v1', dispatchDay: old, reservedUsdMicros: 1n, status: 'UNKNOWN', deadlineAt: old } });
    await prisma.learningOperatorTask.update({ where: { id: task.id }, data: { status: 'PARTIAL', currentOperationId: operationId,
      workingExpiresAt: old, metadataExpiresAt: old } });

    const result = await tasks.cleanupExpired(new Date(), 10, [owners[0]!]);
    expect(result.purgedPayloads).toBe(2);
    expect(result.purgedMetadata).toBe(0);
    expect(await tasks.get(actor(0), task.id)).toBeDefined();
    const operation = await prisma.learningOperatorOperation.findUnique({ where: { id: operationId } });
    expect(operation).toMatchObject({ status: 'COMMITTED', proof: { planId: 'plan-fixture' }, planId: 'plan-fixture', payload: null, projection: null });
    expect(await prisma.learningOperatorUsageAttempt.findFirst({ where: { taskId: task.id, status: 'UNKNOWN' } })).toBeDefined();
    await prisma.learningOperatorUsageAttempt.updateMany({ where: { taskId: task.id }, data: { status: 'SETTLED' } });
    expect((await tasks.cleanupExpired(new Date(), 10, [owners[0]!])).purgedMetadata).toBe(0);
    await prisma.learningOperatorOperation.update({ where: { id: unknownOperationId }, data: { status: 'REJECTED' } });
    expect((await tasks.cleanupExpired(new Date(), 10, [owners[0]!])).purgedMetadata).toBe(1);
  });
});
