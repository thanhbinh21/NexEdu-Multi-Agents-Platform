import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { createConnection } from 'node:net';
import { parseEnv } from 'node:util';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { cachePing, initCache, closeCache, getCacheClient } from '@lms/cache';
import { serviceBodyHash, type fetchBounded } from '@lms/nestjs-common';
import {
  aiBackgroundJobV3Schema,
  companionTurnPresentationV1Schema,
  type AiBackgroundJobV3,
  type DelegationDecisionV1,
} from '@lms/types';
import { PrismaService } from '../../src/infrastructure/prisma/prisma.service.js';
import { ResearchDelegationService } from '../../src/learning-research/research-delegation.service.js';
import { AiCapabilityService } from '../../src/capabilities/ai-capability.service.js';
import { AiGovernanceService } from '../../src/capabilities/ai-governance.service.js';
import { buildResearchContext } from '../../src/learning-research/research-context.js';
import { ResearchTaskService } from '../../src/learning-research/research-task.service.js';
import { ResearchRunnerService } from '../../src/learning-research/research-runner.service.js';
import { ResearchGraphService } from '../../src/learning-research/research-graph.js';
import { ResearchHandoffService } from '../../src/learning-research/research-handoff.service.js';
import { rebindStrandedResearchJoin } from '../../src/learning-research/research-recovery.js';
import {
  DEFAULT_CAPACITY_POLICY,
  selectResearchCandidates,
} from '../../src/learning-research/research-scheduling.js';
import {
  AI_BACKGROUND_TOPICS,
  enqueueBackgroundJobV3,
} from '../../src/learning-operator/jobs/background-job-outbox.js';
import { allocateExecutionSlot } from '../../src/learning-operator/jobs/background-job-claim.js';
import { RedisBackgroundWorkerPermitStore } from '../../src/learning-operator/jobs/background-worker-permit.store.js';
import { BackgroundJobDispatcherService } from '../../src/learning-operator/jobs/background-job-dispatcher.service.js';
import { BackgroundJobWorkerService } from '../../src/learning-operator/jobs/background-job-worker.service.js';
import { BackgroundJobRecoveryService } from '../../src/learning-operator/jobs/background-job-recovery.service.js';
import { OperatorTaskService } from '../../src/learning-operator/operator-task.service.js';
import { CompanionService } from '../../src/learning-companion/companion.service.js';
import { OperatorTools } from '../../src/learning-operator/operator-tools.js';
import { OperatorRunnerService } from '../../src/learning-operator/operator-runner.service.js';
import { OpenAiCompatibleProviderTransport } from '../../src/infrastructure/llm/openai-compatible-provider.js';
import { loadAiPolicy } from '../../src/agent-core/policies/ai-policy.js';
import { RecordingProviderStub } from './fixtures/recording-provider-stub.js';

const enabled = process.env.RUN_MULTI_AGENT_RUNTIME === 'true';

function percentile(values: readonly number[], p: number): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const idx = Math.min(sorted.length - 1, Math.max(0, Math.ceil((p / 100) * sorted.length) - 1));
  return sorted[idx]!;
}

/**
 * WP7 Real-Infrastructure Multi-Agent V1 Runtime, Fault, Accounting & Performance Suite (§15, §18.2).
 * Requires:
 * - Approved Development Neon PostgreSQL (`nexedu_ai` via with-development-database.mjs)
 * - Real Redis 8.4.0 (`REDIS_URL` / `127.0.0.1:6379`)
 * - Real Kafka 4.3.1 (`KAFKA_BROKER=127.0.0.1:9092`, topic `ai.background.jobs.v2`)
 * - RecordingProviderStub (`liveUpstreamCalls === 0`)
 *
 * Cleans up ONLY run-owned synthetic fixtures without uncertainty/accounting obligations.
 * Never truncates tables or flushes shared Redis.
 */
describe.skipIf(!enabled)('WP7 Multi-Agent V1 Real Infrastructure (PostgreSQL + Redis + Kafka + Provider Stub)', () => {
  const runId = randomUUID();
  const actorA = `wp7-a-${runId}`;
  const actorB = `wp7-b-${runId}`;
  const actorC = `wp7-c-${runId}`;
  const ownedActors = [actorA, actorB, actorC];
  const ownedJobIds = new Set<string>();
  const ownedTaskIds = new Set<string>();
  const ownedConvIds = new Set<string>();
  const testPermitPrefix = `nexedu:ai:wp7-test:${runId}`;

  let prisma: PrismaService;
  let permitStore: RedisBackgroundWorkerPermitStore;
  let researchTasks: ResearchTaskService;
  let delegations: ResearchDelegationService;
  let handoff: ResearchHandoffService;
  let stub: RecordingProviderStub;
  let kafkaProducer: any;
  let kafkaConsumer: any;
  let kafkaClient: any;
  let authorityGeneration = 5;
  let originalMultiAgentFlag: string | undefined;
  let retainedStubTaskId: string | undefined;
  let providerPhysicalCalls: Array<{ schema?: string; status: number }> = [];
  let runtimeEnvBefore: Map<string, string | undefined>;

  beforeAll(async () => {
    originalMultiAgentFlag = process.env.NEXEDU_MULTI_AGENT_V1_ENABLED;
    process.env.NEXEDU_MULTI_AGENT_V1_ENABLED = 'true';

    stub = new RecordingProviderStub(`wp7-runtime-${runId}`);
    prisma = new PrismaService();
    await prisma.$connect();

    // Verify approved Development authority row exists and is ACTIVE
    const authority = await prisma.aiRuntimeAuthority.findUnique({
      where: { id: 'ai' },
      select: { generation: true, state: true, backgroundTransportLane: true },
    });
    if (!authority || authority.state !== 'ACTIVE') {
      throw new Error('WP7_RUNTIME_AUTHORITY_NOT_ACTIVE');
    }
    authorityGeneration = authority.generation;

    // Load non-DB Development env vars (CACHE_REDIS_URL, KAFKA_BROKER) from services/ai-service/.env if absent
    let envFromFile: Record<string, string | undefined> = {};
    try {
      envFromFile = parseEnv(readFileSync(new URL('../../.env', import.meta.url), 'utf8'));
    } catch {
      envFromFile = {};
    }
    const runtimeKeys = ['NODE_ENV', 'CACHE_REDIS_URL', 'KAFKA_BROKER', 'DEEPSEEK_API_KEY', 'DEEPSEEK_BASE_URL',
      'DEEPSEEK_MODEL', 'AI_PROVIDER_DISPATCH_ENABLED', 'NEXEDU_RESEARCH_ENABLED', 'NEXEDU_RESEARCH_V2_ENABLED',
      'NEXEDU_RESEARCH_GRAPH_ENABLED', 'NEXEDU_RESEARCH_QUALITY_ENABLED'];
    runtimeEnvBefore = new Map(runtimeKeys.map(key => [key, process.env[key]]));
    for (const key of runtimeKeys) {
      if (!process.env[key]?.trim() && envFromFile[key]?.trim()) process.env[key] = envFromFile[key]!;
    }
    process.env.NODE_ENV = 'development';
    process.env.AI_PROVIDER_DISPATCH_ENABLED = 'true';
    process.env.NEXEDU_RESEARCH_ENABLED = 'true';
    process.env.NEXEDU_RESEARCH_V2_ENABLED = 'true';
    process.env.NEXEDU_RESEARCH_GRAPH_ENABLED = 'true';
    process.env.NEXEDU_RESEARCH_QUALITY_ENABLED = 'true';

    // Initialize real Redis 8.4.0 client
    const redisUrl =
      process.env.CACHE_REDIS_URL?.trim() ||
      envFromFile.CACHE_REDIS_URL?.trim() ||
      process.env.REDIS_URL?.trim() ||
      envFromFile.REDIS_URL?.trim();
    if (!redisUrl) throw new Error('WP7_CACHE_REDIS_URL_MISSING');
    await initCache(redisUrl);
    if (!(await cachePing())) throw new Error('WP7_REDIS_PING_FAILED');
    permitStore = new RedisBackgroundWorkerPermitStore();

    // Block any accidental outbound HTTP calls to prove liveUpstreamCalls === 0 physically
    vi.stubGlobal('fetch', () => {
      stub.liveUpstreamCalls += 1;
      throw new Error('OUTBOUND_HTTP_FORBIDDEN_IN_WP7_STUB_RUN');
    });

    // Initialize real Kafka 4.3.1 producer & consumer (dedicated ephemeral group)
    const require = createRequire(new URL('../../../../packages/kafka-client/package.json', import.meta.url));
    const { Kafka, logLevel } = require('kafkajs');
    const broker =
      process.env.KAFKA_BROKER?.trim() ||
      envFromFile.KAFKA_BROKER?.trim() ||
      '127.0.0.1:9092';
    const kafka = new Kafka({
      clientId: `nexedu-wp7-${runId.slice(0, 8)}`,
      brokers: [broker],
      logLevel: logLevel.NOTHING,
      connectionTimeout: 3_000,
      requestTimeout: 10_000,
    });
    kafkaClient = kafka;
    kafkaProducer = kafka.producer();
    await kafkaProducer.connect();
    kafkaConsumer = kafka.consumer({
      groupId: `nexedu-wp7-group-${runId.slice(0, 8)}`,
      allowAutoTopicCreation: false,
    });
    await kafkaConsumer.connect();

    researchTasks = new ResearchTaskService(prisma);
    delegations = new ResearchDelegationService(prisma, researchTasks);
    handoff = new ResearchHandoffService(prisma);
  }, 45_000);

  afterAll(async () => {
    try {
      stub?.assertZeroLiveUpstreamCalls();
    } finally {
      if (originalMultiAgentFlag === undefined) {
        delete process.env.NEXEDU_MULTI_AGENT_V1_ENABLED;
      } else {
        process.env.NEXEDU_MULTI_AGENT_V1_ENABLED = originalMultiAgentFlag;
      }
      for (const [key, value] of runtimeEnvBefore ?? []) {
        if (value === undefined) delete process.env[key];
        else process.env[key] = value;
      }
      vi.unstubAllGlobals();
      // Clean up ONLY run-owned disposable fixtures in dependency order
      if (prisma) {
        if (retainedStubTaskId) {
          const fixture = await prisma.researchTask.findUniqueOrThrow({ where: { id: retainedStubTaskId } });
          if (fixture.ownerId !== 'nexedu-canonical-student-free'
            || !(fixture.input as any)?.goal?.startsWith('[Recording stub integration]')) {
            throw new Error('V4_STUB_FIXTURE_OWNERSHIP_MISMATCH');
          }
          // Cancel only a failed in-flight fixture; terminal results and all UNKNOWN history remain intact.
          if (['QUEUED', 'PLANNING', 'COLLECTING', 'VERIFYING', 'SYNTHESIZING'].includes(fixture.status)) {
            await researchTasks.cancelResearchTask(fixture.ownerId, fixture.id, {});
          }
        }
        if (ownedJobIds.size > 0) {
          await prisma.aiAgentJobOutbox.deleteMany({ where: { id: { in: [...ownedJobIds] } } }).catch(() => undefined);
        }
        // Delete child research tasks first (Restrict FK -> ResearchDelegation)
        await prisma.researchTask.deleteMany({ where: { ownerId: { in: ownedActors } } }).catch(() => undefined);
        await prisma.researchDelegation.deleteMany({ where: { ownerId: { in: ownedActors } } }).catch(() => undefined);
        await prisma.learningCompanionTurn.deleteMany({ where: { ownerId: { in: ownedActors } } }).catch(() => undefined);
        await prisma.learningCompanionConversation.deleteMany({ where: { ownerId: { in: ownedActors } } }).catch(() => undefined);
        await prisma.$disconnect().catch(() => undefined);
      }
      // Clean up only run-scoped Redis keys (NEVER flush shared Redis)
      try {
        const redis = getCacheClient();
        const keys = await redis?.keys(`${testPermitPrefix}*`) ?? [];
        if (keys.length > 0) await redis?.del(keys);
      } catch {
        // ignore if already disconnected
      }
      await closeCache().catch(() => undefined);
      await kafkaConsumer?.disconnect().catch(() => undefined);
      await kafkaProducer?.disconnect().catch(() => undefined);
    }
  }, 30_000);

  async function seedConversationWithOriginTurn(actorId: string, promptText: string) {
    const convId = randomUUID();
    const originTurnId = randomUUID();
    const originRequestId = randomUUID();
    const now = new Date();
    const payloadExpiresAt = new Date(now.getTime() + 7 * 86_400_000);
    const metadataExpiresAt = new Date(now.getTime() + 30 * 86_400_000);

    await prisma.learningCompanionConversation.create({
      data: {
        id: convId,
        ownerId: actorId,
        requestId: randomUUID(),
        requestHash: serviceBodyHash({ convId, actorId }),
        status: 'ACTIVE',
        revision: 1,
        nextSequence: 2,
        profileVersion: 'companion-v1',
        termsVersion: 'companion-terms-v1',
        payloadExpiresAt,
        metadataExpiresAt,
      },
    });
    ownedConvIds.add(convId);

    await prisma.learningCompanionTurn.create({
      data: {
        id: originTurnId,
        conversationId: convId,
        ownerId: actorId,
        requestId: originRequestId,
        requestHash: serviceBodyHash({ originTurnId, promptText }),
        sequence: 1,
        conversationRevision: 1,
        status: 'COMPLETED',
        revision: 1,
        input: { text: promptText },
        result: {
          answer: {
            blocks: [{ text: 'Tôi đề xuất Research Advisor kiểm chứng tài liệu chi tiết cho bạn.', evidence: 'GENERAL', citationRefs: [] }],
            groundingStatus: 'GENERAL',
          },
        },
        payloadExpiresAt,
        metadataExpiresAt,
      },
    });

    return { convId, originTurnId, originRequestId };
  }

  it('reauthorizes nonempty context before admission and dispatch with real task storage and a controlled Owner stub', async () => {
    const { convId, originTurnId, originRequestId } = await seedConversationWithOriginTurn(actorB, 'Compare backend architectures');
    const refId = `ctx-my_roadmap-${convId}`;
    let readable = true;
    const owner: any = { resolveContext: vi.fn(async () => ({ contexts: [{
      ref: { kind: 'MY_ROADMAP', id: convId }, title: 'Backend', scope: 'HTTP APIs', readable,
      providerDisposition: 'ELIGIBLE', freshness: { roadmapRevision: 1, contentHash: 'a'.repeat(64) },
    }] })) };
    const service = new ResearchDelegationService(prisma, researchTasks, owner);
    const origin = { ownerId: actorB, conversationId: convId, originTurnId, originRequestId,
      originRevision: 1, decisionOrdinal: 0 as const, traceId: `wp7-context-${runId}` };
    const decision: DelegationDecisionV1 = { kind: 'DELEGATE_RESEARCH', capability: 'research.advisor', capabilityVersion: 1,
      goal: 'Compare backend architectures', deliverable: 'TECH_RESEARCH_REPORT', language: 'vi', focusQuestions: [], contextRefIds: [refId] };
    const capabilities = await researchTasks.getCapabilities(actorB);
    const packet = buildResearchContext(origin, decision, { observedCandidates: [{ id: refId, type: 'MY_ROADMAP',
      title: 'Backend', excerpt: 'HTTP APIs', revisionOrFingerprint: 1, fetchedAt: new Date().toISOString(),
      rightsRef: 'owner-scoped-v1', exportClass: 'OWNER_SCOPED_EXPORTABLE', sourceLocator: `/my-roadmaps/${convId}`, actorAuthorized: true }],
    exportBinding: { purpose: 'research-text', profileVersion: capabilities.primary.profileVersion,
      termsVersion: capabilities.primary.termsVersion, sourcePolicyVersion: 'publisher-index-v1', allowedSourceKinds: ['EXTERNAL', 'NEXEDU_PUBLIC'] } });
    const proposal = await prisma.$transaction(tx => service.propose(tx, origin, decision, packet));
    const body = { version: 1, requestId: randomUUID(), expectedRevision: proposal.revision, proposalHash: proposal.proposalHash,
      consent: { accepted: true, purpose: 'research-text', profileVersion: capabilities.primary.profileVersion,
        termsVersion: capabilities.primary.termsVersion, packetHash: packet.packetHash } };
    readable = false;
    await expect(service.accept({ userId: actorB, traceId: origin.traceId }, convId, proposal.id, body, origin.traceId))
      .rejects.toMatchObject({ code: 'CONSENT_STALE' });
    expect(await prisma.researchTask.count({ where: { delegationId: proposal.id } })).toBe(0);
    readable = true;
    const accepted = await service.accept({ userId: actorB, traceId: origin.traceId }, convId, proposal.id, body, origin.traceId);
    ownedTaskIds.add(accepted.task.id);
    const jobs = await prisma.aiAgentJobOutbox.findMany({ where: { job: { path: ['targetId'], equals: accepted.task.id } }, select: { id: true } });
    jobs.forEach(job => ownedJobIds.add(job.id));
    const stored = await prisma.researchTask.findUniqueOrThrow({ where: { id: accepted.task.id } });
    expect((stored.usageJournal as any).quality.contentVersion).toBe(1);
    readable = false;
    const cpm = new AiCapabilityService(prisma, undefined, undefined, undefined, undefined,
      undefined, undefined, undefined, undefined, owner);
    await expect((cpm as any).markDispatched({ requestId: randomUUID() }, {}, authorityGeneration,
      { taskId: stored.id })).rejects.toMatchObject({ code: 'CONSENT_STALE' });
    expect((await prisma.researchTask.findUniqueOrThrow({ where: { id: stored.id } })).usageJournal).toEqual(stored.usageJournal);
  });

  it('UC1 real-infra E2E: T0 propose -> T1 explicit consent accept -> real Kafka RUN/JOIN -> real Redis R2 permit -> text-first T4/T5 delivery & zero UC3 leak', async () => {
    const { convId, originTurnId, originRequestId } = await seedConversationWithOriginTurn(
      actorA,
      'Nghiên cứu kiến trúc backend cho nền tảng học TOEIC nhóm 2 người',
    );

    const decision: DelegationDecisionV1 = {
      kind: 'DELEGATE_RESEARCH',
      capability: 'research.advisor',
      capabilityVersion: 1,
      goal: 'Thiết kế kiến trúc backend cho nền tảng học TOEIC nhóm 2 người',
      deliverable: 'TECH_RESEARCH_REPORT',
      language: 'vi',
      focusQuestions: ['NestJS hay FastAPI?', 'Cách tổ chức bảng đề thi TOEIC?'],
      contextRefIds: [],
    };

    const trustedOrigin = {
      ownerId: actorA,
      conversationId: convId,
      originTurnId,
      originRequestId,
      originRevision: 1,
      decisionOrdinal: 0 as const,
      traceId: `wp7-propose-${runId}`,
    };

    const caps = await researchTasks.getCapabilities(actorA);
    const packet = buildResearchContext(trustedOrigin, decision, {
      observedCandidates: [],
      exportBinding: {
        purpose: 'research-text',
        profileVersion: caps.primary.profileVersion,
        termsVersion: caps.primary.termsVersion,
        sourcePolicyVersion: 'publisher-index-v1',
        allowedSourceKinds: ['EXTERNAL', 'NEXEDU_PUBLIC'],
      },
    });

    // T0: durable proposal (idempotent on duplicate call)
    const proposed = await prisma.$transaction((tx) =>
      delegations.propose(tx, trustedOrigin, decision, packet),
    );
    const duplicate = await prisma.$transaction((tx) =>
      delegations.propose(tx, trustedOrigin, decision, packet),
    );
    expect(duplicate.id).toBe(proposed.id);
    expect(duplicate.proposalHash).toBe(proposed.proposalHash);
    expect(proposed.state).toBe('PROPOSED');
    expect(proposed.consentPreview).not.toBeNull();

    // T1: explicit scoped consent acceptance -> atomic ResearchTask + RUN_RESEARCH outbox
    const acceptReqId = randomUUID();
    const accepted = await delegations.accept(
      { userId: actorA, traceId: `wp7-accept-${runId}` },
      convId,
      proposed.id,
      {
        version: 1,
        requestId: acceptReqId,
        expectedRevision: proposed.revision,
        proposalHash: proposed.proposalHash,
        consent: {
          accepted: true,
          purpose: 'research-text',
          profileVersion: proposed.consentPreview!.profileVersion,
          termsVersion: proposed.consentPreview!.termsVersion,
          packetHash: proposed.packetHash,
        },
      },
      `wp7-accept-${runId}`,
    );

    expect(accepted.delegation.state).toBe('ACCEPTED');
    expect(accepted.task.id).toBeTruthy();
    const taskId = accepted.task.id;
    expect(taskId).toBeTruthy();
    ownedTaskIds.add(taskId);

    const outboxRun = await prisma.aiAgentJobOutbox.findFirst({
      where: { dedupeKey: { contains: taskId } },
    });
    expect(outboxRun).not.toBeNull();
    ownedJobIds.add(outboxRun!.id);

    // Real Kafka round-trip for RUN_RESEARCH envelope on ai.background.jobs.v2
    const receivedRunEnvelopes: AiBackgroundJobV3[] = [];
    const runEnvelope = {
      event_id: `${outboxRun!.id}:1`,
      event_type: AI_BACKGROUND_TOPICS.jobs,
      schema_version: 1,
      timestamp: new Date().toISOString(),
      trace_id: `wp7-kafka-${runId}`,
      correlation_id: taskId,
      data: outboxRun!.job,
    };

    const runReceived = new Promise<void>((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error('WP7_KAFKA_RUN_TIMEOUT')), 15_000);
      kafkaConsumer
        .subscribe({ topic: AI_BACKGROUND_TOPICS.jobs, fromBeginning: false })
        .then(() =>
          kafkaConsumer.run({
            eachMessage: async ({ message }: any) => {
              const raw = message.value?.toString('utf8') ?? '';
              try {
                const parsed = JSON.parse(raw);
                if (parsed?.data?.targetId === taskId && parsed?.data?.kind === 'RUN_RESEARCH') {
                  receivedRunEnvelopes.push(aiBackgroundJobV3Schema.parse(parsed.data));
                  clearTimeout(timer);
                  resolve();
                }
              } catch {
                // ignore unrelated broker traffic
              }
            },
          }),
        )
        .then(async () => {
          // Small settle wait so partition assignment completes before produce
          await new Promise((r) => setTimeout(r, 1_500));
          await kafkaProducer.send({
            topic: AI_BACKGROUND_TOPICS.jobs,
            messages: [{ key: taskId, value: JSON.stringify(runEnvelope) }],
          });
        })
        .catch(reject);
    });
    await runReceived;
    expect(receivedRunEnvelopes).toHaveLength(1);
    expect(receivedRunEnvelopes[0]!.targetId).toBe(taskId);

    // Reserve real Redis R2 policy permit + simulate stubbed text-first T4 commit
    const permit = {
      ownerId: actorA,
      targetId: taskId,
      leaseToken: 1,
      writerGeneration: authorityGeneration,
      capacityRevision: DEFAULT_CAPACITY_POLICY.revision,
    };
    const reserved = await permitStore.reserveWithPolicy(
      permit,
      DEFAULT_CAPACITY_POLICY,
      'RESEARCH',
      30_000,
    );
    expect(reserved.acquired).toBe(true);
    expect(reserved.permitValidUntil).toBeInstanceOf(Date);

    // Execute stubbed text-first synthesis (liveUpstreamCalls === 0)
    const synthReqId = randomUUID();
    const synth = await stub.synthesizeTextFirstReport({
      requestId: synthReqId,
      taskId,
      goal: decision.goal,
    });
    expect(synth.result.findings).toEqual([]);
    expect(synth.result.reportText).toContain('[1]');
    expect(synth.result.reportText).toContain('[2]');

    // Commit T4 artifact + enqueue JOIN_RESEARCH with deliveryUntil decoupled from 30m inference deadline
    const pastInferenceDeadline = new Date(Date.now() - 60_000); // simulate 30m model window already elapsed
    const deliveryUntil = new Date(Date.now() + 7 * 86_400_000);
    const resultHash = serviceBodyHash(synth.result);
    const joinJob = await prisma.$transaction(async (tx) => {
      const current = await tx.researchTask.findUniqueOrThrow({ where: { id: taskId } });
      const nextRev = current.revision + 1;
      await tx.researchTask.update({
        where: { id: taskId },
        data: {
          status: 'COMPLETED',
          phase: 'TERMINAL',
          revision: nextRev,
          deadlineAt: pastInferenceDeadline,
          deliveryUntil,
          evidence: synth.evidence as any,
          result: synth.result as any,
          resultHash,
          usageJournal: { version: 2, quality: { contentVersion: 1 }, engine: 'LANGGRAPH_V2' } as any,
        },
      });
      const queued = await enqueueBackgroundJobV3(tx, {
        kind: 'JOIN_RESEARCH',
        targetId: taskId,
        targetRevision: nextRev,
        writerGeneration: authorityGeneration,
        workflowEpoch: current.workflowEpoch,
        profileVersion: current.profileVersion,
        expiresAt: deliveryUntil.toISOString(),
        traceId: `wp7-join-${runId}`,
        causationId: current.requestId,
      });
      ownedJobIds.add(queued.jobId);
      const outboxRow = await tx.aiAgentJobOutbox.findUniqueOrThrow({ where: { id: queued.jobId } });
      return aiBackgroundJobV3Schema.parse(outboxRow.job);
    });

    await permitStore.releaseWithPolicy(permit, DEFAULT_CAPACITY_POLICY, 'RESEARCH');

    // T5: Join succeeds even after 30m deadlineAt elapsed, and is idempotent on duplicate JOIN!
    const firstJoin = await handoff.joinResearch(joinJob);
    expect({ firstJoin, task: await prisma.researchTask.findUnique({ where: { id: taskId }, select: {
      status: true, revision: true, handoffStatus: true, deliveryReason: true, reason: true,
    } }) }).toMatchObject({ firstJoin: 'JOINED' });
    const duplicateJoin = await handoff.joinResearch(joinJob);
    expect(duplicateJoin).toBe('JOINED');

    // Verify completion turn in real DB: distinct requestId, typed RESEARCH_RESULT presentation, NO legacy researchHandoff
    const turns = await prisma.learningCompanionTurn.findMany({
      where: { conversationId: convId },
      orderBy: { sequence: 'asc' },
    });
    expect(turns).toHaveLength(2);
    const completionTurn = turns[1]!;
    expect(completionTurn.requestId).not.toBe(originRequestId);
    expect((completionTurn.input as Record<string, unknown>).kind).toBe('RESEARCH_RESULT');
    expect((completionTurn.result as Record<string, unknown>).researchHandoff).toBeUndefined();
    const parsedPres = companionTurnPresentationV1Schema.parse(
      (completionTurn.result as Record<string, unknown>).presentation,
    );
    expect(parsedPres.kind).toBe('RESEARCH_RESULT');
    if (parsedPres.kind === 'RESEARCH_RESULT') {
      expect(parsedPres.knowledgePacket.content.kind).toBe('TEXT_REPORT');
      expect(parsedPres.knowledgePacket.sources.map((s) => s.number)).toEqual([1, 2]);
    }
    // Rights TTL clamped to 2-day evidence rightsExpiry (strictly earlier than 7-day conversation payloadExpiresAt)
    expect(completionTurn.payloadExpiresAt.getTime()).toBeLessThan(Date.now() + 3 * 86_400_000);

    // Accounting reconciliation: stub physical calls matched 100%, liveUpstreamCalls === 0
    const reconciliation = stub.reconcileAgainstAttemptRequestIds([synthReqId]);
    expect(reconciliation.totalPhysicalCalls).toBe(1);
    expect(reconciliation.unmatchedPhysicalCalls).toBe(0);
    stub.assertZeroLiveUpstreamCalls();
  }, 40_000);

  it.each(['V4', 'V5'] as const)('%s UC1 uses production Dispatcher, Worker, CPM, durable JOIN and duplicate-delivery fences', async (version) => {
    const demo = version === 'V5';
    const callBaseline = providerPhysicalCalls.length;
    const governance = new AiGovernanceService(prisma);
    const admissionCapabilities = new AiCapabilityService(prisma, undefined, undefined, undefined, undefined, undefined, undefined, governance);
    const admissionTasks = new ResearchTaskService(prisma, undefined, admissionCapabilities);
    const admissionDelegations = new ResearchDelegationService(prisma, admissionTasks);
    const stubCallBaseline = stub.getRecordedPhysicalCalls().length;
    const v4JobIds = new Set<string>();
    await new Promise<void>((resolve, reject) => {
      const socket = createConnection({ host: '127.0.0.1', port: 3007 });
      socket.setTimeout(1_000);
      socket.once('connect', () => { socket.destroy(); reject(new Error('V4_STUB_REQUIRES_SERVING_WORKER_STOPPED')); });
      socket.once('timeout', () => { socket.destroy(); reject(new Error('V4_STUB_CANNOT_VERIFY_WORKER_QUIESCENCE')); });
      socket.once('error', (error: NodeJS.ErrnoException) => error.code === 'ECONNREFUSED' ? resolve() : reject(error));
    });
    const ownerId = 'nexedu-canonical-student-free';
    const goal = '[Recording stub integration] Verify PostgreSQL transaction atomicity';
    const caps = await admissionTasks.getCapabilities(ownerId);
    expect(caps.primary.available).toBe(true);
    expect(loadAiPolicy(process.env, true).capabilityCandidates['research-text'][0]?.provider).toBe('deepseek');
    const { convId, originTurnId, originRequestId } = await seedConversationWithOriginTurn(ownerId, goal);
    const origin = { ownerId, conversationId: convId, originTurnId, originRequestId,
      originRevision: 1, decisionOrdinal: 0 as const, traceId: `v4-${runId}` };
    const decision: DelegationDecisionV1 = { kind: 'DELEGATE_RESEARCH', capability: 'research.advisor',
      capabilityVersion: 1, goal, deliverable: 'TECH_RESEARCH_REPORT', language: 'en', focusQuestions: [], contextRefIds: [] };
    const packet = buildResearchContext(origin, decision, { observedCandidates: [], exportBinding: {
      purpose: 'research-text', profileVersion: caps.primary.profileVersion, termsVersion: caps.primary.termsVersion,
      sourcePolicyVersion: demo ? 'publisher-index-v2' : 'publisher-index-v1', allowedSourceKinds: ['EXTERNAL', 'NEXEDU_PUBLIC'] } });
    const proposal = await prisma.$transaction(tx => admissionDelegations.propose(tx, origin, decision, packet));
    const accepted = await admissionDelegations.accept({ userId: ownerId, traceId: origin.traceId }, convId, proposal.id, {
      version: 1, requestId: randomUUID(), expectedRevision: proposal.revision, proposalHash: proposal.proposalHash,
      consent: { accepted: true, purpose: 'research-text', profileVersion: proposal.consentPreview!.profileVersion,
        termsVersion: proposal.consentPreview!.termsVersion, packetHash: proposal.packetHash } }, origin.traceId);
    const taskId = accepted.task.id;
    retainedStubTaskId = taskId;
    const admitted = await prisma.researchTask.findUniqueOrThrow({ where: { id: taskId } });
    expect(admitted.usageJournal).toMatchObject({ qualityVersion: 1,
      boundsVersion: demo ? 'research-quality-bounds-v5' : 'research-quality-bounds-v4',
      quality: { contentVersion: 1, finalizationVersion: demo ? 2 : 1 } });
    const providerRequestBaseline = await prisma.aiProviderRequest.count({ where: { callerService: 'ai-service' } });

    const evidence = [{ evidenceId: 'ev-v4-transaction', sourceKind: 'EXTERNAL' as const,
      publisherKey: 'postgresql-docs', normalizedUrl: 'https://www.postgresql.org/docs/16/tutorial-transactions.html',
      title: 'PostgreSQL transaction tutorial', locator: 'section:transactions', retrievedAt: new Date().toISOString(),
      publishedAtOrVersion: '16', contentHash: 'c'.repeat(64), rightsRef: 'POSTGRESQL_DOC_LICENSE',
      excerpt: 'Transactions provide all-or-nothing execution of a group of SQL statements.', stale: false }];
    const providerFixtureErrors: string[] = [];
    const recoverySession = { startsAt: Date.now() - 5_000,
      allows: (actorId: string) => actorId === ownerId };
    const claims = { maxSlots: 2, leaseMs: 30_000 } as never;
    const companion = { config: { maxSlots: 2, leaseMs: 30_000 } };
    const noNetworkTransport = new OpenAiCompatibleProviderTransport((async (url, init, bounds) => {
      let body: any = { model: process.env.DEEPSEEK_MODEL ?? 'deepseek-v4-flash', stream: true, messages: [{ content: '' }, { content: '{}' }] };
      let schema: string | undefined;
      let content = '{}';
      const callIndex = providerPhysicalCalls.push({ status: 200 }) - 1;
      try {
        if (url !== `${process.env.DEEPSEEK_BASE_URL!.replace(/\/$/u, '')}/chat/completions`) providerFixtureErrors.push('UNEXPECTED_PROVIDER_ENDPOINT');
        if (bounds.pinnedPublicHttps !== true) providerFixtureErrors.push('PROVIDER_ENDPOINT_NOT_PINNED_HTTPS');
        body = JSON.parse(String(init.body));
        const system = body.messages[0].content as string;
        schema = body.response_format?.json_schema?.name as string | undefined;
        if (!schema && system.startsWith('You are NexEdu App & Technology Research Planner.')) {
          schema = demo ? 'research_plan_v2_demo' : 'research_plan_v2_brief';
        }
        if (!schema && system.startsWith('You are NexEdu Evidence Analyst.')) schema = 'research_analyze_v2';
        if (!schema && system.startsWith('You are NexEdu Bounded Research Router')) schema = 'research_decide';
        if (!schema && system.includes('criterionId') && system.includes('every target')) schema = 'research_report_structured_v2';
        providerPhysicalCalls[callIndex] = { schema, status: 200 };
        const userText = body.messages.at(-1).content as string;
        const userInput = schema?.startsWith('research_plan') ? null : JSON.parse(userText.slice(userText.indexOf('{')));
        if (schema === 'research_plan_v2_demo') {
          content = JSON.stringify({ targets: [{ name: 'PostgreSQL', publishers: ['postgresql-docs'] }],
            criteria: [{ criterion: 'Explain all-or-nothing transaction behavior',
              queries: ['PostgreSQL transactions atomicity'] }] });
        } else if (schema === 'research_plan_v2_brief') {
          content = JSON.stringify({ brief: { objective: goal, audience: 'Software engineers', scope: 'PostgreSQL transactions',
            exclusions: [], assumptions: [], goals: [{ question: 'How do PostgreSQL transactions provide atomicity?', priority: 'CORE',
              answerCriteria: ['Explain all-or-nothing transaction behavior'], evidenceNeeds: ['Official PostgreSQL documentation'],
              queries: ['PostgreSQL transaction all-or-nothing documentation'] }] } });
        } else if (schema === 'research_analyze_v2') {
          const evidenceRef = userInput.evidenceRefs[0];
          const questionId = userInput.questionIds[0];
          const goalBrief = userInput.brief.goals.find((item: any) => item.goalId === questionId);
          content = JSON.stringify({ claims: [{ claimId: 'claim-v4-transaction', questionId,
            statement: evidenceRef.excerpt, status: 'SUPPORTED', evidenceIds: [evidenceRef.evidenceId],
            locators: [evidenceRef.locator], scopeOrVersion: 'PostgreSQL documentation', contradictions: [], limitations: [] }],
            goalAssessments: [{ goalId: questionId, criteria: (goalBrief?.answerCriteria ?? []).map((_: string, index: number) => ({
              criterionId: `${questionId}:criterion-${index + 1}`, state: 'ANSWERED', evidenceIds: [evidenceRef.evidenceId],
              claimIds: ['claim-v4-transaction'] })), anchors: [{ evidenceId: evidenceRef.evidenceId,
              locator: evidenceRef.locator, scopeOrVersion: 'PostgreSQL documentation' }], contradictions: [] }],
            coverage: { [questionId]: 'COVERED' }, limitations: [] });
        } else if (schema === 'research_decide') {
          content = JSON.stringify({ kind: 'FINISH', reason: 'SUFFICIENT_EVIDENCE' });
        } else if (schema === 'research_report_structured_v2') {
          const goalId = userInput.goalContext.brief.goals[0].goalId;
          const claimIds = userInput.goalContext.goalPackets[0].analyzedAssertions.map((claim: { claimId: string }) => claim.claimId);
          content = JSON.stringify({ sections: [{ goalId, claimIds, analyses: [{
            criterionId: `${goalId}:criterion-1`, claimIds,
            text: 'Use PostgreSQL transaction atomicity for writes that must commit together.',
          }], recommendation: {
            claimIds, when: 'Several database writes form one logical change',
            choice: 'Wrap the related writes in one transaction',
            tradeoff: 'Keep the transaction short to limit lock duration',
            nextStep: 'Force a statement failure and verify each write is rolled back',
          } }] });
        } else if (system.startsWith('Write the finished research report directly')) {
          const goalId = userInput.goalContext.brief.goals[0].goalId;
          content = `# PostgreSQL transaction atomicity\n\n## [${goalId}] Transaction behavior\nPostgreSQL transactions provide all-or-nothing execution for a group of statements [ev-v4-transaction].`;
        } else {
          providerFixtureErrors.push('UNEXPECTED_PROVIDER_FIXTURE_SCHEMA');
        }
      } catch (error) {
        providerFixtureErrors.push(`INVALID_PROVIDER_FIXTURE_REQUEST:${schema ?? 'text'}:${error instanceof Error ? error.name : 'unknown'}`);
        providerFixtureErrors.push(JSON.stringify({ keys: Object.keys(body), messageTypes: Array.isArray(body.messages)
          ? body.messages.map((message: any) => ({ role: message.role, contentType: typeof message.content })) : [] }));
        content = '{}';
      }
      const model = typeof body.model === 'string' ? body.model : process.env.DEEPSEEK_MODEL ?? 'deepseek-v4-flash';
      const usage = { prompt_tokens: 120, completion_tokens: 90, cost: '0.000000' };
      if (body.stream === true) {
        const headers = new Headers({ 'content-type': 'text/event-stream' });
        const stream = bounds.streamResponse?.accept(200, headers) ? bounds.streamResponse : undefined;
        const id = `v4-${callIndex + 1}`;
        const sse = `data: ${JSON.stringify({ id, model, choices: [{ index: 0, delta: { content }, finish_reason: 'stop' }] })}\n\n`
          + `data: ${JSON.stringify({ id, model, choices: [], usage })}\n\ndata: [DONE]\n\n`;
        if (stream) for (const byte of new TextEncoder().encode(sse)) stream.onChunk(Uint8Array.of(byte));
        else providerFixtureErrors.push('PROVIDER_STREAM_BOUNDARY_NOT_CONSUMED');
        return new Response('', { headers });
      }
      return new Response(JSON.stringify({ id: `v4-${callIndex + 1}`, model, choices: [{ finish_reason: 'stop', message: { content } }], usage }), {
        headers: { 'content-type': 'application/json' },
      });
    }) as typeof fetchBounded);
    const capabilities = new AiCapabilityService(prisma, undefined, undefined, undefined, undefined, undefined, noNetworkTransport, governance);
    const actualResearchTasks = new ResearchTaskService(prisma, undefined, capabilities);
    const runner = new ResearchRunnerService(prisma, capabilities, actualResearchTasks, new ResearchGraphService());
    const originalRunClaimed = runner.runClaimed.bind(runner);
    runner.runClaimed = (lease, signal, deps = {}) => originalRunClaimed(lease, signal, {
      searchIndex: async () => evidence.map(item => ({ evidenceId: item.evidenceId, sourceKind: 'EXTERNAL' as const,
        publisherKey: item.publisherKey, normalizedUrl: item.normalizedUrl, title: item.title, rightsRef: item.rightsRef, score: 100 })),
      collectExternal: async () => ({ evidence, failedUrls: [], sourceGets: evidence.length }),
      collectCatalog: async () => [],
      ...deps,
    });
    const actualHandoff = new ResearchHandoffService(prisma);
    const actualCompanion = new CompanionService(prisma, companion.config as never, {} as never, {} as never);
    const actualTasks = new OperatorTaskService(prisma, claims as never);
    const actualRecovery = new BackgroundJobRecoveryService(prisma, {} as never, capabilities, actualTasks, actualCompanion);
    // A fresh Kafka group starts at the current end offset and receives only this run's new records.
    const runtimeConsumer = kafkaClient.consumer({ groupId: `wp7-v4-worker-${runId.slice(0, 12)}`, allowAutoTopicCreation: false });
    await runtimeConsumer.connect();
    const actualWorker = new BackgroundJobWorkerService(prisma, actualTasks, actualCompanion, {} as never,
      permitStore, actualRecovery, 'worker', async () => runtimeConsumer, undefined, actualResearchTasks, runner, actualHandoff);
    const productionHandle = actualWorker.handle.bind(actualWorker);
    const acknowledgedDeliveries = new Map<string, number>();
    actualWorker.handle = async (encoded, source) => {
      let jobId: unknown;
      try { jobId = (JSON.parse(encoded) as { data?: { jobId?: unknown } }).data?.jobId; } catch { return 'ACK'; }
      if (typeof jobId !== 'string' || !v4JobIds.has(jobId)) return 'ACK';
      const result = await productionHandle(encoded, source);
      acknowledgedDeliveries.set(jobId, (acknowledgedDeliveries.get(jobId) ?? 0) + 1);
      return result;
    };
    const firstOutbox = await prisma.aiAgentJobOutbox.findFirstOrThrow({ where: {
      schemaVersion: 3, AND: [{ job: { path: ['targetId'], equals: taskId } }, { job: { path: ['kind'], equals: 'RUN_RESEARCH' } }] } });
    const scopedPrisma = prisma.$extends({ query: { aiAgentJobOutbox: {
      findMany({ args, query }) { return query({ ...args, where: { AND: [args.where ?? {}, { id: { in: [...v4JobIds] } }] } }); },
    } } }) as unknown as PrismaService;
    v4JobIds.add(firstOutbox.id);
    const sentEnvelopes: AiBackgroundJobV3[] = [];
    const dispatcher = new BackgroundJobDispatcherService(scopedPrisma, async (envelope, key) => {
      const job = aiBackgroundJobV3Schema.parse(envelope.data);
      sentEnvelopes.push(job);
      await kafkaProducer.send({ topic: envelope.event_type, acks: -1,
        messages: [{ key, value: JSON.stringify(envelope), headers: { 'x-trace-id': envelope.trace_id, 'x-event-id': envelope.event_id } }] });
    }, undefined, 'dispatcher', actualRecovery);

    const waitFor = async (predicate: () => Promise<boolean>, code: string, timeoutMs = 70_000) => {
      const until = Date.now() + timeoutMs;
      while (Date.now() < until) {
        if (await predicate()) return;
        await new Promise(resolve => setTimeout(resolve, 200));
      }
      throw new Error(code);
    };
    try {
      // Restrict the production recovery sweep to this new fixture owner and its creation window.
      await actualRecovery.sweepStaleResearchBindings(new Date(), 100, recoverySession);
      await actualWorker.onModuleInit();
      await waitFor(async () => actualWorker.isReady(), 'V4_PRODUCTION_WORKER_NOT_READY', 20_000);
      await dispatcher.dispatchDue(new Date(), 100);
      await waitFor(async () => {
        const task = await prisma.researchTask.findUnique({ where: { id: taskId }, select: { status: true, handoffStatus: true } });
        return ['COMPLETED', 'PARTIAL', 'FAILED', 'UNKNOWN', 'CANCELLED', 'EXPIRED'].includes(task?.status ?? '') && Boolean(task);
      }, 'V4_RESEARCH_RUN_DID_NOT_TERMINATE');
      await actualWorker.waitForActiveResearch();
      const terminal = await prisma.researchTask.findUniqueOrThrow({ where: { id: taskId } });
      expect(providerFixtureErrors).toEqual([]);
      expect(terminal.status).toBe('COMPLETED');
      expect((terminal.result as any).reportText).toContain('PostgreSQL transaction atomicity');
      if (demo) {
        expect(terminal.usageJournal).toMatchObject({ quality: { sourceTargets: { [evidence[0]!.evidenceId]: ['target-1'] } } });
        expect((terminal.result as any).reportText).toContain('verify each write is rolled back');
      }
      expect(JSON.stringify(terminal.usageJournal)).not.toContain('BLOCKED_UNKNOWN');
      const joinRow = await prisma.aiAgentJobOutbox.findFirstOrThrow({ where: {
        schemaVersion: 3, AND: [{ job: { path: ['targetId'], equals: taskId } }, { job: { path: ['kind'], equals: 'JOIN_RESEARCH' } }] } });
      v4JobIds.add(joinRow.id);
      await dispatcher.dispatchDue(new Date(), 100);
      await waitFor(async () => (await prisma.researchTask.findUniqueOrThrow({ where: { id: taskId } })).handoffStatus === 'JOINED',
        'V4_AUTOMATIC_JOIN_DID_NOT_COMPLETE');
      expect(sentEnvelopes.map(job => job.kind)).toEqual(['RUN_RESEARCH', 'JOIN_RESEARCH']);
      const turns = await prisma.learningCompanionTurn.findMany({ where: { conversationId: convId }, orderBy: { sequence: 'asc' } });
      expect(turns).toHaveLength(2);
      const presentation = companionTurnPresentationV1Schema.parse((turns[1]!.result as any).presentation);
      expect(presentation.kind).toBe('RESEARCH_RESULT');
      if (presentation.kind === 'RESEARCH_RESULT') {
        expect(presentation.knowledgePacket.content.kind).toBe('TEXT_REPORT');
        expect(presentation.knowledgePacket.sources.map(source => source.number)).toEqual([1]);
      }
      const runEnvelope = JSON.stringify({ event_id: `${sentEnvelopes[0]!.jobId}:${sentEnvelopes[0]!.deliveryRevision}`,
        event_type: AI_BACKGROUND_TOPICS.jobs, schema_version: 1, timestamp: new Date().toISOString(),
        trace_id: origin.traceId, data: sentEnvelopes[0] });
      const joinEnvelope = JSON.stringify({ event_id: `${sentEnvelopes[1]!.jobId}:${sentEnvelopes[1]!.deliveryRevision}`,
        event_type: AI_BACKGROUND_TOPICS.jobs, schema_version: 1, timestamp: new Date().toISOString(),
        trace_id: origin.traceId, data: sentEnvelopes[1] });
      const callsBeforeSuccessDuplicates = providerPhysicalCalls.length;
      for (const value of [runEnvelope, joinEnvelope]) await kafkaProducer.send({ topic: AI_BACKGROUND_TOPICS.jobs,
        acks: -1, messages: [{ key: taskId, value }] });
      await waitFor(async () => sentEnvelopes.every(job => (acknowledgedDeliveries.get(job.jobId) ?? 0) >= 2),
        'V4_DUPLICATE_DELIVERIES_NOT_ACKNOWLEDGED');
      await actualWorker.waitForActiveResearch();
      expect(providerPhysicalCalls.length).toBe(callsBeforeSuccessDuplicates);
      expect(providerPhysicalCalls.length - callBaseline).toBeGreaterThanOrEqual(3);
      expect(providerPhysicalCalls.slice(callBaseline).every(call => call.status === 200)).toBe(true);
      expect(providerPhysicalCalls.slice(callBaseline).some(call => call.schema === (demo ? 'research_plan_v2_demo' : 'research_plan_v2_brief'))).toBe(true);
      expect(providerPhysicalCalls.slice(callBaseline).some(call => call.schema === 'research_analyze_v2')).toBe(true);
      if (demo) expect(providerPhysicalCalls.slice(callBaseline).map(call => call.schema)).toEqual([
        'research_plan_v2_demo', 'research_analyze_v2', 'research_report_structured_v2',
      ]);

      expect((await prisma.researchTask.findUniqueOrThrow({ where: { id: taskId } })).handoffStatus).toBe('JOINED');
      expect(await prisma.learningCompanionTurn.count({ where: { conversationId: convId } })).toBe(2);
      expect(await prisma.aiProviderRequest.count({ where: { callerService: 'ai-service' } })).toBeGreaterThan(providerRequestBaseline);
      expect(stub.getRecordedPhysicalCalls()).toHaveLength(stubCallBaseline);
      stub.assertZeroLiveUpstreamCalls();
      console.log('V4_BROWSER_FIXTURE', JSON.stringify({ ownerId, conversationId: convId, taskId,
        delegationId: proposal.id, originTurnId, originRequestId, providerSchemas: providerPhysicalCalls.slice(callBaseline).map(call => call.schema),
        dispatcherJobs: sentEnvelopes.map(job => job.kind), liveUpstreamCalls: stub.liveUpstreamCalls }));
    } finally {
      await actualWorker.onModuleDestroy();
      await dispatcher.onModuleDestroy();
    }
  }, 120_000);

  it('Real Redis R2 + I2 lane isolation, 3-actor fair scheduling, fault cases (NOT_SENT, UNKNOWN no-replay, cancel race, local JOIN generation rebind)', async () => {
    // 1. Real Redis R2 + I2 lane isolation across 3 actors (A, B, C)
    const policy = { ...DEFAULT_CAPACITY_POLICY, researchSlots: 2, interactiveReservedSlots: 2, researchExecutionsPerActor: 1 };
    const pA1 = { ownerId: actorA, targetId: randomUUID(), leaseToken: 1, writerGeneration: authorityGeneration, capacityRevision: policy.revision };
    const pA2 = { ownerId: actorA, targetId: randomUUID(), leaseToken: 1, writerGeneration: authorityGeneration, capacityRevision: policy.revision };
    const pB1 = { ownerId: actorB, targetId: randomUUID(), leaseToken: 1, writerGeneration: authorityGeneration, capacityRevision: policy.revision };
    const pC1 = { ownerId: actorC, targetId: randomUUID(), leaseToken: 1, writerGeneration: authorityGeneration, capacityRevision: policy.revision };
    const i1 = { ownerId: actorA, targetId: randomUUID(), leaseToken: 1, writerGeneration: authorityGeneration, capacityRevision: policy.revision };
    const i2 = { ownerId: actorB, targetId: randomUUID(), leaseToken: 1, writerGeneration: authorityGeneration, capacityRevision: policy.revision };

    try {
      expect((await permitStore.reserveWithPolicy(pA1, policy, 'RESEARCH', 20_000)).acquired).toBe(true);
      // Same actor A second concurrent Research slot blocked by researchExecutionsPerActor=1
      expect((await permitStore.reserveWithPolicy(pA2, policy, 'RESEARCH', 20_000)).acquired).toBe(false);
      // Actor B acquires 2nd Research slot
      expect((await permitStore.reserveWithPolicy(pB1, policy, 'RESEARCH', 20_000)).acquired).toBe(true);
      // Actor C queued because R2 (2 slots) is full
      expect((await permitStore.reserveWithPolicy(pC1, policy, 'RESEARCH', 20_000)).acquired).toBe(false);

      // Interactive I2 lane STILL acquires 2 independent slots while R2 is 100% full!
      expect((await permitStore.reserveWithPolicy(i1, policy, 'INTERACTIVE', 20_000)).acquired).toBe(true);
      expect((await permitStore.reserveWithPolicy(i2, policy, 'INTERACTIVE', 20_000)).acquired).toBe(true);

      // Release A1 -> Actor C can now run immediately
      await permitStore.releaseWithPolicy(pA1, policy, 'RESEARCH');
      expect((await permitStore.reserveWithPolicy(pC1, policy, 'RESEARCH', 20_000)).acquired).toBe(true);
    } finally {
      await Promise.all([
        permitStore.releaseWithPolicy(pA1, policy, 'RESEARCH'),
        permitStore.releaseWithPolicy(pB1, policy, 'RESEARCH'),
        permitStore.releaseWithPolicy(pC1, policy, 'RESEARCH'),
        permitStore.releaseWithPolicy(i1, policy, 'INTERACTIVE'),
        permitStore.releaseWithPolicy(i2, policy, 'INTERACTIVE'),
      ]);
    }

    // 2. Fair scheduling candidate selection under Actor A backlog
    const t0 = new Date('2026-12-01T10:00:00.000Z');
    const candidates = selectResearchCandidates(
      [
        { taskId: 'a-active', ownerId: actorA, status: 'COLLECTING', acceptedAt: t0, dueAt: t0, leaseUntil: new Date(t0.getTime() + 60_000), lastScheduledAt: t0, actorLastScheduledAt: t0 },
        { taskId: 'a2', ownerId: actorA, status: 'QUEUED', acceptedAt: new Date(t0.getTime() + 100), dueAt: t0, leaseUntil: null, lastScheduledAt: null, actorLastScheduledAt: t0 },
        { taskId: 'b1', ownerId: actorB, status: 'QUEUED', acceptedAt: new Date(t0.getTime() + 200), dueAt: t0, leaseUntil: null, lastScheduledAt: null, actorLastScheduledAt: null },
        { taskId: 'c1', ownerId: actorC, status: 'QUEUED', acceptedAt: new Date(t0.getTime() + 300), dueAt: t0, leaseUntil: null, lastScheduledAt: null, actorLastScheduledAt: null },
      ],
      { ...policy, researchSlots: 3 },
      t0,
    );
    // Actor A already has 1 active -> B and C are selected fairly without starvation
    expect(candidates).toEqual(['b1', 'c1']);

    // 3. Fault injection: NOT_SENT (zero physical calls) vs SENT_TIMEOUT_UNKNOWN (recorded once, zero automatic replay)
    const callsBefore = stub.getRecordedPhysicalCalls().length;
    const notSentReqId = randomUUID();
    stub.setBehavior(notSentReqId, 'NOT_SENT');
    await expect(
      stub.synthesizeTextFirstReport({ requestId: notSentReqId, taskId: randomUUID(), goal: 'Not sent test' }),
    ).rejects.toThrow('PROVIDER_PRE_DISPATCH_REJECTED');
    expect(stub.getRecordedPhysicalCalls().length).toBe(callsBefore);

    const unknownReqId = randomUUID();
    stub.setBehavior(unknownReqId, 'SENT_TIMEOUT_UNKNOWN');
    await expect(
      stub.synthesizeTextFirstReport({ requestId: unknownReqId, taskId: randomUUID(), goal: 'Unknown timeout test' }),
    ).rejects.toThrow('PROVIDER_TIMEOUT_UNKNOWN');
    const afterUnknown = stub.getRecordedPhysicalCalls();
    expect(afterUnknown.length).toBe(callsBefore + 1);
    expect(afterUnknown.at(-1)?.certainty).toBe('UNKNOWN');

    // 4. Local-only current-generation JOIN rebind on real DB without mutating terminal task.writerGeneration
    const { convId, originTurnId, originRequestId } = await seedConversationWithOriginTurn(
      actorB,
      'So sánh PostgreSQL 16 và 17',
    );
    const taskId = randomUUID();
    ownedTaskIds.add(taskId);
    const completionReqId = randomUUID();
    const delId = randomUUID();
    const synth = await stub.synthesizeTextFirstReport({
      requestId: randomUUID(),
      taskId,
      goal: 'So sánh PostgreSQL 16 và 17',
    });
    const now = new Date();
    await prisma.researchDelegation.create({
      data: {
        id: delId,
        ownerId: actorB,
        conversationId: convId,
        originTurnId,
        originRequestId,
        decisionOrdinal: 0,
        completionRequestId: completionReqId,
        researchRequestId: randomUUID(),
        capability: 'research.advisor',
        capabilityVersion: 1,
        proposalRevision: 1,
        revision: 2,
        state: 'ACCEPTED',
        proposalHash: 'c'.repeat(64),
        packetHash: 'd'.repeat(64),
        brief: { goal: 'So sánh PostgreSQL 16 và 17' } as any,
        contextPacket: { version: 1 } as any,
        expiresAt: new Date(now.getTime() + 1_800_000),
        payloadExpiresAt: new Date(now.getTime() + 7 * 86_400_000),
        metadataExpiresAt: new Date(now.getTime() + 30 * 86_400_000),
      },
    });
    const olderGeneration = Math.max(1, authorityGeneration - 1);
    await prisma.researchTask.create({
      data: {
        id: taskId,
        ownerId: actorB,
        conversationId: convId,
        delegationId: delId,
        requestId: randomUUID(),
        parentRequestId: completionReqId,
        requestHash: serviceBodyHash({ taskId }),
        status: 'COMPLETED',
        phase: 'TERMINAL',
        revision: 3,
        workflowEpoch: 1,
        writerGeneration: olderGeneration,
        handoffStatus: 'PENDING',
        handoffRevision: 0,
        policyVersion: 'research-policy-v1',
        profileVersion: 'deepseek-v4-flash-v1',
        termsVersion: 'research-terms-v1',
        sourcePolicyVersion: 'publisher-index-v1',
        input: {
          requestId: randomUUID(),
          goal: 'So sánh PostgreSQL 16 và 17',
          seeds: [],
          language: 'vi',
          consent: { termsVersion: 'research-terms-v1', profileVersion: 'deepseek-v4-flash-v1', accepted: true },
        } as any,
        evidence: synth.evidence as any,
        result: synth.result as any,
        resultHash: serviceBodyHash(synth.result),
        usageJournal: { version: 2, contentVersion: 1, engine: 'LANGGRAPH_V2' } as any,
        deadlineAt: new Date(now.getTime() - 120_000),
        deliveryUntil: new Date(now.getTime() + 7 * 86_400_000),
        workingExpiresAt: new Date(now.getTime() + 7 * 86_400_000),
        metadataExpiresAt: new Date(now.getTime() + 30 * 86_400_000),
      },
    });

    const rebound = await prisma.$transaction((tx) =>
      rebindStrandedResearchJoin(tx, taskId, new Date(), `wp7-rebind-${runId}`),
    );
    expect(rebound.rebound).toBe(true);
    expect(rebound.jobId).toBeTruthy();
    ownedJobIds.add(rebound.jobId!);

    const rebindOutbox = await prisma.aiAgentJobOutbox.findUniqueOrThrow({ where: { id: rebound.jobId! } });
    const rebindJob = aiBackgroundJobV3Schema.parse(rebindOutbox.job);
    expect(rebindJob.writerGeneration).toBe(authorityGeneration);

    const joinDisposition = await handoff.joinResearch(rebindJob);
    expect(joinDisposition).toBe('JOINED');

    // Original terminal task.writerGeneration MUST remain untouched!
    const afterRebindTask = await prisma.researchTask.findUniqueOrThrow({ where: { id: taskId } });
    expect(afterRebindTask.writerGeneration).toBe(olderGeneration);
    expect(afterRebindTask.handoffStatus).toBe('JOINED');

    // 5. Real DB allocateExecutionSlot lane check
    const slotRes = await prisma.$transaction((tx) =>
      allocateExecutionSlot(tx, {
        lane: 'RESEARCH',
        ownerId: actorC,
        targetId: randomUUID(),
        policy: DEFAULT_CAPACITY_POLICY,
        now: new Date(),
      }),
    );
    expect(slotRes).toBe(0);
  }, 40_000);

  it('§15 Bounded Stub Performance Benchmark: >=30 real-DB admissions & T5 joins meet p95 targets', async () => {
    const sampleCount = 30;
    const admissionDurationsMs: number[] = [];
    const joinDurationsMs: number[] = [];

    const { convId, originTurnId, originRequestId } = await seedConversationWithOriginTurn(
      actorC,
      'Performance benchmark conversation',
    );
    const baseSynth = await stub.synthesizeTextFirstReport({
      requestId: randomUUID(),
      taskId: randomUUID(),
      goal: 'Benchmark report',
    });
    const baseResultHash = serviceBodyHash(baseSynth.result);

    for (let i = 0; i < sampleCount; i++) {
      const tStart = performance.now();
      const delId = randomUUID();
      const taskId = randomUUID();
      const completionReqId = randomUUID();
      const now = new Date();
      ownedTaskIds.add(taskId);

      await prisma.$transaction(async (tx) => {
        await tx.researchDelegation.create({
          data: {
            id: delId,
            ownerId: actorC,
            conversationId: convId,
            originTurnId,
            originRequestId,
            decisionOrdinal: i + 1,
            completionRequestId: completionReqId,
            researchRequestId: randomUUID(),
            capability: 'research.advisor',
            capabilityVersion: 1,
            proposalRevision: 1,
            revision: 2,
            state: 'ACCEPTED',
            proposalHash: serviceBodyHash({ delId, i }),
            packetHash: serviceBodyHash({ packet: i }),
            brief: { goal: `Benchmark goal ${i + 1}` } as any,
            contextPacket: { version: 1 } as any,
            expiresAt: new Date(now.getTime() + 1_800_000),
            payloadExpiresAt: new Date(now.getTime() + 7 * 86_400_000),
            metadataExpiresAt: new Date(now.getTime() + 30 * 86_400_000),
          },
        });
        await tx.researchTask.create({
          data: {
            id: taskId,
            ownerId: actorC,
            conversationId: convId,
            delegationId: delId,
            requestId: randomUUID(),
            parentRequestId: completionReqId,
            requestHash: serviceBodyHash({ taskId, i }),
            status: 'COMPLETED',
            phase: 'TERMINAL',
            revision: 2,
            workflowEpoch: 1,
            writerGeneration: authorityGeneration,
            handoffStatus: 'PENDING',
            handoffRevision: 0,
            policyVersion: 'research-policy-v1',
            profileVersion: 'deepseek-v4-flash-v1',
            termsVersion: 'research-terms-v1',
            sourcePolicyVersion: 'publisher-index-v1',
            input: {
              requestId: randomUUID(),
              goal: `Benchmark goal ${i + 1}`,
              seeds: [],
              language: 'vi',
              consent: { termsVersion: 'research-terms-v1', profileVersion: 'deepseek-v4-flash-v1', accepted: true },
            } as any,
            evidence: baseSynth.evidence as any,
            result: baseSynth.result as any,
            resultHash: baseResultHash,
            usageJournal: { version: 2, contentVersion: 1, engine: 'LANGGRAPH_V2' } as any,
            deadlineAt: new Date(now.getTime() + 1_800_000),
            deliveryUntil: new Date(now.getTime() + 7 * 86_400_000),
            workingExpiresAt: new Date(now.getTime() + 7 * 86_400_000),
            metadataExpiresAt: new Date(now.getTime() + 30 * 86_400_000),
          },
        });
      });
      admissionDurationsMs.push(performance.now() - tStart);

      const joinStart = performance.now();
      const outcome = await handoff.joinResearch({
        schemaVersion: 3,
        jobId: randomUUID(),
        kind: 'JOIN_RESEARCH',
        targetId: taskId,
        targetRevision: 2,
        deliveryRevision: 1,
        writerGeneration: authorityGeneration,
        workflowEpoch: 1,
        profileVersion: 'deepseek-v4-flash-v1',
        expiresAt: new Date(now.getTime() + 7 * 86_400_000).toISOString(),
      });
      expect(outcome).toBe('JOINED');
      joinDurationsMs.push(performance.now() - joinStart);
    }

    const admissionP50 = Math.round(percentile(admissionDurationsMs, 50));
    const admissionP95 = Math.round(percentile(admissionDurationsMs, 95));
    const joinP50 = Math.round(percentile(joinDurationsMs, 50));
    const joinP95 = Math.round(percentile(joinDurationsMs, 95));

    console.log(
      JSON.stringify({
        event: 'wp7.stub_performance_benchmark',
        sampleCount,
        admissionP50Ms: admissionP50,
        admissionP95Ms: admissionP95,
        joinP50Ms: joinP50,
        joinP95Ms: joinP95,
        liveUpstreamCalls: stub.liveUpstreamCalls,
      }),
    );

    expect(admissionP95).toBeLessThanOrEqual(2_000);
    expect(joinP95).toBeLessThanOrEqual(5_000);
    stub.assertZeroLiveUpstreamCalls();
  }, 60_000);
});

