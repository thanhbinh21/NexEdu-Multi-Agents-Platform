import { randomUUID } from 'node:crypto';
import { describe, expect, it, vi } from 'vitest';
import { aiBackgroundJobSchema, aiBackgroundJobV3Schema } from '@lms/types';
import { serviceBodyHash } from '@lms/nestjs-common';
import { assertDevelopmentTargetUrl } from '../../../../../scripts/lib/development-targets.mjs';
import { PrismaService } from '../../../src/infrastructure/prisma/prisma.service.js';
import { CompanionService } from '../../../src/learning-companion/companion.service.js';
import { persistUnifiedInvocation } from '../../../src/learning-companion/unified-companion.service.js';
import { UnifiedRunLedger } from '../../../src/agent-core/unified-run.js';
import { enqueueBackgroundJob } from '../../../src/learning-operator/jobs/background-job-outbox.js';
import { BackgroundJobWorkerService } from '../../../src/learning-operator/jobs/background-job-worker.service.js';
import { OperatorTaskService, type TaskPolicy } from '../../../src/learning-operator/operator-task.service.js';
import { ResearchTaskService } from '../../../src/learning-research/research-task.service.js';
import { ResearchHandoffService } from '../../../src/learning-research/research-handoff.service.js';
import { reconcileResearchRunOutbox } from '../../../src/learning-research/research-recovery.js';
import { deriveCompanionCapabilityRequestId } from '../../../src/learning-companion/providers/ai-companion.provider.js';
import { deriveOperatorCapabilityRequestId } from '../../../src/learning-operator/providers/ai-decision.provider.js';
import { QualificationCallBudget } from '../../../src/capabilities/qualification-call-budget.js';
import { parseQualificationManifest, type AiQualificationRuntimeConfig } from '../../../src/qualification/qualification-runtime.js';
import { Prisma } from '../../../src/generated/prisma/index.js';

const rollback = new Error('ROLLBACK_BACKGROUND_CLAIM_FIXTURE');
const fixtureAcceptedAt = new Date('2001-01-01T00:00:00.000Z');

function transactionClient(prisma: PrismaService, tx: Prisma.TransactionClient): PrismaService {
  return new Proxy(prisma, { get(target, property) {
    if (property === '$transaction') return (work: (client: Prisma.TransactionClient) => Promise<unknown>) => work(tx);
    return Reflect.get(tx, property, tx) ?? Reflect.get(target, property, target);
  } });
}

function services(prisma: PrismaService, allowedActors: readonly string[] = [], allowApply = true) {
  const tasks = new OperatorTaskService(prisma, {
    enabled: true, allowApply, version: 'claim-fixture', manifestVersion: 'claim-fixture', profileVersion: 'claim-fixture',
    allowedActors: [], maxLiveTasks: 20, maxActorTasks: 1, maxSlots: 2, taskTtlMs: 3_600_000,
    workingTtlMs: 3_600_000, metadataTtlMs: 3_600_000, maxActiveMs: 120_000, maxCalls: 3, maxTools: 12, leaseMs: 30_000,
  } satisfies TaskPolicy);
  const companion = new CompanionService(prisma, {
    enabled: true, mode: 'SCRIPTED', reason: 'READY', policyVersion: 'claim-fixture', profileVersion: 'claim-fixture',
    termsVersion: 'claim-fixture', allowedActors, maxSlots: 2, maxLiveJobs: 20, turnsPerActorDay: null,
    turnsPerProfileDay: null, payloadRetentionMs: 3_600_000, metadataRetentionMs: 3_600_000,
    leaseMs: 30_000, turnTimeoutMs: 120_000, retrievalTimeoutMs: 10_000,
  } as never, {} as never, {} as never, undefined, tasks);
  return { tasks, companion };
}

async function createTask(tx: Prisma.TransactionClient, ownerId: string, generation: number, profileVersion: string,
  acceptedAt = fixtureAcceptedAt, targetRevision = 1, kind = 'CREATE') {
  const id = randomUUID();
  const requestId = randomUUID();
  const expiresAt = new Date(Date.now() + 3_600_000);
  await tx.learningOperatorTask.create({ data: { id, ownerId, requestId, requestHash: 'claim-fixture', kind,
    status: 'QUEUED', ...(kind === 'GOAL_TO_SKILLS' ? { payload: { goal: 'Learn SQL', messages: [] } } : {}),
    checkpoint: Prisma.DbNull, consentVersion: 'fixture', profileVersion, manifestVersion: 'fixture', policyVersion: 'fixture',
    backgroundRevision: targetRevision, writerGeneration: generation, acceptedAt, expiresAt,
    workingExpiresAt: expiresAt, metadataExpiresAt: expiresAt } });
  const locator = await enqueueBackgroundJob(tx, { kind: 'RUN_OPERATOR', targetId: id, targetRevision, writerGeneration: generation,
    profileVersion, expiresAt: expiresAt.toISOString(), traceId: 'claim-fixture' });
  const row = await tx.aiAgentJobOutbox.findUniqueOrThrow({ where: { id: locator.jobId } });
  return { id, ownerId, requestId, expiresAt, job: aiBackgroundJobSchema.parse(row.job) };
}

async function createTurn(tx: Prisma.TransactionClient, ownerId: string, generation: number, profileVersion: string,
  acceptedAt = fixtureAcceptedAt, inputText?: string) {
  const expiresAt = new Date(Date.now() + 3_600_000);
  const conversationRequestId = randomUUID();
  const conversation = await tx.learningCompanionConversation.create({ data: { ownerId, requestId: conversationRequestId, requestHash: 'claim-fixture',
    status: 'ACTIVE', termsVersion: 'claim-fixture', profileVersion, acceptedAt, payloadExpiresAt: expiresAt,
    metadataExpiresAt: expiresAt } });
  const id = randomUUID();
  const requestId = randomUUID();
  await tx.learningCompanionTurn.create({ data: { id, conversationId: conversation.id, ownerId, requestId,
    requestHash: 'claim-fixture', sequence: 1, conversationRevision: 1, backgroundRevision: 1, writerGeneration: generation,
    status: 'QUEUED', dispatchState: 'NOT_SENT', ...(inputText === undefined ? {} : { input: { text: inputText } }),
    acceptedAt, payloadExpiresAt: expiresAt, metadataExpiresAt: expiresAt } });
  const locator = await enqueueBackgroundJob(tx, { kind: 'RUN_COMPANION', targetId: id, targetRevision: 1, writerGeneration: generation,
    profileVersion, expiresAt: expiresAt.toISOString(), traceId: 'claim-fixture' });
  const row = await tx.aiAgentJobOutbox.findUniqueOrThrow({ where: { id: locator.jobId } });
  return { id, conversationId: conversation.id, conversationRequestId, requestId, ownerId, expiresAt,
    job: aiBackgroundJobSchema.parse(row.job) };
}

async function createUnifiedTurn(tx: Prisma.TransactionClient, ownerId: string, generation: number, profileVersion: string,
  purpose: 'MAIN' | 'STUDY', status: 'QUEUED' | 'RUNNING', workerSlot?: number) {
  const now = new Date();
  const expiresAt = new Date(now.getTime() + 3_600_000);
  const conversation = await tx.learningCompanionConversation.create({ data: { ownerId, requestId: randomUUID(), requestHash: 'claim-fixture',
    status: 'ACTIVE', engineVersion: 'UNIFIED_V1', consentScope: 'CHAT_ONLY', termsVersion: profileVersion, profileVersion,
    acceptedAt: now, payloadExpiresAt: expiresAt, metadataExpiresAt: expiresAt } });
  const id = randomUUID();
  const requestId = randomUUID();
  const input = { text: 'Explain a concept', traceId: 'claim-fixture', unified: { schemaVersion: 1, runId: randomUUID(), purpose } };
  await tx.learningCompanionTurn.create({ data: { id, conversationId: conversation.id, ownerId, requestId,
    requestHash: 'claim-fixture', sequence: 1, conversationRevision: 1, backgroundRevision: 1, writerGeneration: generation,
    status, dispatchState: 'NOT_SENT', input, acceptedAt: now, payloadExpiresAt: expiresAt, metadataExpiresAt: expiresAt,
    ...(workerSlot ? { workerSlot, leaseToken: 1, heartbeatAt: now, leaseUntil: new Date(now.getTime() + 60_000) } : {}) } });
  const locator = await enqueueBackgroundJob(tx, { kind: 'RUN_COMPANION', targetId: id, targetRevision: 1, writerGeneration: generation,
    profileVersion, expiresAt: expiresAt.toISOString(), traceId: 'claim-fixture' });
  const row = await tx.aiAgentJobOutbox.findUniqueOrThrow({ where: { id: locator.jobId } });
  return { id, conversationId: conversation.id, requestId, ownerId, expiresAt, job: aiBackgroundJobSchema.parse(row.job) };
}

async function generationOrSkip(prisma: PrismaService, skip: (reason?: string) => never): Promise<number> {
  const authority = await prisma.aiRuntimeAuthority.findUnique({ where: { id: 'ai' }, select: { generation: true, state: true } });
  if (authority?.state !== 'ACTIVE') return skip('AI runtime authority is not ACTIVE');
  const now = new Date();
  const [occupiedTasks, occupiedTurns, expiredTasks, staleTasks, expiredConversations, staleTurns, olderTasks] = await Promise.all([
    prisma.learningOperatorTask.count({ where: { workerSlot: { not: null } } }),
    prisma.learningCompanionTurn.count({ where: { workerSlot: { not: null } } }),
    prisma.learningOperatorTask.count({ where: { writerGeneration: authority.generation, status: { in: ['QUEUED', 'RUNNING', 'WAITING_INPUT', 'WAITING_CONFIRMATION', 'APPLY_QUEUED', 'VERIFYING'] }, expiresAt: { lte: now } } }),
    prisma.learningOperatorTask.count({ where: { writerGeneration: authority.generation, workerSlot: { not: null }, leaseUntil: { lte: now } } }),
    prisma.learningCompanionConversation.count({ where: { status: 'ACTIVE', payloadExpiresAt: { lte: now } } }),
    prisma.learningCompanionTurn.count({ where: { writerGeneration: authority.generation, status: 'RUNNING', workerSlot: { not: null }, leaseUntil: { lte: now } } }),
    prisma.learningOperatorTask.count({ where: { writerGeneration: authority.generation, workerSlot: null, status: { in: ['QUEUED', 'APPLY_QUEUED', 'VERIFYING'] }, expiresAt: { gt: now }, acceptedAt: { lte: fixtureAcceptedAt } } }),
  ]);
  if (occupiedTasks + occupiedTurns > 0 || expiredTasks + staleTasks + expiredConversations + staleTurns + olderTasks > 0) {
    return skip('AI claim would interact with existing work or occupied slots');
  }
  return authority.generation;
}

async function claimTableHashes(prisma: PrismaService, excluded: Record<string, string[]> = {}) {
  return Object.fromEntries(await Promise.all([
    ['learning_companion_conversations', 'id'], ['learning_companion_turns', 'id'],
    ['learning_operator_tasks', 'id'], ['ai_agent_job_outbox', 'id'],
  ].map(async ([table, key]) => {
    const ids = excluded[table] ?? [];
    const where = ids.length ? `WHERE ${key} NOT IN (${ids.map((_, index) => `$${index + 1}`).join(', ')})` : '';
    const [row] = await prisma.$queryRawUnsafe<Array<{ hash: string }>>(
      `SELECT md5(COALESCE(string_agg(to_jsonb(t)::text, E'\\n' ORDER BY ${key}), '')) AS hash FROM ${table} t ${where}`, ...ids);
    return [table, row!.hash];
  })));
}

async function qualificationBoundaryHashes(prisma: PrismaService, excluded: Record<string, string[]> = {}) {
  return Object.fromEntries(await Promise.all([
    ['learning_companion_conversations', 'id'], ['learning_companion_turns', 'id'],
    ['learning_operator_tasks', 'id'], ['learning_operator_usage_attempts', 'id'],
    ['ai_agent_job_outbox', 'id'], ['ai_provider_requests', 'id'], ['ai_provider_attempts', 'id'],
  ].map(async ([table, key]) => {
    const ids = excluded[table] ?? [];
    const where = ids.length ? `WHERE ${key} NOT IN (${ids.map((_, index) => `$${index + 1}`).join(', ')})` : '';
    const [row] = await prisma.$queryRawUnsafe<Array<{ hash: string }>>(
      `SELECT md5(COALESCE(string_agg(to_jsonb(t)::text, E'\\n' ORDER BY ${key}), '')) AS hash FROM ${table} t ${where}`, ...ids);
    return [table, row!.hash];
  })));
}

function liveQualificationRuntime(actorId: string, requestIds: { conversationCreate: string; companion: [string, string]; operator: string },
  resources: { conversationId?: string; turnIds?: string[]; taskId?: string },
  scope: 'OPERATOR_ONLY' | 'COMPANION_ONLY',
  admissions: NonNullable<AiQualificationRuntimeConfig['manifest']['admissions']>): AiQualificationRuntimeConfig {
  const manifest = parseQualificationManifest(JSON.stringify({ version: 1, runId: randomUUID(), actorId, mode: 'LIVE', scope, requestIds,
    resources, admissions, limits: { maxPhysicalCalls: 1, maxOperatorCalls: 1, maxOperatorTools: 1, maxCompanionGenerationsPerTurn: 1 },
    allowance: { id: randomUUID(), maxPhysicalCalls: 1 } }));
  return { manifest, mode: 'LIVE', budget: new QualificationCallBudget(manifest.limits) };
}

async function isolationGenerationOrSkip(prisma: PrismaService, skip: (reason?: string) => never) {
  const authority = await prisma.aiRuntimeAuthority.findUnique({ where: { id: 'ai' }, select: { generation: true, state: true } });
  if (authority?.state !== 'ACTIVE') return skip('AI runtime authority is not ACTIVE');
  const [tasks, turns] = await Promise.all([
    prisma.learningOperatorTask.findMany({ where: { writerGeneration: authority.generation, workerSlot: { not: null } }, select: { workerSlot: true } }),
    prisma.learningCompanionTurn.findMany({ where: { writerGeneration: authority.generation, workerSlot: { not: null } }, select: { workerSlot: true } }),
  ]);
  const occupied = new Set([...tasks, ...turns].map(row => row.workerSlot));
  if ([1, 2].some(slot => occupied.has(slot))) return skip('AI claim slots are occupied');
  return authority.generation;
}

async function setBackgroundLane(tx: Prisma.TransactionClient, lane: 'DATABASE' | 'KAFKA') {
  await tx.aiRuntimeAuthority.update({ where: { id: 'ai' }, data: { backgroundTransportLane: lane } });
}

describe.skipIf(process.env.RUN_DATABASE_TESTS !== 'true')('AI background targeted claims on the Development database', () => {
  it('compares the globally oldest Task before the requested Turn and binds only the winning Task lease', async ({ skip }) => {
    const prisma = new PrismaService();
    try {
      const generation = await generationOrSkip(prisma, skip);
      await expect(prisma.$transaction(async tx => {
        await setBackgroundLane(tx, 'KAFKA');
        const proxied = transactionClient(prisma, tx);
        const task = await createTask(tx, randomUUID(), generation, 'claim-fixture');
        const turn = await createTurn(tx, randomUUID(), generation, 'claim-fixture', new Date(fixtureAcceptedAt.getTime() + 1_000));
        const { tasks, companion } = services(proxied, [turn.ownerId]);

        await expect(companion.claim(turn.id, turn.job)).resolves.toBeNull();
        const lease = await tasks.claim(task.id, task.job);
        expect(lease).toMatchObject({ taskId: task.id, ownerId: task.ownerId, writerGeneration: generation, workerSlot: 1, leaseToken: 1 });
        expect(await tx.learningCompanionTurn.findUniqueOrThrow({ where: { id: turn.id } })).toMatchObject({ status: 'QUEUED', workerSlot: null, leaseToken: 0 });
        expect(await tx.aiAgentJobOutbox.findUniqueOrThrow({ where: { id: turn.job.jobId } })).toMatchObject({ deliveryState: 'PENDING', boundLeaseToken: null });
        expect(await tx.aiAgentJobOutbox.findUniqueOrThrow({ where: { id: task.job.jobId } })).toMatchObject({
          deliveryState: 'CLAIMED', boundLeaseToken: lease!.leaseToken, boundWriterGeneration: generation,
        });
        throw rollback;
      }, { timeout: 20_000 })).rejects.toBe(rollback);
    } finally { await prisma.$disconnect(); }
  }, 30_000);

  it('compares the globally oldest Turn before the requested Task and binds only the winning Turn lease', async ({ skip }) => {
    const prisma = new PrismaService();
    try {
      const generation = await generationOrSkip(prisma, skip);
      await expect(prisma.$transaction(async tx => {
        await setBackgroundLane(tx, 'KAFKA');
        const proxied = transactionClient(prisma, tx);
        const turn = await createTurn(tx, randomUUID(), generation, 'claim-fixture');
        const task = await createTask(tx, randomUUID(), generation, 'claim-fixture', new Date(fixtureAcceptedAt.getTime() + 1_000));
        const { tasks, companion } = services(proxied, [turn.ownerId]);

        await expect(tasks.claim(task.id, task.job)).resolves.toBeNull();
        const lease = await companion.claim(turn.id, turn.job);
        expect(lease).toMatchObject({ turnId: turn.id, ownerId: turn.ownerId, writerGeneration: generation, workerSlot: 1, leaseToken: 1 });
        expect(await tx.learningOperatorTask.findUniqueOrThrow({ where: { id: task.id } })).toMatchObject({ status: 'QUEUED', workerSlot: null, leaseToken: 0 });
        expect(await tx.aiAgentJobOutbox.findUniqueOrThrow({ where: { id: task.job.jobId } })).toMatchObject({ deliveryState: 'PENDING', boundLeaseToken: null });
        expect(await tx.aiAgentJobOutbox.findUniqueOrThrow({ where: { id: turn.job.jobId } })).toMatchObject({
          deliveryState: 'CLAIMED', boundLeaseToken: lease!.leaseToken, boundWriterGeneration: generation,
        });
        throw rollback;
      }, { timeout: 20_000 })).rejects.toBe(rollback);
    } finally { await prisma.$disconnect(); }
  }, 30_000);

  it('claims a second read-only Unified conversation for the same learner when another interactive slot is free', async ({ skip }) => {
    const prisma = new PrismaService();
    try {
      const generation = await generationOrSkip(prisma, skip);
      await expect(prisma.$transaction(async tx => {
        await setBackgroundLane(tx, 'KAFKA');
        const proxied = transactionClient(prisma, tx);
        const ownerId = randomUUID();
        await createUnifiedTurn(tx, ownerId, generation, 'claim-fixture', 'STUDY', 'RUNNING', 1);
        const queued = await createUnifiedTurn(tx, ownerId, generation, 'claim-fixture', 'MAIN', 'QUEUED');
        const { companion } = services(proxied, [ownerId]);
        Object.defineProperty(companion, 'unified', { value: { consentProfile: async () => ({
          profileVersion: 'claim-fixture', termsVersion: 'claim-fixture',
        }) } });

        const lease = await companion.claim(queued.id, queued.job);
        expect(lease).toMatchObject({ turnId: queued.id, ownerId, writerGeneration: generation, workerSlot: 2, leaseToken: 1 });
        expect(await tx.learningCompanionTurn.findUniqueOrThrow({ where: { id: queued.id } }))
          .toMatchObject({ status: 'RUNNING', workerSlot: 2, leaseToken: 1 });
        throw rollback;
      }, { timeout: 30_000 })).rejects.toBe(rollback);
    } finally { await prisma.$disconnect(); }
  }, 30_000);

  it('requeues a preflight capacity wait with the same turn, run, reservation, request ID, and attempt budget', async ({ skip }) => {
    const prisma = new PrismaService();
    try {
      const generation = await generationOrSkip(prisma, skip);
      await expect(prisma.$transaction(async tx => {
        await setBackgroundLane(tx, 'KAFKA');
        const proxied = transactionClient(prisma, tx);
        const ownerId = randomUUID();
        const expiresAt = new Date(Date.now() + 3_600_000);
        const conversation = await tx.learningCompanionConversation.create({ data: { ownerId, requestId: randomUUID(),
          requestHash: 'capacity-wait-fixture', status: 'ACTIVE', engineVersion: 'UNIFIED_V1', consentScope: 'CHAT_ONLY',
          termsVersion: 'claim-fixture', profileVersion: 'claim-fixture', acceptedAt: new Date(),
          payloadExpiresAt: expiresAt, metadataExpiresAt: expiresAt } });
        const admitted = await persistUnifiedInvocation(tx, { userId: ownerId, userRole: 'learner', traceId: 'capacity-wait-fixture' },
          conversation, { requestId: randomUUID(), requestHash: 'capacity-wait-fixture', text: 'Explain capacity waiting', purpose: 'MAIN' }, generation);
        const { companion } = services(proxied, [ownerId]);
        Object.defineProperty(companion, 'unified', { value: { consentProfile: async () => ({
          profileVersion: 'claim-fixture', termsVersion: 'claim-fixture',
        }) } });
        await tx.aiUnifiedRun.update({ where: { id: admitted.runId }, data: { status: 'RUNNING' } });
        const outbox = (await tx.aiAgentJobOutbox.findMany({ where: { schemaVersion: 2 } }))
          .find(row => (row.job as { targetId?: string }).targetId === admitted.turnId)!;
        const job = aiBackgroundJobSchema.parse(outbox.job);
        const lease = await companion.claim(admitted.turnId, job);
        expect(lease).toBeTruthy();
        await expect(companion.startBackgroundExecution(lease!, job)).resolves.toMatchObject({ started: true });
        const run = await tx.aiUnifiedRun.findUniqueOrThrow({ where: { id: admitted.runId } });
        const requestId = randomUUID();
        await new UnifiedRunLedger(proxied).reserveInference({ schemaVersion: 1, requestId, runId: run.id, logicalStepId: 'main.1',
          ownerId, conversationId: conversation.id, runRevision: run.revision, workflowEpoch: run.workflowEpoch,
          purpose: 'MAIN', taskClass: 'GROUNDED_CHAT', outputSchemaRef: 'ai.main.decision.v2', maxOutputTokens: 20,
          contextHash: 'a'.repeat(64), messages: [{ role: 'user', content: 'Explain capacity waiting' }],
          consent: { accepted: true, termsVersion: run.termsVersion, profileVersion: run.profileVersion, routeSet: {
            version: 1, routeSetVersion: 'capacity-fixture', approvedRoutes: [],
          } }, deadlineAt: run.deadlineAt.toISOString(), dataClass: 'GENERAL' } as any);

        await expect(companion.deferBackgroundClaim(lease!, job, 'CAPACITY_WAIT')).resolves.toBe(true);
        const [queuedTurn, queuedRun, reservedStep, retriedOutbox] = await Promise.all([
          tx.learningCompanionTurn.findUniqueOrThrow({ where: { id: admitted.turnId } }),
          tx.aiUnifiedRun.findUniqueOrThrow({ where: { id: admitted.runId } }),
          tx.aiRunStepReservation.findUniqueOrThrow({ where: { providerRequestId: requestId } }),
          tx.aiAgentJobOutbox.findUniqueOrThrow({ where: { id: outbox.id } }),
        ]);
        expect(queuedTurn).toMatchObject({ status: 'QUEUED', workerSlot: null, leaseToken: 2 });
        expect(queuedRun.status).toBe('QUEUED');
        expect(reservedStep).toMatchObject({ status: 'RESERVED', providerRequestId: requestId });
        expect(retriedOutbox).toMatchObject({ id: outbox.id, activeDeadlineAt: null, deliveryState: 'RETRY_WAIT', executionAttempts: 0,
          boundLeaseToken: null, boundWriterGeneration: null, lastErrorCode: 'CAPACITY_WAIT' });
        expect(retriedOutbox.job).toMatchObject({ targetId: admitted.turnId, targetRevision: 1 });
        throw rollback;
      }, { timeout: 30_000 })).rejects.toBe(rollback);
    } finally { await prisma.$disconnect(); }
  }, 30_000);

  it('cancels a deferred capacity-wait turn and releases its proven-not-sent reservation once', async ({ skip }) => {
    const prisma = new PrismaService();
    try {
      const generation = await generationOrSkip(prisma, skip);
      await expect(prisma.$transaction(async tx => {
        await setBackgroundLane(tx, 'KAFKA');
        const proxied = transactionClient(prisma, tx);
        const ownerId = randomUUID();
        const expiresAt = new Date(Date.now() + 3_600_000);
        const conversation = await tx.learningCompanionConversation.create({ data: { ownerId, requestId: randomUUID(),
          requestHash: 'capacity-cancel-fixture', status: 'ACTIVE', engineVersion: 'UNIFIED_V1', consentScope: 'CHAT_ONLY',
          termsVersion: 'claim-fixture', profileVersion: 'claim-fixture', acceptedAt: new Date(),
          payloadExpiresAt: expiresAt, metadataExpiresAt: expiresAt } });
        const admitted = await persistUnifiedInvocation(tx, { userId: ownerId, userRole: 'learner', traceId: 'capacity-cancel-fixture' },
          conversation, { requestId: randomUUID(), requestHash: 'capacity-cancel-fixture', text: 'Explain cancellation', purpose: 'MAIN' }, generation);
        const { companion } = services(proxied, [ownerId]);
        Object.defineProperty(companion, 'unified', { value: { ledger: new UnifiedRunLedger(proxied), consentProfile: async () => ({
          profileVersion: 'claim-fixture', termsVersion: 'claim-fixture',
        }) } });
        await tx.aiUnifiedRun.update({ where: { id: admitted.runId }, data: { status: 'RUNNING' } });
        const outbox = (await tx.aiAgentJobOutbox.findMany({ where: { schemaVersion: 2 } }))
          .find(row => (row.job as { targetId?: string }).targetId === admitted.turnId)!;
        const job = aiBackgroundJobSchema.parse(outbox.job);
        const lease = await companion.claim(admitted.turnId, job);
        expect(lease).toBeTruthy();
        await expect(companion.startBackgroundExecution(lease!, job)).resolves.toMatchObject({ started: true });
        const run = await tx.aiUnifiedRun.findUniqueOrThrow({ where: { id: admitted.runId } });
        const requestId = randomUUID();
        await new UnifiedRunLedger(proxied).reserveInference({ schemaVersion: 1, requestId, runId: run.id, logicalStepId: 'main.1',
          ownerId, conversationId: conversation.id, runRevision: run.revision, workflowEpoch: run.workflowEpoch,
          purpose: 'MAIN', taskClass: 'GROUNDED_CHAT', outputSchemaRef: 'ai.main.decision.v2', maxOutputTokens: 20,
          contextHash: 'a'.repeat(64), messages: [{ role: 'user', content: 'Explain cancellation' }],
          consent: { accepted: true, termsVersion: run.termsVersion, profileVersion: run.profileVersion, routeSet: {
            version: 1, routeSetVersion: 'capacity-cancel-fixture', approvedRoutes: [],
          } }, deadlineAt: run.deadlineAt.toISOString(), dataClass: 'GENERAL' } as any);
        await expect(companion.deferBackgroundClaim(lease!, job, 'CAPACITY_WAIT')).resolves.toBe(true);

        const cancelRequest = { requestId: randomUUID(), expectedRevision: conversation.revision + 1 };
        await companion.cancelTurn({ userId: ownerId, userRole: 'learner', traceId: 'capacity-cancel-fixture' },
          conversation.id, admitted.turnId, cancelRequest);
        await companion.cancelTurn({ userId: ownerId, userRole: 'learner', traceId: 'capacity-cancel-fixture' },
          conversation.id, admitted.turnId, cancelRequest);

        const [cancelledTurn, cancelledRun, notSentStep] = await Promise.all([
          tx.learningCompanionTurn.findUniqueOrThrow({ where: { id: admitted.turnId } }),
          tx.aiUnifiedRun.findUniqueOrThrow({ where: { id: admitted.runId } }),
          tx.aiRunStepReservation.findUniqueOrThrow({ where: { providerRequestId: requestId } }),
        ]);
        expect(cancelledTurn).toMatchObject({ status: 'CANCELLED', dispatchState: 'NOT_SENT' });
        expect(cancelledRun).toMatchObject({ status: 'CANCELLED', reservedGenerates: 0, usedGenerates: 0 });
        expect(notSentStep).toMatchObject({ status: 'NOT_SENT', providerRequestId: requestId });
        expect(await tx.aiProviderRequest.findUnique({ where: { callerService_requestId: { callerService: 'ai-service', requestId } } })).toBeNull();
        throw rollback;
      }, { timeout: 30_000 })).rejects.toBe(rollback);
    } finally { await prisma.$disconnect(); }
  }, 30_000);

  async function assertStaleJobDoesNotClaim(revision: number, jobGenerationOffset: number,
    skip: (reason?: string) => never) {
    const prisma = new PrismaService();
    try {
      const generation = await generationOrSkip(prisma, skip);
      await expect(prisma.$transaction(async tx => {
        await setBackgroundLane(tx, 'KAFKA');
        const proxied = transactionClient(prisma, tx);
        const { tasks } = services(proxied);
        const target = await createTask(tx, randomUUID(), generation, 'claim-fixture');
        const staleJob = { ...target.job, targetRevision: revision, writerGeneration: generation + jobGenerationOffset };
        await tx.aiAgentJobOutbox.update({ where: { id: staleJob.jobId }, data: { job: staleJob } });

        await expect(tasks.claim(target.id, staleJob)).resolves.toBeNull();
        expect(await tx.learningOperatorTask.findUniqueOrThrow({ where: { id: target.id } })).toMatchObject({ status: 'QUEUED', workerSlot: null, leaseToken: 0 });
        expect(await tx.aiAgentJobOutbox.findUniqueOrThrow({ where: { id: staleJob.jobId } })).toMatchObject({
          deliveryState: 'PENDING', executionAttempts: 0, boundLeaseToken: null, boundWriterGeneration: null,
        });
        throw rollback;
      }, { timeout: 20_000 })).rejects.toBe(rollback);
    } finally { await prisma.$disconnect(); }
  }

  it('leaves a queued target and outbox unclaimed for a stale target revision', async ({ skip }) => {
    await assertStaleJobDoesNotClaim(2, 0, skip);
  }, 30_000);

  it('leaves a queued target and outbox unclaimed for a stale writer generation', async ({ skip }) => {
    await assertStaleJobDoesNotClaim(1, 1, skip);
  }, 30_000);

  it('retries a concurrent Research claim revision when canceling without a stale-revision precondition', async ({ skip }) => {
    const prisma = new PrismaService();
    let taskId: string | undefined;
    let jobId: string | undefined;
    try {
      const generation = await generationOrSkip(prisma, skip);
      const now = new Date();
      const activeResearch = await prisma.researchTask.count({ where: {
        status: { in: ['QUEUED', 'PLANNING', 'COLLECTING', 'VERIFYING', 'SYNTHESIZING'] },
        workerSlot: { not: null }, leaseUntil: { gt: now },
      } });
      if (activeResearch > 0) return skip('Research execution slots are occupied');

      taskId = randomUUID();
      jobId = randomUUID();
      const ownerId = randomUUID();
      const requestId = randomUUID();
      const profileVersion = 'cancel-claim-race-fixture-v1';
      const deadlineAt = new Date(now.getTime() + 15 * 60_000);
      const input = {
        requestId,
        goal: 'Prove Research claim and cancellation revision fencing',
        seeds: [],
        language: 'en',
        researchMode: 'TECH_DECISION',
        consent: { accepted: true, termsVersion: profileVersion, profileVersion },
      };
      const job = aiBackgroundJobV3Schema.parse({ schemaVersion: 3, jobId, kind: 'RUN_RESEARCH', targetId: taskId,
        targetRevision: 1, workflowEpoch: 1, deliveryRevision: 1, writerGeneration: generation,
        profileVersion, expiresAt: deadlineAt.toISOString() });

      await prisma.$transaction(async tx => {
        await tx.researchTask.create({ data: { id: taskId!, ownerId, requestId, requestHash: 'cancel-claim-race-fixture',
          status: 'QUEUED', phase: 'QUEUED', writerGeneration: generation, revision: 1, backgroundRevision: 1,
          workflowEpoch: 1, leaseToken: 0, deadlineAt, workingExpiresAt: deadlineAt,
          metadataExpiresAt: new Date(deadlineAt.getTime() + 24 * 60 * 60_000), policyVersion: profileVersion,
          profileVersion, termsVersion: profileVersion, sourcePolicyVersion: 'cancel-claim-race-source-v1', input } });
        await tx.aiAgentJobOutbox.create({ data: { id: jobId!, dedupeKey: `v3:cancel-claim-race:${taskId}`,
          schemaVersion: 3, status: 'V3', deliveryState: 'CLAIMED', job: job as unknown as Prisma.InputJsonValue } });
      });

      let markRead!: () => void;
      let releaseRead!: () => void;
      const readComplete = new Promise<void>(resolve => { markRead = resolve; });
      const resumeCancel = new Promise<void>(resolve => { releaseRead = resolve; });
      let blocked = false;
      const taskDelegate = prisma.researchTask;
      const gatedTaskDelegate = new Proxy(taskDelegate, { get(target, property) {
        const value = Reflect.get(target, property, target);
        if (property === 'findFirst') return async (args: Record<string, any>) => {
          const row = await value.call(target, args);
          if (!blocked && args.where?.id === taskId && args.where?.ownerId === ownerId) {
            blocked = true;
            markRead();
            await resumeCancel;
          }
          return row;
        };
        return typeof value === 'function' ? value.bind(target) : value;
      } });
      const gatedPrisma = new Proxy(prisma, { get(target, property) {
        if (property === 'researchTask') return gatedTaskDelegate;
        const value = Reflect.get(target, property, target);
        return typeof value === 'function' ? value.bind(target) : value;
      } }) as PrismaService;
      const research = new ResearchTaskService(gatedPrisma);
      const cancelPromise = research.cancelResearchTask(ownerId, taskId, {}).then(
        view => ({ status: 'fulfilled' as const, view }),
        error => ({ status: 'rejected' as const, error }),
      );

      await readComplete;
      try {
        const claim = await research.claim(taskId, job);
        expect(claim.kind).toBe('CLAIMED');
      } finally {
        releaseRead();
      }
      const cancel = await cancelPromise;
      expect(cancel.status).toBe('fulfilled');
      if (cancel.status === 'fulfilled') expect(cancel.view).toMatchObject({ status: 'CANCELLED', phase: 'TERMINAL' });
      const finalTask = await prisma.researchTask.findUniqueOrThrow({ where: { id: taskId } });
      expect(finalTask).toMatchObject({ status: 'CANCELLED', phase: 'TERMINAL', workerSlot: null, leaseUntil: null, workflowEpoch: 2 });
    } finally {
      if (jobId) await prisma.aiAgentJobOutbox.deleteMany({ where: { id: jobId } });
      if (taskId) await prisma.researchTask.deleteMany({ where: { id: taskId } });
      await prisma.$disconnect();
    }
  }, 30_000);

  it('keeps a valid queued Companion job recoverable while authority is paused and claims it after reactivation', async ({ skip }) => {
    const prisma = new PrismaService();
    try {
      const generation = await generationOrSkip(prisma, skip);
      await expect(prisma.$transaction(async tx => {
        await setBackgroundLane(tx, 'KAFKA');
        const proxied = transactionClient(prisma, tx);
        const turn = await createTurn(tx, randomUUID(), generation, 'claim-fixture');
        const { tasks, companion } = services(proxied, [turn.ownerId]);
        const claim = vi.spyOn(companion, 'claim');
        const runClaimed = vi.fn(async () => undefined);
        Object.defineProperty(companion, 'runClaimed', { value: runClaimed });
        const permits = { reserve: vi.fn(async () => true), renew: vi.fn(async () => true), release: vi.fn(async () => undefined) };
        const worker = new BackgroundJobWorkerService(proxied, tasks, companion, { runClaimed: vi.fn() } as never, permits as never);
        const encoded = JSON.stringify({ event_id: `${turn.job.jobId}:1`, event_type: 'ai.background.jobs.v2',
          schema_version: 1, timestamp: new Date().toISOString(), trace_id: 'paused-claim-fixture', data: turn.job });
        const source = { topic: 'ai.background.jobs.v2', partition: 0, offset: '42' };

        await tx.aiRuntimeAuthority.update({ where: { id: 'ai' }, data: { state: 'FROZEN' } });
        await expect(worker.handle(encoded, source)).resolves.toBe('ACK');
        expect(claim).toHaveBeenCalledOnce();
        expect(runClaimed).not.toHaveBeenCalled();
        expect(await tx.aiAgentJobOutbox.findUniqueOrThrow({ where: { id: turn.job.jobId } })).toMatchObject({
          deliveryState: 'RETRY_WAIT', executionAttempts: 0, boundLeaseToken: null, boundWriterGeneration: null,
        });
        expect(await tx.learningCompanionTurn.findUniqueOrThrow({ where: { id: turn.id } })).toMatchObject({
          status: 'QUEUED', workerSlot: null, leaseToken: 0,
        });

        await tx.aiRuntimeAuthority.update({ where: { id: 'ai' }, data: { state: 'ACTIVE' } });
        await tx.aiAgentJobOutbox.update({ where: { id: turn.job.jobId }, data: {
          deliveryState: 'DELIVERED', nextAttemptAt: new Date(Date.now() - 1_000),
        } });
        await expect(worker.handle(encoded, { ...source, offset: '43' })).resolves.toBe('ACK');
        expect(claim).toHaveBeenCalledTimes(2);
        expect(runClaimed).toHaveBeenCalledOnce();
        expect(await tx.aiAgentJobOutbox.findUniqueOrThrow({ where: { id: turn.job.jobId } })).toMatchObject({
          deliveryState: 'CLAIMED', executionAttempts: 1, boundWriterGeneration: generation,
        });
        expect(await tx.learningCompanionTurn.findUniqueOrThrow({ where: { id: turn.id } })).toMatchObject({
          status: 'RUNNING', workerSlot: 1, writerGeneration: generation,
        });
        throw rollback;
      }, { timeout: 30_000 })).rejects.toBe(rollback);
    } finally { await prisma.$disconnect(); }
  }, 30_000);

  it('holds an old-generation Companion intent until its exact expiry without changing the target', async ({ skip }) => {
    const prisma = new PrismaService();
    try {
      const generation = await generationOrSkip(prisma, skip);
      await expect(prisma.$transaction(async tx => {
        await setBackgroundLane(tx, 'KAFKA');
        const proxied = transactionClient(prisma, tx);
        const turn = await createTurn(tx, randomUUID(), generation, 'claim-fixture');
        const { tasks, companion } = services(proxied, [turn.ownerId]);
        const claim = vi.spyOn(companion, 'claim');
        const runClaimed = vi.fn(async () => undefined);
        Object.defineProperty(companion, 'runClaimed', { value: runClaimed });
        const permits = { reserve: vi.fn(async () => true), renew: vi.fn(async () => true), release: vi.fn(async () => undefined) };
        const worker = new BackgroundJobWorkerService(proxied, tasks, companion, { runClaimed: vi.fn() } as never, permits as never);
        const encoded = JSON.stringify({ event_id: `${turn.job.jobId}:1`, event_type: 'ai.background.jobs.v2',
          schema_version: 1, timestamp: new Date().toISOString(), trace_id: 'generation-hold-fixture', data: turn.job });

        await tx.aiRuntimeAuthority.update({ where: { id: 'ai' }, data: { generation: generation + 1, state: 'ACTIVE' } });
        await expect(worker.handle(encoded, { topic: 'ai.background.jobs.v2', partition: 0, offset: '44' })).resolves.toBe('ACK');

        const held = await tx.aiAgentJobOutbox.findUniqueOrThrow({ where: { id: turn.job.jobId } });
        expect(held).toMatchObject({ deliveryState: 'RETRY_WAIT', lastErrorCode: 'GENERATION_RECOVERY_REQUIRED',
          nextAttemptAt: new Date(turn.job.expiresAt), executionAttempts: 0, boundLeaseToken: null, boundWriterGeneration: null });
        expect(claim).toHaveBeenCalledOnce();
        expect(runClaimed).not.toHaveBeenCalled();
        expect(permits.reserve).not.toHaveBeenCalled();
        expect(await tx.learningCompanionTurn.findUniqueOrThrow({ where: { id: turn.id } })).toMatchObject({
          status: 'QUEUED', workerSlot: null, leaseToken: 0, writerGeneration: generation, backgroundRevision: 1,
        });
        throw rollback;
      }, { timeout: 30_000 })).rejects.toBe(rollback);
    } finally { await prisma.$disconnect(); }
  }, 30_000);

  it('keeps the default DATABASE lane on the legacy Task claim path without consuming its durable intent', async ({ skip }) => {
    const prisma = new PrismaService();
    try {
      const generation = await generationOrSkip(prisma, skip);
      const authority = await prisma.aiRuntimeAuthority.findUnique({ where: { id: 'ai' }, select: { backgroundTransportLane: true } });
      if (authority?.backgroundTransportLane !== 'DATABASE') return skip('AI authority is not on the default DATABASE lane');
      await expect(prisma.$transaction(async tx => {
        const proxied = transactionClient(prisma, tx);
        const task = await createTask(tx, randomUUID(), generation, 'database-compat-fixture');
        const { tasks } = services(proxied);

        const lease = await tasks.claim();
        expect(lease).toMatchObject({ taskId: task.id, writerGeneration: generation, workerSlot: 1, leaseToken: 1 });
        expect(await tx.learningOperatorTask.findUniqueOrThrow({ where: { id: task.id } })).toMatchObject({ status: 'RUNNING', workerSlot: 1 });
        expect(await tx.aiAgentJobOutbox.findUniqueOrThrow({ where: { id: task.job.jobId } })).toMatchObject({
          deliveryState: 'PENDING', boundLeaseToken: null, executionAttempts: 0,
        });
        throw rollback;
      }, { timeout: 20_000 })).rejects.toBe(rollback);
    } finally { await prisma.$disconnect(); }
  }, 30_000);

  it('keeps the default DATABASE lane on the legacy Companion claim path without consuming its durable intent', async ({ skip }) => {
    const prisma = new PrismaService();
    try {
      const generation = await generationOrSkip(prisma, skip);
      const authority = await prisma.aiRuntimeAuthority.findUnique({ where: { id: 'ai' }, select: { backgroundTransportLane: true } });
      if (authority?.backgroundTransportLane !== 'DATABASE') return skip('AI authority is not on the default DATABASE lane');
      await expect(prisma.$transaction(async tx => {
        const proxied = transactionClient(prisma, tx);
        const turn = await createTurn(tx, randomUUID(), generation, 'database-compat-fixture');
        const { tasks, companion } = services(proxied, [turn.ownerId]);

        const lease = await companion.claim();
        expect(lease).toMatchObject({ turnId: turn.id, writerGeneration: generation, workerSlot: 1, leaseToken: 1 });
        expect(await tx.learningCompanionTurn.findUniqueOrThrow({ where: { id: turn.id } })).toMatchObject({ status: 'RUNNING', workerSlot: 1 });
        expect(await tx.aiAgentJobOutbox.findUniqueOrThrow({ where: { id: turn.job.jobId } })).toMatchObject({
          deliveryState: 'PENDING', boundLeaseToken: null, executionAttempts: 0,
        });
        throw rollback;
      }, { timeout: 30_000 })).rejects.toBe(rollback);
    } finally { await prisma.$disconnect(); }
  });

  it('declines legacy Task claims on KAFKA and accepts only a supplied canonical job', async ({ skip }) => {
    const prisma = new PrismaService();
    try {
      const generation = await generationOrSkip(prisma, skip);
      await expect(prisma.$transaction(async tx => {
        await setBackgroundLane(tx, 'KAFKA');
        const proxied = transactionClient(prisma, tx);
        const task = await createTask(tx, randomUUID(), generation, 'kafka-lane-fixture');
        const { tasks } = services(proxied);

        await expect(tasks.claim()).resolves.toBeNull();
        const lease = await tasks.claim(task.id, task.job);
        expect(lease).toMatchObject({ taskId: task.id, writerGeneration: generation, workerSlot: 1, leaseToken: 1 });
        expect(await tx.aiAgentJobOutbox.findUniqueOrThrow({ where: { id: task.job.jobId } })).toMatchObject({
          deliveryState: 'CLAIMED', boundLeaseToken: lease!.leaseToken, boundWriterGeneration: generation,
        });
        throw rollback;
      }, { timeout: 20_000 })).rejects.toBe(rollback);
    } finally { await prisma.$disconnect(); }
  }, 30_000);

  it('declines legacy Companion claims on KAFKA and accepts only a supplied canonical job', async ({ skip }) => {
    const prisma = new PrismaService();
    try {
      const generation = await generationOrSkip(prisma, skip);
      await expect(prisma.$transaction(async tx => {
        await setBackgroundLane(tx, 'KAFKA');
        const proxied = transactionClient(prisma, tx);
        const turn = await createTurn(tx, randomUUID(), generation, 'claim-fixture');
        const { tasks, companion } = services(proxied, [turn.ownerId]);

        await expect(companion.claim()).resolves.toBeNull();
        const lease = await companion.claim(turn.id, turn.job);
        expect(lease).toMatchObject({ turnId: turn.id, writerGeneration: generation, workerSlot: 1, leaseToken: 1 });
        expect(await tx.aiAgentJobOutbox.findUniqueOrThrow({ where: { id: turn.job.jobId } })).toMatchObject({
          deliveryState: 'CLAIMED', boundLeaseToken: lease!.leaseToken, boundWriterGeneration: generation,
        });
        throw rollback;
      }, { timeout: 30_000 })).rejects.toBe(rollback);
    } finally { await prisma.$disconnect(); }
  }, 30_000);

  it('keeps exact Task and Companion claims inside their target while foreign expiry and lease recovery remain untouched', async ({ skip }) => {
    const prisma = new PrismaService();
    try {
      expect(assertDevelopmentTargetUrl('ai', process.env.DATABASE_URL_AI!)).toMatchObject({
        kind: 'local', host: '127.0.0.1', port: '5433', database: 'nexedu_ai', schema: 'public',
      });
      const [identity] = await prisma.$queryRaw<Array<{ database: string; schema: string }>>`
        SELECT current_database()::text AS database, current_schema()::text AS schema`;
      expect(identity).toMatchObject({ database: 'nexedu_ai', schema: 'public' });

      const generation = await isolationGenerationOrSkip(prisma, skip);
      const hashesBefore = await claimTableHashes(prisma);
      await expect(prisma.$transaction(async tx => {
        await setBackgroundLane(tx, 'KAFKA');
        const now = new Date();
        const expiredConversation = await tx.learningCompanionConversation.create({ data: { ownerId: randomUUID(),
          requestId: randomUUID(), requestHash: 'exact-claim-fixture', status: 'ACTIVE', termsVersion: 'claim-fixture',
          profileVersion: 'claim-fixture', acceptedAt: fixtureAcceptedAt, payloadExpiresAt: new Date(now.getTime() - 60_000),
          metadataExpiresAt: new Date(now.getTime() + 3_600_000) } });
        const expiredTurnId = randomUUID();
        await tx.learningCompanionTurn.create({ data: { id: expiredTurnId, conversationId: expiredConversation.id,
          ownerId: expiredConversation.ownerId, requestId: randomUUID(), requestHash: 'exact-claim-fixture', sequence: 1,
          conversationRevision: expiredConversation.revision, backgroundRevision: 1, writerGeneration: generation,
          status: 'QUEUED', dispatchState: 'NOT_SENT', acceptedAt: fixtureAcceptedAt,
          payloadExpiresAt: new Date(now.getTime() - 60_000), metadataExpiresAt: new Date(now.getTime() + 3_600_000) } });
        const staleConversation = await tx.learningCompanionConversation.create({ data: { ownerId: randomUUID(),
          requestId: randomUUID(), requestHash: 'exact-claim-fixture', status: 'ACTIVE', termsVersion: 'claim-fixture',
          profileVersion: 'claim-fixture', acceptedAt: fixtureAcceptedAt, payloadExpiresAt: new Date(now.getTime() + 3_600_000),
          metadataExpiresAt: new Date(now.getTime() + 3_600_000) } });
        const staleTurnId = randomUUID();
        const staleTurnSlot = 1_000_000 + Math.floor(Math.random() * 1_000_000);
        await tx.learningCompanionTurn.create({ data: { id: staleTurnId, conversationId: staleConversation.id,
          ownerId: staleConversation.ownerId, requestId: randomUUID(), requestHash: 'exact-claim-fixture', sequence: 1,
          conversationRevision: staleConversation.revision, backgroundRevision: 1, writerGeneration: generation,
          status: 'RUNNING', dispatchState: 'NOT_SENT', workerSlot: staleTurnSlot, leaseToken: 4,
          leaseUntil: new Date(now.getTime() - 60_000), acceptedAt: fixtureAcceptedAt,
          payloadExpiresAt: staleConversation.payloadExpiresAt, metadataExpiresAt: staleConversation.metadataExpiresAt } });

        const expiredTask = await createTask(tx, randomUUID(), generation, 'claim-fixture',
          new Date(fixtureAcceptedAt.getTime() + 2_000));
        await tx.learningOperatorTask.update({ where: { id: expiredTask.id }, data: { expiresAt: new Date(now.getTime() - 60_000),
          workingExpiresAt: new Date(now.getTime() - 60_000) } });
        const staleTask = await createTask(tx, randomUUID(), generation, 'claim-fixture',
          new Date(fixtureAcceptedAt.getTime() + 3_000));
        const staleTaskSlot = staleTurnSlot + 1_000_000;
        await tx.learningOperatorTask.update({ where: { id: staleTask.id }, data: { status: 'RUNNING', workerSlot: staleTaskSlot,
          leaseToken: 4, leaseUntil: new Date(now.getTime() - 60_000) } });

        const targetTurn = await createTurn(tx, randomUUID(), generation, 'claim-fixture', fixtureAcceptedAt);
        const targetTask = await createTask(tx, randomUUID(), generation, 'claim-fixture',
          new Date(fixtureAcceptedAt.getTime() + 1_000));
        const excluded = {
          learning_companion_conversations: [expiredConversation.id, staleConversation.id, targetTurn.conversationId],
          learning_companion_turns: [expiredTurnId, staleTurnId, targetTurn.id],
          learning_operator_tasks: [expiredTask.id, staleTask.id, targetTask.id],
          ai_agent_job_outbox: [expiredTask.job.jobId, staleTask.job.jobId, targetTask.job.jobId, targetTurn.job.jobId],
        };
        const proxied = transactionClient(prisma, tx);
        const { tasks, companion } = services(proxied, [targetTurn.ownerId]);

        await expect(companion.claim(targetTurn.id, { ...targetTurn.job, targetRevision: 2 })).resolves.toBeNull();
        await expect(tasks.claim(targetTask.id, { ...targetTask.job, targetRevision: 2 })).resolves.toBeNull();
        expect(await claimTableHashes(proxied, excluded)).toEqual(hashesBefore);

        const companionLease = await companion.claim(targetTurn.id, targetTurn.job);
        expect(companionLease).toMatchObject({ turnId: targetTurn.id, writerGeneration: generation, workerSlot: 1, leaseToken: 1 });
        expect(await tx.learningCompanionConversation.findUniqueOrThrow({ where: { id: expiredConversation.id } }))
          .toMatchObject({ status: 'ACTIVE' });
        expect(await tx.learningCompanionTurn.findUniqueOrThrow({ where: { id: expiredTurnId } }))
          .toMatchObject({ status: 'QUEUED', leaseToken: 0, workerSlot: null });
        expect(await tx.learningCompanionTurn.findUniqueOrThrow({ where: { id: staleTurnId } }))
          .toMatchObject({ status: 'RUNNING', leaseToken: 4, workerSlot: staleTurnSlot });
        expect(await tx.learningOperatorTask.findUniqueOrThrow({ where: { id: expiredTask.id } }))
          .toMatchObject({ status: 'QUEUED', workerSlot: null, leaseToken: 0 });
        expect(await tx.learningOperatorTask.findUniqueOrThrow({ where: { id: staleTask.id } }))
          .toMatchObject({ status: 'RUNNING', workerSlot: staleTaskSlot, leaseToken: 4 });

        const taskLease = await tasks.claim(targetTask.id, targetTask.job);
        expect(taskLease).toMatchObject({ taskId: targetTask.id, writerGeneration: generation, workerSlot: 2, leaseToken: 1 });
        expect(await tx.learningCompanionTurn.findUniqueOrThrow({ where: { id: staleTurnId } }))
          .toMatchObject({ status: 'RUNNING', leaseToken: 4, workerSlot: staleTurnSlot });
        expect(await tx.learningOperatorTask.findUniqueOrThrow({ where: { id: expiredTask.id } }))
          .toMatchObject({ status: 'QUEUED', workerSlot: null, leaseToken: 0 });
        expect(await tx.learningOperatorTask.findUniqueOrThrow({ where: { id: staleTask.id } }))
          .toMatchObject({ status: 'RUNNING', workerSlot: staleTaskSlot, leaseToken: 4 });
        expect(await claimTableHashes(proxied, excluded)).toEqual(hashesBefore);
        throw rollback;
      }, { timeout: 30_000 })).rejects.toBe(rollback);
      expect(await claimTableHashes(prisma)).toEqual(hashesBefore);
    } finally { await prisma.$disconnect(); }
  }, 30_000);

  it('terminalizes a qualification run aborted immediately after its exact claim without dispatch or foreign mutations', async ({ skip }) => {
    const prisma = new PrismaService();
    try {
      expect(assertDevelopmentTargetUrl('ai', process.env.DATABASE_URL_AI!)).toMatchObject({
        kind: 'local', host: '127.0.0.1', port: '5433', database: 'nexedu_ai', schema: 'public',
      });
      const [identity] = await prisma.$queryRaw<Array<{ database: string; schema: string }>>`
        SELECT current_database()::text AS database, current_schema()::text AS schema`;
      expect(identity).toMatchObject({ database: 'nexedu_ai', schema: 'public' });
      const generation = await isolationGenerationOrSkip(prisma, skip);
      const hashesBefore = await qualificationBoundaryHashes(prisma);
      await expect(prisma.$transaction(async tx => {
        await setBackgroundLane(tx, 'KAFKA');
        const proxied = transactionClient(prisma, tx);
        const operatorOwner = randomUUID();
        const companionOwner = randomUUID();
        const task = await createTask(tx, operatorOwner, generation, 'claim-fixture',
          fixtureAcceptedAt, 1, 'GOAL_TO_SKILLS');
        const turn = await createTurn(tx, companionOwner, generation, 'claim-fixture', new Date(fixtureAcceptedAt.getTime() + 1_000),
          'Explain SQL INNER JOIN and LEFT JOIN with a small example.');
        const pendingTurnId = randomUUID();
        const pendingTurnRequestId = randomUUID();
        const pendingTurnExpiry = new Date(Date.now() + 3_600_000);
        await tx.learningCompanionTurn.create({ data: { id: pendingTurnId, conversationId: turn.conversationId,
          ownerId: companionOwner, requestId: pendingTurnRequestId, requestHash: 'claim-fixture', sequence: 2,
          conversationRevision: 1, backgroundRevision: 1, writerGeneration: generation, status: 'QUEUED',
          dispatchState: 'NOT_SENT', input: { text: 'Give one more short SQL join example.' },
          acceptedAt: new Date(fixtureAcceptedAt.getTime() + 2_000), payloadExpiresAt: pendingTurnExpiry,
          metadataExpiresAt: pendingTurnExpiry } });
        const pendingTurnLocator = await enqueueBackgroundJob(tx, { kind: 'RUN_COMPANION', targetId: pendingTurnId,
          targetRevision: 1, writerGeneration: generation, profileVersion: 'claim-fixture',
          expiresAt: pendingTurnExpiry.toISOString(), traceId: 'claim-fixture' });
        const pendingTurnOutbox = await tx.aiAgentJobOutbox.findUniqueOrThrow({ where: { id: pendingTurnLocator.jobId } });
        const pendingTurnJob = aiBackgroundJobSchema.parse(pendingTurnOutbox.job);
        const excluded = {
          learning_companion_conversations: [turn.conversationId],
          learning_companion_turns: [turn.id, pendingTurnId],
          learning_operator_tasks: [task.id],
          ai_agent_job_outbox: [task.job.jobId, turn.job.jobId, pendingTurnJob.jobId],
        };
        const foreignHashes = await qualificationBoundaryHashes(proxied, excluded);

        const abortAfterClaim = async (kind: 'RUN_OPERATOR' | 'RUN_COMPANION') => {
          const ownerId = kind === 'RUN_OPERATOR' ? operatorOwner : companionOwner;
          const { tasks, companion } = services(proxied, kind === 'RUN_COMPANION' ? [ownerId] : [], false);
          const controller = new AbortController();
          const providerPath = vi.fn(async () => { throw new Error('QUALIFICATION_PROVIDER_PATH_MUST_NOT_RUN'); });
          const permits = {
            reserve: vi.fn(async () => { throw new Error('QUALIFICATION_PERMIT_PATH_MUST_NOT_RUN'); }),
            renew: vi.fn(async () => true), release: vi.fn(async () => undefined),
          };
          const operatorRunner = { runClaimed: providerPath } as never;
          Object.defineProperty(companion, 'runClaimed', { value: providerPath });
          const worker = new BackgroundJobWorkerService(proxied, tasks, companion, operatorRunner, permits as never,
            undefined, 'api', undefined,
            kind === 'RUN_OPERATOR'
              ? liveQualificationRuntime(operatorOwner, { conversationCreate: randomUUID(), companion: [randomUUID(), randomUUID()], operator: task.requestId },
                { taskId: task.id }, 'OPERATOR_ONLY', { operator: { requestId: task.requestId, kind: 'GOAL_TO_SKILLS', goal: 'Learn SQL',
                  consent: { accepted: true, termsVersion: 'fixture', profileVersion: 'fixture' } } })
              : liveQualificationRuntime(companionOwner, { conversationCreate: turn.conversationRequestId,
                companion: [turn.requestId, pendingTurnRequestId], operator: randomUUID() },
                { conversationId: turn.conversationId, turnIds: [turn.id] }, 'COMPANION_ONLY', {
                  conversation: { requestId: turn.conversationRequestId,
                    consent: { accepted: true, termsVersion: 'claim-fixture', profileVersion: 'claim-fixture' } },
                  companion: [
                    { requestId: turn.requestId, expectedRevision: 1, text: 'Explain SQL INNER JOIN and LEFT JOIN with a small example.' },
                    { requestId: pendingTurnRequestId, expectedRevision: 2, text: 'Give one more short SQL join example.' },
                  ],
                }));
          const job = kind === 'RUN_OPERATOR' ? task.job : turn.job;

          if (kind === 'RUN_OPERATOR') {
            const claim = tasks.claim.bind(tasks);
            vi.spyOn(tasks, 'claim').mockImplementation(async (targetId, backgroundJob) => {
              const lease = await claim(targetId, backgroundJob);
              if (lease) controller.abort(new DOMException('Qualification run stopped after claim', 'AbortError'));
              return lease;
            });
          } else {
            const claim = companion.claim.bind(companion);
            vi.spyOn(companion, 'claim').mockImplementation(async (turnId, backgroundJob) => {
              const lease = await claim(turnId, backgroundJob);
              if (lease) controller.abort(new DOMException('Qualification run stopped after claim', 'AbortError'));
              return lease;
            });
          }

          await expect(worker.executeExactQualificationJob(job, controller.signal)).rejects.toThrow('QUALIFICATION_ABORTED');
          const stopped = await worker.stopQualificationRun();
          expect(stopped.stopped).toBe(kind === 'RUN_COMPANION' ? 1 : 0);
          await expect(worker.executeExactQualificationJob(job, new AbortController().signal)).rejects.toThrow('QUALIFICATION_RUN_STOPPED');
          expect(permits.reserve).not.toHaveBeenCalled();
          expect(permits.renew).not.toHaveBeenCalled();
          expect(permits.release).not.toHaveBeenCalled();
          expect(providerPath).not.toHaveBeenCalled();

          const capabilityRequestId = kind === 'RUN_OPERATOR'
            ? deriveOperatorCapabilityRequestId(task.id, 1)
            : deriveCompanionCapabilityRequestId(companionOwner, turn.id);
          expect(await tx.aiProviderRequest.findMany({ where: { callerService: 'ai-service', requestId: capabilityRequestId } })).toEqual([]);
          if (kind === 'RUN_OPERATOR') {
            expect(await tx.learningOperatorUsageAttempt.count({ where: { taskId: task.id } })).toBe(0);
            expect(await tx.learningOperatorTask.findUniqueOrThrow({ where: { id: task.id } })).toMatchObject({
              status: 'CANCELLED', workerSlot: null, currentOperationId: null, checkpoint: null, decisionCount: 0, toolCount: 0,
            });
            expect(await tx.aiAgentJobOutbox.findUniqueOrThrow({ where: { id: task.job.jobId } }))
              .toMatchObject({ deliveryState: 'COMPLETE' });
          } else {
            expect(await tx.learningCompanionTurn.findUniqueOrThrow({ where: { id: turn.id } })).toMatchObject({
              status: 'CANCELLED', dispatchState: 'NOT_SENT', workerSlot: null, usageJournal: null,
            });
            expect(await tx.aiAgentJobOutbox.findUniqueOrThrow({ where: { id: turn.job.jobId } }))
              .toMatchObject({ deliveryState: 'COMPLETE' });
            expect(await tx.learningCompanionTurn.findUniqueOrThrow({ where: { id: pendingTurnId } })).toMatchObject({
              status: 'CANCELLED', dispatchState: 'NOT_SENT', workerSlot: null, usageJournal: null,
            });
            expect(await tx.aiAgentJobOutbox.findUniqueOrThrow({ where: { id: pendingTurnJob.jobId } }))
              .toMatchObject({ deliveryState: 'COMPLETE' });
          }
        };

        await abortAfterClaim('RUN_OPERATOR');
        await abortAfterClaim('RUN_COMPANION');
        expect(await qualificationBoundaryHashes(proxied, excluded)).toEqual(foreignHashes);
        throw rollback;
      }, { timeout: 45_000 })).rejects.toBe(rollback);
      expect(await qualificationBoundaryHashes(prisma)).toEqual(hashesBefore);
    } finally { await prisma.$disconnect(); }
  }, 55_000);

  it('atomically admits, expires overdue active, claims RUN_RESEARCH v3 outbox, and rejects stale epoch on Development PostgreSQL', async ({ skip }) => {
    const prisma = new PrismaService();
    try {
      const generation = await generationOrSkip(prisma, skip);
      const hashesBefore = await claimTableHashes(prisma);
      await expect(prisma.$transaction(async tx => {
        const proxied = transactionClient(prisma, tx);
        const researchTasks = new ResearchTaskService(proxied);
        const ownerId = `research-db-fixture-${randomUUID()}`;
        const currentConsent = (await researchTasks.getCapabilities(ownerId)).primary;
        const expiredId = randomUUID();
        await tx.researchTask.create({
          data: {
            id: expiredId,
            ownerId,
            requestId: randomUUID(),
            requestHash: 'expired-fixture-hash',
            status: 'COLLECTING',
            phase: 'COLLECTING',
            writerGeneration: generation,
            revision: 2,
            backgroundRevision: 1,
            workflowEpoch: 1,
            leaseToken: 1,
            leaseUntil: new Date(Date.now() - 10_000),
            deadlineAt: new Date(Date.now() - 5_000),
            workingExpiresAt: new Date(Date.now() + 3_600_000),
            metadataExpiresAt: new Date(Date.now() + 3_600_000),
            policyVersion: 'p1',
            profileVersion: 'research-gemini-free-v1',
            termsVersion: 'v1',
            sourcePolicyVersion: 'publisher-index-v1',
            handoffStatus: 'PENDING',
          },
        });

        const view = await researchTasks.startResearch(
          ownerId,
          {
            requestId: randomUUID(),
            goal: 'Compare PostgreSQL 16 and 18 indexing for clinic booking',
            seeds: [],
            language: 'vi',
            consent: { termsVersion: currentConsent.termsVersion, profileVersion: currentConsent.profileVersion, accepted: true },
          },
          { traceId: 'wp1-db-fixture' },
        );
        expect(view.status).toBe('QUEUED');
        expect(await tx.researchTask.findUniqueOrThrow({ where: { id: expiredId } })).toMatchObject({
          status: 'EXPIRED',
          handoffStatus: 'REJECTED',
        });

        // Outstanding jobs may queue together; actor execution is serialized when claimed.
        const queuedSecond = await researchTasks.startResearch(
            ownerId,
            {
              requestId: randomUUID(),
              goal: 'Second overlapping task',
              seeds: [],
              language: 'vi',
              consent: { termsVersion: currentConsent.termsVersion, profileVersion: currentConsent.profileVersion, accepted: true },
            },
            { traceId: 'wp1-db-busy' },
          );
        expect(queuedSecond.status).toBe('QUEUED');

        const outbox = await tx.aiAgentJobOutbox.findFirstOrThrow({
          where: { schemaVersion: 3, dedupeKey: { startsWith: `v3:RUN_RESEARCH:${view.id}:` } },
        });
        const job = aiBackgroundJobV3Schema.parse({ ...(outbox.job as Record<string, unknown>), deliveryRevision: outbox.deliveryRevision });

        // Stale epoch fails cleanly with STALE_TERMINAL without binding outbox
        const staleOutcome = await researchTasks.claim(view.id, { ...job, workflowEpoch: job.workflowEpoch + 1 });
        expect(staleOutcome).toEqual({ kind: 'STALE_TERMINAL', reason: 'TARGET_SUPERSEDED' });
        expect(await tx.aiAgentJobOutbox.findUniqueOrThrow({ where: { id: outbox.id } })).toMatchObject({
          deliveryState: 'PENDING',
          boundLeaseToken: null,
        });

        // Fresh claim binds outbox + task lease atomically
        const claimed = await researchTasks.claim(view.id, job);
        expect(claimed.kind).toBe('CLAIMED');
        if (claimed.kind !== 'CLAIMED') throw new Error('expected CLAIMED');
        expect(claimed.lease.leaseToken).toBe(1);
        expect(await tx.aiAgentJobOutbox.findUniqueOrThrow({ where: { id: outbox.id } })).toMatchObject({
          deliveryState: 'CLAIMED',
          boundLeaseToken: 1,
          boundWriterGeneration: generation,
        });
        expect(await tx.researchTask.findUniqueOrThrow({ where: { id: view.id } })).toMatchObject({
          status: 'PLANNING',
          leaseToken: 1,
        });
        expect(await tx.researchTask.findUniqueOrThrow({ where: { id: queuedSecond.id } })).toMatchObject({
          status: 'QUEUED', leaseToken: 0, workerSlot: null,
        });

        throw rollback;
      }, { timeout: 30_000 })).rejects.toBe(rollback);
      expect(await claimTableHashes(prisma)).toEqual(hashesBefore);
    } finally { await prisma.$disconnect(); }
  }, 45_000);

  it('enforces atomic JOIN_RESEARCH conversation ownership/collision guards against Development PostgreSQL', async ({ skip }) => {
    const prisma = new PrismaService();
    try {
      const generation = await generationOrSkip(prisma, skip);
      const hashesBefore = await claimTableHashes(prisma);
      await expect(prisma.$transaction(async tx => {
        const proxied = transactionClient(prisma, tx);
        const handoff = new ResearchHandoffService(proxied);
        const ownerId = `research-join-db-${randomUUID()}`;
        const expiresAt = new Date(Date.now() + 3_600_000);
        const validResult = {
          version: 1,
          status: 'COMPLETE',
          summary: 'PostgreSQL 16 fits clinic transactional booking.',
          findings: [
            {
              findingId: 'f1',
              questionId: 'q1',
              claim: 'Serializable booking prevents overlapping appointments.',
              status: 'SUPPORTED',
              evidenceIds: ['ev-1'],
              scopeOrVersion: 'PostgreSQL 16',
            },
          ],
          sources: [
            {
              evidenceId: 'ev-1',
              publisherKey: 'postgresql-docs',
              title: 'PostgreSQL 16 Docs',
              url: 'https://www.postgresql.org/docs/16/transaction-iso.html',
              retrievedAt: new Date().toISOString(),
              publishedAtOrVersion: '16',
              rightsRef: 'POSTGRESQL_DOC_LICENSE',
            },
          ],
          conflicts: [],
          limitations: [],
          asOf: new Date().toISOString(),
        };
        const validInput = {
          requestId: randomUUID(),
          goal: 'Compare booking DB guarantees',
          seeds: [],
          language: 'vi',
          consent: { termsVersion: 'v1', profileVersion: 'research-gemini-free-v1', accepted: true },
        };

        // Case 1: Inactive conversation -> REJECTED without creating turn
        const inactiveConv = await tx.learningCompanionConversation.create({
          data: {
            ownerId,
            requestId: randomUUID(),
            requestHash: 'join-inactive-conv',
            status: 'CANCELLED',
            termsVersion: 'v1',
            profileVersion: 'research-gemini-free-v1',
            acceptedAt: fixtureAcceptedAt,
            payloadExpiresAt: expiresAt,
            metadataExpiresAt: expiresAt,
          },
        });
        const parentReq1 = randomUUID();
        const task1Id = randomUUID();
        await tx.researchTask.create({
          data: {
            id: task1Id,
            ownerId,
            requestId: randomUUID(),
            requestHash: 'a'.repeat(64),
            conversationId: inactiveConv.id,
            parentRequestId: parentReq1,
            status: 'COMPLETED',
            phase: 'TERMINAL',
            writerGeneration: generation,
            revision: 2,
            workflowEpoch: 1,
            deadlineAt: expiresAt,
            workingExpiresAt: expiresAt,
            metadataExpiresAt: expiresAt,
            policyVersion: 'p1',
            profileVersion: 'research-gemini-free-v1',
            termsVersion: 'v1',
            sourcePolicyVersion: 'publisher-index-v1',
            handoffStatus: 'PENDING',
            input: validInput,
            result: validResult,
            resultHash: 'b'.repeat(64),
          },
        });
        const out1 = await handoff.joinResearch({
          schemaVersion: 3,
          jobId: randomUUID(),
          kind: 'JOIN_RESEARCH',
          targetId: task1Id,
          targetRevision: 2,
          deliveryRevision: 1,
          writerGeneration: generation,
          workflowEpoch: 1,
          profileVersion: 'research-gemini-free-v1',
          expiresAt: expiresAt.toISOString(),
        });
        expect(out1).toBe('REJECTED');
        expect(await tx.researchTask.findUniqueOrThrow({ where: { id: task1Id } })).toMatchObject({ handoffStatus: 'REJECTED' });
        expect(await tx.learningCompanionTurn.count({ where: { conversationId: inactiveConv.id } })).toBe(0);

        // Case 2: Active conversation + valid PENDING task -> JOINED + 1 turn created
        const activeConv = await tx.learningCompanionConversation.create({
          data: {
            ownerId,
            requestId: randomUUID(),
            requestHash: 'join-active-conv',
            status: 'ACTIVE',
            termsVersion: 'v1',
            profileVersion: 'research-gemini-free-v1',
            acceptedAt: fixtureAcceptedAt,
            payloadExpiresAt: expiresAt,
            metadataExpiresAt: expiresAt,
          },
        });
        const parentReq2 = randomUUID();
        const task2Id = randomUUID();
        await tx.researchTask.create({
          data: {
            id: task2Id,
            ownerId,
            requestId: randomUUID(),
            requestHash: 'c'.repeat(64),
            conversationId: activeConv.id,
            parentRequestId: parentReq2,
            status: 'COMPLETED',
            phase: 'TERMINAL',
            writerGeneration: generation,
            revision: 2,
            workflowEpoch: 1,
            deadlineAt: expiresAt,
            workingExpiresAt: expiresAt,
            metadataExpiresAt: expiresAt,
            policyVersion: 'p1',
            profileVersion: 'research-gemini-free-v1',
            termsVersion: 'v1',
            sourcePolicyVersion: 'publisher-index-v1',
            handoffStatus: 'PENDING',
            input: validInput,
            result: validResult,
            resultHash: serviceBodyHash(validResult),
          },
        });
        const out2 = await handoff.joinResearch({
          schemaVersion: 3,
          jobId: randomUUID(),
          kind: 'JOIN_RESEARCH',
          targetId: task2Id,
          targetRevision: 2,
          deliveryRevision: 1,
          writerGeneration: generation,
          workflowEpoch: 1,
          profileVersion: 'research-gemini-free-v1',
          expiresAt: expiresAt.toISOString(),
        });
        expect(out2).toBe('JOINED');
        expect(await tx.researchTask.findUniqueOrThrow({ where: { id: task2Id } })).toMatchObject({ handoffStatus: 'JOINED' });
        expect(await tx.learningCompanionTurn.count({ where: { conversationId: activeConv.id } })).toBe(1);

        throw rollback;
      }, { timeout: 30_000 })).rejects.toBe(rollback);
      expect(await claimTableHashes(prisma)).toEqual(hashesBefore);
    } finally { await prisma.$disconnect(); }
  }, 45_000);

  it('holds UNKNOWN provider dispatch, retries NOT_SENT up to PARTIAL/DEAD_LETTER, and blocks turn collision in PostgreSQL', async ({ skip }) => {
    const prisma = new PrismaService();
    try {
      const generation = await generationOrSkip(prisma, skip);
      const hashesBefore = await claimTableHashes(prisma);
      await expect(prisma.$transaction(async tx => {
        const proxied = transactionClient(prisma, tx);
        const ownerId = `research-recovery-db-${randomUUID()}`;
        const expiresAt = new Date(Date.now() + 3_600_000);
        const taskId = randomUUID();
        const unknownReqId = randomUUID();

        await tx.aiProviderRequest.create({
          data: {
            callerService: 'ai-service',
            requestId: unknownReqId,
            purpose: 'research-text',
            capability: 'research-text',
            provider: 'gemini',
            model: 'gemini-3.5-flash-lite',
            profileVersion: 'research-gemini-free-v1',
            policyVersion: 'p1',
            ownerResourceRef: 'fixture-ref',
            inputHash: 'a'.repeat(64),
            status: 'UNKNOWN',
            dispatchGeneration: generation,
            deadlineAt: expiresAt,
          },
        });

        await tx.researchTask.create({
          data: {
            id: taskId,
            ownerId,
            requestId: randomUUID(),
            requestHash: 'e'.repeat(64),
            status: 'PLANNING',
            phase: 'PLANNING',
            writerGeneration: generation,
            revision: 2,
            backgroundRevision: 1,
            workflowEpoch: 1,
            leaseToken: 1,
            leaseUntil: new Date(Date.now() - 5_000),
            deadlineAt: expiresAt,
            workingExpiresAt: expiresAt,
            metadataExpiresAt: expiresAt,
            policyVersion: 'p1',
            profileVersion: 'research-gemini-free-v1',
            termsVersion: 'v1',
            sourcePolicyVersion: 'publisher-index-v1',
            usageJournal: { phaseIntents: { 'PLAN:1': { requestId: unknownReqId } } },
          },
        });

        const jobId = randomUUID();
        const job = {
          schemaVersion: 3 as const,
          jobId,
          kind: 'RUN_RESEARCH' as const,
          targetId: taskId,
          targetRevision: 1,
          deliveryRevision: 1,
          writerGeneration: generation,
          workflowEpoch: 1,
          profileVersion: 'research-gemini-free-v1',
          expiresAt: expiresAt.toISOString(),
        };
        await tx.aiAgentJobOutbox.create({
          data: {
            id: jobId,
            dedupeKey: `v3:RUN_RESEARCH:${taskId}:1:1`,
            schemaVersion: 3,
            status: 'V3',
            deliveryState: 'CLAIMED',
            deliveryRevision: 1,
            executionAttempts: 1,
            boundLeaseToken: 1,
            boundWriterGeneration: generation,
            job,
          },
        });

        // 1. UNKNOWN provider request holds outbox cleanly
        const holdOutcome = await reconcileResearchRunOutbox(tx, {
          job,
          now: new Date(),
          mode: 'SWEEP',
          expectedDeliveryState: 'CLAIMED',
          expectedBoundLeaseToken: 1,
        });
        expect(holdOutcome).toBe('HELD');
        expect(await tx.aiAgentJobOutbox.findUniqueOrThrow({ where: { id: jobId } })).toMatchObject({
          deliveryState: 'RETRY_WAIT',
          lastErrorCode: 'HOLD_UNRESOLVED',
        });

        // 2. Temporary FROZEN pause distinguishes AUTHORITY_PAUSED (~30s retry, not job.expiresAt)
        await tx.aiRuntimeAuthority.update({ where: { id: 'ai' }, data: { state: 'FROZEN' } });
        const pausedOutcome = await reconcileResearchRunOutbox(tx, {
          job,
          now: new Date(),
          mode: 'SWEEP',
          expectedDeliveryState: 'RETRY_WAIT',
          expectedBoundLeaseToken: null,
        });
        expect(pausedOutcome).toBe('HELD');
        expect(await tx.aiAgentJobOutbox.findUniqueOrThrow({ where: { id: jobId } })).toMatchObject({
          lastErrorCode: 'AUTHORITY_PAUSED',
        });
        await tx.aiRuntimeAuthority.update({ where: { id: 'ai' }, data: { state: 'ACTIVE' } });

        // 3. Clearing unresolved intent + setting executionAttempts=2 -> attempt 3 dead-letters + PARTIAL
        await tx.researchTask.update({ where: { id: taskId }, data: { usageJournal: {} } });
        await tx.aiAgentJobOutbox.update({ where: { id: jobId }, data: { executionAttempts: 2 } });
        const deadOutcome = await reconcileResearchRunOutbox(tx, {
          job,
          now: new Date(),
          mode: 'SWEEP',
          expectedDeliveryState: 'RETRY_WAIT',
          expectedBoundLeaseToken: null,
        });
        expect(deadOutcome).toBe('DEAD_LETTERED');
        expect(await tx.researchTask.findUniqueOrThrow({ where: { id: taskId } })).toMatchObject({
          status: 'PARTIAL',
          reason: 'WORKER_ATTEMPTS_EXHAUSTED',
        });
        expect(await tx.aiAgentJobOutbox.findUniqueOrThrow({ where: { id: jobId } })).toMatchObject({
          deliveryState: 'DEAD_LETTER',
          executionAttempts: 3,
        });

        // 4. Turn requestId collision on JOIN_RESEARCH rejects without overwriting existing turn
        const handoff = new ResearchHandoffService(proxied);
        const conv = await tx.learningCompanionConversation.create({
          data: {
            ownerId,
            requestId: randomUUID(),
            requestHash: 'join-collision-conv',
            status: 'ACTIVE',
            termsVersion: 'v1',
            profileVersion: 'research-gemini-free-v1',
            acceptedAt: fixtureAcceptedAt,
            payloadExpiresAt: expiresAt,
            metadataExpiresAt: expiresAt,
          },
        });
        const collidingReqId = randomUUID();
        const existingTurn = await tx.learningCompanionTurn.create({
          data: {
            conversationId: conv.id,
            ownerId,
            requestId: collidingReqId,
            requestHash: 'f'.repeat(64),
            sequence: 1,
            conversationRevision: 1,
            status: 'COMPLETED',
            input: { researchTaskId: randomUUID() },
            acceptedAt: fixtureAcceptedAt,
            payloadExpiresAt: expiresAt,
            metadataExpiresAt: expiresAt,
          },
        });
        const collidingTaskId = randomUUID();
        await tx.researchTask.create({
          data: {
            id: collidingTaskId,
            ownerId,
            requestId: randomUUID(),
            requestHash: 'a'.repeat(64),
            conversationId: conv.id,
            parentRequestId: collidingReqId,
            status: 'COMPLETED',
            phase: 'TERMINAL',
            writerGeneration: generation,
            revision: 2,
            workflowEpoch: 1,
            deadlineAt: expiresAt,
            workingExpiresAt: expiresAt,
            metadataExpiresAt: expiresAt,
            policyVersion: 'p1',
            profileVersion: 'research-gemini-free-v1',
            termsVersion: 'v1',
            sourcePolicyVersion: 'publisher-index-v1',
            handoffStatus: 'PENDING',
            input: {
              requestId: randomUUID(),
              goal: 'Collision test',
              seeds: [],
              language: 'vi',
              consent: { termsVersion: 'v1', profileVersion: 'research-gemini-free-v1', accepted: true },
            },
            result: {
              version: 1,
              status: 'COMPLETE',
              summary: 'Summary',
              findings: [],
              sources: [],
              conflicts: [],
              limitations: [],
              asOf: new Date().toISOString(),
            },
            resultHash: 'b'.repeat(64),
          },
        });
        const joinOutcome = await handoff.joinResearch({
          schemaVersion: 3,
          jobId: randomUUID(),
          kind: 'JOIN_RESEARCH',
          targetId: collidingTaskId,
          targetRevision: 2,
          deliveryRevision: 1,
          writerGeneration: generation,
          workflowEpoch: 1,
          profileVersion: 'research-gemini-free-v1',
          expiresAt: expiresAt.toISOString(),
        });
        expect(joinOutcome).toBe('REJECTED');
        expect(await tx.learningCompanionTurn.findUniqueOrThrow({ where: { id: existingTurn.id } }))
          .toMatchObject({ conversationId: conv.id });

        throw rollback;
      }, { timeout: 30_000 })).rejects.toBe(rollback);
      expect(await claimTableHashes(prisma)).toEqual(hashesBefore);
    } finally { await prisma.$disconnect(); }
  }, 45_000);
});
