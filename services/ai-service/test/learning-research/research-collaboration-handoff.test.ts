import { describe, expect, it, vi } from 'vitest';
import { serviceBodyHash } from '@lms/nestjs-common';
import {
  companionTurnPresentationV1Schema,
  researchResultV1Schema,
  type AiBackgroundJobV3,
  type ResearchEvidenceV1,
} from '@lms/types';
import {
  ResearchHandoffService,
  formatReplySummary,
} from '../../src/learning-research/research-handoff.service.js';
import {
  buildResearchArtifactRef,
  extractValidCitationNumbers,
  projectResearchKnowledge,
} from '../../src/learning-research/research-context.js';
import { rebindStrandedResearchJoin } from '../../src/learning-research/research-recovery.js';
import { BackgroundJobWorkerService } from '../../src/learning-operator/jobs/background-job-worker.service.js';
import { AiCapabilityService } from '../../src/capabilities/ai-capability.service.js';
import { CompanionService, type CompanionLease } from '../../src/learning-companion/companion.service.js';

const OWNER = 'learner-wp5';
const CONV_ID = '11111111-1111-4111-8111-111111111111';
const ORIGIN_TURN_ID = '22222222-2222-4222-8222-222222222222';
const ORIGIN_REQ_ID = '33333333-3333-4333-8333-333333333333';
const DELEGATION_ID = '44444444-4444-4444-8444-444444444444';
const TASK_ID = '55555555-5555-4555-8555-555555555555';
const RESEARCH_REQ_ID = '66666666-6666-4666-8666-666666666666';
const COMPLETION_REQ_ID = '77777777-7777-4777-8777-777777777777';
const JOB_ID = '88888888-8888-4888-8888-888888888888';

const NOW = new Date('2026-12-01T12:00:00.000Z');
const FUTURE_7D = new Date('2026-12-08T12:00:00.000Z');
const FUTURE_30D = new Date('2026-12-31T12:00:00.000Z');
const RIGHTS_EXPIRY_2D = new Date('2026-12-03T12:00:00.000Z');

const textFirstReport = [
  '# Kiến trúc Backend cho nền tảng học TOEIC',
  '',
  'NestJS kết hợp PostgreSQL là lựa chọn cân bằng cho nhóm nhỏ cần tốc độ phát triển nhanh và kiến trúc rõ ràng [1].',
  '',
  '```ts',
  '// Code block [99] must never be treated as a citation',
  'const arr = items[2];',
  '```',
  '',
  'Đối với hàng đợi bất đồng bộ và xử lý âm thanh, Redis và Kafka giúp tách biệt tải nền hiệu quả [2].',
].join('\n');

const textFirstResult = researchResultV1Schema.parse({
  version: 1,
  status: 'COMPLETE',
  summary: 'NestJS và PostgreSQL phù hợp nhất cho MVP nền tảng TOEIC, kết hợp Redis/Kafka cho tác vụ nền [1][2].',
  reportText: textFirstReport,
  findings: [], // Empty findings is valid and normal for A2 text-first contentVersion=1!
  sources: [
    {
      evidenceId: 'ev-nestjs',
      publisherKey: 'nestjs-docs',
      title: 'NestJS Documentation',
      url: 'https://docs.nestjs.com/',
      retrievedAt: NOW.toISOString(),
      rightsRef: 'mit-docs',
    },
    {
      evidenceId: 'ev-kafka',
      publisherKey: 'apache-kafka',
      title: 'Apache Kafka Documentation',
      url: 'https://kafka.apache.org/documentation/',
      retrievedAt: NOW.toISOString(),
      rightsRef: 'apache-2',
    },
  ],
  conflicts: [],
  limitations: ['Chưa đo tải thực tế cho luồng chấm điểm audio trực tuyến.'],
  asOf: NOW.toISOString(),
  reportMeta: {
    provenanceMode: 'EVIDENCE_BACKED',
    researchMode: 'APP_BLUEPRINT',
    generatedAt: NOW.toISOString(),
  },
});

  const handoffResult = textFirstResult;
  it('prepends the SSRC structural verification disclaimer before summary in JOIN formatReplySummary', () => {
    const ssrcResult = researchResultV1Schema.parse({
      ...handoffResult,
      status: 'PARTIAL',
      summary: 'Kiểm tra cấu trúc SSRC (chưa xác minh ngữ nghĩa) đề xuất pg17.',
      reportMeta: {
        ...handoffResult.reportMeta!,
        finalizationVersion: 3,
        methodVersion: 'criterion-evidence-v2',
      },
    });
    const summary = formatReplySummary(ssrcResult, 'vi');
    expect(summary).toContain('Lưu ý kiểm tra cấu trúc (SSRC — chưa xác minh ngữ nghĩa)');
    expect(summary.indexOf('Lưu ý kiểm tra cấu trúc')).toBeLessThan(summary.indexOf('đề xuất pg17'));
  });

const evidenceList: ResearchEvidenceV1[] = [
  {
    evidenceId: 'ev-nestjs',
    sourceKind: 'EXTERNAL',
    publisherKey: 'nestjs-docs',
    normalizedUrl: 'https://docs.nestjs.com/',
    title: 'NestJS Documentation',
    locator: 'https://docs.nestjs.com/',
    retrievedAt: NOW.toISOString(),
    contentHash: 'a'.repeat(64),
    rightsRef: 'mit-docs',
    stale: false,
  },
  {
    evidenceId: 'ev-kafka',
    sourceKind: 'EXTERNAL',
    publisherKey: 'apache-kafka',
    normalizedUrl: 'https://kafka.apache.org/documentation/',
    title: 'Apache Kafka Documentation',
    locator: 'https://kafka.apache.org/documentation/',
    retrievedAt: NOW.toISOString(),
    contentHash: 'b'.repeat(64),
    rightsRef: 'apache-2',
    rightsExpiry: RIGHTS_EXPIRY_2D.toISOString(),
    stale: false,
  },
];

function createHandoffPrisma(overrides?: Partial<any>) {
  const resultHash = serviceBodyHash(textFirstResult);
  const task: any = {
    id: TASK_ID,
    ownerId: OWNER,
    requestId: RESEARCH_REQ_ID,
    requestHash: 'c'.repeat(64),
    parentRequestId: COMPLETION_REQ_ID,
    conversationId: CONV_ID,
    delegationId: DELEGATION_ID,
    status: 'COMPLETED',
    phase: 'TERMINAL',
    writerGeneration: 5,
    revision: 4,
    backgroundRevision: 1,
    workflowEpoch: 1,
    profileVersion: 'deepseek-v4-flash-v1',
    termsVersion: 'research-terms-v1',
    policyVersion: 'research-policy-v1',
    sourcePolicyVersion: 'publisher-v1',
    input: {
      requestId: RESEARCH_REQ_ID,
      goal: 'Nghiên cứu kiến trúc backend cho nền tảng học TOEIC',
      seeds: [],
      language: 'vi',
      consent: { accepted: true, profileVersion: 'deepseek-v4-flash-v1', termsVersion: 'research-terms-v1' },
    },
    evidence: evidenceList,
    result: textFirstResult,
    resultHash,
    handoff: null,
    handoffStatus: 'PENDING',
    handoffRevision: 0,
    deliveryReason: null,
    usageJournal: {
      version: 2,
      engine: 'LANGGRAPH_V2',
      quality: { contentVersion: 1, reviewReportHash: 'd'.repeat(64) }, // Pre-numbering draft hash differs from final reportTextHash!
    },
    deadlineAt: new Date(NOW.getTime() - 60 * 60_000), // 30m inference window ALREADY expired!
    deliveryUntil: FUTURE_7D, // Local delivery window still valid!
    workingExpiresAt: FUTURE_7D,
    metadataExpiresAt: FUTURE_30D,
    acceptedAt: new Date(NOW.getTime() - 90 * 60_000),
    updatedAt: new Date(NOW.getTime() - 40 * 60_000),
    ...overrides?.task,
  };

  const conversation: any = {
    id: CONV_ID,
    ownerId: OWNER,
    revision: 2,
    nextSequence: 2,
    status: 'ACTIVE',
    payloadExpiresAt: new Date('2026-12-20T12:00:00.000Z'), // Conversation outlives child payload/rights!
    metadataExpiresAt: FUTURE_30D,
    ...overrides?.conversation,
  };

  const delegation: any = {
    id: DELEGATION_ID,
    ownerId: OWNER,
    conversationId: CONV_ID,
    originTurnId: ORIGIN_TURN_ID,
    originRequestId: ORIGIN_REQ_ID,
    completionRequestId: COMPLETION_REQ_ID,
    ...overrides?.delegation,
  };

  const authority: any = {
    id: 'ai',
    generation: 5,
    state: 'ACTIVE',
    ...overrides?.authority,
  };

  const turns = new Map<string, any>([
    [
      ORIGIN_REQ_ID,
      {
        id: ORIGIN_TURN_ID,
        conversationId: CONV_ID,
        ownerId: OWNER,
        requestId: ORIGIN_REQ_ID,
        sequence: 1,
        input: { text: 'Nghiên cứu kiến trúc backend cho nền tảng học TOEIC' },
        result: { researchDelegationRef: { delegationId: DELEGATION_ID } },
      },
    ],
  ]);

  const tx: any = {
    $queryRaw: vi.fn(async () => [{ id: 'locked' }]),
    aiRuntimeAuthority: { findUnique: vi.fn(async () => authority) },
    researchTask: {
      findUnique: vi.fn(async () => task),
      updateMany: vi.fn(async ({ where, data }: any) => {
        if (where.handoffStatus && task.handoffStatus !== where.handoffStatus) return { count: 0 };
        if (where.handoffRevision !== undefined && task.handoffRevision !== where.handoffRevision) return { count: 0 };
        Object.assign(task, {
          ...data,
          handoffRevision: data.handoffRevision?.increment
            ? task.handoffRevision + data.handoffRevision.increment
            : task.handoffRevision,
        });
        return { count: 1 };
      }),
    },
    researchDelegation: {
      findUnique: vi.fn(async ({ where }: any) => (where.id === delegation.id ? delegation : null)),
    },
    learningCompanionConversation: {
      findUnique: vi.fn(async () => conversation),
      update: vi.fn(async ({ data }: any) => {
        if (data.nextSequence?.increment) conversation.nextSequence += data.nextSequence.increment;
        if (data.revision?.increment) conversation.revision += data.revision.increment;
        return conversation;
      }),
    },
    learningCompanionTurn: {
      findUnique: vi.fn(async ({ where }: any) => turns.get(where.ownerId_requestId.requestId) ?? null),
      create: vi.fn(async ({ data }: any) => {
        turns.set(data.requestId, data);
        return data;
      }),
    },
  };

  const prisma: any = {
    ...tx,
    $transaction: vi.fn(async (fn: any) => fn(tx)),
  };

  return { prisma, task, conversation, delegation, authority, turns };
}

describe('WP5 Durable text-first delivery, representation dispatch & UC1/UC3 boundary', () => {
  it('delivers text-first contentVersion=1 report with findings=[], no reportDocument, distinct completionRequestId, exact UTF-16 excerpts, and clamped rights TTL', async () => {
    const { prisma, task, turns } = createHandoffPrisma();
    const service = new ResearchHandoffService(prisma);
    const job: AiBackgroundJobV3 = {
      schemaVersion: 3,
      jobId: JOB_ID,
      kind: 'JOIN_RESEARCH',
      targetId: TASK_ID,
      targetRevision: 4,
      deliveryRevision: 1,
      writerGeneration: 5,
      workflowEpoch: 1,
      profileVersion: 'deepseek-v4-flash-v1',
      expiresAt: FUTURE_7D.toISOString(),
    };

    // Succeeds even though 30m model-dispatch window (task.deadlineAt) already passed!
    const disposition = await service.joinResearch(job, NOW);
    expect(disposition).toBe('JOINED');
    expect(task.handoffStatus).toBe('JOINED');
    expect(task.handoff.usedFindingIds).toEqual([]);
    const rowLockOrder = prisma.$queryRaw.mock.calls
      .map(([query]: [TemplateStringsArray]) => query.join(''))
      .filter((query: string) => query.includes('FOR UPDATE'))
      .map((query: string) => query.match(/FROM (\w+)/u)?.[1])
      .filter(Boolean);
    expect(rowLockOrder.slice(0, 3)).toEqual([
      'ai_runtime_authorities',
      'learning_companion_conversations',
      'research_tasks',
    ]);

    // Origin turn untouched; distinct completion turn created with completionRequestId !== originRequestId
    expect(turns.size).toBe(2);
    const originTurn = turns.get(ORIGIN_REQ_ID);
    expect(originTurn.input.text).toBe('Nghiên cứu kiến trúc backend cho nền tảng học TOEIC');

    const completionTurn = turns.get(COMPLETION_REQ_ID);
    expect(completionTurn).toBeDefined();
    expect(completionTurn.sequence).toBe(2);
    expect(completionTurn.input).toMatchObject({
      kind: 'RESEARCH_RESULT',
      originTurnId: ORIGIN_TURN_ID,
      delegationId: DELEGATION_ID,
      researchTaskId: TASK_ID,
    });
    // UC3 boundary: new UC1 completion turn does NOT populate legacy result.researchHandoff!
    expect(completionTurn.result.researchHandoff).toBeUndefined();
    expect(completionTurn.result.answer.blocks[0].text).toBe('Báo cáo nghiên cứu đã sẵn sàng.');

    // Clamped payloadExpiresAt to earliest evidence rightsExpiry (2d < 7d < 20d conversation!)
    expect(completionTurn.payloadExpiresAt.toISOString()).toBe(RIGHTS_EXPIRY_2D.toISOString());

    // Validate typed presentation + exact UTF-16 excerpts + original source numbering (code block [99] ignored!)
    const pres = companionTurnPresentationV1Schema.parse(completionTurn.result.presentation);
    expect(pres.kind).toBe('RESEARCH_RESULT');
    if (pres.kind === 'RESEARCH_RESULT') {
      expect(pres.artifact.representation.kind).toBe('TEXT_REPORT');
      if (pres.artifact.representation.kind === 'TEXT_REPORT') {
        expect(pres.artifact.representation.contentVersion).toBe(1);
        expect(pres.artifact.representation.reportTextHash).toBe(serviceBodyHash(textFirstReport));
      }
      expect(pres.knowledgePacket.content.kind).toBe('TEXT_REPORT');
      if (pres.knowledgePacket.content.kind === 'TEXT_REPORT') {
        expect(pres.knowledgePacket.content.excerpts.length).toBeGreaterThanOrEqual(2);
        for (const ex of pres.knowledgePacket.content.excerpts) {
          expect(textFirstReport.slice(ex.startUtf16, ex.endUtf16)).toBe(ex.text);
        }
      }
      expect(pres.knowledgePacket.sources.map((s) => s.number)).toEqual([1, 2]);
    }

    // Duplicate JOIN is idempotent -> still exactly 1 completion turn
    expect(await service.joinResearch(job, NOW)).toBe('JOINED');
    expect(turns.size).toBe(2);
  });

  it('supports local-only current-generation JOIN delivery rebind without mutating terminal task.writerGeneration', async () => {
    const { prisma, task } = createHandoffPrisma({
      task: { writerGeneration: 4 }, // Executed under old generation 4
      authority: { generation: 5, state: 'ACTIVE' }, // Current authority is generation 5
    });
    const service = new ResearchHandoffService(prisma);
    const rebindJob: AiBackgroundJobV3 = {
      schemaVersion: 3,
      jobId: JOB_ID,
      kind: 'JOIN_RESEARCH',
      targetId: TASK_ID,
      targetRevision: 4,
      deliveryRevision: 1,
      writerGeneration: 5, // Current authority generation
      workflowEpoch: 1,
      profileVersion: 'deepseek-v4-flash-v1',
      expiresAt: FUTURE_7D.toISOString(),
    };

    const disposition = await service.joinResearch(rebindJob, NOW);
    expect(disposition).toBe('JOINED');
    // Original execution generation untouched!
    expect(task.writerGeneration).toBe(4);
  });

  it('does not permanently reject pending artifact on early out-of-order JOIN before T4 commits', async () => {
    const { prisma, task } = createHandoffPrisma({
      task: { status: 'SYNTHESIZING', result: null, resultHash: null, handoffStatus: 'PENDING' },
    });
    const service = new ResearchHandoffService(prisma);
    const job: AiBackgroundJobV3 = {
      schemaVersion: 3,
      jobId: JOB_ID,
      kind: 'JOIN_RESEARCH',
      targetId: TASK_ID,
      targetRevision: 4,
      deliveryRevision: 1,
      writerGeneration: 5,
      workflowEpoch: 1,
      profileVersion: 'deepseek-v4-flash-v1',
      expiresAt: FUTURE_7D.toISOString(),
    };

    expect(await service.joinResearch(job, NOW)).toBe('RETRY_REQUIRED');
    expect(task.handoffStatus).toBe('PENDING');
  });

  it('rejects tampered resultHash safely and ignores code-block/unknown citation numbers', async () => {
    expect(extractValidCitationNumbers('Valid [1] and `code [2]` and [99] and [link](https://x.com)', 2)).toEqual([1]);

    const { prisma, task } = createHandoffPrisma({
      task: { resultHash: 'f'.repeat(64) }, // Corrupted hash!
    });
    const service = new ResearchHandoffService(prisma);
    const job: AiBackgroundJobV3 = {
      schemaVersion: 3,
      jobId: JOB_ID,
      kind: 'JOIN_RESEARCH',
      targetId: TASK_ID,
      targetRevision: 4,
      deliveryRevision: 1,
      writerGeneration: 5,
      workflowEpoch: 1,
      profileVersion: 'deepseek-v4-flash-v1',
      expiresAt: FUTURE_7D.toISOString(),
    };
    expect(await service.joinResearch(job, NOW)).toBe('REJECTED');
    expect(task.deliveryReason).toBe('INTEGRITY_FAILURE');
  });

  it('formatReplySummary uses text-first branch and preserves original numbered citations without cutting markers', () => {
    const summary = formatReplySummary(textFirstResult, 'vi');
    expect(summary).toContain('[1] [NestJS Documentation](https://docs.nestjs.com/)');
    expect(summary).toContain('[2] [Apache Kafka Documentation](https://kafka.apache.org/documentation/)');
    expect(summary.length).toBeLessThanOrEqual(4_000);
  });

  it('rebindStrandedResearchJoin enqueues idempotent current-generation JOIN without touching task generation', async () => {
    const outboxRows = new Map<string, any>();
    const { prisma, task } = createHandoffPrisma({
      task: { writerGeneration: 4 },
      authority: { generation: 5, state: 'ACTIVE' },
    });
    prisma.aiAgentJobOutbox = {
      findUnique: vi.fn(async ({ where }: any) => outboxRows.get(where.dedupeKey) ?? null),
      createMany: vi.fn(async ({ data }: any) => {
        const items = Array.isArray(data) ? data : [data];
        let count = 0;
        for (const item of items) {
          if (!outboxRows.has(item.dedupeKey)) {
            outboxRows.set(item.dedupeKey, { deliveryRevision: 1, ...item });
            count += 1;
          }
        }
        return { count };
      }),
    };

    const first = await rebindStrandedResearchJoin(prisma, TASK_ID, NOW, 'trace-rebind');
    expect(first.rebound).toBe(true);
    expect(first.jobId).toBeTruthy();
    expect(task.writerGeneration).toBe(4);
    expect(outboxRows.size).toBe(1);

    // Calling again is idempotent
    const second = await rebindStrandedResearchJoin(prisma, TASK_ID, NOW, 'trace-rebind');
    expect(second.rebound).toBe(true);
    expect(second.jobId).toBe(first.jobId);
    expect(outboxRows.size).toBe(1);
  });

  it('rejects marker contentVersion=1 paired with canonical document without reportText', () => {
    const badResult = researchResultV1Schema.parse({
      ...textFirstResult,
      reportText: undefined,
      reportDocument: {
        version: 1,
        language: 'vi',
        title: 'Legacy',
        summary: 'Summary',
        summaryAssertionIds: ['a1'],
        disposition: 'REPORT',
        sections: [{ sectionId: 's1', title: 'Intro', goalIds: ['g1'], blocks: [{ kind: 'PARAGRAPH', text: 'Body', assertionIds: ['a1'] }] }],
        assertions: [{ kind: 'ASSUMPTION', assertionId: 'a1', assumptionId: 'as1', text: 'Assumed', goalIds: ['g1'], basis: 'USER' }],
        assumptions: ['as1'],
        materialLimitations: [],
      },
    });
    expect(() =>
      buildResearchArtifactRef({
        taskId: TASK_ID,
        workflowEpoch: 1,
        result: badResult,
        resultHash: serviceBodyHash(badResult),
        createdAt: NOW,
        payloadExpiresAt: FUTURE_7D,
        qualityContentVersion: 1,
      }),
    ).toThrow();
  });

  it('WP4: decouples Kafka ACK for RUN_RESEARCH, aborts & drains onModuleDestroy, and rejects expired permitValidUntil in CPM fence', async () => {
    const runJob: AiBackgroundJobV3 = {
      schemaVersion: 3,
      jobId: JOB_ID,
      kind: 'RUN_RESEARCH',
      targetId: TASK_ID,
      targetRevision: 1,
      deliveryRevision: 1,
      writerGeneration: 5,
      workflowEpoch: 1,
      profileVersion: 'deepseek-v4-flash-v1',
      expiresAt: new Date(Date.now() + 30 * 60_000).toISOString(),
    };
    const envelope = JSON.stringify({
      event_id: `${runJob.jobId}:1`,
      event_type: 'ai.background.jobs.v2',
      schema_version: 1,
      timestamp: NOW.toISOString(),
      trace_id: 'wp4-decoupled-test',
      correlation_id: runJob.targetId,
      data: runJob,
    });
    const outbox: any = {
      id: runJob.jobId,
      schemaVersion: 3,
      status: 'V3',
      deliveryRevision: 1,
      deliveryState: 'DELIVERED',
      nextAttemptAt: new Date(0),
      executionAttempts: 0,
      retryCount: 0,
      boundLeaseToken: null,
      boundWriterGeneration: null,
      job: { ...runJob },
    };
    const tx: any = {
      aiAgentJobOutbox: {
        findUnique: vi.fn(async () => outbox),
        update: vi.fn(async ({ data }: any) => Object.assign(outbox, data)),
        updateMany: vi.fn(async () => ({ count: 1 })),
      },
      aiRuntimeAuthority: {
        findUnique: vi.fn(async () => ({ state: 'ACTIVE', generation: 5, capacityRevision: 2, capacityPolicy: null })),
      },
      $queryRaw: vi.fn(async () => []),
      $executeRaw: vi.fn(async () => 1),
    };
    const prisma: any = { ...tx, $transaction: vi.fn(async (fn: any) => fn(tx)) };
    let runnerAborted = false;
    let releaseRunner!: () => void;
    const runnerStarted = new Promise<void>((resolve) => {
      releaseRunner = resolve;
    });
    const researchLease = {
      taskId: TASK_ID,
      ownerId: OWNER,
      leaseToken: 7,
      workerSlot: 1,
      writerGeneration: 5,
      workflowEpoch: 1,
      capacityRevision: 2,
      lane: 'RESEARCH' as const,
      leaseUntil: new Date(Date.now() + 120_000),
      deadlineAt: new Date(Date.now() + 30 * 60_000),
    };
    const researchTasks = {
      leaseMs: 120_000,
      policy: { leaseMs: 120_000 },
      claim: vi.fn(async () => ({ outcome: 'CLAIMED' as const, lease: researchLease })),
      releaseLease: vi.fn(async () => undefined),
      deferBackgroundClaim: vi.fn(async () => true),
      startBackgroundExecution: vi.fn(async () => ({ started: true })),
    };
    const researchRunner = {
      runClaimed: vi.fn(async (_lease: any, signal?: AbortSignal) => {
        releaseRunner();
        await new Promise<void>((resolve) => {
          if (signal?.aborted) {
            runnerAborted = true;
            resolve();
            return;
          }
          signal?.addEventListener('abort', () => {
            runnerAborted = true;
            resolve();
          });
        });
      }),
    };
    const permits = {
      reserve: vi.fn(async () => true),
      renew: vi.fn(async () => true),
      release: vi.fn(async () => undefined),
      reserveWithPolicy: vi.fn(async () => ({ acquired: true, permitValidUntil: new Date(Date.now() + 120_000) })),
      renewWithPolicy: vi.fn(async () => ({ renewed: true, permitValidUntil: new Date(Date.now() + 120_000) })),
      releaseWithPolicy: vi.fn(async () => undefined),
    };
    const worker = new BackgroundJobWorkerService(
      prisma,
      { policy: { leaseMs: 30_000, maxSlots: 2 } } as any,
      { config: { leaseMs: 30_000, maxSlots: 2 } } as any,
      { runClaimed: vi.fn() } as any,
      permits as any,
      { afterRun: vi.fn(async () => 'HANDLED') } as any,
      'worker',
      undefined,
      undefined,
      researchTasks as any,
      researchRunner as any,
    );

    // Handle returns ACK immediately without blocking on long-running researchRunner
    const ack = await worker.handle(envelope, {
      topic: 'ai.background.jobs.v2',
      partition: 0,
      offset: '10',
      decoupled: true,
    });
    expect(ack).toBe('ACK');
    await runnerStarted;
    expect(worker.getActiveResearchCount()).toBe(1);

    // Graceful shutdown aborts active research handle and drains cleanly
    await worker.onModuleDestroy();
    expect(runnerAborted).toBe(true);
    expect(worker.getActiveResearchCount()).toBe(0);
    expect(permits.releaseWithPolicy).toHaveBeenCalledTimes(1);

    // CPM markDispatched rejects expired permitValidUntil before physical send
    const cpmTx: any = {
      $queryRaw: vi.fn(async () => [{ now: NOW }]),
      aiRuntimeAuthority: { findUnique: vi.fn(async () => ({ state: 'ACTIVE', generation: 5, capacityRevision: 2 })) },
      researchTask: {
        findUnique: vi.fn(async () => ({
          id: TASK_ID,
          status: 'RUNNING',
          workflowEpoch: 1,
          leaseToken: 7,
          writerGeneration: 5,
          workerSlot: 1,
          leaseUntil: new Date(NOW.getTime() + 60_000),
          deadlineAt: new Date(NOW.getTime() + 60_000),
          usageJournal: null,
        })),
      },
      aiProviderRequest: {
        findUnique: vi.fn(async () => ({
          id: 'req-1',
          capability: 'research-text',
          callerService: 'ai-service',
          status: 'PENDING',
          dispatchGeneration: 5,
          provider: 'deepseek',
          routingSnapshot: null,
        })),
      },
      aiProviderAttempt: { updateMany: vi.fn(async () => ({ count: 1 })) },
    };
    const cpmPrisma: any = { ...cpmTx, $transaction: vi.fn(async (fn: any) => fn(cpmTx)) };
    const cpm = new AiCapabilityService(cpmPrisma, {} as any, () => NOW.getTime());
    await expect(
      (cpm as any).markDispatched(
        { id: 'req-1', capability: 'research-text', ownerResourceRef: `RESEARCH_TASK:${TASK_ID}`, dispatchGeneration: 5 },
        { id: 'att-1', attemptId: 'att-1', phase: 'GENERATE', dispatchState: 'RESERVED', reservedUsdMicros: 0n },
        5,
        {
          taskId: TASK_ID,
          workflowEpoch: 1,
          leaseToken: 7,
          lane: 'RESEARCH',
          slot: 1,
          capacityRevision: 2,
          permitValidUntil: NOW.getTime() - 1_000, // expired!
        },
      ),
    ).rejects.toThrow();
    expect(cpmTx.aiProviderAttempt.updateMany).not.toHaveBeenCalled();
  });

  it('WP5 UC3 boundary: excludes delegated RESEARCH_RESULT turns & knowledgePacket from future Companion provider prompts', async () => {
    const artifactRef = buildResearchArtifactRef({
      taskId: TASK_ID,
      workflowEpoch: 1,
      result: textFirstResult,
      resultHash: serviceBodyHash(textFirstResult),
      createdAt: NOW,
      payloadExpiresAt: new Date(Date.now() + 7 * 86400000),
      qualityContentVersion: 1,
    });
    const knowledgePacket = projectResearchKnowledge(
      { ref: artifactRef, result: textFirstResult, evidence: evidenceList, qualityContentVersion: 1 },
      { purpose: 'UC1_COMPLETION' },
    );
    const presentation = companionTurnPresentationV1Schema.parse({
      kind: 'RESEARCH_RESULT',
      originTurnId: ORIGIN_TURN_ID,
      delegationId: DELEGATION_ID,
      artifact: artifactRef,
      knowledgePacket,
      status: 'COMPLETED',
    });

    const completedResearchTurn: any = {
      id: '99999999-9999-4999-8999-999999999991',
      conversationId: CONV_ID,
      ownerId: OWNER,
      requestId: COMPLETION_REQ_ID,
      sequence: 2,
      status: 'COMPLETED',
      input: {
        kind: 'RESEARCH_RESULT',
        originTurnId: ORIGIN_TURN_ID,
        delegationId: DELEGATION_ID,
        researchTaskId: TASK_ID,
        resultStatus: 'COMPLETED',
      },
      result: {
        answer: { blocks: [{ text: 'Báo cáo nghiên cứu đã sẵn sàng.', evidence: 'GENERAL', citationRefs: [] }], groundingStatus: 'GENERAL' },
        presentation,
      },
      payloadExpiresAt: new Date(Date.now() + 7 * 86400000),
      metadataExpiresAt: new Date(Date.now() + 30 * 86400000),
      createdAt: NOW,
      updatedAt: NOW,
    };

    const currentTurnId = '99999999-9999-4999-8999-999999999992';
    const currentTurnRow: any = {
      id: currentTurnId,
      conversationId: CONV_ID,
      ownerId: OWNER,
      requestId: '99999999-9999-4999-8999-999999999993',
      requestHash: 'd'.repeat(64),
      sequence: 3,
      conversationRevision: 3,
      revision: 1,
      status: 'RUNNING',
      workerSlot: 1,
      leaseToken: 1,
      writerGeneration: 5,
      leaseUntil: new Date(Date.now() + 60_000),
      acceptedAt: new Date(),
      dispatchState: 'NOT_SENT',
      reason: null,
      payloadExpiresAt: new Date(Date.now() + 7 * 86400000),
      metadataExpiresAt: new Date(Date.now() + 30 * 86400000),
      input: { text: 'Giải thích giúp mình REST là gì nhé?' },
      result: null,
      usageJournal: null,
      conversation: {
        id: CONV_ID,
        ownerId: OWNER,
        revision: 3,
        nextSequence: 4,
        status: 'ACTIVE',
        profileVersion: 'companion-v1',
        termsVersion: 'terms-v1',
        payloadExpiresAt: new Date(Date.now() + 7 * 86400000),
        metadataExpiresAt: new Date(Date.now() + 30 * 86400000),
      },
    };

    const prisma: any = {
      $transaction: vi.fn(async (fn: any) => fn(prisma)),
      $queryRaw: vi.fn(async () => []),
      $executeRaw: vi.fn(async () => 1),
      learningCompanionTurn: {
        findUnique: vi.fn(async ({ where }: any) => (where.id === currentTurnId ? currentTurnRow : completedResearchTurn)),
        findFirst: vi.fn(async () => currentTurnRow),
        findMany: vi.fn(async (args: any) => (args?.where?.sequence?.lt ? [completedResearchTurn] : [completedResearchTurn, currentTurnRow])),
        updateMany: vi.fn(async () => ({ count: 1 })),
      },
      learningCompanionConversation: {
        findUnique: vi.fn(async () => currentTurnRow.conversation),
        findFirst: vi.fn(async () => currentTurnRow.conversation),
        update: vi.fn(async () => currentTurnRow.conversation),
      },
      researchTask: {
        findMany: vi.fn(async () => []),
      },
    };

    const generateCompanionAnswer = vi.fn(async (_input: unknown) => ({
      answer: {
        blocks: [{ text: 'REST là phong cách kiến trúc API dựa trên tài nguyên và HTTP.', evidence: 'GENERAL' as const, citationRefs: [] }],
        groundingStatus: 'GENERAL' as const,
      },
      actionDecision: { kind: 'CHAT' as const },
      usage: { inputTokens: 80, outputTokens: 40 },
      dispatch: { provider: 'gemini', model: 'scripted-test', state: 'SENT' as const },
    }));

    const companion = new CompanionService(
      prisma,
      {
        enabled: true,
        mode: 'GEMINI',
        reason: 'READY',
        policyVersion: 'policy-v1',
        profileVersion: 'companion-v1',
        termsVersion: 'terms-v1',
        turnTimeoutMs: 30_000,
        retrievalTimeoutMs: 2_000,
        leaseMs: 60_000,
        heartbeatMs: 15_000,
        workerCount: 1,
        maxPromptBytes: 100_000,
      } as any,
      { generateCompanionAnswer } as any,
      {
        retrieveCompanionKnowledge: vi.fn(async (query: string) => ({
          query,
          passages: [],
          relatedResources: [],
          retrievalReason: 'NO_MATCH' as const,
        })),
        projectCompanionAnswer: vi.fn(async (answer: any) => ({
          ...answer,
          supportingSources: [],
          relatedResources: [],
        })),
      } as any,
    );

    const lease: CompanionLease = {
      turnId: currentTurnId,
      conversationId: CONV_ID,
      ownerId: OWNER,
      requestId: currentTurnRow.requestId,
      workerSlot: 1,
      writerGeneration: 5,
      leaseToken: 1,
      leaseUntil: new Date(Date.now() + 60_000),
    };

    await companion.runClaimed(lease, new AbortController().signal, new Date(Date.now() + 60_000));
    expect(generateCompanionAnswer).toHaveBeenCalledTimes(1);
    const providerPayload = JSON.stringify(generateCompanionAnswer.mock.calls[0]?.[0] ?? {});
    expect(providerPayload).not.toContain('NestJS kết hợp PostgreSQL');
    expect(providerPayload).not.toContain('Apache Kafka Documentation');
    expect(providerPayload).not.toContain('RESEARCH_RESULT');
    expect(providerPayload).not.toContain(DELEGATION_ID);
  });

  it('discards stale out-of-order JOIN_RESEARCH without poisoning task.handoffStatus, then accepts valid JOIN', async () => {
    const { prisma, task, turns } = createHandoffPrisma();
    const service = new ResearchHandoffService(prisma);
    const baseJob: AiBackgroundJobV3 = {
      schemaVersion: 3,
      jobId: JOB_ID,
      kind: 'JOIN_RESEARCH',
      targetId: TASK_ID,
      targetRevision: 4,
      deliveryRevision: 1,
      writerGeneration: 5,
      workflowEpoch: 1,
      profileVersion: 'deepseek-v4-flash-v1',
      expiresAt: FUTURE_7D.toISOString(),
    };

    // Out-of-order stale JOIN with older targetRevision (2 instead of task.revision=4)
    const staleOutcome = await service.joinResearch({ ...baseJob, targetRevision: 2 }, NOW);
    expect(staleOutcome).toBe('REJECTED');
    expect(task.handoffStatus).toBe('PENDING');
    expect(turns.size).toBe(1);

    // Valid T4 JOIN still succeeds cleanly afterward!
    const validOutcome = await service.joinResearch(baseJob, NOW);
    expect(validOutcome).toBe('JOINED');
    expect(task.handoffStatus).toBe('JOINED');
    expect(turns.size).toBe(2);
  });
});
