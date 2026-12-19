import * as scheduling from '../../src/learning-research/research-scheduling.js';
import { ROADMAP_DATASET } from '../../../../data/canonical/dataset.js';
import { publicRoadmapDataset } from '../../../../packages/types/src/roadmap.js';
import { CoursePublicClient } from '../../src/integrations/course/course-public.client.js';
import { clearPublicRoadmapCatalogCache } from '../../src/learning-companion/course-roadmap.source.js';
import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { closeCache, initCache, getCacheClient } from '@lms/cache';
import { createProducer, type Producer } from '@lms/kafka-client';
import { serviceBodyHash } from '@lms/nestjs-common';
import { childTaskBindingV1Schema, aiBackgroundJobSchema, aiBackgroundJobV4Schema, parseAiBackgroundJobEnvelope, type ChildTaskBindingV1 } from '@lms/types';
import { resolveDevelopmentTarget, verifyDevelopmentTarget } from '../../../../scripts/lib/development-targets.mjs';
import { configureAiRuntimeEnvironment, loadLocalEnv } from '../../src/runtime-bootstrap.js';
import { PrismaService } from '../../src/infrastructure/prisma/prisma.service.js';
import { ChildTaskService } from '../../src/agent-core/child-task.service.js';
import { UnifiedRunLedger } from '../../src/agent-core/unified-run.js';
import { AI_BACKGROUND_TOPICS, enqueueBackgroundJobV4 } from '../../src/learning-operator/jobs/background-job-outbox.js';
import { RedisBackgroundWorkerPermitStore, policyPermitKeys } from '../../src/learning-operator/jobs/background-worker-permit.store.js';
import { analysisIntent, bindAnalysisResult } from '../../src/learning-research/knowledge-analyst.js';
import { buildAiProviderRouteSetConsent } from '../../src/agent-core/policies/canonical-routes.js';
import { Prisma } from '../../src/generated/prisma/index.js';
import { CompanionService } from '../../src/learning-companion/companion.service.js';
import { StudySessionService } from '../../src/learning-companion/study-session.service.js';
import { UnifiedCompanionService } from '../../src/learning-companion/unified-companion.service.js';

const routeSet = buildAiProviderRouteSetConsent(['PRIMARY', 'SECONDARY'].map((slot, index) => ({
  slot: slot as 'PRIMARY' | 'SECONDARY',
  processorId: index ? 'groq' : 'deepseek',
  model: index ? 'openai/gpt-oss-120b' : 'deepseek-v4.1-flash',
  profileVersion: `processing-v1.${(index ? 'b' : 'a').repeat(32)}`,
  termsVersion: `${slot.toLowerCase()}-terms-v1`,
  taskClasses: ['GROUNDED_CHAT', 'STUDY_TURN', 'KNOWLEDGE_SYNTHESIS'],
  dataClasses: ['GENERAL'],
}))) as ReturnType<typeof buildAiProviderRouteSetConsent>;

describe.skipIf(process.env.RUN_DATABASE_TESTS !== 'true')('Unified AI child lifecycle real Postgres + Redis + Kafka integration', () => {
  const createdConversationIds: string[] = [];
  const createdProviderRequestIds: string[] = [];
  const createdOutboxIds: string[] = [];
  const pendingCoachCases: Promise<void>[] = [];
  let prisma: PrismaService;
  let producer: Producer;
  let permits: RedisBackgroundWorkerPermitStore;
  let writerGeneration = 1;

  beforeAll(async () => {
    loadLocalEnv();
    configureAiRuntimeEnvironment();
    await verifyDevelopmentTarget(resolveDevelopmentTarget('ai', { env: { ...process.env, NODE_ENV: 'development' } }));
    prisma = new PrismaService();
    await prisma.$connect();
    const authority = await prisma.aiRuntimeAuthority.findUnique({ where: { id: 'ai' } });
    writerGeneration = authority?.generation ?? 1;
    if (process.env.CACHE_REDIS_URL) {
      await initCache(process.env.CACHE_REDIS_URL);
    }
    permits = new RedisBackgroundWorkerPermitStore();
    producer = await createProducer({ allowAutoTopicCreation: false });
  }, 30_000);

  afterAll(async () => {
    // Vitest timeouts do not cancel an async case; wait before deleting its fixture rows.
    await Promise.allSettled(pendingCoachCases);
    if (prisma) {
      if (createdConversationIds.length) {
        const turns = await prisma.learningCompanionTurn.findMany({
          where: { conversationId: { in: createdConversationIds } }, select: { id: true },
        });
        if (turns.length) {
          const outboxRows = await prisma.aiAgentJobOutbox.findMany({
            where: { dedupeKey: { in: turns.map(turn => `v2:RUN_COMPANION:${turn.id}:1`) } }, select: { id: true },
          });
          createdOutboxIds.push(...outboxRows.map(row => row.id));
        }
      }
      if (createdOutboxIds.length) {
        await prisma.aiAgentJobOutbox.deleteMany({ where: { id: { in: [...new Set(createdOutboxIds)] } } });
      }
      if (createdConversationIds.length) {
        await prisma.aiUnifiedArtifact.deleteMany({ where: { conversationId: { in: createdConversationIds } } });
        await prisma.aiChildTask.deleteMany({ where: { conversationId: { in: createdConversationIds } } });
        const runs = await prisma.aiUnifiedRun.findMany({ where: { conversationId: { in: createdConversationIds } }, select: { id: true } });
        const runIds = runs.map(r => r.id);
        if (runIds.length) {
          await prisma.aiRunStepReservation.deleteMany({ where: { runId: { in: runIds } } });
        }
        await prisma.aiStudySessionCommand.deleteMany({ where: { conversationId: { in: createdConversationIds } } });
        await prisma.aiUnifiedRun.deleteMany({ where: { conversationId: { in: createdConversationIds } } });
        await prisma.aiLearnerMemory.deleteMany({ where: { conversationId: { in: createdConversationIds } } });
        await prisma.aiStudySession.deleteMany({ where: { conversationId: { in: createdConversationIds } } });
        await prisma.learningCompanionTurn.deleteMany({ where: { conversationId: { in: createdConversationIds } } });
        await prisma.learningCompanionConversation.deleteMany({ where: { id: { in: createdConversationIds } } });
      }
      if (createdProviderRequestIds.length) {
        await prisma.aiProviderRequest.deleteMany({ where: { requestId: { in: createdProviderRequestIds } } });
      }
      await prisma.$disconnect();
    }
    await producer?.disconnect().catch(() => undefined);
    await closeCache().catch(() => undefined);
  }, 180_000);

  async function seedParentAndChild(opts: { delegateGoal?: string; ownerId?: string; childStatus?: 'QUEUED' | 'RUNNING' | 'CANCELLED'; expiredLease?: boolean; allocationStatus?: 'RESERVED' | 'SENT'; deliveryExpired?: boolean; deadlineMs?: number } = {}) {
    const ownerId = opts.ownerId ?? randomUUID();
    const conversationId = randomUUID();
    const turnId = randomUUID();
    const runId = randomUUID();
    const childId = randomUUID();
    const providerRequestId = randomUUID();
    const now = Date.now();
    const expiresAt = new Date(now + Math.max(10 * 60_000, (opts.deadlineMs ?? 120_000) + 60_000));
    const deadlineAt = new Date(now + (opts.deadlineMs ?? 120_000));
    const deliveryUntil = opts.deliveryExpired ? new Date(now - 5_000) : expiresAt;
    createdConversationIds.push(conversationId);
    createdProviderRequestIds.push(providerRequestId);

    const packet = {
      schemaVersion: 1 as const,
      packetId: randomUUID(),
      ownerId,
      conversationId,
      turnId,
      runId,
      purpose: 'MAIN' as const,
      goal: opts.delegateGoal ?? 'Compare SQL JOIN and PostgreSQL CTEs',
      goalHash: serviceBodyHash(opts.delegateGoal ?? 'Compare SQL JOIN and PostgreSQL CTEs'),
      constraints: [],
      selectedRefIds: [],
      candidateOrder: [],
      passages: [],
      ownerState: [],
      allowedCapabilities: ['ANSWER', 'KNOWLEDGE_ANALYST'] as const,
      omissions: [],
      policyVersion: 'unified-ai-v1',
      termsVersion: routeSet.approvedRoutes[0]!.termsVersion,
      profileVersion: routeSet.routeSetVersion,
      consentRevision: 1,
      createdAt: new Date(now).toISOString(),
      expiresAt: expiresAt.toISOString(),
    };
    const packetHash = serviceBodyHash(packet);
    const fullPacket = { ...packet, packetHash };

    await prisma.learningCompanionConversation.create({
      data: {
        id: conversationId,
        ownerId,
        requestId: randomUUID(),
        requestHash: randomUUID(),
        engineVersion: 'UNIFIED_V1',
        status: 'ACTIVE',
        revision: 2,
        nextSequence: 2,
        termsVersion: routeSet.approvedRoutes[0]!.termsVersion,
        profileVersion: routeSet.routeSetVersion,
        consentScope: 'CHAT_ONLY',
        payloadExpiresAt: expiresAt,
        metadataExpiresAt: expiresAt,
      },
    });
    await prisma.learningCompanionTurn.create({
      data: {
        id: turnId,
        conversationId,
        ownerId,
        requestId: randomUUID(),
        requestHash: randomUUID(),
        sequence: 1,
        conversationRevision: 2,
        backgroundRevision: 1,
        status: 'RUNNING',
        revision: 1,
        writerGeneration,
        input: { text: packet.goal },
        payloadExpiresAt: expiresAt,
        metadataExpiresAt: expiresAt,
      },
    });
    const parentRun = await prisma.aiUnifiedRun.create({
      data: {
        id: runId,
        ownerId,
        conversationId,
        turnId,
        requestId: randomUUID(),
        requestHash: randomUUID(),
        engineVersion: 'UNIFIED_V1',
        purpose: 'MAIN',
        phase: 'MAIN_INVOKE_V1',
        goalHash: packet.goalHash,
        contextHash: packetHash,
        contextPacket: fullPacket as unknown as Prisma.InputJsonValue,
        status: 'RUNNING',
        writerGeneration,
        profileVersion: routeSet.routeSetVersion,
        termsVersion: routeSet.approvedRoutes[0]!.termsVersion,
        policyVersion: 'unified-ai-v1',
        consentRevision: 1,
        reservedGenerates: opts.delegateGoal ? 0 : 1,
        usedGenerates: 0,
        deadlineAt,
        payloadExpiresAt: expiresAt,
        metadataExpiresAt: expiresAt,
      },
    });

    if (opts.delegateGoal) {
      const { service } = childServiceWithScriptedCpm();
      const delegate = () => service.delegate({ userId: ownerId, userRole: 'learner', traceId: randomUUID() },
        parentRun, { schemaVersion: 2, kind: 'DELEGATE', goal: packet.goal, childKind: 'KNOWLEDGE_ANALYST' }, fullPacket as never);
      const { taskId } = await delegate();
      const row = await prisma.aiAgentJobOutbox.findFirstOrThrow({ where: { dedupeKey: { startsWith: 'v4:RUN_CHILD:' + taskId + ':' } } });
      createdOutboxIds.push(row.id);
      expect((await delegate()).taskId).toBe(taskId);
      const child = await prisma.aiChildTask.findUniqueOrThrow({ where: { id: taskId }, include: { allocation: true } });
      await prisma.aiAgentJobOutbox.update({ where: { id: row.id }, data: { deliveryState: 'DELIVERED' } });
      return { ownerId, conversationId, runId, childId: taskId, providerRequestId: child.allocation.providerRequestId!,
        fullPacket, binding: childTaskBindingV1Schema.parse(child.binding), runJob: aiBackgroundJobV4Schema.parse(row.job) };
    }
    const intent = analysisIntent(parentRun, fullPacket as any, providerRequestId, routeSet);
    const allocation = await prisma.aiRunStepReservation.create({
      data: {
        id: randomUUID(),
        runId,
        logicalStepId: 'knowledge-analysis',
        requestHash: serviceBodyHash(intent),
        generateCount: 1,
        status: opts.allocationStatus ?? 'RESERVED',
        providerRequestId,
        providerAttemptId: opts.allocationStatus === 'SENT' ? randomUUID() : null,
        inputSnapshot: { messages: intent.messages } as unknown as Prisma.InputJsonValue,
      },
    });
    if (opts.allocationStatus === 'SENT') {
      await prisma.aiProviderRequest.create({
        data: {
          id: randomUUID(),
          callerService: 'ai-service',
          requestId: providerRequestId,
          capability: 'companion-text',
          provider: 'deepseek',
          status: 'SENT',
          purpose: 'unified-inference',
          inputHash: serviceBodyHash(intent),
          profileVersion: intent.consent.profileVersion,
          policyVersion: 'unified-ai-v1',
          deadlineAt,
        },
      });
    }

    const binding: ChildTaskBindingV1 = {
      schemaVersion: 1,
      taskId: childId,
      revision: 1,
      parentRunId: runId,
      conversationId,
      ownerId,
      kind: 'KNOWLEDGE_ANALYST',
      purpose: 'ANALYSIS',
      goalHash: packet.goalHash,
      inputHash: serviceBodyHash(intent.messages),
      contextHash: packetHash,
      parentEpoch: parentRun.workflowEpoch,
      workflowEpoch: 1,
      writerGeneration,
      sourceRefIds: [],
      profileVersion: routeSet.routeSetVersion,
      allocationId: allocation.id,
      deadlineAt: deadlineAt.toISOString(),
      expiresAt: expiresAt.toISOString(),
    };
    const child = await prisma.aiChildTask.create({
      data: {
        id: childId,
        parentRunId: runId,
        ownerId,
        conversationId,
        kind: 'KNOWLEDGE_ANALYST',
        purpose: 'ANALYSIS',
        revision: 1,
        parentEpoch: parentRun.workflowEpoch,
        workflowEpoch: 1,
        writerGeneration,
        goalHash: binding.goalHash,
        inputHash: binding.inputHash,
        contextHash: binding.contextHash,
        binding: binding as unknown as Prisma.InputJsonValue,
        allocationId: allocation.id,
        requestId: parentRun.requestId,
        requestHash: randomUUID(),
        profileVersion: routeSet.routeSetVersion,
        backgroundRevision: 1,
        status: opts.childStatus ?? 'QUEUED',
        leaseToken: opts.expiredLease ? 1 : 0,
        leaseUntil: opts.expiredLease ? new Date(now - 10_000) : null,
        deadlineAt,
        deliveryUntil,
        payloadExpiresAt: expiresAt,
        metadataExpiresAt: expiresAt,
      },
    });
    const enqueued = await prisma.$transaction(tx => enqueueBackgroundJobV4(tx, {
      kind: 'RUN_CHILD',
      targetId: child.id,
      targetRevision: child.backgroundRevision,
      writerGeneration,
      workflowEpoch: child.workflowEpoch,
      profileVersion: routeSet.routeSetVersion,
      expiresAt: deadlineAt.toISOString(),
      traceId: child.id,
    }));
    const outboxRow = await prisma.aiAgentJobOutbox.update({
      where: { id: enqueued.jobId },
      data: { deliveryState: 'DELIVERED' },
    });
    const runJob = aiBackgroundJobV4Schema.parse(outboxRow.job);
    createdOutboxIds.push(runJob.jobId);
    return { ownerId, conversationId, runId, childId, providerRequestId, fullPacket, binding, runJob };
  }

  it('persists a child with the full 600-second parent deadline and rejects a longer child lifetime', async () => {
    const fixture = await seedParentAndChild({ deadlineMs: 600_000 });
    const child = await prisma.aiChildTask.findUniqueOrThrow({ where: { id: fixture.childId } });
    const parent = await prisma.aiUnifiedRun.findUniqueOrThrow({ where: { id: fixture.runId } });
    expect(child.deadlineAt).toEqual(parent.deadlineAt);
    await expect(prisma.$executeRaw`UPDATE ai_child_tasks SET deadline_at = created_at + INTERVAL '600.001 seconds'
      WHERE id = ${fixture.childId}`).rejects.toMatchObject({ code: 'P2010', meta: { code: '23514' } });
  });

  function childServiceWithScriptedCpm(opts: {
    onSubmit?: () => Promise<unknown>;
    onLookup?: () => Promise<unknown>;
  } = {}) {
    const ledger = new UnifiedRunLedger(prisma);
    const runtime = {
      prisma,
      ledger,
      assertConversation: vi.fn(async () => ({})),
      assertPacketCurrent: vi.fn(async (_actor: unknown, pkt: unknown) => pkt),
      routeConsentFor: vi.fn(async () => routeSet),
      cpm: {
        submitUnifiedInference: vi.fn(opts.onSubmit ?? (async () => ({}))),
        getCapabilityRequest: vi.fn(opts.onLookup ?? (async () => ({ status: 'UNKNOWN' }))),
      },
    };
    return { service: new ChildTaskService(runtime as never), runtime };
  }

  function scriptedStudyServices(ownerId: string) {
    const termsVersion = 'unified-terms-v1';
    const cpm = {
      getUnifiedConsentProfile: vi.fn(async () => ({ profileVersion: routeSet.routeSetVersion, termsVersion, routeSet })),
      submitUnifiedInference: vi.fn(async (_caller: string, intent: {
        requestId: string;
        outputSchemaRef: string;
        messages: Array<{ content: string }>;
      }) => {
        if (intent.outputSchemaRef !== 'ai.study.batch.v1') {
          throw new Error(`Unexpected scripted Coach schema: ${intent.outputSchemaRef}`);
        }
        const input = JSON.parse(intent.messages[1]!.content) as {
          questionCount?: number;
          agenda?: Array<{ topic?: string; sourceRefIds?: string[] }>;
          goal?: string;
          sources?: unknown[];
        };
        const sourceRefIds = (input.sources ?? []).flatMap((source) => {
          if (!source || typeof source !== 'object' || Array.isArray(source)) return [];
          const refId = (source as Record<string, unknown>).refId;
          return typeof refId === 'string' ? [refId] : [];
        });
        const decision = {
          schemaVersion: 1,
          questions: Array.from({ length: input.questionCount ?? 0 }, (_, index) => {
            const focusConcept = input.agenda?.[index]?.topic ?? input.goal ?? 'Fixture topic';
            return {
              agendaIndex: index + 1, difficulty: 'BASIC', questionType: 'RECALL',
              sourceRefIds: input.agenda?.[index]?.sourceRefIds ?? [],
              prompt: `Scripted ${index + 1}: ${focusConcept}`,
              choices: ['A. Correct scripted choice', 'B. Distractor one', 'C. Distractor two', 'D. Distractor three'],
              correctIndex: 0,
              explanation: `Scripted explanation for ${focusConcept}.`,
              focusConcept: focusConcept.slice(0, 240),
            };
          }),
          sourceRefIds,
          limitations: sourceRefIds.length ? [] : ['Scripted general-knowledge fixture without catalog sources.'],
        };
        return { requestId: intent.requestId, status: 'SETTLED', result: { mode: 'JSON_INTENT', decision } };
      }),
    };
    const grounding = {
      retrieveCompanionKnowledgeWithDiagnostics: async (query: string) => ({
        bundle: { query, passages: [], relatedResources: [], retrievalReason: 'NO_MATCH' }, diagnostics: { omissions: [] },
      }),
      retrieveCompanionKnowledge: async (query: string) => ({ query, passages: [], relatedResources: [], retrievalReason: 'NO_MATCH' }),
    };
    const unified = new UnifiedCompanionService(prisma, cpm as never, grounding as never,
      { resolveCompanionContexts: async () => ({ contexts: [], rejected: [] }) } as never,
      { enabled: () => true, assertActive: async actor => { if (actor.userId !== ownerId) throw new Error('fixture actor mismatch'); } });
    const study = new StudySessionService(unified);
    const worker = new CompanionService(prisma, { enabled: true, mode: 'SCRIPTED', profileVersion: routeSet.routeSetVersion,
      termsVersion, maxSlots: 2, maxLiveJobs: 2, leaseMs: 60_000, turnTimeoutMs: 60_000 } as never,
    {} as never, {} as never, undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined,
    undefined, undefined, undefined, unified, study);
    return { unified, study, worker, cpm };
  }

  async function runAdmittedCoachTurn(
    worker: CompanionService,
    turnId: string,
  ) {
    const outbox = await prisma.aiAgentJobOutbox.findUniqueOrThrow({ where: { dedupeKey: `v2:RUN_COMPANION:${turnId}:1` } });
    createdOutboxIds.push(outbox.id);
    const job = aiBackgroundJobSchema.parse(outbox.job);
    const lease = await worker.claim(turnId, job, true);
    expect(lease).not.toBeNull();
    await worker.runClaimed(lease!, new AbortController().signal, new Date(Date.now() + 60_000));
  }

  it('expires run-owned payloads in Postgres while retaining reservation accounting', async () => {
    const ctx = await seedParentAndChild();
    const expiresAt = new Date(Date.now() - 1000);
    await prisma.learningCompanionConversation.update({ where: { id: ctx.conversationId },
      data: { payloadExpiresAt: expiresAt, workingState: { privateFact: 'fixture' } } });
    await prisma.aiStudySession.create({ data: {
      ownerId: ctx.ownerId, conversationId: ctx.conversationId, requestId: randomUUID(), requestHash: 'fixture',
      goalHash: 'fixture', sourcePacketHash: 'fixture', goal: 'private fixture', question: { text: 'fixture' },
      profileVersion: routeSet.routeSetVersion, termsVersion: 'fixture', policyVersion: 'unified-ai-v1', consentRevision: 1,
      payloadExpiresAt: expiresAt, metadataExpiresAt: new Date(Date.now() + 60_000),
    } });
    await prisma.aiUnifiedArtifact.create({ data: {
      ownerId: ctx.ownerId, conversationId: ctx.conversationId, parentRunId: ctx.runId, childTaskId: ctx.childId,
      kind: 'ANALYSIS', resultRevision: 1, resultHash: 'fixture', goalHash: 'fixture', contextHash: 'fixture',
      payload: { text: 'fixture' }, sourceRefs: [], payloadExpiresAt: expiresAt, metadataExpiresAt: new Date(Date.now() + 60_000),
    } });
    await prisma.aiChildTask.update({ where: { id: ctx.childId }, data: { result: { text: 'fixture' } } });
    const before = await prisma.aiRunStepReservation.findFirstOrThrow({ where: { runId: ctx.runId } });
    const service = new CompanionService(prisma, { enabled: true } as never, {} as never, {} as never, async () => {}, {} as never);
    await prisma.$transaction(async tx => {
      const conversation = await tx.learningCompanionConversation.findUniqueOrThrow({ where: { id: ctx.conversationId } });
      expect(await (service as any).expireConversation(tx, conversation, new Date(), writerGeneration)).toBe(true);
    }, { timeout: 15_000 });
    const conversation = await prisma.learningCompanionConversation.findUniqueOrThrow({ where: { id: ctx.conversationId } });
    expect(conversation).toMatchObject({ status: 'EXPIRED', workingState: null });
    expect(await prisma.aiUnifiedRun.findUniqueOrThrow({ where: { id: ctx.runId } })).toMatchObject({ contextPacket: null });
    const after = await prisma.aiRunStepReservation.findUniqueOrThrow({ where: { id: before.id } });
    expect(after).toMatchObject({ inputSnapshot: null, status: before.status, generateCount: before.generateCount,
      providerRequestId: before.providerRequestId });
    expect(await prisma.aiStudySession.findFirstOrThrow({ where: { conversationId: ctx.conversationId } }))
      .toMatchObject({ goal: null, question: null });
    expect(await prisma.aiChildTask.findUniqueOrThrow({ where: { id: ctx.childId } })).toMatchObject({ result: null });
    expect(await prisma.aiUnifiedArtifact.findFirstOrThrow({ where: { conversationId: ctx.conversationId } }))
      .toMatchObject({ payload: null, sourceRefs: null });
  });

  it('publishes real Kafka envelope, claims real Redis permit, handles duplicate RUN_CHILD delivery, and joins once with single debit', async () => {
    const ctx = await seedParentAndChild();
    const { service, runtime } = childServiceWithScriptedCpm({
      onSubmit: async () => ({
        requestId: ctx.providerRequestId,
        status: 'SETTLED',
        result: {
          mode: 'JSON_INTENT',
          decision: {
            schemaVersion: 1,
            title: 'SQL JOIN vs PostgreSQL CTEs',
            summary: 'Comparison summary',
            body: 'JOIN relates rows across tables; CTEs name subqueries.',
            sourceRefIds: [],
            limitations: [],
          },
        },
      }),
    });

    const envelope = parseAiBackgroundJobEnvelope(JSON.stringify({
      event_id: `${ctx.runJob.jobId}:1`,
      event_type: AI_BACKGROUND_TOPICS.jobs,
      schema_version: 1,
      timestamp: new Date().toISOString(),
      trace_id: ctx.childId,
      correlation_id: ctx.childId,
      data: ctx.runJob,
    }));
    await producer.send({
      topic: AI_BACKGROUND_TOPICS.jobs,
      acks: -1,
      messages: [{ key: ctx.childId, value: JSON.stringify(envelope) }],
    });

    await service.handle(ctx.runJob, permits);
    await service.handle(ctx.runJob, permits);
    expect(runtime.cpm.submitUnifiedInference).toHaveBeenCalledTimes(1);

    const completedChild = await prisma.aiChildTask.findUniqueOrThrow({ where: { id: ctx.childId } });
    expect(completedChild.status).toBe('COMPLETED');
    const settledRun = await prisma.aiUnifiedRun.findUniqueOrThrow({ where: { id: ctx.runId } });
    expect(settledRun.reservedGenerates).toBe(0);
    expect(settledRun.usedGenerates).toBe(1);

    const joinOutbox = await prisma.aiAgentJobOutbox.findUniqueOrThrow({
      where: { dedupeKey: `v4:JOIN_CHILD:${ctx.childId}:${completedChild.backgroundRevision}:${completedChild.workflowEpoch}` },
    });
    createdOutboxIds.push(joinOutbox.id);
    const joinJob = aiBackgroundJobV4Schema.parse(joinOutbox.job);
    await prisma.aiAgentJobOutbox.update({ where: { id: joinOutbox.id }, data: { deliveryState: 'DELIVERED' } });

    await service.handle(joinJob, permits);
    await service.handle(joinJob, permits);

    const artifacts = await prisma.aiUnifiedArtifact.findMany({ where: { childTaskId: ctx.childId } });
    expect(artifacts).toHaveLength(1);
    expect(artifacts[0]!.status).toBe('AVAILABLE');
  }, 30_000);

  it.runIf(process.env.RUN_LOCAL_PERMIT_TESTS === 'true')('runs five Analyst children for one actor while the sixth waits without submitting', async () => {
    expect(new URL(process.env.CACHE_REDIS_URL!).hostname).toBe('127.0.0.1');
    const ownerId = randomUUID();
    const cases = [];
    for (const subject of ['indexes', 'joins', 'transactions', 'views', 'triggers', 'constraints']) {
      cases.push(await seedParentAndChild({ ownerId, delegateGoal: 'Analyze SQL ' + subject }));
    }
    expect(new Set(cases.map(ctx => ctx.childId)).size).toBe(6);
    const policy = { ...scheduling.DEFAULT_CAPACITY_POLICY, researchSlots: 20, researchExecutionsPerActor: 5,
      maxOutstandingResearch: 100,
      revision: 100000 + Math.floor(Math.random() * 100000) };
    const loader = vi.spyOn(scheduling, 'loadAuthorityCapacityPolicy').mockReturnValue(policy);
    let release!: () => void;
    const gate = new Promise<void>(resolve => { release = resolve; });
    let active = 0;
    let submits = 0;
    const services = cases.map(ctx => childServiceWithScriptedCpm({
      onSubmit: async () => {
        submits++;
        active++;
        await gate;
        active--;
        return { requestId: ctx.providerRequestId, status: 'SETTLED', result: { mode: 'JSON_INTENT',
          decision: { schemaVersion: 3, title: 'Comparison', summary: 'SQL summary', body: 'SQL joins relate tables.',
            recommendation: { optionIds: [], summary: 'Practice SQL.', conditions: [], sourceRefIds: [] },
            sourceRefIds: [], limitations: [] } } };
      },
    }).service);
    const chat = { ownerId, writerGeneration, targetId: randomUUID(), conversationId: randomUUID(), leaseToken: 1 };
    const total = policyPermitKeys(chat, policy, 'INTERACTIVE')[0]!;
    const redis = getCacheClient()!;
    const running = cases.slice(0, 5).map((ctx, i) => services[i]!.handle(ctx.runJob, permits));
    try {
      await vi.waitFor(() => expect(active).toBe(5), { timeout: 10000 });
      expect(await prisma.aiChildTask.count({ where: { ownerId, status: 'RUNNING', leaseUntil: { gt: new Date() } } })).toBe(5);
      expect(await redis.zCard(total)).toBe(5);
      expect((await permits.reserveWithPolicy(chat, policy, 'INTERACTIVE')).acquired).toBe(true);
      try { expect(await redis.zCard(total)).toBe(6); }
      finally { await permits.releaseWithPolicy(chat, policy, 'INTERACTIVE'); }
      await services[5]!.handle(cases[5]!.runJob, permits);
      expect(submits).toBe(5);
      expect(await prisma.aiChildTask.count({ where: { ownerId, status: 'QUEUED' } })).toBe(1);
    } finally {
      release();
      loader.mockRestore();
      await Promise.all(running);
      const joins = await prisma.aiAgentJobOutbox.findMany({ where: { OR: cases.map(ctx => ({
        dedupeKey: { startsWith: 'v4:JOIN_CHILD:' + ctx.childId + ':' },
      })) }, select: { id: true } });
      createdOutboxIds.push(...joins.map(row => row.id));
    }
    expect(await prisma.aiChildTask.count({ where: { ownerId, status: 'COMPLETED' } })).toBe(5);
    expect(await prisma.aiUnifiedRun.count({ where: { ownerId, usedGenerates: 1 } })).toBe(5);
    expect(await redis.zCard(total)).toBe(0);
    // Simulate a stopped worker by letting its short, isolated lease expire.
    expect((await permits.reserveWithPolicy(chat, policy, 'INTERACTIVE', 100)).acquired).toBe(true);
    await new Promise(resolve => setTimeout(resolve, 160));
    const replacement = { ...chat, leaseToken: 2 };
    expect((await permits.reserveWithPolicy(replacement, policy, 'INTERACTIVE')).acquired).toBe(true);
    await permits.releaseWithPolicy(chat, policy, 'INTERACTIVE');
    expect(await redis.zCard(total)).toBe(1);
    await permits.releaseWithPolicy(replacement, policy, 'INTERACTIVE');
    expect(await redis.zCard(total)).toBe(0);
  }, 30000);

  it('recovers crashed SENT lease by lookup without duplicate submit and holds UNKNOWN without replay', async () => {
    const settledCrash = await seedParentAndChild({ childStatus: 'RUNNING', expiredLease: true, allocationStatus: 'SENT' });
    const recoveredSvc = childServiceWithScriptedCpm({
      onLookup: async () => ({
        requestId: settledCrash.providerRequestId,
        status: 'SETTLED',
        result: {
          schemaVersion: 1,
          title: 'Crash Recovered Analysis',
          summary: 'Recovered summary',
          body: 'Recovered body without re-submitting.',
          sourceRefIds: [],
          limitations: [],
        },
      }),
    });
    await recoveredSvc.service.handle(settledCrash.runJob, permits);
    expect(recoveredSvc.runtime.cpm.submitUnifiedInference).not.toHaveBeenCalled();
    expect(recoveredSvc.runtime.cpm.getCapabilityRequest).toHaveBeenCalledOnce();
    const afterRecovery = await prisma.aiChildTask.findUniqueOrThrow({ where: { id: settledCrash.childId } });
    expect(afterRecovery.status).toBe('COMPLETED');
    const joinOutbox = await prisma.aiAgentJobOutbox.findUnique({
      where: { dedupeKey: `v4:JOIN_CHILD:${settledCrash.childId}:${afterRecovery.backgroundRevision}:${afterRecovery.workflowEpoch}` },
    });
    if (joinOutbox) createdOutboxIds.push(joinOutbox.id);

    const unknownCase = await seedParentAndChild({ childStatus: 'RUNNING', expiredLease: true, allocationStatus: 'SENT' });
    const unknownSvc = childServiceWithScriptedCpm({
      onLookup: async () => ({ requestId: unknownCase.providerRequestId, status: 'UNKNOWN' }),
    });
    await unknownSvc.service.handle(unknownCase.runJob, permits);
    await unknownSvc.service.handle(unknownCase.runJob, permits);
    expect(unknownSvc.runtime.cpm.submitUnifiedInference).not.toHaveBeenCalled();
    const unknownChild = await prisma.aiChildTask.findUniqueOrThrow({ where: { id: unknownCase.childId } });
    expect(unknownChild.status).toBe('UNKNOWN');
    const unknownRun = await prisma.aiUnifiedRun.findUniqueOrThrow({ where: { id: unknownCase.runId } });
    expect(unknownRun.reservedGenerates).toBe(1);
    expect(unknownRun.usedGenerates).toBe(0);
  }, 30_000);

  it('withholds late JOIN_CHILD when child is cancelled or expired before join', async () => {
    const ctx = await seedParentAndChild({ childStatus: 'CANCELLED' });
    const { service } = childServiceWithScriptedCpm();
    const bound = bindAnalysisResult(ctx.binding, {
      schemaVersion: 1,
      title: 'Late result',
      summary: 'Should not join',
      body: 'Cancelled before join.',
      sourceRefIds: [],
      limitations: [],
    });
    await prisma.aiChildTask.update({
      where: { id: ctx.childId },
      data: { result: bound as unknown as Prisma.InputJsonValue, resultHash: serviceBodyHash(bound), resultRevision: 1 },
    });
    const enqueuedLate = await prisma.$transaction(tx => enqueueBackgroundJobV4(tx, {
      kind: 'JOIN_CHILD',
      targetId: ctx.childId,
      targetRevision: 1,
      workflowEpoch: 1,
      writerGeneration,
      profileVersion: routeSet.routeSetVersion,
      expiresAt: new Date(Date.now() + 60_000).toISOString(),
      traceId: ctx.childId,
    }));
    await prisma.aiAgentJobOutbox.update({
      where: { id: enqueuedLate.jobId },
      data: { deliveryState: 'DELIVERED' },
    });
    const lateJoinJob = aiBackgroundJobV4Schema.parse((await prisma.aiAgentJobOutbox.findUniqueOrThrow({ where: { id: enqueuedLate.jobId } })).job);
    createdOutboxIds.push(lateJoinJob.jobId);

    await service.handle(lateJoinJob, permits);
    const artifacts = await prisma.aiUnifiedArtifact.findMany({ where: { childTaskId: ctx.childId } });
    expect(artifacts).toHaveLength(0);
  }, 30_000);

  it('persists a topic card instead of accepting a quiz about the review instruction', async () => {
    const actor = { userId: randomUUID(), userRole: 'learner' as const, traceId: randomUUID() };
    const { unified, worker, cpm } = scriptedStudyServices(actor.userId);
    const delegate = vi.fn(async () => ({ text: 'Bắt đầu ôn tập' }));
    unified.attachDelegation({ delegate });
    const { conversationId, revision } = await unified.createConversation(actor, {
      requestId: randomUUID(), engineVersion: 'UNIFIED_V1',
      consent: { accepted: true, scope: 'CHAT_ONLY', profileVersion: routeSet.routeSetVersion, termsVersion: 'unified-terms-v1' },
    });
    createdConversationIds.push(conversationId);
    cpm.submitUnifiedInference.mockImplementationOnce(async (_, intent) => ({
      requestId: intent.requestId, status: 'SETTLED', result: { mode: 'JSON_INTENT', decision: {
        schemaVersion: 2, kind: 'DELEGATE', childKind: 'STUDY_COACH', goal: 'Mục đích của phiên ôn tập hiệu quả',
      } },
    } as never));
    const root = await unified.createTurn(actor, conversationId, {
      requestId: randomUUID(), expectedRevision: revision, text: 'Tạo cho tôi một phiên ôn tập.',
    });
    await runAdmittedCoachTurn(worker, root.turnId);
    expect(delegate).not.toHaveBeenCalled();
    const turn = await prisma.learningCompanionTurn.findUniqueOrThrow({ where: { id: root.turnId } });
    expect(turn.status).toBe('COMPLETED');
    expect(turn.result).toMatchObject({ clarification: {
      status: 'OPEN', rootTurnId: root.turnId, field: 'TOPIC', question: 'Bạn muốn ôn tập chủ đề nào?',
    } });
    expect(await prisma.aiStudySession.count({ where: { conversationId } })).toBe(0);
    expect(await prisma.aiChildTask.count({ where: { conversationId } })).toBe(0);
    expect(cpm.submitUnifiedInference.mock.calls.length).toBeLessThanOrEqual(1);
  }, 30_000);

  it.each(['OPTION', 'TEXT'] as const)('consumes one %s clarification after concurrent admission and lost ACK', async kind => {
    const ownerId = randomUUID();
    const actor = { userId: ownerId, userRole: 'learner' as const, traceId: randomUUID() };
    const { unified, worker, cpm } = scriptedStudyServices(ownerId);
    const { conversationId, revision } = await unified.createConversation(actor, {
      requestId: randomUUID(), engineVersion: 'UNIFIED_V1',
      consent: { accepted: true, scope: 'CHAT_ONLY', profileVersion: routeSet.routeSetVersion, termsVersion: 'unified-terms-v1' },
    });
    createdConversationIds.push(conversationId);
    const original = 'Giải thích giúp mình khái niệm đó bằng một ví dụ.';
    cpm.submitUnifiedInference.mockImplementationOnce(async (_, intent) => ({
      requestId: intent.requestId, status: 'SETTLED', result: { mode: 'JSON_INTENT', decision: {
        schemaVersion: 2, kind: 'CLARIFY', question: 'Bạn muốn tìm hiểu chủ đề nào?', field: 'TOPIC', suggestions: ['Redis'],
      } },
    } as never));
    const root = await unified.createTurn(actor, conversationId, { requestId: randomUUID(), expectedRevision: revision, text: original });
    await runAdmittedCoachTurn(worker, root.turnId);
    const question = await prisma.learningCompanionTurn.findUniqueOrThrow({ where: { id: root.turnId } });
    expect(question.status).toBe('COMPLETED');
    const card = (question.result as any).clarification;
    expect(card).toMatchObject({ status: 'OPEN', questionTurnId: root.turnId, rootTurnId: root.turnId });
    expect(card.options).toHaveLength(1);
    const current = await prisma.learningCompanionConversation.findUniqueOrThrow({ where: { id: conversationId } });
    expect(card.revision).toBe(current.revision);
    const answer = kind === 'TEXT' ? { kind, text: 'PostgreSQL' } : { kind, optionId: card.options[0].id };
    const command = { requestId: randomUUID(), expectedRevision: current.revision,
      clarificationReply: { rootTurnId: root.turnId, questionTurnId: root.turnId, revision: card.revision, answer } };
    await expect(unified.createTurn(actor, conversationId, { ...command, clarificationReply: {
      ...command.clarificationReply, answer: { kind: 'OPTION', optionId: randomUUID() },
    } })).rejects.toMatchObject({ code: 'INVALID_INPUT' });
    const attempts = [command, { ...command, requestId: randomUUID() }];
    const results = await Promise.allSettled(attempts.map(input => unified.createTurn(actor, conversationId, input)));
    expect(results.filter(item => item.status === 'fulfilled')).toHaveLength(1);
    const winner = results.findIndex(item => item.status === 'fulfilled');
    const accepted = await unified.createTurn(actor, conversationId, attempts[winner]!);
    expect(results[winner]).toMatchObject({ value: accepted });
    const resumed = scriptedStudyServices(ownerId);
    resumed.cpm.submitUnifiedInference.mockImplementationOnce(async (_, intent) => ({
      requestId: intent.requestId, status: 'SETTLED', result: { mode: 'JSON_INTENT', decision: {
        schemaVersion: 2, kind: 'ANSWER', text: 'Ví dụ về bộ nhớ đệm.', sourceRefIds: [],
      } },
    } as never));
    await runAdmittedCoachTurn(resumed.worker, accepted.turnId);
    const messages = resumed.cpm.submitUnifiedInference.mock.calls[0]?.[1].messages;
    expect(JSON.stringify(messages)).toContain(original);
    expect(JSON.stringify(messages)).toContain(kind === 'TEXT' ? 'PostgreSQL' : 'Redis');
    expect(await prisma.learningCompanionTurn.count({ where: { conversationId, status: 'COMPLETED' } })).toBe(2);
  }, 60_000);

  it.each([
    ['SIMPLE', 5, undefined, 8],
    ['STANDARD', 10, undefined, 12],
    ['DETAILED', 15, undefined, 16],
    ['DETAILED', 3, 3, 16],
    ['STANDARD', 8, 8, 12],
    ['SIMPLE', 20, 20, 8],
  ] as const)('persists scripted Coach V2 %s %i progression, summary, and exact counters through real admission and lease', (depth, target, questionCount, maxGenerates) => {
    clearPublicRoadmapCatalogCache();
    const snapshot = vi.spyOn(CoursePublicClient.prototype, 'getAgentSnapshot').mockResolvedValue({
      dataset: publicRoadmapDataset(ROADMAP_DATASET), fingerprint: 'a'.repeat(64),
    });
    const execution = (async () => {
      const ownerId = randomUUID();
      const actor = { userId: ownerId, userRole: 'learner' as const, traceId: randomUUID() };
      const { unified, study, worker, cpm } = scriptedStudyServices(ownerId);
      const conversation = await unified.createConversation(actor, {
        requestId: randomUUID(), engineVersion: 'UNIFIED_V1',
        consent: { accepted: true, scope: 'CHAT_ONLY', profileVersion: routeSet.routeSetVersion, termsVersion: 'unified-terms-v1' },
      });
      createdConversationIds.push(conversation.conversationId);
      const startRequest = {
        schemaVersion: 2 as const, requestId: randomUUID(), expectedRevision: conversation.revision,
        goal: `Fixture-only SQL topic ${depth}`, depth, questionCount,
      };
      const started = await study.start(actor, conversation.conversationId, startRequest);
      expect((await study.start(actor, conversation.conversationId, startRequest)).id).toBe(started.id);
      const questionIds: string[] = [];
      const prompts: string[] = [];
      let current = started;
      await runAdmittedCoachTurn(worker, current.pendingTurnId!);
      current = await study.get(actor, conversation.conversationId, started.id);
      for (let index = 1; index <= target; index++) {
        expect(current).toMatchObject({ status: 'ACTIVE', depth, questionTarget: target, currentQuestionIndex: index });
        questionIds.push(current.question!.id);
        prompts.push(current.question!.prompt);

        const answer = {
          schemaVersion: 1 as const, requestId: randomUUID(), expectedRevision: current.revision, response: 'A',
        };
        const feedback = await study.respond(actor, conversation.conversationId, started.id, answer);
        if (index === 13 && target === 20) {
          const resumed = new StudySessionService(unified);
          expect(await resumed.get(actor, conversation.conversationId, started.id)).toMatchObject({
            currentQuestionIndex: 13, revision: feedback.revision, stage: 'REVEALED',
          });
          expect((await resumed.respond(actor, conversation.conversationId, started.id, answer)).revision).toBe(feedback.revision);
          await expect(resumed.respond(actor, conversation.conversationId, started.id, {
            ...answer, requestId: randomUUID(), response: 'B',
          })).rejects.toMatchObject({ code: 'STALE_TASK' });
        }
        expect(feedback).toMatchObject({ status: 'ACTIVE', stage: 'REVEALED', currentQuestionIndex: index });

        const next = await study.next(actor, conversation.conversationId, started.id, {
          schemaVersion: 2, requestId: randomUUID(), expectedRevision: feedback.revision,
          questionId: questionIds[index - 1]!, selfExplanation: `Self explanation ${index}`,
        });
        current = next;
        if (index < target) {
          expect(current).toMatchObject({ status: 'ACTIVE', stage: 'QUESTION', currentQuestionIndex: index + 1 });
        }
      }

      expect(new Set(questionIds).size).toBe(target);
      expect(new Set(prompts).size).toBe(target);
      expect(current).toMatchObject({ status: 'COMPLETED', stage: 'SUMMARY', depth, questionTarget: target,
        currentQuestionIndex: target });
      expect(current.summary).toContain(`${target}/${target}`);
      expect(current.quizSummary).toMatchObject({ answeredCount: target, correctCount: target, unansweredCount: 0 });
      expect(current.completedQuestionIds).toHaveLength(target);
      const persisted = await prisma.aiStudySession.findUniqueOrThrow({ where: { id: started.id } });
      expect((persisted.studyState as { selfExplanations: unknown[] }).selfExplanations).toHaveLength(target);
      expect(persisted).toMatchObject({ sessionVersion: 2, responseCount: target, usedGenerates: 1,
        reservedGenerates: 0, maxResponses: target, maxGenerates, status: 'COMPLETED', stage: 'SUMMARY' });
      expect(cpm.submitUnifiedInference).toHaveBeenCalledTimes(1);
      if (target === 20) {
        for (const limit of [12, 13, 20]) {
          await prisma.$executeRaw`UPDATE ai_study_sessions SET max_responses=${limit}, response_count=${limit} WHERE id=${started.id}`;
        }
        for (const invalid of [{ maxResponses: 21 }, { responseCount: 21 }, { reservedGenerates: maxGenerates }]) {
          await expect(prisma.aiStudySession.update({ where: { id: started.id }, data: invalid })).rejects.toThrow(/ai_study_sessions_bounds_check/);
        }
      }
    })().finally(() => {
      snapshot.mockRestore();
      clearPublicRoadmapCatalogCache();
    });
    pendingCoachCases.push(execution);
    return execution;
  }, 180_000);
});
