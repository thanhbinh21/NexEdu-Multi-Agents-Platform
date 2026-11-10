import { randomUUID } from 'node:crypto';
import { COMPANION_BOUNDS } from '@lms/types';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { CompanionService, type CompanionRuntimeConfig } from '../../src/agent-owner/learning-companion/companion.service.js';
import { CompanionProvider } from '../../src/agent-owner/learning-companion/companion-provider.js';
import { PrismaService } from '../../src/prisma/prisma.service.js';
import { OperatorTaskService } from '../../src/agent-owner/learning-operator/operator-task.service.js';
import { OperatorBudgetService, type OperatorBudgetConfig } from '../../src/agent-owner/learning-operator/operator-budget.service.js';
import { technicalPolicy } from '../learning-operator/fixtures.js';

const ownerId = `companion-db-${randomUUID()}`;
const actor = { userId: ownerId, userRole: 'learner', traceId: 'companion-technical-test' };
const profileVersion = `companion-scripted-test-${randomUUID()}`;
const budgetConfig: OperatorBudgetConfig = {
  enabled: true, profileVersion, pricingVersion: 'companion-budget-test-v1', maxInputTokens: COMPANION_BOUNDS.inputTokens,
  maxOutputTokens: COMPANION_BOUNDS.answerTokens, inputMicrosPerMillion: 150_000n, outputMicrosPerMillion: 600_000n,
  maxTaskUsdMicros: 10_000n, maxActorDailyUsdMicros: 20_000n, maxGlobalDailyUsdMicros: 100_000_000n,
  maxBatchUsdMicros: 20_000n, reservationTtlMs: 30_000, maxCalls: 1,
};
const config: CompanionRuntimeConfig = {
  enabled: true,
  mode: 'SCRIPTED',
  reason: 'READY',
  policyVersion: 'companion-test-v1',
  profileVersion,
  termsVersion: 'companion-terms-test-v1',
  allowedActors: [ownerId],
  maxSlots: 2,
  maxLiveJobs: 20,
  turnsPerActorDay: 20,
  turnsPerProfileDay: 200,
  payloadRetentionMs: 7 * 24 * 60 * 60 * 1000,
  metadataRetentionMs: 30 * 24 * 60 * 60 * 1000,
  leaseMs: 30_000,
  turnTimeoutMs: 90_000,
  retrievalTimeoutMs: 3_000,
};

describe.skipIf(process.env.RUN_DATABASE_TESTS !== 'true')('Learning Companion durable database state', () => {
  let prisma: PrismaService;
  let companion: CompanionService;
  let budget: OperatorBudgetService;
  const createdConversationIds: string[] = [];
  const createdTaskIds: string[] = [];
  const reservedByDay = new Map<string, bigint>();

  beforeAll(() => {
    prisma = new PrismaService();
    budget = new OperatorBudgetService(prisma, budgetConfig);
    companion = new CompanionService(prisma, config, {
      generateCompanionAnswer: async () => { throw new Error('The durable state test must not dispatch'); },
    } as never, {
      retrieveCompanionKnowledge: async () => { throw new Error('The durable state test must not retrieve'); },
    } as never, budget);
  });

  async function cleanupFixtures() {
    if (!prisma) return;
    for (const [dispatchDay, reservedUsdMicros] of reservedByDay) {
      const day = new Date(`${dispatchDay}T00:00:00.000Z`);
      const rows = await prisma.learningOperatorDailyUsage.findMany({ where: { scopeKey: { in: [`actor:${ownerId}`, 'global'] }, day } });
      for (const row of rows) {
        if (row.reservedUsdMicros >= reservedUsdMicros) {
          await prisma.learningOperatorDailyUsage.update({ where: { id: row.id }, data: { reservedUsdMicros: { decrement: reservedUsdMicros } } });
        }
      }
      await prisma.learningOperatorDailyUsage.deleteMany({ where: { scopeKey: `actor:${ownerId}`, day, actualUsdMicros: 0n, reservedUsdMicros: 0n } });
    }
    await prisma.learningOperatorTask.deleteMany({ where: { ownerId } });
    if (createdConversationIds.length) await prisma.learningCompanionConversation.deleteMany({ where: { id: { in: createdConversationIds } } });
    reservedByDay.clear();
    createdTaskIds.length = 0;
    createdConversationIds.length = 0;
  }

  afterEach(cleanupFixtures);

  afterAll(async () => {
    await cleanupFixtures();
    if (!prisma) return;
    await prisma.$disconnect();
  });

  it('admits and claims approved Gemini turns without actor IDs while preserving consent and owner binding', async () => {
    const product = new CompanionService(prisma, { ...config, mode: 'GEMINI', allowedActors: [] },
      companion.provider, companion.grounding, budget);
    const conversation = await product.createConversation(actor, { requestId: randomUUID(), consent: {
      termsVersion: config.termsVersion!, profileVersion, accepted: true,
    } });
    createdConversationIds.push(conversation.conversationId);
    const accepted = await product.createTurn(actor, conversation.conversationId, {
      requestId: randomUUID(), expectedRevision: conversation.revision, text: 'Public Java question',
    });
    await product.cleanupExpired();
    expect(await product.claim()).toMatchObject({ turnId: accepted.turnId, ownerId, conversationId: conversation.conversationId });
    expect(await prisma.learningCompanionTurn.findUniqueOrThrow({ where: { id: accepted.turnId } }))
      .toMatchObject({ status: 'RUNNING', dispatchState: 'NOT_SENT' });
  }, 60_000);

  it('admits beyond the retired daily allowance while enforcing replay, ownership, revisions and cancel/delete', async () => {
    const taskPolicy = technicalPolicy([ownerId]);
    const tasks = new OperatorTaskService(prisma, taskPolicy);
    const task = await tasks.start(actor, { requestId: randomUUID(), kind: 'GOAL_TO_SKILLS', goal: 'Queue task to wait',
      consent: { termsVersion: 'terms-v1', profileVersion: taskPolicy.profileVersion, accepted: true } });
    createdTaskIds.push(task.id);
    await prisma.learningOperatorTask.update({ where: { id: task.id }, data: { status: 'WAITING_INPUT' } });

    const createRequest = { requestId: randomUUID(), consent: {
      termsVersion: config.termsVersion!, profileVersion, accepted: true as const,
    } };
    const created = await companion.createConversation(actor, createRequest);
    createdConversationIds.push(created.conversationId);
    const persistedConversation = await prisma.learningCompanionConversation.findUniqueOrThrow({ where: { id: created.conversationId } });
    const metadataExpiresAt = persistedConversation.metadataExpiresAt;
    expect(metadataExpiresAt.getTime()).toBeLessThanOrEqual(persistedConversation.acceptedAt.getTime() + config.metadataRetentionMs);
    expect(await companion.createConversation(actor, createRequest)).toEqual(created);
    await expect(companion.createConversation(actor, { ...createRequest, consent: { ...createRequest.consent, termsVersion: 'different' } }))
      .rejects.toMatchObject({ code: 'REQUEST_MISMATCH' });

    const otherActor = { ...actor, userId: `foreign-${randomUUID()}` };
    await expect(companion.getConversation(otherActor, created.conversationId)).rejects.toMatchObject({ code: 'NOT_FOUND' });

    await prisma.learningCompanionTurn.createMany({ data: Array.from({ length: 21 }, (_, index) => ({
      conversationId: created.conversationId, ownerId, requestId: randomUUID(), requestHash: 'technical-history-fixture',
      sequence: index + 1, conversationRevision: 1, status: 'FAILED',
      payloadExpiresAt: persistedConversation.payloadExpiresAt, metadataExpiresAt,
    })) });
    await prisma.learningCompanionConversation.update({ where: { id: created.conversationId }, data: { nextSequence: 22 } });
    const turnRequest = { requestId: randomUUID(), expectedRevision: created.revision, text: 'Explain SQL joins' };
    const accepted = await companion.createTurn(actor, created.conversationId, turnRequest);
    const replay = await companion.createTurn(actor, created.conversationId, turnRequest);
    expect(replay).toEqual(accepted);
    await expect(companion.createTurn(actor, created.conversationId, { ...turnRequest, text: 'Explain a different topic' }))
      .rejects.toMatchObject({ code: 'REQUEST_MISMATCH' });
    await expect(companion.createTurn(actor, created.conversationId, { requestId: randomUUID(), expectedRevision: created.revision, text: 'stale' }))
      .rejects.toMatchObject({ code: 'STALE_TASK' });

    await expect(tasks.start(actor, { requestId: randomUUID(), kind: 'GOAL_TO_SKILLS', goal: 'Queue another lane',
      consent: { termsVersion: 'terms-v1', profileVersion: taskPolicy.profileVersion, accepted: true } }))
      .rejects.toMatchObject({ code: 'BUSY' });
    await expect(tasks.control(actor, task.id, randomUUID(), { expectedTaskRevision: task.taskRevision, text: 'continue' }, 'message'))
      .rejects.toMatchObject({ code: 'BUSY' });

    const cancelled = await companion.cancelTurn(actor, created.conversationId, accepted.turnId, {
      requestId: randomUUID(), expectedRevision: accepted.revision,
    });
    expect(cancelled.status).toBe('CANCELLED');
    const deleted = await companion.deleteConversation(actor, created.conversationId);
    expect(deleted.status).toBe('DELETED');
    await expect(prisma.learningCompanionConversation.findUniqueOrThrow({ where: { id: created.conversationId } }))
      .resolves.toMatchObject({ metadataExpiresAt });
    await expect(companion.getConversation(actor, created.conversationId)).resolves.toMatchObject({ status: 'DELETED', turns: [] });
  }, 60_000);

  it('does not bind a started task back into a conversation deleted before the bind CAS', async () => {
    const taskPolicy = technicalPolicy([ownerId]);
    const tasks = new OperatorTaskService(prisma, taskPolicy);
    let started!: () => void, release!: () => void;
    const taskStarted = new Promise<void>(resolve => { started = resolve; });
    const bindGate = new Promise<void>(resolve => { release = resolve; });
    const gatedTasks = { policy: taskPolicy, start: async (...args: Parameters<OperatorTaskService['start']>) => {
      const task = await tasks.start(...args);
      started(); await bindGate;
      return task;
    } };
    const withTasks = new CompanionService(prisma, config, companion.provider, companion.grounding, budget, undefined, gatedTasks as never);
    const conversation = await withTasks.createConversation(actor, { requestId: randomUUID(), consent: {
      termsVersion: config.termsVersion!, profileVersion, accepted: true,
    } });
    createdConversationIds.push(conversation.conversationId);
    const requestId = randomUUID();
    const pending = withTasks.prepareRoadmapAction(actor, conversation.conversationId, {
      requestId, expectedRevision: conversation.revision, goal: 'Synthetic companion handoff',
      operatorConsent: { termsVersion: taskPolicy.version, profileVersion: taskPolicy.profileVersion, accepted: true },
    });

    await taskStarted;
    const task = await prisma.learningOperatorTask.findUniqueOrThrow({ where: { ownerId_requestId: { ownerId, requestId } } });
    createdTaskIds.push(task.id);
    await withTasks.deleteConversation(actor, conversation.conversationId);
    release();
    await expect(pending).resolves.toMatchObject({ taskId: task.id });

    await expect(prisma.learningCompanionConversation.findUniqueOrThrow({ where: { id: conversation.conversationId } }))
      .resolves.toMatchObject({ status: 'DELETED' });
    await expect(prisma.learningCompanionTurn.findFirst({ where: { conversationId: conversation.conversationId } }))
      .resolves.toMatchObject({ input: null });
  }, 60_000);

  it('does not create an Operator task when delete wins before bound admission', async () => {
    const taskPolicy = technicalPolicy([ownerId]);
    const tasks = new OperatorTaskService(prisma, taskPolicy);
    let starting!: () => void, release!: () => void;
    const startGate = new Promise<void>(resolve => { starting = resolve; });
    const releaseStart = new Promise<void>(resolve => { release = resolve; });
    const gatedTasks = { policy: taskPolicy, start: async (...args: Parameters<OperatorTaskService['start']>) => {
      starting(); await releaseStart;
      return tasks.start(...args);
    } };
    const withTasks = new CompanionService(prisma, config, companion.provider, companion.grounding, budget, undefined, gatedTasks as never);
    const conversation = await withTasks.createConversation(actor, { requestId: randomUUID(), consent: {
      termsVersion: config.termsVersion!, profileVersion, accepted: true,
    } });
    createdConversationIds.push(conversation.conversationId);
    const requestId = randomUUID();
    const pending = withTasks.prepareRoadmapAction(actor, conversation.conversationId, {
      requestId, expectedRevision: conversation.revision, goal: 'Synthetic companion handoff',
      operatorConsent: { termsVersion: taskPolicy.version, profileVersion: taskPolicy.profileVersion, accepted: true },
    });

    await startGate;
    await withTasks.deleteConversation(actor, conversation.conversationId);
    release();
    await expect(pending).rejects.toMatchObject({ code: 'NOT_FOUND', statusCode: 404 });
    await expect(prisma.learningOperatorTask.findUnique({ where: { ownerId_requestId: { ownerId, requestId } } })).resolves.toBeNull();
  }, 60_000);

  it.each(['before start', 'after start before bind'] as const)('recovers a PREPARED handoff after reload and restart when ACK is lost %s', async (failureWindow) => {
    const taskPolicy = technicalPolicy([ownerId]);
    const tasks = new OperatorTaskService(prisma, taskPolicy);
    const conversation = await companion.createConversation(actor, { requestId: randomUUID(), consent: {
      termsVersion: config.termsVersion!, profileVersion, accepted: true,
    } });
    createdConversationIds.push(conversation.conversationId);
    const request = { requestId: randomUUID(), expectedRevision: conversation.revision, goal: 'Learn SQL with learner@example.com',
      operatorConsent: { termsVersion: taskPolicy.version, profileVersion: taskPolicy.profileVersion, accepted: true as const } };
    const failingTasks = { policy: taskPolicy, start: async (...args: Parameters<OperatorTaskService['start']>) => {
      if (failureWindow === 'after start before bind') await tasks.start(...args);
      throw new Error('simulated process loss');
    } };
    const beforeRestart = new CompanionService(prisma, config, companion.provider, companion.grounding, budget, undefined, failingTasks as never);
    await expect(beforeRestart.prepareRoadmapAction(actor, conversation.conversationId, request)).rejects.toThrow('simulated process loss');

    const persisted = await prisma.learningCompanionTurn.findUniqueOrThrow({ where: { ownerId_requestId: { ownerId, requestId: request.requestId } } });
    expect(persisted.input).toMatchObject({
      goal: 'Learn SQL with [email]',
      actionBinding: { phase: 'PREPARED', goal: 'Learn SQL with [email]', expectedRevision: request.expectedRevision,
        operatorConsent: request.operatorConsent },
    });
    expect(JSON.stringify(persisted.input)).not.toContain('learner@example.com');
    const existingTask = await prisma.learningOperatorTask.findUnique({ where: { ownerId_requestId: { ownerId, requestId: request.requestId } } });
    if (existingTask) createdTaskIds.push(existingTask.id);

    const afterRestart = new CompanionService(prisma, config, companion.provider, companion.grounding, budget, undefined, tasks);
    const reloaded = await afterRestart.getConversation(actor, conversation.conversationId);
    const actionRecovery = reloaded.turns[0]?.actionRecovery;
    expect(actionRecovery).toMatchObject({ recoveryAvailable: true, requestId: request.requestId,
      expectedRevision: request.expectedRevision, operatorConsent: request.operatorConsent,
      reviewedGoal: 'Learn SQL with [email]' });

    await expect(afterRestart.recoverRoadmapAction(actor, conversation.conversationId, {
      recovery: true, requestId: request.requestId, expectedRevision: request.expectedRevision + 1,
      operatorConsent: request.operatorConsent,
    })).rejects.toMatchObject({ code: 'REQUEST_MISMATCH' });
    const recoveryBody = { recovery: true as const, requestId: actionRecovery!.requestId,
      expectedRevision: actionRecovery!.expectedRevision, operatorConsent: actionRecovery!.operatorConsent };
    for (const overrides of [
      { enabled: false }, { mode: 'OFF' as const }, { allowedActors: [] },
      { termsVersion: 'changed-terms' }, { profileVersion: 'changed-profile' },
    ]) {
      const revoked = new CompanionService(prisma, { ...config, ...overrides }, companion.provider,
        companion.grounding, budget, undefined, tasks);
      await expect(revoked.recoverRoadmapAction(actor, conversation.conversationId, recoveryBody))
        .rejects.toMatchObject({ code: 'termsVersion' in overrides || 'profileVersion' in overrides ? 'CONSENT_STALE' : 'UNAVAILABLE' });
    }
    const recovered = await afterRestart.recoverRoadmapAction(actor, conversation.conversationId, {
      recovery: true, requestId: actionRecovery!.requestId, expectedRevision: actionRecovery!.expectedRevision,
      operatorConsent: actionRecovery!.operatorConsent,
    });
    createdTaskIds.push(recovered.taskId);
    const replay = await afterRestart.recoverRoadmapAction(actor, conversation.conversationId, {
      recovery: true, requestId: actionRecovery!.requestId, expectedRevision: actionRecovery!.expectedRevision,
      operatorConsent: actionRecovery!.operatorConsent,
    });

    expect(replay.taskId).toBe(recovered.taskId);
    await expect(afterRestart.prepareRoadmapAction(actor, conversation.conversationId, {
      ...request, goal: 'Learn SQL with another@example.com',
    })).rejects.toMatchObject({ code: 'REQUEST_MISMATCH' });
    await expect(afterRestart.prepareRoadmapAction(actor, conversation.conversationId, request)).resolves.toMatchObject({ taskId: recovered.taskId });
    expect(await prisma.learningOperatorTask.count({ where: { ownerId, requestId: request.requestId } })).toBe(1);
    await expect(prisma.learningCompanionTurn.findUniqueOrThrow({ where: { id: persisted.id } }))
      .resolves.toMatchObject({ input: { actionBinding: { phase: 'BOUND', taskId: recovered.taskId } } });
  }, 60_000);

  it('keeps the handoff PREPARED when an existing task has a different request hash', async () => {
    const taskPolicy = technicalPolicy([ownerId]);
    const tasks = new OperatorTaskService(prisma, taskPolicy);
    const requestId = randomUUID();
    const existing = await tasks.start(actor, { requestId, kind: 'GOAL_TO_SKILLS', goal: 'Different existing goal',
      consent: { termsVersion: taskPolicy.version, profileVersion: taskPolicy.profileVersion, accepted: true } });
    createdTaskIds.push(existing.id);
    // Reach exact-request recovery rather than the separate live-task BUSY gate.
    await prisma.learningOperatorTask.update({ where: { id: existing.id }, data: { status: 'WAITING_INPUT' } });
    const withTasks = new CompanionService(prisma, config, companion.provider, companion.grounding, budget, undefined, tasks);
    const conversation = await withTasks.createConversation(actor, { requestId: randomUUID(), consent: {
      termsVersion: config.termsVersion!, profileVersion, accepted: true,
    } });
    createdConversationIds.push(conversation.conversationId);

    await expect(withTasks.prepareRoadmapAction(actor, conversation.conversationId, {
      requestId, expectedRevision: conversation.revision, goal: 'New handoff goal',
      operatorConsent: { termsVersion: taskPolicy.version, profileVersion: taskPolicy.profileVersion, accepted: true },
    })).rejects.toMatchObject({ code: 'REQUEST_MISMATCH' });

    const turn = await prisma.learningCompanionTurn.findUniqueOrThrow({ where: { ownerId_requestId: { ownerId, requestId } } });
    expect(turn.input).toMatchObject({ actionBinding: { phase: 'PREPARED' } });
    expect(await prisma.learningOperatorTask.count({ where: { ownerId, requestId } })).toBe(1);
  }, 60_000);

  it('binds concurrent PREPARED recovery calls to one Operator task', async () => {
    const taskPolicy = technicalPolicy([ownerId]);
    const tasks = new OperatorTaskService(prisma, taskPolicy);
    const conversation = await companion.createConversation(actor, { requestId: randomUUID(), consent: {
      termsVersion: config.termsVersion!, profileVersion, accepted: true,
    } });
    createdConversationIds.push(conversation.conversationId);
    const requestId = randomUUID();
    const request = { requestId, expectedRevision: conversation.revision, goal: 'Synthetic concurrent recovery fixture',
      operatorConsent: { termsVersion: taskPolicy.version, profileVersion: taskPolicy.profileVersion, accepted: true as const } };
    const beforeRestart = new CompanionService(prisma, config, companion.provider, companion.grounding, budget, undefined, {
      policy: taskPolicy, start: async () => { throw new Error('simulated lost ACK before task admission'); },
    } as never);
    await expect(beforeRestart.prepareRoadmapAction(actor, conversation.conversationId, request))
      .rejects.toThrow('simulated lost ACK before task admission');

    const afterRestart = new CompanionService(prisma, config, companion.provider, companion.grounding, budget, undefined, tasks);
    const recovery = { recovery: true as const, requestId, expectedRevision: request.expectedRevision, operatorConsent: request.operatorConsent };
    const recovered = await Promise.all([
      afterRestart.recoverRoadmapAction(actor, conversation.conversationId, recovery),
      afterRestart.recoverRoadmapAction(actor, conversation.conversationId, recovery),
    ]);
    createdTaskIds.push(recovered[0]!.taskId);

    expect(recovered[1]!.taskId).toBe(recovered[0]!.taskId);
    expect(await prisma.learningOperatorTask.count({ where: { ownerId, requestId } })).toBe(1);
    await expect(prisma.learningCompanionTurn.findUniqueOrThrow({ where: { ownerId_requestId: { ownerId, requestId } } }))
      .resolves.toMatchObject({ input: { actionBinding: { phase: 'BOUND', taskId: recovered[0]!.taskId } } });
  }, 60_000);

  it.each([
    { name: 'profile changes', overrides: { profileVersion: 'changed-profile' }, reason: 'CONSENT_STALE' },
    { name: 'terms change', overrides: { termsVersion: 'changed-terms' }, reason: 'CONSENT_STALE' },
    { name: 'actor is removed', overrides: { allowedActors: [] }, reason: 'PROVIDER_DISABLED' },
    { name: 'feature is disabled', overrides: { enabled: false, mode: 'OFF' as const }, reason: 'PROVIDER_DISABLED' },
  ])('finishes an undispatched queued turn safely when $name after restart', async ({ overrides, reason }) => {
    const conversation = await companion.createConversation(actor, { requestId: randomUUID(), consent: {
      termsVersion: config.termsVersion!, profileVersion, accepted: true,
    } });
    createdConversationIds.push(conversation.conversationId);
    const accepted = await companion.createTurn(actor, conversation.conversationId, {
      requestId: randomUUID(), expectedRevision: conversation.revision, text: 'Public queued question',
    });
    const restarted = new CompanionService(prisma, { ...config, ...overrides }, companion.provider, companion.grounding, budget);
    await restarted.cleanupExpired();
    await restarted.cleanupExpired();
    const persisted = await prisma.learningCompanionTurn.findUniqueOrThrow({ where: { id: accepted.turnId } });
    expect(persisted).toMatchObject({ status: 'FAILED', reason, dispatchState: 'NOT_SENT', workerSlot: null, usageJournal: null });
    expect(persisted.revision).toBe(2);
  }, 60_000);

  it('clears chat payload immediately when cancellation observes an ambiguous dispatch', async () => {
    const conversation = await companion.createConversation(actor, { requestId: randomUUID(), consent: {
      termsVersion: config.termsVersion!, profileVersion, accepted: true,
    } });
    createdConversationIds.push(conversation.conversationId);
    const accepted = await companion.createTurn(actor, conversation.conversationId, {
      requestId: randomUUID(), expectedRevision: conversation.revision, text: 'Private question text',
    });
    const journal = await prisma.$transaction((tx) => budget.reserveCompanionAttempt(tx, ownerId, profileVersion));
    reservedByDay.set(journal.dispatchDay, (reservedByDay.get(journal.dispatchDay) ?? 0n) + BigInt(journal.reservedUsdMicros));
    const reservedUsdMicros = BigInt(journal.reservedUsdMicros);
    const reservedDay = new Date(`${journal.dispatchDay}T00:00:00.000Z`);
    await prisma.learningCompanionTurn.update({ where: { id: accepted.turnId }, data: {
      status: 'RUNNING', dispatchState: 'UNKNOWN', usageJournal: { ...journal, providerMode: 'GEMINI' },
      result: { privateAnswer: 'Private answer text' },
    } });

    const cancelled = await companion.cancelTurn(actor, conversation.conversationId, accepted.turnId, {
      requestId: randomUUID(), expectedRevision: accepted.revision,
    });
    const persisted = await prisma.learningCompanionTurn.findUniqueOrThrow({ where: { id: accepted.turnId } });

    expect(cancelled.status).toBe('UNKNOWN');
    expect(cancelled.inputText).toBeUndefined();
    expect(persisted).toMatchObject({ status: 'UNKNOWN', input: null, result: null });
    await expect(prisma.learningOperatorDailyUsage.findUniqueOrThrow({ where: { scopeKey_day: { scopeKey: `actor:${ownerId}`, day: reservedDay } } }))
      .resolves.toMatchObject({ reservedUsdMicros });
  }, 60_000);

  it('clears payload when shared Operator claim fences a stale Companion dispatch as UNKNOWN', async () => {
    const conversation = await companion.createConversation(actor, { requestId: randomUUID(), consent: {
      termsVersion: config.termsVersion!, profileVersion, accepted: true,
    } });
    createdConversationIds.push(conversation.conversationId);
    const accepted = await companion.createTurn(actor, conversation.conversationId, {
      requestId: randomUUID(), expectedRevision: conversation.revision, text: 'Stale dispatched question',
    });
    const journal = await prisma.$transaction((tx) => budget.reserveCompanionAttempt(tx, ownerId, profileVersion));
    reservedByDay.set(journal.dispatchDay, (reservedByDay.get(journal.dispatchDay) ?? 0n) + BigInt(journal.reservedUsdMicros));
    const reservedUsdMicros = BigInt(journal.reservedUsdMicros);
    const reservedDay = new Date(`${journal.dispatchDay}T00:00:00.000Z`);
    await prisma.learningCompanionTurn.update({ where: { id: accepted.turnId }, data: {
      status: 'RUNNING', workerSlot: 1, leaseToken: { increment: 1 }, leaseUntil: new Date(0),
      dispatchState: 'UNKNOWN', usageJournal: { ...journal, providerMode: 'GEMINI' },
      cancelReceipt: { requestId: randomUUID(), hash: 'stale-cancel-receipt' },
      result: { privateAnswer: 'Stale response' },
    } });

    await new OperatorTaskService(prisma, technicalPolicy([ownerId])).claim();
    const persisted = await prisma.learningCompanionTurn.findUniqueOrThrow({ where: { id: accepted.turnId } });

    expect(persisted).toMatchObject({ status: 'UNKNOWN', workerSlot: null, input: null, result: null, cancelReceipt: null });
    expect(persisted.usageJournal).toMatchObject({ phase: 'UNKNOWN', reservedUsdMicros: journal.reservedUsdMicros });
    await expect(prisma.learningOperatorDailyUsage.findUniqueOrThrow({ where: { scopeKey_day: { scopeKey: `actor:${ownerId}`, day: reservedDay } } }))
      .resolves.toMatchObject({ reservedUsdMicros });
  }, 60_000);

  it('marks an expired dispatched lease UNKNOWN and preserves its full shared reservation instead of redispatching', async () => {
    const conversation = await companion.createConversation(actor, { requestId: randomUUID(), consent: {
      termsVersion: config.termsVersion!, profileVersion, accepted: true,
    } });
    createdConversationIds.push(conversation.conversationId);
    const accepted = await companion.createTurn(actor, conversation.conversationId, {
      requestId: randomUUID(), expectedRevision: conversation.revision, text: 'Explain transactions',
    });
    const metadataExpiry = (await prisma.learningCompanionConversation.findUniqueOrThrow({ where: { id: conversation.conversationId } })).metadataExpiresAt;
    const before = await prisma.learningCompanionTurn.findUniqueOrThrow({ where: { id: accepted.turnId } });
    const journal = await prisma.$transaction((tx) => budget.reserveCompanionAttempt(tx, ownerId, profileVersion));
    reservedByDay.set(journal.dispatchDay, (reservedByDay.get(journal.dispatchDay) ?? 0n) + BigInt(journal.reservedUsdMicros));
    const reservedDay = new Date(`${journal.dispatchDay}T00:00:00.000Z`);
    const reservedUsdMicros = BigInt(journal.reservedUsdMicros);
    await prisma.learningCompanionTurn.update({ where: { id: before.id }, data: {
      status: 'RUNNING', workerSlot: 1, leaseToken: { increment: 1 }, leaseUntil: new Date(0),
      dispatchState: 'UNKNOWN', usageJournal: { ...journal, providerMode: 'GEMINI' },
    } });
    await prisma.learningCompanionConversation.update({ where: { id: conversation.conversationId }, data: { payloadExpiresAt: new Date(0) } });

    await companion.cleanupExpired(new Date());
    const after = await prisma.learningCompanionTurn.findUniqueOrThrow({ where: { id: before.id } });
    expect(after).toMatchObject({ status: 'UNKNOWN', workerSlot: null });
    expect(after.usageJournal).toMatchObject({ phase: 'UNKNOWN', reservedUsdMicros: journal.reservedUsdMicros });
    await expect(prisma.learningCompanionConversation.findUniqueOrThrow({ where: { id: conversation.conversationId } }))
      .resolves.toMatchObject({ status: 'EXPIRED', metadataExpiresAt: metadataExpiry });
    await prisma.learningCompanionConversation.update({ where: { id: conversation.conversationId }, data: { metadataExpiresAt: new Date(0) } });
    await companion.cleanupExpired(new Date());
    await expect(prisma.learningCompanionConversation.findUniqueOrThrow({ where: { id: conversation.conversationId } }))
      .resolves.toMatchObject({ status: 'EXPIRED' });
    await expect(prisma.learningOperatorDailyUsage.findUniqueOrThrow({ where: { scopeKey_day: { scopeKey: `actor:${ownerId}`, day: reservedDay } } }))
      .resolves.toMatchObject({ reservedUsdMicros });
  }, 60_000);

  it('persists scripted practice through hidden GET, reveal, reload, and deletion without official learning writes', async () => {
    const provider = new CompanionProvider({ mode: 'scripted', nodeEnv: 'development', scriptModeApproved: true });
    const generatePractice = vi.spyOn(provider, 'generateCompanionPractice');
    const practiceCompanion = new CompanionService(prisma, config, provider, {
      retrieveCompanionKnowledge: async (query) => ({ query, passages: [], relatedResources: [], retrievalReason: 'NO_MATCH' }),
      projectCompanionAnswer: async () => { throw new Error('Practice must not project a chat answer'); },
    });
    const before = {
      progress: await prisma.lessonProgress.count({ where: { userId: ownerId } }),
      spacedReview: await prisma.spacedReviewAttempt.count({ where: { userId: ownerId } }),
      knowledgeReview: await prisma.knowledgeReviewAttempt.count({ where: { userId: ownerId } }),
      enrollments: await prisma.enrollment.count({ where: { userId: ownerId } }),
    };
    const conversation = await practiceCompanion.createConversation(actor, { requestId: randomUUID(), consent: {
      termsVersion: config.termsVersion!, profileVersion, accepted: true,
    } });
    createdConversationIds.push(conversation.conversationId);
    const accepted = await practiceCompanion.createTurn(actor, conversation.conversationId, {
      requestId: randomUUID(), expectedRevision: conversation.revision, text: 'Check a new technology concept',
      mode: 'PRACTICE', practice: { count: 3, format: 'MCQ' },
    });

    await practiceCompanion.tick();
    expect(generatePractice).toHaveBeenCalledOnce();
    const persisted = await prisma.learningCompanionTurn.findUniqueOrThrow({ where: { id: accepted.turnId } });
    expect(persisted).toMatchObject({ status: 'COMPLETED', dispatchState: 'NOT_SENT' });
    expect(persisted.result).toMatchObject({ truncated: true, practice: { requestedCount: 3, groundingStatus: 'GENERAL' } });
    const hidden = await practiceCompanion.getTurn(actor, conversation.conversationId, accepted.turnId);
    const hiddenQuestion = hidden.practice?.questions[0];
    expect(hidden).toMatchObject({ status: 'COMPLETED', answerOrigin: 'SCRIPTED', mode: 'PRACTICE', truncated: true });
    expect(hiddenQuestion).toMatchObject({ revealedStage: 'QUESTION' });
    expect(hiddenQuestion).not.toHaveProperty('hint');
    expect(hiddenQuestion).not.toHaveProperty('answer');
    expect(hiddenQuestion).not.toHaveProperty('explanation');
    expect(JSON.stringify(hidden)).not.toMatch(/Explaining the idea|Gợi ý:|Đáp án:/u);

    const revealed = await practiceCompanion.revealCompanionPractice(actor, conversation.conversationId, accepted.turnId, {
      requestId: randomUUID(), expectedRevision: accepted.revision,
      questionId: hiddenQuestion!.id,
      stage: 'EXPLANATION',
    });
    expect(revealed.turn.practice?.questions[0]).toMatchObject({
      revealedStage: 'EXPLANATION', answer: hiddenQuestion!.options![0]!.id,
      hint: 'Try to connect the concept to an example.',
      explanation: 'Explaining the idea and applying it to an example helps reveal what you understand.',
    });
    const reloaded = await practiceCompanion.getConversation(actor, conversation.conversationId);
    expect(reloaded.turns[0]?.practice?.questions[0]).toMatchObject({ revealedStage: 'EXPLANATION' });

    await expect(practiceCompanion.deleteConversation(actor, conversation.conversationId)).resolves.toMatchObject({ status: 'DELETED', turns: [] });
    await practiceCompanion.tick();
    await expect(prisma.learningCompanionTurn.findUniqueOrThrow({ where: { id: accepted.turnId } }))
      .resolves.toMatchObject({ status: 'COMPLETED', input: null, result: null, dispatchState: 'NOT_SENT' });
    expect((await practiceCompanion.getTurn(actor, conversation.conversationId, accepted.turnId)).practice).toBeUndefined();
    expect(generatePractice).toHaveBeenCalledOnce();
    expect({
      progress: await prisma.lessonProgress.count({ where: { userId: ownerId } }),
      spacedReview: await prisma.spacedReviewAttempt.count({ where: { userId: ownerId } }),
      knowledgeReview: await prisma.knowledgeReviewAttempt.count({ where: { userId: ownerId } }),
      enrollments: await prisma.enrollment.count({ where: { userId: ownerId } }),
    }).toEqual(before);
  }, 60_000);
});
