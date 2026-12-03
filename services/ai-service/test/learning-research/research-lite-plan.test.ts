import { randomUUID } from 'node:crypto';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  alignAdaptivePlanToAcceptedBrief,
  buildResearchLitePlan,
  isResearchLiteEvidenceForTarget,
  shouldUseAdaptivePlan,
} from '../../src/learning-research/research-runner.service.js';
import {
  RESEARCH_QUALITY_BOUNDS_V4,
  RESEARCH_QUALITY_BOUNDS_V5,
  RESEARCH_QUALITY_BOUNDS_V6,
  RESEARCH_QUALITY_BOUNDS_V7,
  researchExecutionJournalV2Schema,
  type ResearchEvidenceV1,
  type ResearchLiteAcceptedBriefV1,
} from '@lms/types';
import { PUBLISHER_INDEX_POLICY_VERSION, PUBLISHER_INDEX_POLICY_VERSION_V2 } from '../../src/learning-research/publisher-manifest.js';
import { ResearchTaskService, buildStandaloneResearchLiteBrief, toResearchView } from '../../src/learning-research/research-task.service.js';

describe('Research Lite plan projection', () => {
  it('bounds internal subquestions while preserving the accepted long objective', () => {
    const goal = ('Compare PostgreSQL 17 and PostgreSQL 18. ' + 'Explain queue locking conditions. '.repeat(16)).trim();
    const accepted: ResearchLiteAcceptedBriefV1 = { version: 1, packetHash: 'a'.repeat(64),
      goal, language: 'en', focusQuestions: [], constraints: [] };
    const plan = buildResearchLitePlan(accepted, ['postgresql-docs']);
    expect(plan.brief?.objective).toBe(goal);
    expect(plan.brief?.goals[0]?.question).toBe(goal.slice(0, 500));
    expect(plan.subQuestions[0]?.question).toBe(goal.slice(0, 400));
  });

  it('preserves tail decision criteria across 400, 401, 500, and 2000-char Vietnamese goals in brief and retrieval queries', () => {
    const tailCriterion = 'Tiêu chí bắt buộc: kiểm tra khóa tệp WAL trên NAS qua NFS và cơ chế shared-memory.';
    const padding = 'Bối cảnh triển khai hệ thống học trực tuyến nhiều dịch vụ với yêu cầu ghi log bền vững và khả năng phục hồi khi khởi động lại. ';
    const makeGoal = (targetLen: number) => {
      const prefix = 'Đánh giá SQLite WAL cho dịch vụ nhiều máy chủ. ';
      const needed = Math.max(0, targetLen - prefix.length - tailCriterion.length);
      const mid = padding.repeat(Math.ceil(needed / padding.length)).slice(0, needed);
      return `${prefix}${mid}${tailCriterion}`.slice(0, targetLen);
    };

    for (const length of [400, 401, 500, 2_000]) {
      const goal = makeGoal(length);
      expect(goal.length).toBe(length);
      const brief = buildStandaloneResearchLiteBrief({
        requestId: randomUUID(),
        goal,
        seeds: [],
        language: 'vi',
        consent: { termsVersion: 't1', profileVersion: 'p1', accepted: true },
      });
      expect(brief.goal).toBe(goal);
      const plan = buildResearchLitePlan(brief, ['sqlite-docs']);
      expect(plan.brief?.objective).toBe(goal);
      expect(plan.subQuestions.every((q) => q.question.length <= 400)).toBe(true);
      expect(plan.brief?.goals.every((g) => g.question.length <= 500)).toBe(true);
      const allGoalText = plan.brief?.goals.map((g) => g.question).join(' ') ?? '';
      expect(allGoalText).toContain('shared-memory');
      expect(allGoalText).toContain('WAL');
      const allQueriesText = plan.queries.join(' ');
      expect(allQueriesText.toLowerCase()).toContain('shared-memory');
      expect(allQueriesText.toLowerCase()).toContain('nas');
    }
  });

  it('builds discovery queries from the consented brief without a model-written plan', () => {
    const accepted: ResearchLiteAcceptedBriefV1 = {
      version: 1,
      packetHash: 'a'.repeat(64),
      goal: 'Compare NestJS with Spring Boot for an online learning platform',
      language: 'en',
      focusQuestions: [
        'Compare architecture and scaling trade-offs',
        'What operational pilot should a small team run?',
      ],
      constraints: [{ text: 'Prefer official documentation', basis: 'USER_PROVIDED' }],
    };

    const plan = buildResearchLitePlan(accepted, ['nestjs-docs', 'spring-boot-docs', 'nodejs-docs']);

    expect(plan.researchMode).toBe('TECH_DECISION');
    expect(plan.brief?.objective).toBe(accepted.goal);
    expect(plan.brief?.language).toBe(accepted.language);
    expect(plan.brief?.goals.map((goal) => goal.question)).toEqual(accepted.focusQuestions);
    expect(plan.queries).toHaveLength(4);
    expect(plan.brief?.targets?.map((target) => target.name)).toEqual(['NestJS', 'Spring Boot']);
    expect(plan.queries.every((query) => /NestJS|Spring Boot/u.test(query))).toBe(true);
    expect(plan.publisherFamilies.every((family) => ['nestjs-docs', 'spring-boot-docs', 'nodejs-docs'].includes(family))).toBe(true);
    expect(plan.clarificationNeeded).toBe(false);
  });

  it('binds Node.js through the approved publisher label and rejects unrelated evidence', () => {
    const accepted: ResearchLiteAcceptedBriefV1 = {
      version: 1,
      packetHash: 'b'.repeat(64),
      goal: 'Explain Node.js AsyncLocalStorage versus manual context propagation',
      language: 'en',
      focusQuestions: ['When should an online learning service use AsyncLocalStorage?'],
      constraints: [],
    };
    const plan = buildResearchLitePlan(accepted, ['nodejs-docs', 'postgresql-docs']);
    const target = plan.brief?.targets?.[0];

    expect(plan.brief?.targets?.map((item) => item.name)).toEqual(['Node.js']);
    expect(plan.publisherFamilies).toEqual(['nodejs-docs']);
    expect(target).toBeDefined();
    expect(isResearchLiteEvidenceForTarget({
      publisherKey: 'postgresql-docs', title: 'PostgreSQL connection pooling', excerpt: 'Connections and pooling.',
    } as ResearchEvidenceV1, target!, ['nodejs-docs', 'postgresql-docs'])).toBe(false);
  });

  it('keeps a mentioned transport as context instead of making it a second comparison target', () => {
    const accepted: ResearchLiteAcceptedBriefV1 = {
      version: 1,
      packetHash: 'c'.repeat(64),
      goal: 'Explain how NestJS uses Kafka transport in an online learning platform',
      language: 'en',
      focusQuestions: ['How should the service operate NestJS microservices with Kafka transport?'],
      constraints: [],
    };
    const plan = buildResearchLitePlan(accepted, ['nestjs-docs', 'nestjs-site-docs', 'kafka-docs']);

    expect(plan.brief?.targets?.map((item) => item.name)).toEqual(['NestJS']);
    expect(plan.publisherFamilies).toEqual(['nestjs-docs', 'nestjs-site-docs']);
  });

  it('honors explicit comparison scope in a confirmed focus question when the goal is broader', () => {
    const accepted: ResearchLiteAcceptedBriefV1 = {
      version: 1,
      packetHash: 'd'.repeat(64),
      goal: 'Help choose a message broker for an online learning service',
      language: 'en',
      focusQuestions: ['Compare Kafka and RabbitMQ acknowledgement and prefetch behavior'],
      constraints: [],
    };
    const plan = buildResearchLitePlan(accepted, ['kafka-docs', 'rabbitmq-docs']);

    expect(plan.brief?.targets?.map((item) => item.name)).toEqual(['Apache Kafka', 'RabbitMQ']);
    expect(plan.publisherFamilies).toEqual(['kafka-docs', 'rabbitmq-docs']);
  });

  it('recognizes Vietnamese comparison intent in the confirmed focus question', () => {
    const accepted: ResearchLiteAcceptedBriefV1 = {
      version: 1,
      packetHash: 'e'.repeat(64),
      goal: 'Chọn framework cho một nền tảng học trực tuyến',
      language: 'vi',
      focusQuestions: ['Đối chiếu NestJS với Spring Boot về khả năng vận hành'],
      constraints: [],
    };
    const plan = buildResearchLitePlan(accepted, ['nestjs-docs', 'spring-boot-docs']);

    expect(plan.brief?.targets?.map((item) => item.name)).toEqual(['NestJS', 'Spring Boot']);
    expect(plan.publisherFamilies).toEqual(['nestjs-docs', 'spring-boot-docs']);
  });

  it('finds both subjects after introductory wording in the accepted Vietnamese goal', () => {
    const accepted: ResearchLiteAcceptedBriefV1 = {
      version: 1,
      packetHash: 'f'.repeat(64),
      goal: 'Nghiên cứu chuyên sâu và so sánh NestJS với Spring Boot trong việc xây dựng hệ thống microservices cho nền tảng học tập trực tuyến. Phân tích kiến trúc, hiệu năng, khả năng mở rộng và hệ sinh thái. Đưa ra khuyến nghị dựa trên tài liệu chính thức và các nguồn đáng tin cậy.',
      language: 'vi',
      focusQuestions: ['Phân tích khả năng vận hành và đưa ra khuyến nghị.'],
      constraints: [],
    };
    const plan = buildResearchLitePlan(accepted, ['nestjs-docs', 'spring-boot-docs']);

    expect(plan.brief?.targets?.map((item) => item.name)).toEqual(['NestJS', 'Spring Boot']);
    expect(plan.publisherFamilies).toEqual(['nestjs-docs', 'spring-boot-docs']);
  });

  it('finds both subjects after introductory comparison wording in a broker goal', () => {
    const accepted: ResearchLiteAcceptedBriefV1 = {
      version: 1,
      packetHash: '1'.repeat(64),
      goal: 'Hãy đối chiếu tài liệu chính thức và so sánh Kafka với RabbitMQ cho hệ thống event-driven.',
      language: 'vi',
      focusQuestions: ['Phân tích acknowledgement và prefetch.'],
      constraints: [],
    };
    const plan = buildResearchLitePlan(accepted, ['kafka-docs', 'rabbitmq-docs']);

    expect(plan.brief?.targets?.map((item) => item.name)).toEqual(['Apache Kafka', 'RabbitMQ']);
    expect(plan.publisherFamilies).toEqual(['kafka-docs', 'rabbitmq-docs']);
  });

  it('finds both subjects in English research-and-compare wording', () => {
    const accepted: ResearchLiteAcceptedBriefV1 = {
      version: 1,
      packetHash: '3'.repeat(64),
      goal: 'Research and compare NestJS with Spring Boot for building online learning microservices.',
      language: 'en',
      focusQuestions: ['What operating trade-offs should a small team test?'],
      constraints: [],
    };
    const plan = buildResearchLitePlan(accepted, ['nestjs-docs', 'spring-boot-docs']);

    expect(plan.brief?.targets?.map((item) => item.name)).toEqual(['NestJS', 'Spring Boot']);
    expect(plan.publisherFamilies).toEqual(['nestjs-docs', 'spring-boot-docs']);
  });

  it('tries focused comparison wording when the goal mentions comparison without naming two supported targets', () => {
    const accepted: ResearchLiteAcceptedBriefV1 = {
      version: 1,
      packetHash: '2'.repeat(64),
      goal: 'Nghiên cứu và so sánh các message broker phổ biến.',
      language: 'vi',
      focusQuestions: ['Compare Kafka and RabbitMQ for consumer acknowledgements.'],
      constraints: [],
    };
    const plan = buildResearchLitePlan(accepted, ['kafka-docs', 'rabbitmq-docs']);

    expect(plan.brief?.targets?.map((item) => item.name)).toEqual(['Apache Kafka', 'RabbitMQ']);
    expect(plan.publisherFamilies).toEqual(['kafka-docs', 'rabbitmq-docs']);
  });

  describe('Standalone & Delegated V6 Lite unification', () => {
    afterEach(() => vi.unstubAllEnvs());

    it('admits Standalone deepseek tasks with V6 Lite bounds, publisher-index-v2, and deterministic brief without delegation', async () => {
      vi.stubEnv('NODE_ENV', 'development');
      vi.stubEnv('NEXEDU_RESEARCH_QUALITY_ENABLED', 'true');
      vi.stubEnv('NEXEDU_RESEARCH_V2_ENABLED', 'true');
      vi.stubEnv('NEXEDU_RESEARCH_GRAPH_ENABLED', 'true');
      const createdRows: Array<Record<string, unknown>> = [];
      let storedOutboxJob: { id: string; job: unknown } | null = null;
      const prismaMock = {
        $transaction: vi.fn(async (cb: (tx: unknown) => Promise<unknown>) =>
          cb({
            $executeRaw: vi.fn(async () => 1),
            aiRuntimeAuthority: { findUnique: vi.fn(async () => ({ generation: 1, state: 'ACTIVE' })) },
            researchTask: {
              findUnique: vi.fn(async () => null),
              findFirst: vi.fn(async () => null),
              findMany: vi.fn(async () => []),
              count: vi.fn(async () => 0),
              create: vi.fn(async ({ data }: { data: Record<string, unknown> }) => {
                const row = {
                  id: randomUUID(),
                  ownerId: data.ownerId,
                  requestId: data.requestId,
                  requestHash: data.requestHash,
                  conversationId: data.conversationId,
                  delegationId: data.delegationId ?? null,
                  status: data.status,
                  phase: data.phase,
                  revision: 1,
                  backgroundRevision: 1,
                  writerGeneration: 1,
                  workflowEpoch: 1,
                  profileVersion: data.profileVersion,
                  termsVersion: data.termsVersion,
                  sourcePolicyVersion: data.sourcePolicyVersion,
                  handoffStatus: data.handoffStatus,
                  handoffRevision: 0,
                  input: data.input,
                  result: null,
                  handoff: null,
                  reason: null,
                  usageJournal: data.usageJournal,
                  workingExpiresAt: data.workingExpiresAt,
                  acceptedAt: new Date(),
                  updatedAt: new Date(),
                  deadlineAt: data.deadlineAt,
                };
                createdRows.push(row);
                return row;
              }),
            },
            aiAgentJobOutbox: {
              createMany: vi.fn(async ({ data }: { data: { id: string; job: unknown } }) => {
                storedOutboxJob = { id: data.id, job: data.job };
                return { count: 1 };
              }),
              findUnique: vi.fn(async () => storedOutboxJob),
            },
          }),
        ),
      };
      const svc = new ResearchTaskService(prismaMock as never, undefined, {
        evaluateCapabilityRoutes: vi.fn(async () => ({
          routes: [{ profile: { enabled: true, provider: 'deepseek', profileVersion: 'p-v6', termsVersion: 't-v6' }, capacityState: 'AVAILABLE' }],
        })),
      } as never);

      const view = await svc.startResearch(
        'user-standalone-v6',
        {
          requestId: randomUUID(),
          goal: 'Compare Kafka and RabbitMQ for event replay and work queues',
          additionalContext: 'Small TypeScript team',
          versionConstraint: 'Kafka 4.x',
          seeds: [],
          language: 'en',
          consent: { termsVersion: 't-v6', profileVersion: 'p-v6', accepted: true },
        },
        { traceId: 'trace-standalone-v6' },
      );

      expect(view.status).toBe('QUEUED');
      expect(view.conversationId).toBeNull();
      expect(view.handoffStatus).toBe('NONE');
      expect(createdRows).toHaveLength(1);
      const saved = createdRows[0]!;
      expect(saved.delegationId).toBeNull();
      expect(saved.sourcePolicyVersion).toBe(PUBLISHER_INDEX_POLICY_VERSION_V2);
      const journal = researchExecutionJournalV2Schema.parse(saved.usageJournal);
      expect(journal.boundsVersion).toBe(RESEARCH_QUALITY_BOUNDS_V7.boundsVersion);
      expect(journal.quality?.finalizationVersion).toBe(3);
      expect(journal.quality?.researchLiteBrief?.goal).toBe('Compare Kafka and RabbitMQ for event replay and work queues');
      expect(journal.quality?.researchLiteBrief?.constraints.map((c) => c.text)).toEqual([
        'Small TypeScript team',
        'Version: Kafka 4.x',
      ]);
      const plan = buildResearchLitePlan(journal.quality!.researchLiteBrief!, ['kafka-docs', 'rabbitmq-docs']);
      expect(plan.brief?.targets?.map((t) => t.name)).toEqual(['Apache Kafka', 'RabbitMQ']);
    });

    it('preserves historical V4 and V5 task decode/readback without modifying legacy fields', () => {
      const now = new Date();
      for (const [bounds, finalizationVersion] of [
        [RESEARCH_QUALITY_BOUNDS_V4, 1],
        [RESEARCH_QUALITY_BOUNDS_V5, 2],
      ] as const) {
        const journal = researchExecutionJournalV2Schema.parse({
          version: 2,
          engine: 'LANGGRAPH_V2',
          boundsVersion: bounds.boundsVersion,
          qualityVersion: 1,
          quality: { bounds, contentVersion: 1, finalizationVersion },
          taskWorkflowEpoch: 1,
          cursor: 'SYNTHESIZE',
          asOf: now.toISOString(),
        });
        const view = toResearchView({
          id: randomUUID(),
          requestId: randomUUID(),
          conversationId: finalizationVersion === 2 ? randomUUID() : null,
          status: 'QUEUED',
          phase: 'QUEUED',
          revision: 3,
          workflowEpoch: 1,
          handoffStatus: finalizationVersion === 2 ? 'PENDING' : 'NONE',
          handoffRevision: finalizationVersion === 2 ? 1 : 0,
          input: {
            requestId: randomUUID(),
            goal: 'Legacy V4/V5 compatibility check',
            seeds: [],
            language: 'vi',
            consent: { termsVersion: 'v1', profileVersion: 'p1', accepted: true },
          },
          result: null,
          handoff: null,
          usageJournal: journal,
          reason: null,
          acceptedAt: new Date(now.getTime() - 60_000),
          updatedAt: now,
          deadlineAt: new Date(now.getTime() + 60_000),
        }, now);
        expect(view.status).toBe('QUEUED');
        expect(view.goal).toBe('Legacy V4/V5 compatibility check');
        expect(buildStandaloneResearchLiteBrief({
          requestId: randomUUID(),
          goal: 'Short standalone query',
          seeds: [],
          language: 'vi',
          consent: { termsVersion: 'v1', profileVersion: 'p1', accepted: true },
        }).focusQuestions).toEqual([]);
      }
    });

    it('uses Fast Path for simple single-target queries and Adaptive PLAN for comparisons or unmatched topics', () => {
      const simpleBrief = buildStandaloneResearchLiteBrief({
        requestId: randomUUID(),
        goal: 'PostgreSQL JSON_TABLE syntax',
        seeds: [],
        language: 'en',
        consent: { termsVersion: 't1', profileVersion: 'p1', accepted: true },
      });
      const simplePlan = buildResearchLitePlan(simpleBrief, ['postgresql-docs', 'mdn-docs']);
      expect(shouldUseAdaptivePlan(simpleBrief, simplePlan, {}, ['postgresql-docs', 'mdn-docs'])).toBe(false);

      const comparisonBrief = buildStandaloneResearchLiteBrief({
        requestId: randomUUID(),
        goal: 'So sánh Floating UI và MDN CSS Anchor Positioning cho popover có overflow clipping',
        seeds: [],
        language: 'vi',
        consent: { termsVersion: 't1', profileVersion: 'p1', accepted: true },
      });
      const comparisonPlan = buildResearchLitePlan(comparisonBrief, ['floating-ui-docs', 'mdn-docs']);
      expect(shouldUseAdaptivePlan(comparisonBrief, comparisonPlan, {}, ['floating-ui-docs', 'mdn-docs'])).toBe(true);

      const unmatchedBrief = buildStandaloneResearchLiteBrief({
        requestId: randomUUID(),
        goal: 'CSS Anchor Positioning fallback',
        seeds: [],
        language: 'en',
        consent: { termsVersion: 't1', profileVersion: 'p1', accepted: true },
      });
      const unmatchedPlan = buildResearchLitePlan(unmatchedBrief, ['floating-ui-docs', 'mdn-docs']);
      expect(shouldUseAdaptivePlan(unmatchedBrief, unmatchedPlan, {}, ['floating-ui-docs', 'mdn-docs'])).toBe(true);
    });

    it('matches topicHints in isResearchLiteEvidenceForTarget and preserves focusQuestions in alignAdaptivePlanToAcceptedBrief', () => {
      expect(isResearchLiteEvidenceForTarget({
        publisherKey: 'mdn-docs',
        title: 'Using CSS anchor positioning',
        excerpt: 'Anchor positioning allows elements to be tethered.',
      } as ResearchEvidenceV1, { targetId: 'advisor-target-2', name: 'CSS Anchor Positioning' }, ['mdn-docs'])).toBe(true);

      const longGoal = ('So sánh DuckDB và Apache DataFusion về spill-to-disk. '
        + 'Cần phân tích cấu hình memory_limit, temp_directory và MemoryPool cho dữ liệu Parquet lớn. '.repeat(12)).trim();
      const longBrief = buildStandaloneResearchLiteBrief({
        requestId: randomUUID(),
        goal: longGoal,
        seeds: [],
        language: 'vi',
        consent: { termsVersion: 't1', profileVersion: 'p1', accepted: true },
      });
      expect(longBrief.focusQuestions.length).toBeGreaterThan(1);
      const rawPlan = buildResearchLitePlan({
        version: 1, packetHash: longBrief.packetHash, goal: longGoal, language: 'vi', focusQuestions: [], constraints: [],
      }, ['duckdb-docs', 'datafusion-docs']);
      const aligned = alignAdaptivePlanToAcceptedBrief(rawPlan, longBrief);
      expect(aligned.brief?.objective).toBe(longBrief.goal);
      expect(aligned.brief?.goals.map(g => g.question)).toEqual(longBrief.focusQuestions);
      expect(aligned.brief?.queryPlan.length).toBeLessThanOrEqual(RESEARCH_QUALITY_BOUNDS_V7.maxQueries);
    });
  });
});
