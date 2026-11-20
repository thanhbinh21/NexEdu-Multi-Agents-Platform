import { createHash, randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { deriveAgentTaskId } from '@lms/nestjs-common';
import { getCacheClient, initCache } from '@lms/cache';
import { AI_BACKGROUND_TOPICS } from '../../../src/learning-operator/jobs/background-job-outbox.js';
import {
  createProducer,
  ensureAiBackgroundTopics,
  kafka,
  type Producer,
} from '@lms/kafka-client';
import { aiBackgroundJobSchema, type AgentPublicRoadmapSnapshot, type AiBackgroundJob, type CompanionAnswer, type CompanionConversationCreated, type CompanionTurnView } from '@lms/types';
import { deliverBoundBackgroundJob } from '../../../src/qualification/kafka-delivery.js';
import { assertDevelopmentTargetUrl } from '../../../../../scripts/lib/development-targets.mjs';
import { PrismaService } from '../../../src/infrastructure/prisma/prisma.service.js';
import { CompanionService, type CompanionRuntimeConfig } from '../../../src/learning-companion/companion.service.js';
import { OperatorTaskService, type TaskActor, type TaskPolicy } from '../../../src/learning-operator/operator-task.service.js';
import { OperatorRunnerService } from '../../../src/learning-operator/operator-runner.service.js';
import { OperatorTools } from '../../../src/learning-operator/operator-tools.js';
import { BackgroundJobDispatcherService } from '../../../src/learning-operator/jobs/background-job-dispatcher.service.js';
import { BackgroundJobWorkerService } from '../../../src/learning-operator/jobs/background-job-worker.service.js';
import { BackgroundJobRecoveryService } from '../../../src/learning-operator/jobs/background-job-recovery.service.js';
import { RedisBackgroundWorkerPermitStore } from '../../../src/learning-operator/jobs/background-worker-permit.store.js';

const enabled = process.env.RUN_AGENT_POSTFIX_RUNTIME === 'true'
  && Boolean(process.env.DATABASE_URL_AI)
  && Boolean(process.env.CACHE_REDIS_URL);

const TRACKED_TABLES = [
  'learning_companion_conversations',
  'learning_companion_turns',
  'learning_operator_tasks',
  'learning_operator_operations',
  'ai_agent_job_outbox',
  'ai_provider_requests',
] as const;

const POLICY_VERSION = 'delivery-runtime-policy-v1';
const MANIFEST_VERSION = 'delivery-runtime-manifest-v1';
const PROFILE_VERSION = 'delivery-runtime-profile-v1';
const TERMS_VERSION = 'delivery-runtime-terms-v1';

const CANONICAL_DATASET = JSON.parse(
  readFileSync(new URL('../../../../../data/generated/CANONICAL-CORPUS.json', import.meta.url), 'utf8'),
);

const PUBLIC_SQL_SNAPSHOT: AgentPublicRoadmapSnapshot = {
  dataset: CANONICAL_DATASET,
  fingerprint: createHash('sha256').update('delivery-runtime-canonical-corpus').digest('hex'),
};

async function tableHashes(prisma: PrismaService) {
  const rows = await Promise.all(
    TRACKED_TABLES.map(async (table) => {
      const [result] = await prisma.$queryRawUnsafe<Array<{ count: number; hash: string }>>(
        `SELECT count(*)::int AS count, COALESCE(md5(string_agg(t::text, '' ORDER BY id::text)), '') AS hash FROM ${table} t`,
      );
      return [table, result] as const;
    }),
  );
  return Object.fromEntries(rows);
}

describe.skipIf(!enabled)('RS-1 Set D real DB/Redis/Kafka worker delivery & restart guarantees', () => {
  const prisma = new PrismaService();
  let producer: Producer;
  let baselineHashes: Record<string, { count: number; hash: string }>;
  const testActors: string[] = [];
  const trackers: Array<{ cleanup: () => Promise<void> }> = [];

  function scopeOutbox(jobIds: Iterable<string>) {
    return prisma.$extends({ query: { aiAgentJobOutbox: {
      findMany({ args, query }) {
        return query({ ...args, where: { AND: [args.where ?? {}, { id: { in: [...jobIds] } }] } });
      },
    } } }) as unknown as PrismaService;
  }

  function createFixtureTracker() {
    const conversationIds = new Set<string>();
    const turnIds = new Set<string>();
    const taskIds = new Set<string>();
    const jobIds = new Set<string>();
    const tracker = {
      conversationIds,
      turnIds,
      taskIds,
      jobIds,
      async trackJobForTarget(targetId: string) {
        const rows = await prisma.aiAgentJobOutbox.findMany({ where: { schemaVersion: 2, job: { path: ['targetId'], equals: targetId } }, select: { id: true } });
        for (const r of rows) jobIds.add(r.id);
        return rows.map(r => r.id);
      },
      async cleanup() {
        const jobs = [...jobIds];
        const turns = [...turnIds];
        const convs = [...conversationIds];
        const tasks = [...taskIds];
        if (jobs.length) await prisma.aiAgentJobOutbox.deleteMany({ where: { id: { in: jobs } } });
        if (tasks.length) {
          await prisma.learningOperatorUsageAttempt.deleteMany({ where: { taskId: { in: tasks } } });
          await prisma.learningOperatorOperation.deleteMany({ where: { taskId: { in: tasks } } });
          await prisma.learningOperatorTask.deleteMany({ where: { id: { in: tasks } } });
        }
        if (turns.length) await prisma.learningCompanionTurn.deleteMany({ where: { id: { in: turns } } });
        if (convs.length) await prisma.learningCompanionConversation.deleteMany({ where: { id: { in: convs } } });
        jobIds.clear();
        turnIds.clear();
        taskIds.clear();
        conversationIds.clear();
      },
    };
    trackers.push(tracker);
    return tracker;
  }

  const companionConfig = (): CompanionRuntimeConfig => ({
    enabled: true,
    mode: 'GEMINI',
    reason: 'READY',
    policyVersion: POLICY_VERSION,
    profileVersion: PROFILE_VERSION,
    termsVersion: TERMS_VERSION,
    allowedActors: testActors,
    maxSlots: 2,
    maxLiveJobs: 20,
    turnsPerActorDay: null,
    turnsPerProfileDay: null,
    payloadRetentionMs: 600_000,
    metadataRetentionMs: 600_000,
    leaseMs: 30_000,
    turnTimeoutMs: 60_000,
    retrievalTimeoutMs: 2_000,
  });

  const operatorPolicy = (): TaskPolicy => ({
    enabled: true,
    allowApply: false,
    version: POLICY_VERSION,
    manifestVersion: MANIFEST_VERSION,
    profileVersion: PROFILE_VERSION,
    allowedActors: testActors,
    maxLiveTasks: 20,
    maxActorTasks: 5,
    maxSlots: 2,
    taskTtlMs: 600_000,
    workingTtlMs: 300_000,
    metadataTtlMs: 600_000,
    maxActiveMs: 120_000,
    maxCalls: 3,
    maxTools: 8,
    leaseMs: 30_000,
    providerEnabled: true,
    provider: { termsVersion: TERMS_VERSION, profileVersion: PROFILE_VERSION },
  });

  function buildStack(jobIds: Iterable<string> = []) {
    let companionProviderCalls = 0;
    let operatorProviderCalls = 0;

    const companionProvider = {
      generateCompanionAnswer: vi.fn(async () => {
        companionProviderCalls += 1;
        await new Promise(resolve => setTimeout(resolve, 60));
        const answer = {
          blocks: [{ text: 'SQL SELECT trích xuất dữ liệu từ bảng.', evidence: 'GENERAL' as const, citationRefs: [] }],
          groundingStatus: 'GENERAL' as const,
        };
        return {
          answer,
          actionDecision: { kind: 'CHAT' as const },
          usage: { inputTokens: 15, outputTokens: 8 },
          dispatch: { provider: 'gemini', model: 'synthetic-delivery-test', state: 'SENT' as const },
        };
      }),
      generateReadDecision: vi.fn(async () => ({
        decision: { kind: 'STOP' as const, reason: 'INSUFFICIENT_EVIDENCE' as const },
        usage: { inputTokens: 5, outputTokens: 2 },
        dispatch: { provider: 'gemini', model: 'synthetic-delivery-test', state: 'SENT' as const },
      })),
      assertAvailableForNewWork: vi.fn(async () => undefined),
      getUsageProjection: vi.fn(async () => undefined),
    };

    const grounding = {
      retrieveCompanionKnowledge: vi.fn(async (query: string) => ({
        query,
        passages: [],
        relatedResources: [],
        retrievalReason: 'NO_MATCH' as const,
      })),
      projectCompanionAnswer: vi.fn(async (answer: CompanionAnswer) => ({
        ...answer,
        supportingSources: [],
        relatedResources: [],
      })),
    };

    const decisionProvider = {
      decide: vi.fn(async () => {
        operatorProviderCalls += 1;
        await new Promise(resolve => setTimeout(resolve, 60));
        return {
          decision: { kind: 'ask' as const, question: 'Bạn muốn tập trung vào phần SQL nào trước?' },
          usage: { inputTokens: 12, outputTokens: 6 },
        };
      }),
      getUsageProjection: vi.fn(async () => undefined),
    };

    const tasks = new OperatorTaskService(prisma, operatorPolicy());
    const companion = new CompanionService(
      prisma,
      companionConfig(),
      companionProvider as never,
      grounding as never,
      async () => {},
      tasks,
    );
    const tools = new OperatorTools(
      { prepare: vi.fn(), getUserRoadmapReadPage: vi.fn() } as never,
      { getPublicRoadmapSnapshot: vi.fn(async () => PUBLIC_SQL_SNAPSHOT) },
    );
    const ownerClient = {} as never;
    const operatorRunner = new OperatorRunnerService(
      tasks,
      tools,
      decisionProvider as never,
      { execute: vi.fn(), revokeWriter: vi.fn(async () => undefined), renewWriter: vi.fn(async () => undefined) } as never,
      ownerClient,
      async () => {},
    );
    const permits = new RedisBackgroundWorkerPermitStore();
    const recovery = new BackgroundJobRecoveryService(
      scopeOutbox(jobIds),
      { assertActive: vi.fn(async () => {}) } as never,
      { getUsageProjection: vi.fn(async () => ({ dispatchCertainty: 'NOT_SENT' })) } as never,
      tasks,
      companion,
    );
    const worker = new BackgroundJobWorkerService(prisma, tasks, companion, operatorRunner, permits, recovery, 'worker');
    return {
      tasks,
      companion,
      operatorRunner,
      permits,
      recovery,
      worker,
      getCounts: () => ({ companionProviderCalls, operatorProviderCalls }),
    };
  }

  async function publishToRealKafka(envelopes: Array<{ topic: string; envelope: Record<string, unknown> }>) {
    const sent: Array<{ topic: string; partition: number; offset: string; encoded: string }> = [];
    for (const item of envelopes) {
      const encoded = JSON.stringify(item.envelope);
      const result = await producer.send({
        topic: item.topic,
        messages: [{ key: String((item.envelope.data as AiBackgroundJob).jobId), value: encoded }],
      });
      const first = result[0]!;
      sent.push({
        topic: item.topic,
        partition: first.partition,
        offset: String(first.baseOffset ?? first.offset ?? '0'),
        encoded,
      });
    }
    return sent;
  }

  beforeAll(async () => {
    expect(assertDevelopmentTargetUrl('ai', process.env.DATABASE_URL_AI!).endpointId).toBe('ep-red-resonance-a1s78pyx');
    await prisma.$connect();
    const [identity] = await prisma.$queryRaw<Array<{ database: string; schema: string }>>`
      SELECT current_database()::text AS database, current_schema()::text AS schema`;
    expect(identity).toMatchObject({ database: 'neondb', schema: 'public' });

    const authority = await prisma.aiRuntimeAuthority.findUnique({ where: { id: 'ai' } });
    expect(authority?.state).toBe('ACTIVE');
    expect(authority?.backgroundTransportLane).toBe('KAFKA');

    await ensureAiBackgroundTopics();
    await initCache(process.env.CACHE_REDIS_URL!);
    expect(getCacheClient()).not.toBeNull();
    const admin = kafka.admin();
    await admin.connect();
    try {
      const listed = await admin.listGroups();
      const aiGroupIds = listed.groups.map(g => g.groupId).filter(id => id.startsWith('ai-'));
      if (aiGroupIds.length) {
        const described = await admin.describeGroups(aiGroupIds);
        expect(described.groups.every(g => g.members.length === 0)).toBe(true);
      }
    } finally {
      await admin.disconnect();
    }

    producer = await createProducer({ allowAutoTopicCreation: false });
    baselineHashes = await tableHashes(prisma);
  }, 30_000);

  afterAll(async () => {
    try {
      for (const tracker of trackers) await tracker.cleanup();
      if (baselineHashes) expect(await tableHashes(prisma)).toEqual(baselineHashes);
    } finally {
      await producer?.disconnect().catch(() => undefined);
      const cache = getCacheClient();
      if (cache && 'quit' in cache && typeof cache.quit === 'function') {
        await (cache.quit as () => Promise<unknown>)().catch(() => undefined);
      }
      await prisma.$disconnect();
    }
  }, 30_000);

  it('D2: deduplicates concurrent identical Companion/Operator admissions and rejects changed payloads', async () => {
    const tracker = createFixtureTracker();
    const actorId = `delivery-d2-${randomUUID()}`;
    testActors.push(actorId);
    const actor: TaskActor = { userId: actorId, userRole: 'learner', traceId: `trace-d2-${randomUUID()}` };
    const { companion, tasks } = buildStack();

    try {
      const convReqId = randomUUID();
      const convBody = {
        requestId: convReqId,
        consent: { termsVersion: TERMS_VERSION, profileVersion: PROFILE_VERSION, accepted: true as const },
      };
      const [c1, c2] = await Promise.all([
        companion.createConversation(actor, convBody),
        companion.createConversation(actor, convBody),
      ]) as [CompanionConversationCreated, CompanionConversationCreated];
      tracker.conversationIds.add(c1.conversationId);
      tracker.conversationIds.add(c2.conversationId);
      expect(c1.conversationId).toBe(c2.conversationId);
      expect(await prisma.learningCompanionConversation.count({ where: { id: c1.conversationId } })).toBe(1);

      await expect(companion.createConversation(actor, {
        ...convBody,
        consent: { ...convBody.consent, termsVersion: 'other-terms-v2' },
      })).rejects.toMatchObject({ code: 'REQUEST_MISMATCH' });

      const turnReqId = randomUUID();
      const turnBody = { requestId: turnReqId, expectedRevision: 1, text: 'SQL SELECT là gì?' };
      const [t1, t2] = await Promise.all([
        companion.createTurn(actor, c1.conversationId, turnBody),
        companion.createTurn(actor, c1.conversationId, turnBody),
      ]);
      expect(t1.turnId).toBe(t2.turnId);
      tracker.turnIds.add(t1.turnId);
      await tracker.trackJobForTarget(t1.turnId);
      expect(await prisma.learningCompanionTurn.count({ where: { ownerId: actorId, requestId: turnReqId } })).toBe(1);

      await expect(companion.createTurn(actor, c1.conversationId, {
        ...turnBody,
        text: 'Changed text must fail',
      })).rejects.toMatchObject({ code: 'REQUEST_MISMATCH' });

      const opReqId = randomUUID();
      const taskId = deriveAgentTaskId(actorId, opReqId);
      const startBody = {
        requestId: opReqId,
        kind: 'GOAL_TO_SKILLS' as const,
        goal: 'Học SQL cơ bản',
        consent: { accepted: true as const, termsVersion: TERMS_VERSION, profileVersion: PROFILE_VERSION },
      };
      const admission = {
        taskId,
        requestId: opReqId,
        status: 'QUEUED' as const,
        controlEpoch: 1,
        expiresAt: new Date(Date.now() + 600_000).toISOString(),
        replayed: false,
      };
      const [o1, o2] = await Promise.all([
        tasks.start(actor, startBody, undefined, admission),
        tasks.start(actor, startBody, undefined, admission),
      ]);
      expect(o1.id).toBe(taskId);
      expect(o2.id).toBe(taskId);
      tracker.taskIds.add(taskId);
      await tracker.trackJobForTarget(taskId);
      expect(await prisma.learningOperatorTask.count({ where: { id: taskId } })).toBe(1);

      await expect(tasks.start(actor, { ...startBody, goal: 'Changed goal must fail' }, undefined, admission))
        .rejects.toMatchObject({ code: 'REQUEST_MISMATCH' });
    } finally {
      await tracker.cleanup();
    }
  }, 60_000);

  it('D1 & D4: serializes two concurrent workers on duplicate Kafka delivery and ignores post-result redelivery before ACK', async () => {
    const tracker = createFixtureTracker();
    const compActorId = `delivery-d1-comp-${randomUUID()}`;
    const opActorId = `delivery-d1-op-${randomUUID()}`;
    testActors.push(compActorId, opActorId);
    const compActor: TaskActor = { userId: compActorId, userRole: 'learner', traceId: `trace-d1-comp-${randomUUID()}` };
    const opActor: TaskActor = { userId: opActorId, userRole: 'learner', traceId: `trace-d1-op-${randomUUID()}` };

    const workerStackA = buildStack();
    const workerStackB = buildStack();

    try {
      const conv = await workerStackA.companion.createConversation(compActor, {
        requestId: randomUUID(),
        consent: { termsVersion: TERMS_VERSION, profileVersion: PROFILE_VERSION, accepted: true },
      });
      tracker.conversationIds.add(conv.conversationId);
      const turnAccepted = await workerStackA.companion.createTurn(compActor, conv.conversationId, {
        requestId: randomUUID(),
        expectedRevision: 1,
        text: 'Giải thích câu lệnh SELECT',
      });
      tracker.turnIds.add(turnAccepted.turnId);
      const turnJobIds = await tracker.trackJobForTarget(turnAccepted.turnId);

      const opReqId = randomUUID();
      const taskId = deriveAgentTaskId(opActorId, opReqId);
      await workerStackA.tasks.start(
        opActor,
        {
          requestId: opReqId,
          kind: 'GOAL_TO_SKILLS',
          goal: 'Tôi muốn học SQL',
          consent: { accepted: true, termsVersion: TERMS_VERSION, profileVersion: PROFILE_VERSION },
        },
        undefined,
        {
          taskId,
          requestId: opReqId,
          status: 'QUEUED',
          controlEpoch: 1,
          expiresAt: new Date(Date.now() + 600_000).toISOString(),
          replayed: false,
        },
      );
      tracker.taskIds.add(taskId);
      const taskJobIds = await tracker.trackJobForTarget(taskId);

      const publishedEnvelopes: Array<{ topic: string; envelope: Record<string, unknown> }> = [];
      const dispatcher = new BackgroundJobDispatcherService(scopeOutbox(tracker.jobIds), async (envelope) => {
        if ([...turnJobIds, ...taskJobIds].includes(envelope.data.jobId)) {
          publishedEnvelopes.push({ topic: envelope.event_type, envelope: envelope as unknown as Record<string, unknown> });
        }
      });
      await dispatcher.dispatchDue(new Date(), 100);
      expect(publishedEnvelopes).toHaveLength(2);

      const kafkaRecords = await publishToRealKafka(publishedEnvelopes);
      const [turnRecord, taskRecord] = kafkaRecords[0]!.encoded.includes(turnAccepted.turnId)
        ? [kafkaRecords[0]!, kafkaRecords[1]!]
        : [kafkaRecords[1]!, kafkaRecords[0]!];

      // D1: two competing workers consume duplicate delivery of the same Companion & Operator job simultaneously
      await expect(Promise.all([
        workerStackA.worker.handle(turnRecord.encoded, { topic: turnRecord.topic, partition: turnRecord.partition, offset: turnRecord.offset }),
        workerStackB.worker.handle(turnRecord.encoded, { topic: turnRecord.topic, partition: turnRecord.partition, offset: String(Number(turnRecord.offset) + 1) }),
      ])).resolves.toEqual(['ACK', 'ACK']);

      await expect(Promise.all([
        workerStackA.worker.handle(taskRecord.encoded, { topic: taskRecord.topic, partition: taskRecord.partition, offset: taskRecord.offset }),
        workerStackB.worker.handle(taskRecord.encoded, { topic: taskRecord.topic, partition: taskRecord.partition, offset: String(Number(taskRecord.offset) + 1) }),
      ])).resolves.toEqual(['ACK', 'ACK']);

      const countsA = workerStackA.getCounts();
      const countsB = workerStackB.getCounts();
      expect(countsA.companionProviderCalls + countsB.companionProviderCalls).toBe(1);
      expect(countsA.operatorProviderCalls + countsB.operatorProviderCalls).toBe(1);

      const settledTurn = await workerStackA.companion.getTurn(compActor, conv.conversationId, turnAccepted.turnId) as CompanionTurnView;
      expect(settledTurn.status).toBe('COMPLETED');
      const settledTask = await prisma.learningOperatorTask.findUniqueOrThrow({ where: { id: taskId } });
      expect(settledTask.status).toBe('WAITING_INPUT');
      expect(settledTask.decisionCount).toBe(1);

      for (const jobId of [...turnJobIds, ...taskJobIds]) {
        expect((await prisma.aiAgentJobOutbox.findUniqueOrThrow({ where: { id: jobId } })).deliveryState).toBe('COMPLETE');
      }

      // D4: redelivery of the exact message after result persisted (and simulated lost ACK) produces zero extra provider calls
      await expect(workerStackB.worker.handle(turnRecord.encoded, {
        topic: turnRecord.topic, partition: turnRecord.partition, offset: String(Number(turnRecord.offset) + 2),
      })).resolves.toBe('ACK');
      await expect(workerStackB.worker.handle(taskRecord.encoded, {
        topic: taskRecord.topic, partition: taskRecord.partition, offset: String(Number(taskRecord.offset) + 2),
      })).resolves.toBe('ACK');

      const afterRedeliveryA = workerStackA.getCounts();
      const afterRedeliveryB = workerStackB.getCounts();
      expect(afterRedeliveryA.companionProviderCalls + afterRedeliveryB.companionProviderCalls).toBe(1);
      expect(afterRedeliveryA.operatorProviderCalls + afterRedeliveryB.operatorProviderCalls).toBe(1);
      expect((await prisma.learningOperatorTask.findUniqueOrThrow({ where: { id: taskId } })).decisionCount).toBe(1);
    } finally {
      await tracker.cleanup();
    }
  }, 120_000);

  it('D3: recovers stale pre-dispatch Companion & Operator leases after worker crash and completes once on Worker 2', async () => {
    const tracker = createFixtureTracker();
    const compActorId = `delivery-d3-comp-${randomUUID()}`;
    const opActorId = `delivery-d3-op-${randomUUID()}`;
    testActors.push(compActorId, opActorId);
    const compActor: TaskActor = { userId: compActorId, userRole: 'learner', traceId: `trace-d3-comp-${randomUUID()}` };
    const opActor: TaskActor = { userId: opActorId, userRole: 'learner', traceId: `trace-d3-op-${randomUUID()}` };

    const stack1 = buildStack();
    const stack2 = buildStack(tracker.jobIds);

    try {
      const conv = await stack1.companion.createConversation(compActor, {
        requestId: randomUUID(),
        consent: { termsVersion: TERMS_VERSION, profileVersion: PROFILE_VERSION, accepted: true },
      });
      tracker.conversationIds.add(conv.conversationId);
      const turn = await stack1.companion.createTurn(compActor, conv.conversationId, {
        requestId: randomUUID(),
        expectedRevision: 1,
        text: 'Học SQL bắt đầu từ đâu?',
      });
      tracker.turnIds.add(turn.turnId);
      const turnJobIds = await tracker.trackJobForTarget(turn.turnId);

      const opReqId = randomUUID();
      const taskId = deriveAgentTaskId(opActorId, opReqId);
      await stack1.tasks.start(
        opActor,
        {
          requestId: opReqId,
          kind: 'GOAL_TO_SKILLS',
          goal: 'Tôi muốn học SQL',
          consent: { accepted: true, termsVersion: TERMS_VERSION, profileVersion: PROFILE_VERSION },
        },
        undefined,
        {
          taskId,
          requestId: opReqId,
          status: 'QUEUED',
          controlEpoch: 1,
          expiresAt: new Date(Date.now() + 600_000).toISOString(),
          replayed: false,
        },
      );
      tracker.taskIds.add(taskId);
      const taskJobIds = await tracker.trackJobForTarget(taskId);

      const initialOutboxes: Array<Record<string, unknown>> = [];
      const initialDispatcher = new BackgroundJobDispatcherService(scopeOutbox(tracker.jobIds), async (envelope) => {
        if ([...turnJobIds, ...taskJobIds].includes(envelope.data.jobId)) {
          initialOutboxes.push(envelope as unknown as Record<string, unknown>);
        }
      });
      await initialDispatcher.dispatchDue(new Date(), 100);
      expect(initialOutboxes).toHaveLength(2);

      // Worker 1 claims and starts execution, simulating crash BEFORE provider dispatch (`dispatchState = NOT_SENT`)
      const turnJob = (await prisma.aiAgentJobOutbox.findUniqueOrThrow({ where: { id: turnJobIds[0]! } })).job as AiBackgroundJob;
      const taskJob = (await prisma.aiAgentJobOutbox.findUniqueOrThrow({ where: { id: taskJobIds[0]! } })).job as AiBackgroundJob;
      const turnLease = await stack1.companion.claim(turn.turnId, turnJob);
      const taskLease = await stack1.tasks.claim(taskId, taskJob);
      expect(turnLease).not.toBeNull();
      expect(taskLease).not.toBeNull();
      await expect(stack1.companion.startBackgroundExecution(turnLease!, turnJob)).resolves.toMatchObject({ started: true });
      await expect(stack1.tasks.startBackgroundExecution(taskLease!, taskJob)).resolves.toMatchObject({ started: true });
      expect(stack1.getCounts()).toEqual({ companionProviderCalls: 0, operatorProviderCalls: 0 });

      const past = new Date(Date.now() - 60_000);
      await prisma.learningCompanionTurn.update({ where: { id: turn.turnId }, data: { leaseUntil: past } });
      await prisma.learningOperatorTask.update({ where: { id: taskId }, data: { leaseUntil: past } });

      // Stale recovery sweeps stale CLAIMED bindings into RETRY_WAIT without phantom provider calls
      const sweep = await stack2.recovery.sweepStaleBindings(new Date(Date.now() + 10_000), 100);
      expect(sweep.requeued).toBeGreaterThanOrEqual(2);

      const retryEnvelopes: Array<{ topic: string; envelope: Record<string, unknown> }> = [];
      const retryDispatcher = new BackgroundJobDispatcherService(scopeOutbox(tracker.jobIds), async (envelope) => {
        if ([...turnJobIds, ...taskJobIds].includes(envelope.data.jobId)) {
          retryEnvelopes.push({ topic: envelope.event_type, envelope: envelope as unknown as Record<string, unknown> });
        }
      });
      await retryDispatcher.dispatchDue(new Date(Date.now() + 60_000), 100);
      expect(retryEnvelopes).toHaveLength(2);
      expect(retryEnvelopes.every(e => e.topic === AI_BACKGROUND_TOPICS.retry)).toBe(true);

      const kafkaRetries = (await publishToRealKafka(retryEnvelopes)).sort((a, b) =>
        (a.encoded.includes('RUN_COMPANION') ? 0 : 1) - (b.encoded.includes('RUN_COMPANION') ? 0 : 1));
      for (const rec of kafkaRetries) {
        await expect(stack2.worker.handle(rec.encoded, { topic: rec.topic, partition: rec.partition, offset: rec.offset })).resolves.toBe('ACK');
      }

      expect(stack1.getCounts()).toEqual({ companionProviderCalls: 0, operatorProviderCalls: 0 });
      expect(stack2.getCounts()).toEqual({ companionProviderCalls: 1, operatorProviderCalls: 1 });
      expect((await prisma.learningCompanionTurn.findUniqueOrThrow({ where: { id: turn.turnId } })).status).toBe('COMPLETED');
      expect((await prisma.learningOperatorTask.findUniqueOrThrow({ where: { id: taskId } })).status).toBe('WAITING_INPUT');
      for (const jobId of [...turnJobIds, ...taskJobIds]) {
        expect((await prisma.aiAgentJobOutbox.findUniqueOrThrow({ where: { id: jobId } })).deliveryState).toBe('COMPLETE');
      }
    } finally {
      await tracker.cleanup();
    }
  }, 150_000);

  it('Bound job travels through Kafka with the standard dispatcher and preserves a foreign due row', async () => {
    const tracker = createFixtureTracker();
    const stack = buildStack();
    async function queuedTurn() {
      const actor: TaskActor = { userId: `delivery-bound-${randomUUID()}`, userRole: 'learner', traceId: randomUUID() };
      const conversation = await stack.companion.createConversation(actor, {
        requestId: randomUUID(), consent: { accepted: true, termsVersion: TERMS_VERSION, profileVersion: PROFILE_VERSION },
      });
      tracker.conversationIds.add(conversation.conversationId);
      const turn = await stack.companion.createTurn(actor, conversation.conversationId, {
        requestId: randomUUID(), expectedRevision: 1, text: 'What does SELECT do in SQL?',
      });
      tracker.turnIds.add(turn.turnId);
      const [id] = await tracker.trackJobForTarget(turn.turnId);
      return prisma.aiAgentJobOutbox.findUniqueOrThrow({ where: { id } });
    }
    const foreign = await queuedTurn();
    const bound = await queuedTurn();
    const dispatcher = new BackgroundJobDispatcherService(prisma);
    try {
      const job = aiBackgroundJobSchema.parse(bound.job);
      const foreignJob = aiBackgroundJobSchema.parse(foreign.job);
      const foreignTurn = await prisma.learningCompanionTurn.findUniqueOrThrow({ where: { id: foreignJob.targetId } });
      // The standard worker still applies queue ordering within its current profile.
      await prisma.learningCompanionConversation.update({ where: { id: foreignTurn.conversationId },
        data: { profileVersion: 'delivery-foreign-profile' } });
      await deliverBoundBackgroundJob(dispatcher, job, randomUUID(),
        async (_job, source) => { await stack.worker.handle(source.encoded, source); },
        AbortSignal.timeout(30_000));
      expect(await prisma.aiAgentJobOutbox.findUniqueOrThrow({ where: { id: bound.id } }))
        .toMatchObject({ deliveryState: 'COMPLETE', publishAttempts: 1, executionAttempts: 1 });
      expect(await prisma.aiAgentJobOutbox.findUniqueOrThrow({ where: { id: foreign.id } })).toEqual(foreign);
      expect(stack.getCounts()).toEqual({ companionProviderCalls: 1, operatorProviderCalls: 0 });
      await prisma.learningCompanionConversation.update({ where: { id: foreignTurn.conversationId },
        data: { profileVersion: PROFILE_VERSION } });
      const next = await queuedTurn();
      const nextJob = aiBackgroundJobSchema.parse(next.job);
      await expect(stack.companion.claim(nextJob.targetId, nextJob, true)).resolves.toMatchObject({ turnId: nextJob.targetId });
      expect(await prisma.aiAgentJobOutbox.findUniqueOrThrow({ where: { id: foreign.id } })).toEqual(foreign);
    } finally {
      await dispatcher.onModuleDestroy();
      await tracker.cleanup();
    }
  }, 70_000);

  it('D6: retains durable intent in RETRY_WAIT when Kafka publish fails, then completes after broker recovery', async () => {
    const tracker = createFixtureTracker();
    const compActorId = `delivery-d6-comp-${randomUUID()}`;
    const opActorId = `delivery-d6-op-${randomUUID()}`;
    testActors.push(compActorId, opActorId);
    const compActor: TaskActor = { userId: compActorId, userRole: 'learner', traceId: `trace-d6-comp-${randomUUID()}` };
    const opActor: TaskActor = { userId: opActorId, userRole: 'learner', traceId: `trace-d6-op-${randomUUID()}` };

    const stack = buildStack();

    try {
      const conv = await stack.companion.createConversation(compActor, {
        requestId: randomUUID(),
        consent: { termsVersion: TERMS_VERSION, profileVersion: PROFILE_VERSION, accepted: true },
      });
      tracker.conversationIds.add(conv.conversationId);
      const turn = await stack.companion.createTurn(compActor, conv.conversationId, {
        requestId: randomUUID(),
        expectedRevision: 1,
        text: 'SQL SELECT có vai trò gì?',
      });
      tracker.turnIds.add(turn.turnId);
      const turnJobIds = await tracker.trackJobForTarget(turn.turnId);

      const opReqId = randomUUID();
      const taskId = deriveAgentTaskId(opActorId, opReqId);
      await stack.tasks.start(
        opActor,
        {
          requestId: opReqId,
          kind: 'GOAL_TO_SKILLS',
          goal: 'Tôi muốn học SQL',
          consent: { accepted: true, termsVersion: TERMS_VERSION, profileVersion: PROFILE_VERSION },
        },
        undefined,
        {
          taskId,
          requestId: opReqId,
          status: 'QUEUED',
          controlEpoch: 1,
          expiresAt: new Date(Date.now() + 600_000).toISOString(),
          replayed: false,
        },
      );
      tracker.taskIds.add(taskId);
      const taskJobIds = await tracker.trackJobForTarget(taskId);

      // Broker / publisher fails before Kafka dispatch
      const failingDispatcher = new BackgroundJobDispatcherService(scopeOutbox(tracker.jobIds), async (envelope) => {
        if ([...turnJobIds, ...taskJobIds].includes(envelope.data.jobId)) {
          throw new Error('SIMULATED_BROKER_UNAVAILABLE');
        }
      });
      await failingDispatcher.dispatchDue(new Date(Date.now() + 10_000), 100);

      for (const jobId of [...turnJobIds, ...taskJobIds]) {
        const outbox = await prisma.aiAgentJobOutbox.findUniqueOrThrow({ where: { id: jobId } });
        expect(outbox.deliveryState).toBe('PENDING');
        expect(outbox.lastErrorCode).toBe('KAFKA_PUBLISH_FAILED');
        expect(outbox.publishAttempts).toBe(1);
        expect(outbox.executionAttempts).toBe(0);
      }
      expect((await prisma.learningCompanionTurn.findUniqueOrThrow({ where: { id: turn.turnId } })).status).toBe('QUEUED');
      expect((await prisma.learningOperatorTask.findUniqueOrThrow({ where: { id: taskId } })).status).toBe('QUEUED');

      // Broker restored: dispatch due retries to real Kafka and consume on worker
      const recoveredEnvelopes: Array<{ topic: string; envelope: Record<string, unknown> }> = [];
      const recoveredDispatcher = new BackgroundJobDispatcherService(scopeOutbox(tracker.jobIds), async (envelope) => {
        if ([...turnJobIds, ...taskJobIds].includes(envelope.data.jobId)) {
          recoveredEnvelopes.push({ topic: envelope.event_type, envelope: envelope as unknown as Record<string, unknown> });
        }
      });
      await recoveredDispatcher.dispatchDue(new Date(Date.now() + 60_000), 100);
      expect(recoveredEnvelopes).toHaveLength(2);

      const kafkaRecords = (await publishToRealKafka(recoveredEnvelopes)).sort((a, b) =>
        (a.encoded.includes('RUN_COMPANION') ? 0 : 1) - (b.encoded.includes('RUN_COMPANION') ? 0 : 1));
      for (const rec of kafkaRecords) {
        await expect(stack.worker.handle(rec.encoded, { topic: rec.topic, partition: rec.partition, offset: rec.offset })).resolves.toBe('ACK');
      }

      expect(stack.getCounts()).toEqual({ companionProviderCalls: 1, operatorProviderCalls: 1 });
      expect((await prisma.learningCompanionTurn.findUniqueOrThrow({ where: { id: turn.turnId } })).status).toBe('COMPLETED');
      expect((await prisma.learningOperatorTask.findUniqueOrThrow({ where: { id: taskId } })).status).toBe('WAITING_INPUT');
    } finally {
      await tracker.cleanup();
    }
  }, 90_000);
});
