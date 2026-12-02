import { randomUUID } from 'node:crypto';
import {
  researchResultV1Schema,
  type ResearchEvidenceV1,
  type ResearchResultV1,
} from '@lms/types';

export type StubBehaviorMode =
  | 'SUCCESS_TEXT_FIRST'
  | 'SUCCESS_PARTIAL'
  | 'NOT_SENT'
  | 'SENT_TIMEOUT_UNKNOWN'
  | 'LATE_RESPONSE'
  | 'QUOTA_COOLDOWN'
  | 'MALFORMED_SCHEMA';

export interface RecordedPhysicalCall {
  physicalCallId: string;
  requestId: string;
  taskId: string;
  phase: 'PLAN' | 'ANALYZE' | 'SYNTHESIZE' | 'COMPANION';
  mode: StubBehaviorMode;
  certainty: 'SENT' | 'UNKNOWN';
  startedAt: string;
  settledAt: string | null;
}

export class ProviderStubError extends Error {
  constructor(
    public readonly code: string,
    public readonly certainty: 'NOT_SENT' | 'SENT' | 'UNKNOWN',
    public readonly statusCode = 503,
  ) {
    super(code);
    this.name = 'ProviderStubError';
  }
}

/**
 * Deterministic recording provider stub for WP7/WP8 real-infrastructure verification.
 * - Enforces liveUpstreamCalls === 0 (never contacts external provider APIs).
 * - Fails closed if constructed outside explicit test execution.
 * - Records every simulated physical dispatch with a unique call ID for accounting reconciliation.
 */
export class RecordingProviderStub {
  public liveUpstreamCalls = 0;
  private readonly behaviors = new Map<string, StubBehaviorMode>();
  private readonly physicalCalls: RecordedPhysicalCall[] = [];

  constructor(private readonly testBindingToken: string) {
    if (process.env.NODE_ENV !== 'test' && process.env.VITEST !== 'true') {
      throw new Error('PROVIDER_STUB_FORBIDDEN_OUTSIDE_TEST');
    }
    if (!testBindingToken || testBindingToken.length < 8) {
      throw new Error('PROVIDER_STUB_BINDING_REQUIRED');
    }
  }

  setBehavior(key: string, mode: StubBehaviorMode): void {
    this.behaviors.set(key, mode);
  }

  getRecordedPhysicalCalls(): readonly RecordedPhysicalCall[] {
    return [...this.physicalCalls];
  }

  assertZeroLiveUpstreamCalls(): void {
    if (this.liveUpstreamCalls !== 0) {
      throw new Error(`EXPECTED_ZERO_LIVE_UPSTREAM_CALLS_GOT_${this.liveUpstreamCalls}`);
    }
  }

  reconcileAgainstAttemptRequestIds(dbRequestIds: readonly string[]): {
    totalPhysicalCalls: number;
    unmatchedPhysicalCalls: number;
  } {
    const dbSet = new Set(dbRequestIds);
    let unmatched = 0;
    for (const call of this.physicalCalls) {
      if (!dbSet.has(call.requestId)) unmatched += 1;
    }
    return {
      totalPhysicalCalls: this.physicalCalls.length,
      unmatchedPhysicalCalls: unmatched,
    };
  }

  async executeResearchStep(request: { requestId: string; inputSchema: string; input: any; resource?: { id: string } }) {
    const evidence: ResearchEvidenceV1 = {
      evidenceId: 'ev-v4-transaction', sourceKind: 'EXTERNAL', publisherKey: 'postgresql-docs',
      normalizedUrl: 'https://www.postgresql.org/docs/16/tutorial-transactions.html',
      title: 'PostgreSQL Transactions', locator: 'Transactions', publishedAtOrVersion: '16',
      retrievedAt: new Date().toISOString(), contentHash: 'a'.repeat(64), rightsRef: 'POSTGRESQL_DOC_LICENSE',
      excerpt: 'Transactions bundle multiple steps into a single all-or-nothing operation.', stale: false,
    };
    const phase = request.inputSchema === 'research.plan.v2' ? 'PLAN'
      : request.inputSchema === 'research.analyze.v2' ? 'ANALYZE'
        : request.inputSchema === 'research.synthesize.v2' ? 'SYNTHESIZE' : undefined;
    if (!phase || request.input.repairFeedback) throw new Error('V4_STUB_UNEXPECTED_MODEL_STAGE');
    const now = new Date().toISOString();
    this.physicalCalls.push({ physicalCallId: randomUUID(), requestId: request.requestId,
      taskId: request.resource?.id ?? '', phase, mode: 'SUCCESS_TEXT_FIRST', certainty: 'SENT', startedAt: now, settledAt: now });
    const question = 'Verify transaction atomicity from the official PostgreSQL manual';
    const result = phase === 'PLAN' ? {
      version: 2, researchMode: 'GENERAL_RESEARCH', outputProfile: { includeArchitectureBlueprint: false, includeComparisonMatrix: false, includeSkillLinks: false },
      subQuestions: [{ questionId: 'goal-1', question, desiredEvidenceKind: 'MANUAL' }],
      queries: ['PostgreSQL transaction atomicity'], publisherFamilies: ['postgresql-docs'], initialActions: [], clarificationNeeded: false,
      brief: { version: 1, objective: request.input.goal, audience: 'Engineering team', language: 'en', scope: 'Transaction atomicity',
        exclusions: [], assumptions: [], deliverables: [{ deliverableId: 'report', title: 'Research report' }],
        goals: [{ goalId: 'goal-1', question, priority: 'CORE', answerCriteria: ['Explain atomicity'], evidenceNeeds: ['Official manual'], deliverableIds: ['report'] }],
        queryPlan: [{ queryId: 'query-1', goalIds: ['goal-1'], query: 'PostgreSQL transaction atomicity', publisherFamilies: ['postgresql-docs'], purpose: 'capability' }] },
    } : phase === 'ANALYZE' ? {
      stepId: request.input.stepId, phase: 'ANALYZE', basisHash: request.input.basisHash, questionIds: ['goal-1'],
      claims: [{ claimId: 'claim-atomicity', questionId: 'goal-1', statement: evidence.excerpt, status: 'SUPPORTED',
        evidenceIds: [evidence.evidenceId], locators: [evidence.locator], scopeOrVersion: '16', contradictions: [], limitations: [] }],
      coverage: { 'goal-1': 'COVERED' }, limitations: [], validatedAt: now,
      goalAssessments: [{ goalId: 'goal-1', criteria: [{ criterionId: 'goal-1:criterion-1', state: 'ANSWERED',
        claimIds: ['claim-atomicity'], evidenceIds: [evidence.evidenceId] }],
        anchors: [{ evidenceId: evidence.evidenceId, locator: evidence.locator, scopeOrVersion: '16' }], contradictions: [] }],
    } : { reportText: '# Transaction atomicity research\n\n## [goal-1] Transaction atomicity\nTransactions bundle multiple steps into a single all-or-nothing operation. [ev-v4-transaction]\n\nRecommendation: use explicit transaction boundaries and verify rollback behavior in a development database.' };
    return { result, evidence: [evidence], usage: { inputTokens: 420, outputTokens: 180 } };
  }

  async synthesizeTextFirstReport(params: {
    requestId: string;
    taskId: string;
    goal: string;
    now?: Date;
    delayMs?: number;
  }): Promise<{
    physicalCallId: string;
    result: ResearchResultV1;
    evidence: ResearchEvidenceV1[];
    usage: { inputTokens: number; outputTokens: number };
  }> {
    const mode =
      this.behaviors.get(params.requestId) ??
      this.behaviors.get(params.taskId) ??
      'SUCCESS_TEXT_FIRST';
    const now = params.now ?? new Date();

    if (mode === 'NOT_SENT') {
      // Failed strictly before physical send -> zero recorded physical calls
      throw new ProviderStubError('PROVIDER_PRE_DISPATCH_REJECTED', 'NOT_SENT', 503);
    }

    if (mode === 'QUOTA_COOLDOWN') {
      throw new ProviderStubError('PROVIDER_RATE_LIMITED', 'NOT_SENT', 429);
    }

    const physicalCallId = randomUUID();
    const record: RecordedPhysicalCall = {
      physicalCallId,
      requestId: params.requestId,
      taskId: params.taskId,
      phase: 'SYNTHESIZE',
      mode,
      certainty: mode === 'SENT_TIMEOUT_UNKNOWN' ? 'UNKNOWN' : 'SENT',
      startedAt: now.toISOString(),
      settledAt: null,
    };
    this.physicalCalls.push(record);

    if (params.delayMs && params.delayMs > 0) {
      await new Promise((resolve) => setTimeout(resolve, params.delayMs));
    }

    if (mode === 'SENT_TIMEOUT_UNKNOWN') {
      throw new ProviderStubError('PROVIDER_TIMEOUT_UNKNOWN', 'UNKNOWN', 504);
    }

    if (mode === 'LATE_RESPONSE') {
      await new Promise((resolve) => setTimeout(resolve, 60));
    }

    if (mode === 'MALFORMED_SCHEMA') {
      record.settledAt = new Date().toISOString();
      return {
        physicalCallId,
        result: { broken: true } as unknown as ResearchResultV1,
        evidence: [],
        usage: { inputTokens: 120, outputTokens: 10 },
      };
    }

    const isPartial = mode === 'SUCCESS_PARTIAL';
    const reportText = [
      `# Phân tích kỹ thuật: ${params.goal}`,
      '',
      'NestJS kết hợp PostgreSQL là kiến trúc cân bằng cho hệ thống học tập cần kiểm soát transaction và bảo mật rõ ràng [1].',
      '',
      'Hàng đợi nền dùng Kafka cùng Redis giúp tách biệt tác vụ dài khỏi luồng tương tác trực tiếp của người học [2].',
    ].join('\n');

    const result = researchResultV1Schema.parse({
      version: 1,
      status: isPartial ? 'PARTIAL' : 'COMPLETE',
      summary:
        'NestJS và PostgreSQL phù hợp cho kiến trúc cốt lõi [1], kết hợp Kafka và Redis cho xử lý nền ổn định [2].',
      reportText,
      findings: [],
      sources: [
        {
          evidenceId: 'ev-nestjs-docs',
          publisherKey: 'nestjs-docs',
          title: 'NestJS Documentation',
          url: 'https://docs.nestjs.com/',
          retrievedAt: now.toISOString(),
          publishedAtOrVersion: '11',
          rightsRef: 'MIT_DOCS',
        },
        {
          evidenceId: 'ev-kafka-docs',
          publisherKey: 'apache-kafka',
          title: 'Apache Kafka Documentation',
          url: 'https://kafka.apache.org/documentation/',
          retrievedAt: now.toISOString(),
          publishedAtOrVersion: '4.3',
          rightsRef: 'APACHE_2_0',
        },
      ],
      conflicts: [],
      limitations: isPartial
        ? ['Một nguồn tài liệu phụ tạm thời chưa phản hồi trong phiên thu thập.']
        : ['Chưa đo tải thực tế trên môi trường sản xuất.'],
      asOf: now.toISOString(),
      reportMeta: {
        provenanceMode: 'EVIDENCE_BACKED',
        researchMode: 'APP_BLUEPRINT',
        generatedAt: now.toISOString(),
      },
    });

    const evidence: ResearchEvidenceV1[] = [
      {
        evidenceId: 'ev-nestjs-docs',
        sourceKind: 'EXTERNAL',
        publisherKey: 'nestjs-docs',
        normalizedUrl: 'https://docs.nestjs.com/',
        title: 'NestJS Documentation',
        locator: 'https://docs.nestjs.com/',
        retrievedAt: now.toISOString(),
        contentHash: 'a'.repeat(64),
        rightsRef: 'MIT_DOCS',
        stale: false,
      },
      {
        evidenceId: 'ev-kafka-docs',
        sourceKind: 'EXTERNAL',
        publisherKey: 'apache-kafka',
        normalizedUrl: 'https://kafka.apache.org/documentation/',
        title: 'Apache Kafka Documentation',
        locator: 'https://kafka.apache.org/documentation/',
        retrievedAt: now.toISOString(),
        contentHash: 'b'.repeat(64),
        rightsRef: 'APACHE_2_0',
        rightsExpiry: new Date(now.getTime() + 2 * 86_400_000).toISOString(),
        stale: false,
      },
    ];

    record.settledAt = new Date().toISOString();
    return {
      physicalCallId,
      result,
      evidence,
      usage: { inputTokens: 420, outputTokens: 280 },
    };
  }
}
