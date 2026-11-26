import { createHash } from 'node:crypto';
import { Injectable, Optional } from '@nestjs/common';
import { serviceBodyHash } from '@lms/nestjs-common';
import {
  RESEARCH_BOUNDS,
  RESEARCH_GRAPH_BOUNDS,
  RESEARCH_GRAPH_V2_BOUNDS,
  researchEvidenceV1Schema,
  researchExecutionJournalV1Schema,
  researchExecutionJournalV2Schema,
  researchPlanV1Schema,
  researchPlanV2Schema,
  researchDecisionV1Schema,
  researchResultV1Schema,
  researchStepArtifactV2Schema,
  type ProjectConstraintsV1,
  type ResearchCandidateRef,
  type ResearchEvidenceV1,
  type ResearchExecutionJournalAny,
  type ResearchExecutionJournalV1,
  type ResearchExecutionJournalV2,
  type ResearchPinnedStepIntent,
  type ResearchPlanV1,
  type ResearchPlanV2,
  type ResearchResultV1,
  type ResearchStepArtifactV2,
  type ResearchStepIntentV2,
  type ResearchStepPhaseV2,
  type ResearchStepRecordV2,
} from '@lms/types';
import { Prisma } from '../generated/prisma/index.js';
import { PrismaService } from '../infrastructure/prisma/prisma.service.js';
import { AI_POLICY, isResearchBackupEnabled } from '../agent-core/policies/ai-policy.js';
import { classifyInferenceFallback } from '../infrastructure/llm/inference-fallback.js';
import {
  normalizeResearchSynthesisProviderOutput,
  selectRelevantEvidenceForQuestions,
} from '../infrastructure/llm/provider-registry.js';
import { AiCapabilityError, AiCapabilityService } from '../capabilities/ai-capability.service.js';
import { enqueueBackgroundJobV3 } from '../learning-operator/jobs/background-job-outbox.js';
import { APPROVED_PUBLISHERS, isResearchEvidenceProviderExportable, matchApprovedPublisherUrl, PUBLISHER_INDEX_POLICY_VERSION } from './publisher-manifest.js';
import { collectCatalogResearchEvidence } from './research-catalog-reader.js';
import { collectResearchEvidence, partitionResearchSeeds, searchPublisherIndex, tokenizeResearchTerms, type ResearchCandidateRef as ExternalSearchCandidate } from './research-source-reader.js';
import { ResearchGraphService, normalizeActionFingerprint, type ResearchGraphStateValue } from './research-graph.js';
import { resolveResearchStudyCase, type ResolvedResearchStudyBinding } from '../qualification/research-study-grant.js';
import { studyCaptureAllowsSnapshots, studyCaptureAllowsSources, writeResearchStudyTerminalRecord } from '../qualification/research-study-capture.js';
import {
  RESEARCH_ACTIVE_STATUSES,
  ResearchTaskService,
  deriveResearchCapabilityRequestId,
  deriveResearchCapabilityRequestIdV2,
  type ResearchLease,
} from './research-task.service.js';
import { validateResearchResult, validateResearchStepArtifactV2 } from './research-validator.js';

export type ResearchRunDisposition =
  | 'COMPLETED'
  | 'FENCED'
  | 'EXPIRED'
  | 'UNCERTAIN'
  | {
      kind: 'WAIT_CAPACITY';
      retryAt: Date;
      dimension: string;
      stepId: string;
      usageJournal: ResearchExecutionJournalV2;
    };

export type ResearchRunnerDeps = {
  searchIndex?: typeof searchPublisherIndex;
  collectExternal?: typeof collectResearchEvidence;
  collectCatalog?: typeof collectCatalogResearchEvidence;
  graphService?: ResearchGraphService;
  allowResearchTextBackup?: boolean;
  resolveProviderPin?: (step: { stepId: string; phase: ResearchStepPhaseV2 }) => 'gemini' | 'groq' | undefined;
};

type PinnedPhaseIntent = {
  requestId: string;
  resourceRevision: number;
  asOf: string;
  effectiveDeadlineAt: string;
  inputHash: string;
  sourcePolicyVersion: string;
};

function readJournalRecord(raw: unknown): Record<string, unknown> {
  return raw && typeof raw === 'object' && !Array.isArray(raw) ? { ...(raw as Record<string, unknown>) } : {};
}

function readPinnedPhaseIntent(journal: Record<string, unknown>, phaseKey: string): PinnedPhaseIntent | undefined {
  const intents = journal.phaseIntents;
  if (!intents || typeof intents !== 'object' || Array.isArray(intents)) return undefined;
  const entry = (intents as Record<string, unknown>)[phaseKey];
  if (!entry || typeof entry !== 'object' || Array.isArray(entry)) return undefined;
  const row = entry as Record<string, unknown>;
  if (
    typeof row.requestId === 'string' &&
    typeof row.resourceRevision === 'number' &&
    typeof row.asOf === 'string' &&
    typeof row.effectiveDeadlineAt === 'string' &&
    typeof row.inputHash === 'string' &&
    typeof row.sourcePolicyVersion === 'string'
  ) {
    return row as unknown as PinnedPhaseIntent;
  }
  return undefined;
}

function withRejectedSeedLimitation(
  result: ResearchResultV1,
  seeds: readonly string[],
  language: 'vi' | 'en',
): ResearchResultV1 {
  const { rejectedSeedCount } = partitionResearchSeeds(seeds);
  if (rejectedSeedCount <= 0) return result;
  const note = language === 'vi'
    ? `${rejectedSeedCount} URL tham khảo nằm ngoài danh sách nguồn chính thức được phép nên đã bị bỏ qua.`
    : `${rejectedSeedCount} reference URL(s) were outside the approved official source allowlist and were skipped.`;
  if (result.limitations.includes(note)) return result;
  return {
    ...result,
    limitations: [...result.limitations.slice(0, 7), note],
  };
}

export function inferPublisherFamiliesFromGoal(
  goal: string,
  seeds: readonly string[],
  researchMode?: string,
  constraints?: ProjectConstraintsV1,
): string[] {
  const constraintParts = constraints
    ? [
        constraints.appType,
        constraints.teamSize,
        constraints.skillLevel,
        constraints.timeline,
        constraints.budget,
        constraints.scaleOrCompliance,
        ...(constraints.customFields?.flatMap((f) => [f.label, f.value]) ?? []),
      ].filter((v): v is string => Boolean(v))
    : [];
  const combined = `${goal} ${seeds.join(' ')} ${constraintParts.join(' ')}`.toLowerCase();
  const families: string[] = [];
  if (/postgres|pg[\s._-]?\d+|logical replication|standby|wal_level|psql|json_table/iu.test(combined)) {
    families.push('postgresql-docs');
  } else if (/\bsql\b(?!ite)/iu.test(combined)) {
    families.push('postgresql-docs');
  }
  if (/w3c|wcag|aria|focus appearance|focus not obscured|accessibility|a11y|pwa|offline|web standard/iu.test(combined)) {
    families.push('w3c-standards');
  }
  if (/node\.?js|express|nestjs|event loop|typescript runtime/iu.test(combined)) {
    families.push('nodejs-docs');
  } else if (
    /\b(?:backend|api server)\b/iu.test(combined) &&
    !/python|fastapi|django|flask|go(?:lang)?|rust|java|spring|kotlin|swift|flutter|sqlite|worker|edge/iu.test(combined)
  ) {
    families.push('nodejs-docs');
  }
  if (/react|next\.?js|frontend|spa|ssr|hook|server component/iu.test(combined) && !/fastapi|flutter|swiftui/iu.test(combined)) {
    families.push('react-docs');
  }
  if (/owasp|security|auth|rbac|xss|csrf|ssrf|sqli|jwt|oauth|session|cookie|password|bảo mật|xác thực/iu.test(combined)) {
    families.push('owasp-cheatsheets');
  }
  if (/rfc\d*|oauth|http semantics|rest api|problem details|status code|stateless|jwt|edge|worker|cloudflare|sqlite/iu.test(combined)) {
    families.push('ietf-rfc');
  }
  if (families.length > 0) return [...new Set(families)];
  if (researchMode === 'APP_BLUEPRINT' || researchMode === 'PROJECT_TO_SKILL') {
    return ['owasp-cheatsheets', 'ietf-rfc', 'postgresql-docs'];
  }
  return APPROVED_PUBLISHERS.map((p) => p.publisherKey);
}

@Injectable()
export class ResearchRunnerService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly capabilityService: AiCapabilityService,
    @Optional() private readonly researchTasks?: ResearchTaskService,
    @Optional() private readonly researchGraph?: ResearchGraphService,
  ) {}

  async runClaimed(
    lease: ResearchLease,
    signal: AbortSignal,
    deps: ResearchRunnerDeps = {},
  ): Promise<ResearchRunDisposition> {
    const searchIndexFn = deps.searchIndex ?? searchPublisherIndex;
    const collectExternalFn = deps.collectExternal ?? collectResearchEvidence;
    const collectCatalogFn = deps.collectCatalog ?? collectCatalogResearchEvidence;
    const effectiveMode = lease.input.researchMode ?? 'GENERAL_RESEARCH';
    const traceId = `research-${lease.taskId.slice(0, 8)}-${lease.workflowEpoch}`;

    const stillOwned = async (): Promise<boolean> => {
      if (signal.aborted) return false;
      const row = await this.prisma.researchTask.findUnique({
        where: { id: lease.taskId },
        select: { status: true, workflowEpoch: true, leaseToken: true, deadlineAt: true },
      });
      if (!row) return false;
      if (row.workflowEpoch !== lease.workflowEpoch || row.leaseToken !== lease.leaseToken) return false;
      if (row.status === 'CANCELLED' || row.status === 'EXPIRED' || row.status === 'FAILED') return false;
      return row.deadlineAt.getTime() > Date.now();
    };

    const isExpired = (): boolean => Date.now() >= lease.deadlineAt.getTime();

    if (!(await stillOwned())) {
      return isExpired() ? 'EXPIRED' : 'FENCED';
    }

    // 1. PLAN stage (45s cap)
    let plan: ResearchPlanV1 | null = null;
    const existingRow = await this.prisma.researchTask.findUnique({
      where: { id: lease.taskId },
      select: { plan: true, evidence: true, handoffStatus: true, writerGeneration: true, usageJournal: true, revision: true },
    });
    let journal = readJournalRecord(existingRow?.usageJournal);

    if (journal.version === 2 && journal.engine === 'LANGGRAPH_V2') {
      const parsedV2 = researchExecutionJournalV2Schema.safeParse(existingRow?.usageJournal);
      if (!parsedV2.success) {
        return 'UNCERTAIN';
      }
      return this.runGraphV2(
        lease,
        signal,
        parsedV2.data,
        existingRow?.revision ?? lease.revision,
        deps,
        stillOwned,
        isExpired,
        traceId,
      );
    }

    if (journal.engine !== undefined && journal.engine !== 'FIXED_V1' && journal.engine !== 'LANGGRAPH_V1') {
      return 'UNCERTAIN';
    }
    if (journal.engine === 'LANGGRAPH_V1') {
      const graphSvc = deps.graphService ?? this.researchGraph;
      if (!graphSvc) {
        throw new Error('RESEARCH_GRAPH_SERVICE_UNAVAILABLE');
      }
      return this.runLangGraphClaimed(lease, signal, existingRow?.usageJournal, deps, graphSvc, stillOwned, isExpired, traceId);
    }

    const parsedExistingPlan = researchPlanV1Schema.safeParse(existingRow?.plan);
    if (parsedExistingPlan.success) {
      plan = parsedExistingPlan.data;
    } else {
      const planInput = {
        goal: lease.input.goal,
        language: lease.input.language,
        ...(lease.input.researchMode ? { researchMode: lease.input.researchMode } : {}),
        ...(lease.input.constraints ? { constraints: lease.input.constraints } : {}),
        ...(lease.input.asOf ? { asOf: lease.input.asOf } : {}),
        ...(lease.input.versionConstraint ? { versionConstraint: lease.input.versionConstraint } : {}),
        allowedPublishers: APPROVED_PUBLISHERS.map((p) => p.publisherKey),
      };

      const pinnedPlanIntent = await this.ensurePinnedIntent(
        lease,
        journal,
        'PLAN',
        'PRIMARY',
        planInput,
        RESEARCH_BOUNDS.planTimeoutMs,
      );
      journal = pinnedPlanIntent.journal;

      const planCall = await this.invokeResearchModel(
        lease,
        'PLAN',
        'research.plan.v1',
        planInput,
        1_200,
        pinnedPlanIntent.intent,
        traceId,
        signal,
      );

      if (planCall.kind === 'UNCERTAIN') {
        return 'UNCERTAIN';
      }
      if (planCall.kind === 'SETTLED' && researchPlanV1Schema.safeParse(planCall.payload.plan).success) {
        plan = researchPlanV1Schema.parse(planCall.payload.plan);
      } else {
        // Safe deterministic fallback plan when model planning is unavailable or malformed.
        const inferredFamilies = inferPublisherFamiliesFromGoal(
          lease.input.goal,
          lease.input.seeds,
          effectiveMode,
          lease.input.constraints,
        );
        plan = {
          version: 1,
          researchMode: effectiveMode,
          subQuestions: [
            {
              questionId: 'q1',
              question: lease.input.goal.slice(0, 350),
              desiredEvidenceKind: effectiveMode === 'PROJECT_TO_SKILL' ? 'CATALOG_PUBLIC' : 'MANUAL',
            },
          ],
          queries: [lease.input.goal.slice(0, 120)],
          publisherFamilies: inferredFamilies,
          clarificationNeeded: false,
        };
      }

      if (!(await stillOwned())) return isExpired() ? 'EXPIRED' : 'FENCED';
      await this.prisma.researchTask.updateMany({
        where: { id: lease.taskId, workflowEpoch: lease.workflowEpoch, leaseToken: lease.leaseToken },
        data: {
          plan: plan as unknown as Prisma.InputJsonValue,
          status: 'COLLECTING',
          phase: 'COLLECTING',
        },
      });
    }

    if (plan.clarificationNeeded && plan.clarificationPrompt) {
      const clarifyResult: ResearchResultV1 = {
        version: 1,
        status: 'PARTIAL',
        summary: plan.clarificationPrompt,
        findings: [],
        sources: [],
        conflicts: [],
        limitations: ['Cần làm rõ mục tiêu hoặc phiên bản trước khi thu thập nguồn.'],
        nextCheck: plan.clarificationPrompt,
        asOf: new Date().toISOString(),
      };
      return this.commitTerminal(lease, 'PARTIAL', 'CLARIFICATION_NEEDED', clarifyResult, [], traceId);
    }

    if (!(await stillOwned())) return isExpired() ? 'EXPIRED' : 'FENCED';

    // 2. SEARCH / READ stage (bounded by RESEARCH_BOUNDS: 8 index GET + 8 source GET, max 2 concurrent)
    let evidence: ResearchEvidenceV1[] = [];
    const existingEvidence = Array.isArray(existingRow?.evidence)
      ? existingRow.evidence
          .map((item) => researchEvidenceV1Schema.safeParse(item))
          .filter((res) => res.success)
          .map((res) => res.data)
      : [];

    if (existingEvidence.length > 0) {
      evidence = existingEvidence;
    } else {
      const collectSignal = AbortSignal.any([
        signal,
        AbortSignal.timeout(Math.max(5_000, lease.deadlineAt.getTime() - Date.now() - 15_000)),
      ]);
      const shouldCollectCatalog =
        effectiveMode === 'APP_BLUEPRINT' ||
        effectiveMode === 'PROJECT_TO_SKILL' ||
        plan.subQuestions.some((q) => q.desiredEvidenceKind === 'CATALOG_PUBLIC');

      const candidates = await searchIndexFn(
        plan,
        {
          policyVersion: PUBLISHER_INDEX_POLICY_VERSION,
          maxIndexGets: RESEARCH_BOUNDS.maxIndexGets,
          ...(lease.input.versionConstraint ? { versionConstraint: lease.input.versionConstraint } : {}),
          seeds: lease.input.seeds,
        },
        collectSignal,
      );

      const queryTokens = [
        ...new Set([
          ...plan.queries.flatMap(tokenizeResearchTerms),
          ...plan.subQuestions.flatMap((q) => tokenizeResearchTerms(q.question)),
          ...tokenizeResearchTerms(lease.input.goal),
          ...(lease.input.versionConstraint ? tokenizeResearchTerms(lease.input.versionConstraint) : []),
        ]),
      ];

      const [collected, catalogEvidence] = await Promise.all([
        collectExternalFn(
          candidates.slice(0, RESEARCH_BOUNDS.maxSourceGets * 3),
          {
            policyVersion: PUBLISHER_INDEX_POLICY_VERSION,
            maxWireBytes: 512 * 1024,
            maxDecodedBytes: 2 * 1024 * 1024,
            maxChars: 24_000,
            maxSourceGets: RESEARCH_BOUNDS.maxSourceGets,
            queryTokens,
            ...(lease.input.versionConstraint ? { versionConstraint: lease.input.versionConstraint } : {}),
          },
          collectSignal,
        ),
        shouldCollectCatalog
          ? collectCatalogFn(plan, lease.input.goal, collectSignal)
          : Promise.resolve([]),
      ]);

      const maxExternalSlots = catalogEvidence.length > 0
        ? Math.max(4, RESEARCH_BOUNDS.maxSources - Math.min(2, catalogEvidence.length))
        : RESEARCH_BOUNDS.maxSources;
      evidence = [
        ...collected.evidence.slice(0, maxExternalSlots),
        ...catalogEvidence,
      ].slice(0, RESEARCH_BOUNDS.maxSources);

      if (!(await stillOwned())) return isExpired() ? 'EXPIRED' : 'FENCED';
      await this.prisma.researchTask.updateMany({
        where: { id: lease.taskId, workflowEpoch: lease.workflowEpoch, leaseToken: lease.leaseToken },
        data: {
          evidence: evidence as unknown as Prisma.InputJsonValue,
          status: 'VERIFYING',
          phase: 'VERIFYING',
        },
      });
    }

    if (!(await stillOwned())) return isExpired() ? 'EXPIRED' : 'FENCED';

    // 3. VERIFY stage
    evidence = evidence.filter(item => isResearchEvidenceProviderExportable(item));
    if (evidence.length === 0) {
      const insufficient: ResearchResultV1 = {
        version: 1,
        status: 'INSUFFICIENT_EVIDENCE',
        summary:
          lease.input.language === 'vi'
            ? 'Chưa tìm thấy nguồn công khai được phê duyệt đủ bằng chứng cho yêu cầu này.'
            : 'No approved public sources yielded sufficient verified evidence for this research goal.',
        findings: [],
        sources: [],
        conflicts: [],
        limitations: [
          'Các nguồn công khai trong danh sách được phép không có kết quả khớp hoặc không thể truy cập trong giới hạn.',
        ],
        nextCheck: 'Thử thu hẹp mục tiêu hoặc cung cấp tối đa 5 URL công khai thuộc danh sách nguồn được phép.',
        asOf: new Date().toISOString(),
      };
      return this.commitTerminal(lease, 'PARTIAL', 'INSUFFICIENT_EVIDENCE', insufficient, evidence, traceId);
    }

    await this.prisma.researchTask.updateMany({
      where: { id: lease.taskId, workflowEpoch: lease.workflowEpoch, leaseToken: lease.leaseToken },
      data: { status: 'SYNTHESIZING', phase: 'SYNTHESIZING' },
    });

    if (!(await stillOwned())) return isExpired() ? 'EXPIRED' : 'FENCED';

    // 4. SYNTHESIZE stage (60s cap) — reuse pinned intent (asOf + resourceRevision) across reclaim
    const synthKey = `SYNTH:${lease.workflowEpoch}`;
    const existingSynthIntent = readPinnedPhaseIntent(journal, synthKey);
    const asOf = existingSynthIntent?.asOf ?? new Date().toISOString();
    const synthInput = {
      goal: lease.input.goal,
      language: lease.input.language,
      ...(lease.input.researchMode ? { researchMode: lease.input.researchMode } : {}),
      ...(lease.input.constraints ? { constraints: lease.input.constraints } : {}),
      asOf,
      subQuestions: plan.subQuestions,
      evidencePacket: evidence,
    };

    const pinnedSynthIntent = await this.ensurePinnedIntent(
      lease,
      journal,
      'SYNTH',
      'PRIMARY',
      synthInput,
      RESEARCH_BOUNDS.synthTimeoutMs,
      asOf,
    );
    journal = pinnedSynthIntent.journal;

    const synthCall = await this.invokeResearchModel(
      lease,
      'SYNTH',
      'research.synthesize.v1',
      synthInput,
      Math.min(4_500, RESEARCH_BOUNDS.maxOutputTokens),
      pinnedSynthIntent.intent,
      traceId,
      signal,
    );

    if (!(await stillOwned())) return isExpired() ? 'EXPIRED' : 'FENCED';

    if (synthCall.kind === 'UNCERTAIN') {
      return 'UNCERTAIN';
    }

    if (synthCall.kind === 'SETTLED' && synthCall.payload.result) {
      const validation = validateResearchResult(synthCall.payload.result, evidence, {
        allowedQuestionIds: plan.subQuestions.map((q) => q.questionId),
        ...(lease.input.versionConstraint ? { versionConstraint: lease.input.versionConstraint } : {}),
        researchMode: effectiveMode,
      });
      if (validation.valid && validation.normalizedResult) {
        const finalStatus = validation.normalizedResult.status === 'COMPLETE' ? 'COMPLETED' : 'PARTIAL';
        const reason =
          validation.normalizedResult.status === 'INSUFFICIENT_EVIDENCE'
            ? 'INSUFFICIENT_EVIDENCE'
            : undefined;
        return this.commitTerminal(
          lease,
          finalStatus,
          reason,
          validation.normalizedResult,
          evidence,
          traceId,
        );
      }
      console.warn(JSON.stringify({
        event: 'ai.research_runner.synth_validation_failed',
        taskRef: lease.taskId.slice(0, 8),
        workflowEpoch: lease.workflowEpoch,
        errorCount: validation.errors.length,
      }));
    }

    // Safe deterministic PARTIAL fallback preserving verified sources if synthesis failed/malformed.
    const partialFallback: ResearchResultV1 = {
      version: 1,
      status: 'PARTIAL',
      summary:
        lease.input.language === 'vi'
          ? `Đã thu thập ${evidence.length} nguồn công khai đã xác minh, nhưng bước tổng hợp tự động chưa hoàn tất. Bạn có thể mở trực tiếp các nguồn trích dẫn bên dưới.`
          : `Collected ${evidence.length} verified public sources, but automated synthesis did not complete. Review the cited sources directly below.`,
      findings: [],
      sources: evidence.map((ev) => ({
        evidenceId: ev.evidenceId,
        publisherKey: ev.publisherKey,
        title: ev.title,
        ...(ev.normalizedUrl ? { url: ev.normalizedUrl } : {}),
        ...(ev.entityId ? { entityId: ev.entityId } : {}),
        retrievedAt: ev.retrievedAt,
        ...(ev.publishedAtOrVersion ? { publishedAtOrVersion: ev.publishedAtOrVersion } : {}),
        rightsRef: ev.rightsRef,
      })),
      conflicts: [],
      limitations: [
        'Tổng hợp tự động gặp giới hạn hoặc không qua bước kiểm chứng schema; chỉ hiển thị danh sách nguồn đã kiểm tra.',
      ],
      asOf,
    };

    return this.commitTerminal(lease, 'PARTIAL', 'SYNTHESIS_FALLBACK', partialFallback, evidence, traceId);
  }

  private async ensurePinnedIntent(
    lease: ResearchLease,
    journal: Record<string, unknown>,
    phase: 'PLAN' | 'SYNTH',
    providerKind: 'PRIMARY' | 'BACKUP',
    input: Record<string, unknown>,
    stageTimeoutMs: number,
    explicitAsOf?: string,
  ): Promise<{ intent: PinnedPhaseIntent; journal: Record<string, unknown> }> {
    const phaseKey = `${phase}:${lease.workflowEpoch}`;
    const existing = readPinnedPhaseIntent(journal, phaseKey);
    if (existing) {
      return { intent: existing, journal };
    }
    const intent: PinnedPhaseIntent = {
      requestId: deriveResearchCapabilityRequestId(lease.taskId, phase, lease.workflowEpoch, providerKind),
      resourceRevision: lease.revision,
      asOf: explicitAsOf ?? new Date().toISOString(),
      effectiveDeadlineAt: new Date(
        Math.min(lease.deadlineAt.getTime(), Date.now() + stageTimeoutMs),
      ).toISOString(),
      inputHash: serviceBodyHash(input),
      sourcePolicyVersion: lease.sourcePolicyVersion,
    };
    const prevIntents =
      journal.phaseIntents && typeof journal.phaseIntents === 'object' && !Array.isArray(journal.phaseIntents)
        ? (journal.phaseIntents as Record<string, unknown>)
        : {};
    const nextJournal: Record<string, unknown> = {
      ...journal,
      phaseIntents: {
        ...prevIntents,
        [phaseKey]: intent,
      },
    };
    await this.prisma.researchTask.updateMany({
      where: {
        id: lease.taskId,
        workflowEpoch: lease.workflowEpoch,
        leaseToken: lease.leaseToken,
      },
      data: {
        usageJournal: nextJournal as unknown as Prisma.InputJsonValue,
      },
    });
    return { intent, journal: nextJournal };
  }

  private async invokeResearchModel(
    lease: ResearchLease,
    phase: 'PLAN' | 'SYNTH',
    inputSchema: 'research.plan.v1' | 'research.synthesize.v1',
    input: Record<string, unknown>,
    maxOutputTokens: number,
    intent: PinnedPhaseIntent,
    traceId: string,
    signal: AbortSignal,
  ): Promise<
    | { kind: 'SETTLED'; payload: Record<string, unknown> }
    | { kind: 'UNCERTAIN'; status: 'RUNNING' | 'UNKNOWN' }
    | { kind: 'FAILED' }
  > {
    const basePayload = {
      purpose: 'research-text' as const,
      resource: { kind: 'RESEARCH_TASK' as const, id: lease.taskId, revision: intent.resourceRevision },
      provenance: {
        source: 'SYSTEM' as const,
        actorId: lease.ownerId,
        taskId: lease.taskId,
        ...(lease.conversationId ? { conversationId: lease.conversationId } : {}),
        traceId,
      },
      inputHash: serviceBodyHash(input),
      inputSchema,
      dataPolicy: 'GENERAL' as const,
      consent: lease.input.consent,
      ...(lease.input.backupConsent ? { backupConsent: lease.input.backupConsent } : {}),
      input,
      options: { maxOutputTokens },
      deadlineAt: intent.effectiveDeadlineAt,
    };
    const fence = {
      taskId: lease.taskId,
      workflowEpoch: lease.workflowEpoch,
      leaseToken: lease.leaseToken,
    };

    try {
      const view = await this.capabilityService.submitCapability(
        'ai-service',
        { requestId: intent.requestId, ...basePayload },
        ['ai:research:use'],
        signal,
        fence,
      );
      if (view.status === 'SETTLED' && view.result) {
        return { kind: 'SETTLED', payload: view.result as Record<string, unknown> };
      }
      if (view.status === 'RUNNING' || view.status === 'UNKNOWN') {
        return { kind: 'UNCERTAIN', status: view.status };
      }
      return { kind: 'FAILED' };
    } catch (error) {
      console.warn(JSON.stringify({
        event: 'ai.research_runner.primary_call_failed',
        taskRef: lease.taskId.slice(0, 8),
        phase,
        workflowEpoch: lease.workflowEpoch,
      }));
      if (!(error instanceof AiCapabilityError)) {
        const projection = await this.capabilityService.getUsageProjection?.('ai-service', intent.requestId).catch(() => undefined);
        if (!projection || projection.dispatchCertainty !== 'NOT_SENT') {
          return { kind: 'UNCERTAIN', status: 'UNKNOWN' };
        }
      }
      return { kind: 'FAILED' };
    }
  }

  private enrichResearchResultMetadata(
    result: ResearchResultV1,
    lease: ResearchLease,
    journal?: Pick<ResearchExecutionJournalV1, 'evidenceRefs' | 'adaptationUsed'> | null,
  ): ResearchResultV1 {
    const customConstraints = lease.input?.constraints?.customFields;
    const sources = Array.isArray(result.sources) ? result.sources : [];
    const publishersQueried = [
      ...new Set([
        ...(journal?.evidenceRefs?.map((ev) => ev.publisherKey) ?? []),
        ...sources.map((src) => src.publisherKey),
      ]),
    ].slice(0, 12);
    const adaptiveFollowUpUsed = Boolean(journal?.adaptationUsed);
    const sourceCount = sources.length;
    const language = lease.input?.language ?? 'vi';
    const approach =
      language === 'vi'
        ? adaptiveFollowUpUsed
          ? `Nghiên cứu thích ứng qua ${publishersQueried.length} nhóm nguồn chính thức với ${sourceCount} bằng chứng đã xác minh và lượt tra cứu bổ sung.`
          : `Nghiên cứu từ ${publishersQueried.length} nhóm nguồn chính thức với ${sourceCount} bằng chứng đã xác minh.`
        : adaptiveFollowUpUsed
          ? `Adaptive research across ${publishersQueried.length} official publisher families with ${sourceCount} verified sources and follow-up lookup.`
          : `Structured research across ${publishersQueried.length} official publisher families with ${sourceCount} verified sources.`;

    return {
      ...result,
      reportMeta: {
        researchMode: lease.input?.researchMode ?? 'GENERAL_RESEARCH',
        generatedAt: result.asOf,
        ...(customConstraints && customConstraints.length > 0
          ? { customConstraintsApplied: customConstraints }
          : {}),
      },
      methodologySummary: {
        approach: approach.slice(0, 400),
        publishersQueried,
        sourceCount,
        adaptiveFollowUpUsed,
      },
    };
  }

  private async commitTerminal(
    lease: ResearchLease,
    status: 'COMPLETED' | 'PARTIAL',
    reason: string | undefined,
    result: ResearchResultV1,
    evidence: ResearchEvidenceV1[],
    traceId: string,
    journal?: Pick<ResearchExecutionJournalV1, 'evidenceRefs' | 'adaptationUsed'> | ResearchExecutionJournalV2 | null,
    studyBinding?: ResolvedResearchStudyBinding,
    inferenceWorkflowEpoch?: number,
  ): Promise<'COMPLETED' | 'FENCED' | 'EXPIRED'> {
    const withSeedLimitation = withRejectedSeedLimitation(
      result,
      lease.input?.seeds ?? [],
      lease.input?.language ?? 'vi',
    );
    const committedResult = this.enrichResearchResultMetadata(withSeedLimitation, lease, journal);
    const resultHash = serviceBodyHash(committedResult);

    const outcome = await this.prisma.$transaction(async (tx) => {
      if (typeof tx.$queryRaw === 'function') {
        await tx.$queryRaw`SELECT id FROM ai_runtime_authorities WHERE id = ${'ai'} FOR UPDATE`;
        await tx.$queryRaw`SELECT id FROM research_tasks WHERE id = ${lease.taskId} FOR UPDATE`;
      }
      const [authority, current] = await Promise.all([
        tx.aiRuntimeAuthority.findUnique({ where: { id: 'ai' }, select: { state: true, generation: true } }),
        tx.researchTask.findUnique({
          where: { id: lease.taskId },
          select: {
            status: true,
            workflowEpoch: true,
            leaseToken: true,
            leaseUntil: true,
            revision: true,
            handoffStatus: true,
            conversationId: true,
            parentRequestId: true,
            writerGeneration: true,
            profileVersion: true,
            deadlineAt: true,
          },
        }),
      ]);
      const now = new Date();
      if (
        !authority ||
        authority.state !== 'ACTIVE' ||
        authority.generation !== lease.writerGeneration ||
        !current ||
        current.workflowEpoch !== lease.workflowEpoch ||
        current.leaseToken !== lease.leaseToken ||
        current.writerGeneration !== lease.writerGeneration ||
        !current.leaseUntil ||
        current.leaseUntil.getTime() <= now.getTime() ||
        !RESEARCH_ACTIVE_STATUSES.includes(current.status as (typeof RESEARCH_ACTIVE_STATUSES)[number])
      ) {
        return { disposition: 'FENCED' as const, enqueuedJoin: false };
      }
      if (current.deadlineAt.getTime() <= now.getTime()) {
        return { disposition: 'EXPIRED' as const, enqueuedJoin: false };
      }

      const nextRevision = current.revision + 1;
      const updated = await tx.researchTask.updateMany({
        where: {
          id: lease.taskId,
          writerGeneration: lease.writerGeneration,
          workflowEpoch: lease.workflowEpoch,
          leaseToken: lease.leaseToken,
          leaseUntil: { gt: now },
          deadlineAt: { gt: now },
          revision: current.revision,
          status: { in: [...RESEARCH_ACTIVE_STATUSES] },
        },
        data: {
          status,
          phase: 'TERMINAL',
          ...(reason ? { reason } : {}),
          evidence: evidence as unknown as Prisma.InputJsonValue,
          result: committedResult as unknown as Prisma.InputJsonValue,
          resultHash,
          revision: nextRevision,
          leaseUntil: null,
          workerSlot: null,
          ...(journal && 'version' in journal && journal.version === 2
            ? { usageJournal: journal as unknown as Prisma.InputJsonValue }
            : {}),
        },
      });
      if (updated.count !== 1) return { disposition: 'FENCED' as const, enqueuedJoin: false };

      let enqueuedJoin = false;
      if (current.conversationId && current.parentRequestId && current.handoffStatus === 'PENDING') {
        await enqueueBackgroundJobV3(tx, {
          kind: 'JOIN_RESEARCH',
          targetId: lease.taskId,
          targetRevision: nextRevision,
          writerGeneration: current.writerGeneration,
          workflowEpoch: lease.workflowEpoch,
          profileVersion: current.profileVersion,
          expiresAt: new Date(Math.max(now.getTime() + 60_000, current.deadlineAt.getTime())).toISOString(),
          traceId,
          causationId: lease.requestId,
        });
        enqueuedJoin = true;
      }
      return { disposition: 'COMPLETED' as const, enqueuedJoin };
    });

    if (outcome.enqueuedJoin) {
      this.researchTasks?.notifyJobEnqueued();
    }
    if (studyBinding && outcome.disposition === 'COMPLETED') {
      await this.recordStudyTerminal(lease, studyBinding, inferenceWorkflowEpoch, status, reason, committedResult);
    }
    return outcome.disposition;
  }

  private async recordStudyTerminal(
    lease: ResearchLease,
    binding: ResolvedResearchStudyBinding,
    inferenceWorkflowEpoch: number | undefined,
    status: 'COMPLETED' | 'PARTIAL' | 'FAILED',
    reason?: string,
    result?: ResearchResultV1,
  ): Promise<void> {
    const safeReport = result ? researchResultV1Schema.safeParse(result) : undefined;
    await writeResearchStudyTerminalRecord({
      version: 1,
      caseId: binding.studyCase.caseId,
      runId: lease.taskId,
      requestId: lease.requestId,
      taskWorkflowEpoch: lease.workflowEpoch,
      inferenceWorkflowEpoch,
      grantHash: binding.grantHash,
      captureExpiresAt: binding.grant.definition.capture.expiresAt,
      terminalStatus: status,
      terminalReason: reason,
      ...(safeReport?.success ? {
        normalizedFinalHash: serviceBodyHash(result),
        ...(studyCaptureAllowsSources(binding.grant.definition.capture.sources, safeReport.data.sources)
          && safeReport.data.sources.every(source => !binding.grant.definition.capture.snapshots
            || binding.grant.definition.capture.snapshots.some(snapshot => snapshot.normalizedUrl === source.url))
          ? { normalizedFinal: result } : {}),
      } : {}),
      publicResultHasNoStudyFields: !result || safeReport?.success === true,
      recordedAt: new Date().toISOString(),
    }).catch(() => undefined);
  }

  private async commitTerminalFailed(
    lease: ResearchLease,
    reason: 'PROVIDER_TEMPORARILY_UNAVAILABLE' | 'PROVIDER_QUOTA_EXHAUSTED',
    evidence: ResearchEvidenceV1[],
    journal?: ResearchExecutionJournalAny,
  ): Promise<'COMPLETED' | 'FENCED' | 'EXPIRED'> {
    return this.prisma.$transaction(async (tx) => {
      if (typeof tx.$queryRaw === 'function') {
        await tx.$queryRaw`SELECT id FROM ai_runtime_authorities WHERE id = ${'ai'} FOR UPDATE`;
        await tx.$queryRaw`SELECT id FROM research_tasks WHERE id = ${lease.taskId} FOR UPDATE`;
      }
      const [authority, current] = await Promise.all([
        tx.aiRuntimeAuthority.findUnique({ where: { id: 'ai' }, select: { state: true, generation: true } }),
        tx.researchTask.findUnique({
          where: { id: lease.taskId },
          select: {
            status: true,
            workflowEpoch: true,
            leaseToken: true,
            leaseUntil: true,
            revision: true,
            handoffStatus: true,
            writerGeneration: true,
            deadlineAt: true,
          },
        }),
      ]);
      const now = new Date();
      if (
        !authority ||
        authority.state !== 'ACTIVE' ||
        authority.generation !== lease.writerGeneration ||
        !current ||
        current.workflowEpoch !== lease.workflowEpoch ||
        current.leaseToken !== lease.leaseToken ||
        current.writerGeneration !== lease.writerGeneration ||
        !current.leaseUntil ||
        current.leaseUntil.getTime() <= now.getTime() ||
        !RESEARCH_ACTIVE_STATUSES.includes(current.status as (typeof RESEARCH_ACTIVE_STATUSES)[number])
      ) {
        return 'FENCED' as const;
      }
      if (current.deadlineAt.getTime() <= now.getTime()) {
        return 'EXPIRED' as const;
      }

      const nextRevision = current.revision + 1;
      const updated = await tx.researchTask.updateMany({
        where: {
          id: lease.taskId,
          writerGeneration: lease.writerGeneration,
          workflowEpoch: lease.workflowEpoch,
          leaseToken: lease.leaseToken,
          leaseUntil: { gt: now },
          deadlineAt: { gt: now },
          revision: current.revision,
          status: { in: [...RESEARCH_ACTIVE_STATUSES] },
        },
        data: {
          status: 'FAILED',
          phase: 'TERMINAL',
          reason,
          evidence: evidence as unknown as Prisma.InputJsonValue,
          result: Prisma.DbNull,
          resultHash: null,
          revision: nextRevision,
          workflowEpoch: { increment: 1 },
          leaseUntil: null,
          workerSlot: null,
          handoffStatus: current.handoffStatus === 'PENDING' ? 'REJECTED' : current.handoffStatus,
          ...(journal ? { usageJournal: journal as unknown as Prisma.InputJsonValue } : {}),
        },
      });
      if (updated.count !== 1) return 'FENCED' as const;
      return 'COMPLETED' as const;
    });
  }

  private async runLangGraphClaimed(
    lease: ResearchLease,
    signal: AbortSignal,
    rawJournal: unknown,
    deps: ResearchRunnerDeps,
    graphSvc: ResearchGraphService,
    stillOwned: () => Promise<boolean>,
    isExpired: () => boolean,
    traceId: string,
  ): Promise<'COMPLETED' | 'FENCED' | 'EXPIRED' | 'UNCERTAIN'> {
    const searchIndexFn = deps.searchIndex ?? searchPublisherIndex;
    const collectExternalFn = deps.collectExternal ?? collectResearchEvidence;
    const collectCatalogFn = deps.collectCatalog ?? collectCatalogResearchEvidence;
    const effectiveMode = lease.input.researchMode ?? 'GENERAL_RESEARCH';
    const studyBinding = resolveResearchStudyCase(
      {
        ownerId: lease.ownerId,
        conversationId: lease.conversationId ?? null,
        requestId: lease.requestId,
        input: lease.input,
        sourcePolicyVersion: lease.sourcePolicyVersion,
      },
      { researchMode: effectiveMode },
    );
    const requestedAsOf = Date.parse(lease.input.asOf ?? '');
    const pinnedAsOf = studyBinding?.studyCase.asOf
      ?? (Number.isFinite(requestedAsOf) ? new Date(requestedAsOf).toISOString() : undefined);

    const parsedJournal = researchExecutionJournalV1Schema.safeParse(rawJournal);
    if (!parsedJournal.success || parsedJournal.data.taskWorkflowEpoch !== lease.workflowEpoch
      || parsedJournal.data.boundsVersion !== RESEARCH_GRAPH_BOUNDS.boundsVersion) {
      return 'UNCERTAIN';
    }
    let currentJournal = parsedJournal.data;
    const priorStudyGrant = currentJournal.researchStudyGrantHash;
    if (priorStudyGrant && priorStudyGrant !== studyBinding?.grantHash) return 'UNCERTAIN';
    if (studyBinding && !priorStudyGrant && (currentJournal.cursor !== 'PLAN'
      || currentJournal.plan || currentJournal.readDebits.length || Object.keys(currentJournal.stepIntents).length)) return 'UNCERTAIN';

    const usedIndexGets = currentJournal.readDebits.reduce((sum, d) => sum + d.indexGetsUsed, 0);
    const usedSourceGets = currentJournal.readDebits.reduce((sum, d) => sum + d.sourceGetsUsed, 0);
    const usedCatalogCalls = currentJournal.readDebits.reduce((sum, d) => sum + d.catalogCallsUsed, 0);
    const initialBudget = {
      remainingPhysicalCalls: currentJournal.budget?.remainingPhysicalCalls ?? RESEARCH_GRAPH_BOUNDS.maxPhysicalCalls,
      remainingModelTurns: currentJournal.budget?.remainingModelTurns ?? RESEARCH_GRAPH_BOUNDS.maxModelTurnsPerEpoch,
      remainingIndexGets: Math.min(
        currentJournal.budget?.remainingIndexGets ?? RESEARCH_GRAPH_BOUNDS.maxIndexGets,
        Math.max(0, RESEARCH_GRAPH_BOUNDS.maxIndexGets - usedIndexGets),
      ),
      remainingSourceGets: Math.min(
        currentJournal.budget?.remainingSourceGets ?? RESEARCH_GRAPH_BOUNDS.maxSourceGets,
        Math.max(0, RESEARCH_GRAPH_BOUNDS.maxSourceGets - usedSourceGets),
      ),
      remainingCatalogCalls: Math.min(
        currentJournal.budget?.remainingCatalogCalls ?? RESEARCH_GRAPH_BOUNDS.maxCatalogCalls,
        Math.max(0, RESEARCH_GRAPH_BOUNDS.maxCatalogCalls - usedCatalogCalls),
      ),
      remainingInputTokens: currentJournal.budget?.remainingInputTokens ?? RESEARCH_GRAPH_BOUNDS.maxInputTokens,
      remainingOutputTokens: currentJournal.budget?.remainingOutputTokens ?? RESEARCH_GRAPH_BOUNDS.maxOutputTokens,
    };

    const cursorToTaskPhase = (cursor: string): 'PLANNING' | 'COLLECTING' | 'VERIFYING' | 'SYNTHESIZING' => {
      if (cursor === 'PLAN') return 'PLANNING';
      if (cursor === 'OBSERVE' || cursor === 'DECIDE') return 'VERIFYING';
      if (cursor === 'SYNTHESIZE' || cursor === 'VALIDATE' || cursor === 'TERMINAL') return 'SYNTHESIZING';
      return 'COLLECTING';
    };

    const persistJournal = async (next: ResearchExecutionJournalV1): Promise<boolean> => {
      const mappedPhase = cursorToTaskPhase(next.cursor);
      const res = await this.prisma.researchTask.updateMany({
        where: {
          id: lease.taskId,
          workflowEpoch: lease.workflowEpoch,
          writerGeneration: lease.writerGeneration,
          leaseToken: lease.leaseToken,
          leaseUntil: { gt: new Date() },
          deadlineAt: { gt: new Date() },
          status: { in: [...RESEARCH_ACTIVE_STATUSES] },
        },
        data: {
          usageJournal: next as unknown as Prisma.InputJsonValue,
          ...(next.plan ? { plan: next.plan as unknown as Prisma.InputJsonValue } : {}),
          ...(next.evidenceRefs.length > 0 ? { evidence: next.evidenceRefs as unknown as Prisma.InputJsonValue } : {}),
          status: mappedPhase,
          phase: mappedPhase,
        },
      });
      if (res.count === 1) {
        currentJournal = next;
        return true;
      }
      return false;
    };

    class ResearchLeaseLostError extends Error {}

    const persistJournalOrThrow = async (next: ResearchExecutionJournalV1): Promise<void> => {
      const ok = await persistJournal(next);
      if (!ok) {
        throw new ResearchLeaseLostError();
      }
    };

    if (studyBinding && !priorStudyGrant && !(await persistJournal({
      ...currentJournal, researchStudyGrantHash: studyBinding.grantHash,
    }))) return isExpired() ? 'EXPIRED' : 'FENCED';

    const ensureStepIntent = async (
      phase: 'PLAN' | 'DECIDE' | 'SYNTH',
      stepOrdinal: number,
      providerKind: 'PRIMARY' | 'BACKUP',
      inferenceEpoch: number,
      input: Record<string, unknown>,
      stageTimeoutMs: number,
      explicitAsOf?: string,
      fallbackAttempt = 0,
    ): Promise<ResearchPinnedStepIntent> => {
      const intentKey = `${phase}:${lease.workflowEpoch}:${inferenceEpoch}:${stepOrdinal}:${providerKind}${fallbackAttempt > 0 ? `:fallback:${fallbackAttempt}` : ''}`;
      const existing = currentJournal.stepIntents[intentKey];
      if (existing) {
        return existing;
      }
      const intent: ResearchPinnedStepIntent = {
        requestId: deriveResearchCapabilityRequestIdV2(
          lease.taskId,
          phase,
          lease.workflowEpoch,
          inferenceEpoch,
          stepOrdinal,
          providerKind,
          fallbackAttempt,
        ),
        phase,
        providerKind,
        taskWorkflowEpoch: lease.workflowEpoch,
        inferenceWorkflowEpoch: inferenceEpoch,
        stepOrdinal,
        resourceRevision: lease.revision,
        asOf: explicitAsOf ?? pinnedAsOf ?? new Date().toISOString(),
        effectiveDeadlineAt: new Date(Math.min(lease.deadlineAt.getTime(), Date.now() + stageTimeoutMs)).toISOString(),
        inputHash: serviceBodyHash(input),
        sourcePolicyVersion: lease.sourcePolicyVersion,
      };
      await persistJournalOrThrow({
        ...currentJournal,
        stepIntents: {
          ...currentJournal.stepIntents,
          [intentKey]: intent,
        },
      });
      return intent;
    };

    const isDefinitiveProviderFailure = (failure?: {
      category?: string;
      providerStatus?: number;
    }): boolean => {
      if (!failure) return false;
      if (
        failure.category === 'TRANSIENT_SERVER_ERROR' &&
        failure.providerStatus !== undefined &&
        failure.providerStatus >= 500 &&
        failure.providerStatus < 600
      ) {
        return true;
      }
      return [
        'RATE_LIMIT_EXCEEDED',
        'DAILY_QUOTA_EXCEEDED',
        'PROVIDER_HOLD',
        'PROVIDER_UNAVAILABLE',
        'TRANSPORT_FAILURE',
      ].includes(failure.category ?? '');
    };

    const isQuotaReason = (reason?: string, category?: string, status?: number): boolean =>
      reason === 'QUOTA_EXCEEDED' ||
      reason === 'PROVIDER_QUOTA' ||
      category === 'RATE_LIMIT_EXCEEDED' ||
      category === 'DAILY_QUOTA_EXCEEDED' ||
      status === 429;

    const invokeGraphModel = async (
      phase: 'PLAN' | 'DECIDE' | 'SYNTH',
      stepOrdinal: number,
      inputSchema: 'research.plan.v2' | 'research.next-action.v1' | 'research.synthesize.v1',
      input: Record<string, unknown>,
      maxOutputTokens: number,
      stageTimeoutMs: number,
      explicitAsOf?: string,
    ): Promise<{
      ok: boolean;
      payload?: Record<string, unknown>;
      callsUsed: number;
      inputTokens: number;
      outputTokens: number;
      inferenceWorkflowEpoch?: number;
      uncertain?: boolean;
      reason?: string;
    }> => {
      const invokeWithProvider = async (
        providerKind: 'PRIMARY' | 'BACKUP',
        inferenceEpoch: number,
        overrideMaxOutputTokens?: number,
        fallbackAttempt = 0,
      ) => {
        const effectiveMaxOutputTokens =
          overrideMaxOutputTokens ??
          (providerKind === 'BACKUP'
            ? phase === 'PLAN'
              ? Math.min(1_000, maxOutputTokens)
              : phase === 'DECIDE'
                ? Math.min(300, maxOutputTokens)
                : Math.min(3_000, currentJournal.budget?.remainingOutputTokens ?? 3_000, maxOutputTokens)
            : maxOutputTokens);
        const intent = await ensureStepIntent(phase, stepOrdinal, providerKind, inferenceEpoch, input, stageTimeoutMs, explicitAsOf, fallbackAttempt);
        const rawReq = {
          requestId: intent.requestId,
          purpose: 'research-text' as const,
          resource: { kind: 'RESEARCH_TASK' as const, id: lease.taskId, revision: intent.resourceRevision },
          provenance: {
            source: 'SYSTEM' as const,
            actorId: lease.ownerId,
            taskId: lease.taskId,
            ...(lease.conversationId ? { conversationId: lease.conversationId } : {}),
            traceId,
          },
          inputHash: intent.inputHash,
          inputSchema,
          dataPolicy: 'GENERAL' as const,
          consent:
            providerKind === 'BACKUP' && lease.input.backupConsent
              ? {
                  termsVersion: lease.input.backupConsent.termsVersion,
                  profileVersion: lease.input.backupConsent.profileVersion,
                  accepted: true as const,
                }
              : lease.input.consent,
          ...(lease.input.backupConsent ? { backupConsent: lease.input.backupConsent } : {}),
          input,
          options: {
            maxOutputTokens: effectiveMaxOutputTokens,
          },
          deadlineAt: intent.effectiveDeadlineAt,
        };
        const fence = {
          taskId: lease.taskId,
          workflowEpoch: lease.workflowEpoch,
          leaseToken: lease.leaseToken,
          inferenceWorkflowEpoch: inferenceEpoch,
        };
        try {
          const view =
            providerKind === 'BACKUP'
              ? await this.capabilityService.submitBackupCapability('ai-service', rawReq, ['ai:research:use'], signal, fence)
              : await this.capabilityService.submitCapability('ai-service', rawReq, ['ai:research:use'], signal, fence);
          const usage = (view as { usage?: { inputTokens?: number; outputTokens?: number } }).usage;
          const resultObj = view.result as Record<string, unknown> | undefined;
          const providerCalls = typeof resultObj?.providerCalls === 'number' ? resultObj.providerCalls : providerKind === 'BACKUP' ? 1 : 2;
          if (view.status === 'SETTLED' && resultObj) {
            return {
              kind: 'SETTLED' as const,
              payload: resultObj,
              callsUsed: providerCalls,
              inputTokens: usage?.inputTokens ?? 0,
              outputTokens: usage?.outputTokens ?? 0,
              intent,
            };
          }
          if (view.status === 'RUNNING' || view.status === 'UNKNOWN') {
            return { kind: 'UNCERTAIN' as const, intent, reason: view.reason };
          }
          return { kind: 'FAILED' as const, intent, reason: view.reason ?? 'UNAVAILABLE' };
        } catch (error) {
          console.warn(JSON.stringify({
            event: 'ai.research_graph.model_call_failed',
            taskRef: lease.taskId.slice(0, 8),
            phase,
            stepOrdinal,
            workflowEpoch: lease.workflowEpoch,
            inferenceEpoch,
            providerKind,
          }));
          if (!(error instanceof AiCapabilityError)) {
            const projection = await this.capabilityService.getUsageProjection?.('ai-service', intent.requestId).catch(() => undefined);
            if (!projection || projection.dispatchCertainty !== 'NOT_SENT') {
              return { kind: 'UNCERTAIN' as const, intent, reason: 'UNAVAILABLE' };
            }
          }
          return { kind: 'FAILED' as const, intent, reason: error instanceof AiCapabilityError ? error.code : 'UNAVAILABLE' };
        }
      };

      const initialKind: 'PRIMARY' | 'BACKUP' = currentJournal.activeInferenceEpoch >= 2 ? 'BACKUP' : 'PRIMARY';
      const firstAttempt = await invokeWithProvider(initialKind, currentJournal.activeInferenceEpoch);
      if (firstAttempt.kind === 'SETTLED') {
        return {
          ok: true,
          payload: firstAttempt.payload,
          callsUsed: firstAttempt.callsUsed,
          inputTokens: firstAttempt.inputTokens,
          outputTokens: firstAttempt.outputTokens,
        };
      }

      const extractAttemptUsage = (proj?: {
        physicalPhases?: unknown[];
        dispatchCertainty?: string;
        inputTokens?: number;
        outputTokens?: number;
        providerFailure?: { providerStatus?: number };
      }) => {
        const callsUsed = proj?.physicalPhases?.length ?? (proj?.dispatchCertainty === 'NOT_SENT' ? 0 : 1);
        const dispatched = Boolean(proj && proj.dispatchCertainty !== 'NOT_SENT');
        const inputTokens = dispatched ? (proj?.inputTokens ?? 0) : 0;
        const definitiveHttpError = proj?.dispatchCertainty === 'SENT'
          && proj?.providerFailure?.providerStatus !== undefined
          && (proj.providerFailure.providerStatus === 429
            || (proj.providerFailure.providerStatus >= 500 && proj.providerFailure.providerStatus < 600));
        const outputTokens = dispatched
          ? (proj?.outputTokens ?? (
              definitiveHttpError
                ? 0
                : phase === 'PLAN'
                  ? RESEARCH_GRAPH_BOUNDS.planOutputTokens
                  : phase === 'DECIDE'
                    ? RESEARCH_GRAPH_BOUNDS.decideOutputTokens
                    : RESEARCH_GRAPH_BOUNDS.synthOutputTokens
            ))
          : 0;
        return { callsUsed, inputTokens, outputTokens };
      };

      const projection = await this.capabilityService.getUsageProjection?.('ai-service', firstAttempt.intent.requestId).catch(() => undefined);
      const {
        callsUsed: primaryCallsUsed,
        inputTokens: primaryInputTokens,
        outputTokens: primaryOutputTokens,
      } = extractAttemptUsage(projection);

      // Task-level Backup check: fail-closed HOLD by default unless authorized, consented, eligible, and single switch!
      // Study mode disables backup failover to preserve single-route comparability.
      const backupPolicyAllowed = !studyBinding && (
        deps.allowResearchTextBackup !== undefined
          ? Boolean(deps.allowResearchTextBackup)
          : isResearchBackupEnabled()
      );
      const consentAccepted = Boolean(lease.input.backupConsent?.accepted);
      const switchNotConsumed = currentJournal.activeInferenceEpoch === 1 && Object.keys(currentJournal.backupClaims).length === 0;
      if (initialKind === 'PRIMARY' && backupPolicyAllowed && consentAccepted && switchNotConsumed) {
        const latestBudget = currentJournal.budget ?? initialBudget;
        const remainingCallsAfterPrimary = Math.max(0, latestBudget.remainingPhysicalCalls - primaryCallsUsed);
        const remainingInputAfterPrimary = Math.max(0, latestBudget.remainingInputTokens - primaryInputTokens);
        const remainingOutputAfterPrimary = Math.max(0, latestBudget.remainingOutputTokens - primaryOutputTokens);
        const suffix = phase === 'PLAN'
          ? {
              calls: 3,
              minOutput: 3_600,
              time: RESEARCH_GRAPH_BOUNDS.planTimeoutMs + RESEARCH_GRAPH_BOUNDS.decideTimeoutMs + RESEARCH_GRAPH_BOUNDS.synthTimeoutMs,
              backupMaxOutput: Math.min(1_000, maxOutputTokens),
            }
          : phase === 'DECIDE'
            ? {
                calls: 2,
                minOutput: 2_800,
                time: RESEARCH_GRAPH_BOUNDS.decideTimeoutMs + RESEARCH_GRAPH_BOUNDS.synthTimeoutMs,
                backupMaxOutput: Math.min(300, maxOutputTokens),
              }
            : {
                calls: 1,
                minOutput: 2_500,
                time: RESEARCH_GRAPH_BOUNDS.synthTimeoutMs,
                backupMaxOutput: Math.min(3_000, remainingOutputAfterPrimary),
              };
        const budgetReady =
          remainingCallsAfterPrimary >= suffix.calls &&
          remainingInputAfterPrimary > 0 &&
          remainingOutputAfterPrimary >= suffix.minOutput &&
          suffix.backupMaxOutput > 0 &&
          lease.deadlineAt.getTime() - Date.now() >= suffix.time + 5_000;
        const failure = projection?.providerFailure;
        const normalizedOrigin = failure
          ? (failure.errorOrigin === 'NETWORK' && failure.category === 'TRANSPORT_FAILURE'
              ? 'PROVIDER'
              : failure.errorOrigin ?? 'UNKNOWN')
          : undefined;
        const decision = classifyInferenceFallback({
          failure: failure
            ? {
                provider: failure.provider,
                origin: normalizedOrigin!,
                category: failure.category,
                httpStatus: failure.providerStatus,
                phase: failure.phase,
                dispatchCertainty: projection.dispatchCertainty,
              }
            : undefined,
          switchConsumed: !switchNotConsumed,
          restartSafe: Boolean(
            projection && ['NOT_SENT', 'SENT', 'UNKNOWN'].includes(projection.dispatchCertainty),
          ),
          routeAuthorized: backupPolicyAllowed && consentAccepted,
          budgetReady,
          sourceHasResult: false,
        });
        if (decision === 'ELIGIBLE') {
          const backupEpoch = 2;
          const backupStepIntent = await ensureStepIntent(phase, stepOrdinal, 'BACKUP', backupEpoch, input, stageTimeoutMs, explicitAsOf);
          const failureCategory = projection?.providerFailure?.category;
          const reasonCode =
            failureCategory === 'RATE_LIMIT_EXCEEDED' || failureCategory === 'DAILY_QUOTA_EXCEEDED'
              ? ('PROVIDER_QUOTA' as const)
              : failureCategory === 'TRANSPORT_FAILURE'
                ? ('PROVIDER_TRANSPORT_UNCERTAIN' as const)
                : ('PROVIDER_UNAVAILABLE' as const);
          await persistJournalOrThrow({
            ...currentJournal,
            activeInferenceEpoch: backupEpoch,
            backupClaims: {
              ...currentJournal.backupClaims,
              '1->2': {
                version: 1,
                fromInferenceEpoch: 1,
                toInferenceEpoch: backupEpoch,
                sourceRequestId: firstAttempt.intent.requestId,
                backupRootRequestId: backupStepIntent.requestId,
                provider: 'groq',
                reasonCode,
                state: 'CLAIMED',
                claimedAt: new Date().toISOString(),
              },
            },
          });
          const backupAttempt = await invokeWithProvider('BACKUP', backupEpoch, suffix.backupMaxOutput);
          const existingClaim = currentJournal.backupClaims['1->2'];
          if (existingClaim && (backupAttempt.kind === 'SETTLED' || backupAttempt.kind === 'FAILED')) {
            await persistJournalOrThrow({
              ...currentJournal,
              backupClaims: {
                ...currentJournal.backupClaims,
                '1->2': {
                  ...existingClaim,
                  state: backupAttempt.kind === 'SETTLED' ? 'SETTLED' : 'FAILED',
                },
              },
            });
          }
          if (backupAttempt.kind === 'SETTLED') {
            return {
              ok: true,
              payload: backupAttempt.payload,
              callsUsed: primaryCallsUsed + backupAttempt.callsUsed,
              inputTokens: primaryInputTokens + backupAttempt.inputTokens,
              outputTokens: primaryOutputTokens + backupAttempt.outputTokens,
              inferenceWorkflowEpoch: backupEpoch,
            };
          }
          if (backupAttempt.kind === 'UNCERTAIN') {
            const backupProj = await this.capabilityService.getUsageProjection?.('ai-service', backupAttempt.intent.requestId).catch(() => undefined);
            const failure = backupProj?.providerFailure;
            if ((failure?.provider === 'groq' || failure?.provider === 'openrouter') && isDefinitiveProviderFailure(failure)) {
              return {
                ok: false,
                callsUsed: primaryCallsUsed + 1,
                inputTokens: primaryInputTokens,
                outputTokens: primaryOutputTokens,
                inferenceWorkflowEpoch: backupEpoch,
                uncertain: false,
                reason: isQuotaReason(
                  backupAttempt.reason,
                  failure.category,
                  failure.providerStatus,
                )
                  ? 'PROVIDER_QUOTA'
                  : 'PROVIDER_UNAVAILABLE',
              };
            }
            return { ok: false, callsUsed: primaryCallsUsed + 1, inputTokens: 0, outputTokens: 0, uncertain: true, reason: 'PROVIDER_OUTCOME_UNCERTAIN' };
          }
          return {
            ok: false,
            callsUsed: primaryCallsUsed + 1,
            inputTokens: primaryInputTokens,
            outputTokens: primaryOutputTokens,
            inferenceWorkflowEpoch: backupEpoch,
            uncertain: false,
            reason: isQuotaReason(backupAttempt.reason) ? 'PROVIDER_QUOTA' : 'PROVIDER_UNAVAILABLE',
          };
        }
      }

      if (firstAttempt.kind === 'UNCERTAIN') {
        if (projection?.dispatchCertainty !== 'UNKNOWN' && isDefinitiveProviderFailure(projection?.providerFailure)
          && projection?.providerFailure?.category !== 'TRANSPORT_FAILURE') {
          return {
            ok: false,
            callsUsed: primaryCallsUsed || 1,
            inputTokens: primaryInputTokens,
            outputTokens: primaryOutputTokens,
            uncertain: false,
            reason: isQuotaReason(
              firstAttempt.reason,
              projection?.providerFailure?.category,
              projection?.providerFailure?.providerStatus,
            )
              ? 'PROVIDER_QUOTA'
              : 'PROVIDER_UNAVAILABLE',
          };
        }
        return { ok: false, callsUsed: primaryCallsUsed || 1, inputTokens: 0, outputTokens: 0, uncertain: true, reason: 'PROVIDER_OUTCOME_UNCERTAIN' };
      }

      const normalizedFailedReason =
        firstAttempt.reason === 'QUOTA_EXCEEDED'
          ? 'PROVIDER_QUOTA'
          : firstAttempt.reason === 'UNAVAILABLE'
            ? 'PROVIDER_UNAVAILABLE'
            : (firstAttempt.reason ?? 'PROVIDER_UNAVAILABLE');
      return {
        ok: false,
        callsUsed: primaryCallsUsed || 1,
        inputTokens: primaryInputTokens,
        outputTokens: primaryOutputTokens,
        uncertain: false,
        reason: isQuotaReason(
          firstAttempt.reason,
          projection?.providerFailure?.category,
          projection?.providerFailure?.providerStatus,
        )
          ? 'PROVIDER_QUOTA'
          : normalizedFailedReason,
      };
    };

    const studySources = studyBinding?.grant.definition.capture.sources;
    const studySnapshots = studyBinding?.grant.definition.capture.snapshots;
    const allowedPublishers = (studySources ?? APPROVED_PUBLISHERS).map((publisher) => publisher.publisherKey);
    const snapshotUrlAllowed = (url?: string) => !studySnapshots
      || studySnapshots.some(snapshot => snapshot.normalizedUrl === url);
    const snapshotEvidence = (evidence: ResearchEvidenceV1[]) => studySnapshots
      ? evidence.filter(item => studyCaptureAllowsSnapshots(studySnapshots, [item])) : evidence;
    const runStartMs = Date.now();
    let graphOut: ResearchGraphStateValue;
    try {
      graphOut = await graphSvc.run(
        {
          taskId: lease.taskId,
          engineVersion: 'LANGGRAPH_V1',
          workflowEpoch: lease.workflowEpoch,
          inferenceWorkflowEpoch: currentJournal.activeInferenceEpoch,
          cursor: currentJournal.cursor,
          logicalStepOrdinal: currentJournal.logicalStepOrdinal,
          adaptationUsed: currentJournal.adaptationUsed,
          goal: lease.input.goal,
          language: lease.input.language,
          researchMode: effectiveMode,
          ...(lease.input.constraints ? { constraints: lease.input.constraints } : {}),
          ...(lease.input.versionConstraint ? { versionConstraint: lease.input.versionConstraint } : {}),
          researchPlan: currentJournal.plan,
          pendingActions: currentJournal.pendingActions,
          actionHistory: currentJournal.actionHistory,
          candidateRefs: currentJournal.candidateRefs,
          evidenceRefs: currentJournal.evidenceRefs,
          observation: currentJournal.observation,
          lastDecision: currentJournal.lastDecision,
          budgetProjection: initialBudget,
          ...(currentJournal.lastStopReason ? { stopReason: currentJournal.lastStopReason } : {}),
          resultCandidate: currentJournal.resultCandidate,
        },
        {
          signal,
          physicalCallsPerTurn: (state) => (state.inferenceWorkflowEpoch >= 2 ? 1 : 2),
          deadlineAt: lease.deadlineAt.getTime(),
          checkFence: async () => {
            if (!(await stillOwned())) {
              return { ok: false, status: isExpired() ? 'EXPIRED' : 'FENCED', reason: isExpired() ? 'EXPIRED' : 'FENCED' };
            }
            return { ok: true };
          },
          onCheckpoint: async (snapshot: ResearchGraphStateValue) => {
            await persistJournalOrThrow({
              ...currentJournal,
              cursor: snapshot.cursor as ResearchExecutionJournalV1['cursor'],
              logicalStepOrdinal: snapshot.logicalStepOrdinal,
              activeInferenceEpoch: Math.max(currentJournal.activeInferenceEpoch, snapshot.inferenceWorkflowEpoch),
              adaptationUsed: snapshot.adaptationUsed,
              plan: snapshot.researchPlan,
              pendingActions: snapshot.pendingActions,
              actionHistory: snapshot.actionHistory,
              candidateRefs: snapshot.candidateRefs,
              evidenceRefs: snapshot.evidenceRefs,
              observation: snapshot.observation,
              lastDecision: snapshot.lastDecision,
              budget: snapshot.budgetProjection,
              ...(snapshot.stopReason ? { lastStopReason: snapshot.stopReason } : {}),
              resultCandidate: snapshot.resultCandidate,
            });
          },
        planStep: async (args) => {
          const stepOrd = args.stepOrdinal ?? 0;
          const res = await invokeGraphModel(
            'PLAN',
            stepOrd,
            'research.plan.v2',
            {
              goal: args.goal,
              language: args.language,
              researchMode: args.researchMode,
              ...(args.constraints ? { constraints: args.constraints } : {}),
              ...(lease.input.asOf ? { asOf: lease.input.asOf } : {}),
              ...(lease.input.versionConstraint ? { versionConstraint: lease.input.versionConstraint } : {}),
              allowedPublishers,
            },
            RESEARCH_GRAPH_BOUNDS.planOutputTokens,
            RESEARCH_GRAPH_BOUNDS.planTimeoutMs,
          );
          if (!res.ok) return res;
          const parsedPlan = researchPlanV2Schema.safeParse(res.payload?.plan);
          if (!parsedPlan.success) return { ok: false, callsUsed: res.callsUsed, inputTokens: res.inputTokens, outputTokens: res.outputTokens, ...(res.inferenceWorkflowEpoch !== undefined ? { inferenceWorkflowEpoch: res.inferenceWorkflowEpoch } : {}), reason: 'PLAN_SCHEMA_INVALID' };
          return { ok: true, plan: parsedPlan.data, callsUsed: res.callsUsed, inputTokens: res.inputTokens, outputTokens: res.outputTokens, ...(res.inferenceWorkflowEpoch !== undefined ? { inferenceWorkflowEpoch: res.inferenceWorkflowEpoch } : {}) };
        },
        executeToolAction: async (action, state, stepOrdinal) => {
          if (studySources && (action.kind === 'READ_CATALOG'
            || action.kind === 'SEARCH_INDEX' && action.publisherFamilies.some((family) => !allowedPublishers.includes(family)))) {
            return { status: 'DENIED', evidence: [], candidates: [], indexGetsUsed: 0, sourceGetsUsed: 0, catalogCallsUsed: 0, reason: 'STUDY_SOURCE_OUTSIDE_SCOPE' };
          }
          const collectSignal = AbortSignal.any([
            signal,
            AbortSignal.timeout(Math.max(4_000, Math.min(RESEARCH_GRAPH_BOUNDS.readTimeoutMs * 3, lease.deadlineAt.getTime() - Date.now() - 5_000))),
          ]);
          const ord = stepOrdinal ?? state.logicalStepOrdinal;
          const fp = normalizeActionFingerprint(action);
          const recordDebit = async (indexGetsUsed: number, sourceGetsUsed: number, catalogCallsUsed: number) => {
            await persistJournalOrThrow({
              ...currentJournal,
              readDebits: [
                ...currentJournal.readDebits,
                {
                  stepOrdinal: ord,
                  actionFingerprint: fp,
                  indexGetsUsed,
                  sourceGetsUsed,
                  catalogCallsUsed,
                  recordedAt: new Date().toISOString(),
                },
              ],
            });
          };

          if (action.kind === 'SEARCH_INDEX') {
            const indexBudget = state.adaptationUsed ? state.budgetProjection.remainingIndexGets
              : Math.min(state.budgetProjection.remainingIndexGets,
                Math.max(0, RESEARCH_GRAPH_BOUNDS.initialExternalIndexReserve
                  - currentJournal.readDebits.reduce((sum, debit) => sum + debit.indexGetsUsed, 0)));
            const publisherFamilies = studySources
              ? action.publisherFamilies.filter(publisher => allowedPublishers.includes(publisher)) : action.publisherFamilies;
            const planForSearch: ResearchPlanV1 = {
              version: 1,
              researchMode: state.researchMode,
              subQuestions: state.researchPlan?.subQuestions ?? [{ questionId: 'q1', question: state.goal.slice(0, 350), desiredEvidenceKind: 'MANUAL' }],
              queries: [action.query],
              publisherFamilies,
              clarificationNeeded: false,
            };
            const maxIdx = Math.min(publisherFamilies.length, indexBudget);
            if (maxIdx <= 0) {
              return { status: 'DENIED', evidence: [], candidates: [], indexGetsUsed: 0, sourceGetsUsed: 0, catalogCallsUsed: 0, reason: 'INDEX_BUDGET_EXHAUSTED' };
            }
            let candidates: ExternalSearchCandidate[] = [];
            let indexErrored = false;
            await recordDebit(maxIdx, 0, 0);
            try {
              candidates = await searchIndexFn(
                planForSearch,
                {
                  policyVersion: PUBLISHER_INDEX_POLICY_VERSION,
                  maxIndexGets: maxIdx,
                  ...(lease.input.versionConstraint ? { versionConstraint: lease.input.versionConstraint } : {}),
                  seeds: studySources ? lease.input.seeds.filter((url) => {
                    const publisher = matchApprovedPublisherUrl(url);
                    return publisher && allowedPublishers.includes(publisher.publisherKey) && snapshotUrlAllowed(publisher.normalizedUrl);
                  }) : lease.input.seeds,
                },
                collectSignal,
              );
              if (studySources) candidates = candidates.filter(candidate => studyCaptureAllowsSources(studySources, [candidate])
                && snapshotUrlAllowed(candidate.normalizedUrl));
            } catch {
              indexErrored = true;
            }
            const readCap = Math.min(1, state.budgetProjection.remainingSourceGets, candidates.length);
            const toRead = candidates.slice(0, readCap);
            let collected: { evidence: ResearchEvidenceV1[]; failedUrls: string[]; sourceGets: number } = { evidence: [], failedUrls: [], sourceGets: 0 };
            let readErrored = false;
            if (toRead.length > 0) {
              await recordDebit(0, readCap, 0);
              try {
                collected = await collectExternalFn(
                  toRead,
                  {
                    policyVersion: PUBLISHER_INDEX_POLICY_VERSION,
                    maxWireBytes: 512 * 1024,
                    maxDecodedBytes: 2 * 1024 * 1024,
                    maxChars: 24_000,
                    maxSourceGets: readCap,
                    ...(studySnapshots ? { hashCompleteSnapshot: true } : {}),
                    queryTokens: tokenizeResearchTerms(action.query),
                    ...(lease.input.versionConstraint ? { versionConstraint: lease.input.versionConstraint } : {}),
                  },
                  collectSignal,
                );
              } catch {
                collected = { evidence: [], failedUrls: toRead.map((c) => c.normalizedUrl), sourceGets: readCap };
                readErrored = true;
              }
            }
            const candRefs: ResearchCandidateRef[] = candidates.slice(0, 12).map((c) => ({
              candidateId: c.evidenceId,
              publisherKey: c.publisherKey,
              normalizedUrl: c.normalizedUrl,
              title: c.title,
              epoch: lease.workflowEpoch,
            }));
            if (indexErrored || readErrored) {
              return {
                status: 'UNAVAILABLE',
                evidence: snapshotEvidence(collected.evidence),
                candidates: candRefs,
                indexGetsUsed: maxIdx,
                sourceGetsUsed: readCap,
                catalogCallsUsed: 0,
                reason: indexErrored ? 'INDEX_UNAVAILABLE' : 'SOURCE_UNAVAILABLE',
              };
            }
            const evidence = snapshotEvidence(collected.evidence);
            return {
              status: evidence.length > 0 || candRefs.length > 0 ? 'FOUND' : 'NO_MATCH',
              evidence,
              candidates: candRefs,
              indexGetsUsed: maxIdx,
              sourceGetsUsed: readCap,
              catalogCallsUsed: 0,
            };
          }

          if (action.kind === 'READ_SOURCE') {
            const byId = new Map(state.candidateRefs.filter((c) => c.epoch === state.workflowEpoch
              && (!studySources || allowedPublishers.includes(c.publisherKey)) && snapshotUrlAllowed(c.normalizedUrl)).map((c) => [c.candidateId, c]));
            const targets: ExternalSearchCandidate[] = action.candidateIds
              .map((cid) => byId.get(cid))
              .filter((c): c is ResearchCandidateRef => Boolean(c))
              .map((c) => ({
                evidenceId: c.candidateId,
                sourceKind: 'EXTERNAL',
                publisherKey: c.publisherKey,
                normalizedUrl: c.normalizedUrl,
                title: c.title,
                rightsRef: APPROVED_PUBLISHERS.find((p) => p.publisherKey === c.publisherKey)?.rightsRef ?? 'PUBLIC_DOC',
                score: 100,
              }));
            const maxReads = Math.min(targets.length, state.budgetProjection.remainingSourceGets);
            if (maxReads <= 0) {
              return { status: 'DENIED', evidence: [], candidates: [], indexGetsUsed: 0, sourceGetsUsed: 0, catalogCallsUsed: 0, reason: 'SOURCE_BUDGET_EXHAUSTED' };
            }
            let collected: { evidence: ResearchEvidenceV1[]; failedUrls: string[]; sourceGets: number };
            let readErrored = false;
            await recordDebit(0, maxReads, 0);
            try {
              collected = await collectExternalFn(
                targets.slice(0, maxReads),
                {
                  policyVersion: PUBLISHER_INDEX_POLICY_VERSION,
                  maxWireBytes: 512 * 1024,
                  maxDecodedBytes: 2 * 1024 * 1024,
                  maxChars: 24_000,
                  maxSourceGets: maxReads,
                  ...(studySnapshots ? { hashCompleteSnapshot: true } : {}),
                  queryTokens: state.researchPlan ? state.researchPlan.queries.flatMap(tokenizeResearchTerms) : tokenizeResearchTerms(state.goal),
                  ...(lease.input.versionConstraint ? { versionConstraint: lease.input.versionConstraint } : {}),
                },
                collectSignal,
              );
            } catch {
              collected = { evidence: [], failedUrls: targets.slice(0, maxReads).map((c) => c.normalizedUrl), sourceGets: maxReads };
              readErrored = true;
            }
            if (readErrored) {
              return {
                status: 'UNAVAILABLE',
                evidence: [],
                candidates: [],
                indexGetsUsed: 0,
                sourceGetsUsed: maxReads,
                catalogCallsUsed: 0,
                reason: 'SOURCE_UNAVAILABLE',
              };
            }
            const evidence = snapshotEvidence(collected.evidence);
            return {
              status: evidence.length > 0 ? 'FOUND' : 'NO_MATCH',
              evidence,
              candidates: [],
              indexGetsUsed: 0,
              sourceGetsUsed: maxReads,
              catalogCallsUsed: 0,
            };
          }

          if (state.budgetProjection.remainingCatalogCalls <= 0) {
            return { status: 'DENIED', evidence: [], candidates: [], indexGetsUsed: 0, sourceGetsUsed: 0, catalogCallsUsed: 0, reason: 'CATALOG_BUDGET_EXHAUSTED' };
          }
          await recordDebit(0, 0, 1);
          try {
            const catalogItems = await collectCatalogFn(
              {
                researchMode: state.researchMode,
                queries: [action.query],
                subQuestions: state.researchPlan?.subQuestions ?? [{ questionId: 'q1', question: action.query, desiredEvidenceKind: 'CATALOG_PUBLIC' }],
              },
              state.goal,
              collectSignal,
            );
            return {
              status: catalogItems.length > 0 ? 'FOUND' : 'NO_MATCH',
              evidence: catalogItems,
              candidates: [],
              indexGetsUsed: 0,
              sourceGetsUsed: 0,
              catalogCallsUsed: 1,
            };
          } catch {
            return { status: 'UNAVAILABLE', evidence: [], candidates: [], indexGetsUsed: 0, sourceGetsUsed: 0, catalogCallsUsed: 1, reason: 'CATALOG_UNAVAILABLE' };
          }
        },
        decideStep: async (observation, state, stepOrdinal) => {
          const ord = stepOrdinal ?? state.logicalStepOrdinal;
          const baseInput = {
            goal: state.goal,
            language: state.language,
            researchMode: state.researchMode,
            observation,
            allowedPublishers: state.researchPlan?.publisherFamilies ?? allowedPublishers,
          };
          const candidateIds = new Set(observation.availableCandidateIds);
          const exportableEvidence = snapshotEvidence(state.evidenceRefs).filter(item => isResearchEvidenceProviderExportable(item)
            && (!studySources || studyCaptureAllowsSources(studySources, [item])));
          const candidates = state.candidateRefs.flatMap(ref => {
            if (ref.epoch !== state.workflowEpoch || !candidateIds.has(ref.candidateId)) return [];
            const source = matchApprovedPublisherUrl(ref.normalizedUrl);
            if (!source?.allowProviderExport || source.publisherKey !== ref.publisherKey
              || (studySources && !allowedPublishers.includes(ref.publisherKey)) || !snapshotUrlAllowed(ref.normalizedUrl)) return [];
            const path = new URL(source.normalizedUrl).pathname;
            const title = studySnapshots
              ? exportableEvidence.find(item => item.normalizedUrl === source.normalizedUrl)?.title ?? path.slice(0, 300)
              : ref.title;
            return [{ candidateId: ref.candidateId, publisherKey: ref.publisherKey, title, path }];
          }).slice(0, 12);
          const evidence = exportableEvidence.map(item => ({
            evidenceId: item.evidenceId,
            title: item.title,
            ...(item.publishedAtOrVersion ? { version: item.publishedAtOrVersion } : {}),
            ...(item.excerpt ? { excerpt: item.excerpt.slice(0, 400) } : {}),
            stale: item.stale,
          }));
          const legacyIntent = Object.values(currentJournal.stepIntents).some(intent =>
            intent.phase === 'DECIDE' && intent.taskWorkflowEpoch === lease.workflowEpoch
            && intent.stepOrdinal === ord && intent.inputHash === serviceBodyHash(baseInput));
          const res = await invokeGraphModel(
            'DECIDE',
            ord,
            'research.next-action.v1',
            legacyIntent ? baseInput : {
              ...baseInput,
              ...(state.constraints ? { constraints: state.constraints } : {}),
              ...(state.researchPlan ? { subQuestions: state.researchPlan.subQuestions } : {}),
              ...(state.versionConstraint ? { versionConstraint: state.versionConstraint } : {}),
              candidates,
              evidence,
            },
            RESEARCH_GRAPH_BOUNDS.decideOutputTokens,
            RESEARCH_GRAPH_BOUNDS.decideTimeoutMs,
          );
          if (!res.ok) return res;
          const parsedDec = researchDecisionV1Schema.safeParse(res.payload?.decision);
          if (!parsedDec.success) return { ok: false, callsUsed: res.callsUsed, inputTokens: res.inputTokens, outputTokens: res.outputTokens, ...(res.inferenceWorkflowEpoch !== undefined ? { inferenceWorkflowEpoch: res.inferenceWorkflowEpoch } : {}), reason: 'DECIDE_SCHEMA_INVALID' };
          return { ok: true, decision: parsedDec.data, callsUsed: res.callsUsed, inputTokens: res.inputTokens, outputTokens: res.outputTokens, ...(res.inferenceWorkflowEpoch !== undefined ? { inferenceWorkflowEpoch: res.inferenceWorkflowEpoch } : {}) };
        },
        synthStep: async ({ plan, evidence, observation, constraints, stepOrdinal }) => {
          const ord = stepOrdinal ?? 0;
          const providerKind = currentJournal.activeInferenceEpoch >= 2 ? 'BACKUP' : 'PRIMARY';
          const exactKey = `SYNTH:${lease.workflowEpoch}:${currentJournal.activeInferenceEpoch}:${ord}:${providerKind}`;
          const existingSynthIntent =
            currentJournal.stepIntents[exactKey] ??
            Object.values(currentJournal.stepIntents).find(
              (intent) => intent.phase === 'SYNTH' && intent.taskWorkflowEpoch === lease.workflowEpoch,
            );
          const asOf = pinnedAsOf ?? existingSynthIntent?.asOf ?? new Date().toISOString();
          const effectiveConstraints = constraints ?? lease.input.constraints;
          const criterionStudy = studyBinding?.studyCase.variant === 'ASSESS'
            ? {
              caseId: studyBinding.studyCase.caseId,
              inputHash: studyBinding.studyCase.researchInputHash,
              options: studyBinding.studyCase.options,
              criteria: studyBinding.studyCase.criteria,
            }
            : undefined;
          const res = await invokeGraphModel(
            'SYNTH',
            ord,
            'research.synthesize.v1',
            {
              goal: lease.input.goal,
              language: lease.input.language,
              researchMode: effectiveMode,
              ...(effectiveConstraints ? { constraints: effectiveConstraints } : {}),
              asOf,
              subQuestions: plan.subQuestions,
              evidencePacket: evidence,
              ...(observation ? { observation } : {}),
              ...(criterionStudy ? { criterionStudy } : {}),
            },
            RESEARCH_GRAPH_BOUNDS.synthOutputTokens,
            RESEARCH_GRAPH_BOUNDS.synthTimeoutMs,
            asOf,
          );
          if (!res.ok) return res;
          return {
            ok: true,
            result: res.payload?.result as ResearchResultV1 | undefined,
            callsUsed: res.callsUsed,
            inputTokens: res.inputTokens,
            outputTokens: res.outputTokens,
            ...(res.inferenceWorkflowEpoch !== undefined ? { inferenceWorkflowEpoch: res.inferenceWorkflowEpoch } : {}),
          };
        },
      },
      );
    } catch (error) {
      if (error instanceof ResearchLeaseLostError) {
        return isExpired() ? 'EXPIRED' : 'FENCED';
      }
      throw error;
    }

    console.info(JSON.stringify({
      event: 'ai.research_graph.run_finished',
      taskRef: lease.taskId.slice(0, 8),
      workflowEpoch: lease.workflowEpoch,
      inferenceEpoch: currentJournal.activeInferenceEpoch,
      terminalStatus: graphOut.terminalStatus,
      stopReason: graphOut.stopReason ?? null,
      adaptationUsed: graphOut.adaptationUsed,
      steps: graphOut.nodeTrace.length,
      durationMs: Date.now() - runStartMs,
    }));

    if (graphOut.stopReason === 'PROVIDER_OUTCOME_UNCERTAIN') {
      return 'UNCERTAIN';
    }
    if (
      graphOut.stopReason === 'PROVIDER_UNAVAILABLE' ||
      graphOut.stopReason === 'PROVIDER_QUOTA' ||
      graphOut.stopReason === 'SYNTHESIS_FALLBACK'
    ) {
      if (graphOut.evidenceRefs.length > 0) {
        const partialReason = graphOut.stopReason === 'PROVIDER_QUOTA'
          ? 'PROVIDER_QUOTA_EXHAUSTED'
          : graphOut.stopReason === 'PROVIDER_UNAVAILABLE'
            ? 'PROVIDER_TEMPORARILY_UNAVAILABLE'
            : 'SYNTHESIS_FALLBACK';
        const busyLimitation = lease.input.language === 'vi'
          ? 'Trợ lý AI hiện đang bận trong bước tổng hợp; đã lưu các nguồn đã xác minh bên dưới để bạn tham khảo và thử lại sau.'
          : 'The AI assistant is currently busy during synthesis; verified sources have been saved below for you to review or retry later.';
        const partialSummary =
          partialReason === 'SYNTHESIS_FALLBACK'
            ? (lease.input.language === 'vi'
                ? `Đã thu thập ${graphOut.evidenceRefs.length} nguồn công khai đã xác minh, nhưng bước tổng hợp tự động chưa hoàn tất.`
                : `Collected ${graphOut.evidenceRefs.length} verified public sources, but automated synthesis did not complete.`)
            : (lease.input.language === 'vi'
                ? `Đã thu thập ${graphOut.evidenceRefs.length} nguồn công khai đã xác minh. Trợ lý AI hiện đang bận. Vui lòng thử lại sau.`
                : `Collected ${graphOut.evidenceRefs.length} verified public sources. The AI assistant is currently busy. Please try again later.`);
        const partialResult: ResearchResultV1 = partialReason === 'SYNTHESIS_FALLBACK' && graphOut.resultCandidate
          ? graphOut.resultCandidate
          : {
              version: 1,
              status: 'PARTIAL',
              summary: partialSummary,
              findings: [],
              sources: graphOut.evidenceRefs.slice(0, RESEARCH_GRAPH_BOUNDS.maxSources).map((ev) => ({
                evidenceId: ev.evidenceId,
                publisherKey: ev.publisherKey,
                title: ev.title,
                ...(ev.normalizedUrl ? { url: ev.normalizedUrl } : {}),
                ...(ev.entityId ? { entityId: ev.entityId } : {}),
                retrievedAt: ev.retrievedAt,
                ...(ev.publishedAtOrVersion ? { publishedAtOrVersion: ev.publishedAtOrVersion } : {}),
                rightsRef: ev.rightsRef,
              })),
              conflicts: [],
              limitations: [busyLimitation],
              asOf: new Date().toISOString(),
            };
        return this.commitTerminal(
          lease,
          'PARTIAL',
          partialReason,
          partialResult,
          graphOut.evidenceRefs,
          traceId,
          currentJournal,
          studyBinding,
          currentJournal.activeInferenceEpoch,
        );
      }
      const failedReason = graphOut.stopReason === 'PROVIDER_QUOTA' ? 'PROVIDER_QUOTA_EXHAUSTED' : 'PROVIDER_TEMPORARILY_UNAVAILABLE';
      return this.commitTerminalFailed(
        lease,
        failedReason,
        graphOut.evidenceRefs,
        { ...currentJournal, budget: graphOut.budgetProjection },
      ).then(async (status) => {
        if (studyBinding && status === 'COMPLETED') {
          await this.recordStudyTerminal(lease, studyBinding, currentJournal.activeInferenceEpoch, 'FAILED', failedReason);
        }
        return status;
      });
    }
    if (graphOut.terminalStatus === 'EXPIRED') {
      return 'EXPIRED';
    }
    if (graphOut.terminalStatus === 'FENCED') {
      return 'FENCED';
    }
    const finalResult = graphOut.resultCandidate;
    if (!finalResult) {
      return isExpired() ? 'EXPIRED' : 'FENCED';
    }
    const terminalStatus = finalResult.status === 'COMPLETE' ? ('COMPLETED' as const) : ('PARTIAL' as const);
    const reason =
      graphOut.stopReason ??
      (finalResult.status === 'INSUFFICIENT_EVIDENCE' ? 'INSUFFICIENT_EVIDENCE' : undefined);
    return this.commitTerminal(lease, terminalStatus, reason, finalResult, graphOut.evidenceRefs,
      traceId, currentJournal, studyBinding, currentJournal.activeInferenceEpoch);
  }

  private async runGraphV2(
    lease: ResearchLease,
    signal: AbortSignal,
    initialJournal: ResearchExecutionJournalV2,
    taskRevision: number,
    deps: ResearchRunnerDeps,
    stillOwned: () => Promise<boolean>,
    isExpired: () => boolean,
    traceId: string,
  ): Promise<ResearchRunDisposition> {
    const searchIndexFn = deps.searchIndex ?? searchPublisherIndex;
    const collectExternalFn = deps.collectExternal ?? collectResearchEvidence;
    const collectCatalogFn = deps.collectCatalog ?? collectCatalogResearchEvidence;
    const effectiveMode = lease.input.researchMode ?? 'GENERAL_RESEARCH';

    const deriveStepUuid = (
      stepId: string,
      attemptOrdinal: number,
      basisHash: string,
    ): string => {
      const hex = createHash('sha256')
        .update(`nexedu.research-v2.step.v1\0${lease.taskId}\0${lease.workflowEpoch}\0${stepId}\0${attemptOrdinal}\0${basisHash}`)
        .digest('hex');
      return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-4${hex.slice(13, 16)}-8${hex.slice(17, 20)}-${hex.slice(20, 32)}`;
    };

    const cursorToStatus = (cursor: ResearchExecutionJournalV2['cursor']) => {
      if (cursor === 'PLAN') return 'PLANNING' as const;
      if (cursor === 'ACT') return 'COLLECTING' as const;
      if (cursor === 'OBSERVE' || cursor === 'DECIDE') return 'VERIFYING' as const;
      return 'SYNTHESIZING' as const;
    };

    let currentJournal: ResearchExecutionJournalV2 = researchExecutionJournalV2Schema.parse(initialJournal);
    if (currentJournal.waitState) {
      const recordedMs = Date.parse(currentJournal.waitState.recordedAt);
      const waitElapsed = Number.isFinite(recordedMs) ? Math.max(0, Date.now() - recordedMs) : 0;
      const { waitState: _cleared, ...restJournal } = currentJournal;
      currentJournal = {
        ...restJournal,
        metrics: {
          ...currentJournal.metrics,
          totalWaitMs: currentJournal.metrics.totalWaitMs + waitElapsed,
        },
      };
    }

    let lastSettledProvider: ResearchStepArtifactV2['provider'];
    for (const stepId of Object.keys(currentJournal.artifacts)) {
      const art = currentJournal.artifacts[stepId];
      if (art?.provider) lastSettledProvider = art.provider;
    }

    const persistJournal = async (next: ResearchExecutionJournalV2): Promise<boolean> => {
      const mappedPhase = cursorToStatus(next.cursor);
      const res = await this.prisma.researchTask.updateMany({
        where: {
          id: lease.taskId,
          workflowEpoch: lease.workflowEpoch,
          leaseToken: lease.leaseToken,
          writerGeneration: lease.writerGeneration,
          status: { in: [...RESEARCH_ACTIVE_STATUSES] },
        },
        data: {
          status: mappedPhase,
          phase: mappedPhase,
          ...(next.plan ? { plan: next.plan as unknown as Prisma.InputJsonValue } : {}),
          ...(next.evidenceRefs.length > 0 ? { evidence: next.evidenceRefs as unknown as Prisma.InputJsonValue } : {}),
          usageJournal: next as unknown as Prisma.InputJsonValue,
        },
      });
      if (res.count === 1) {
        currentJournal = next;
        return true;
      }
      return false;
    };

    const executeV2Step = async (params: {
      stepId: string;
      phase: ResearchStepPhaseV2;
      inputSchema: 'research.plan.v2' | 'research.next-action.v1' | 'research.analyze.v2' | 'research.synthesize.v1' | 'research.synthesize.v2';
      inputPayload: Record<string, unknown>;
      maxOutputTokens: number;
      dependencyIds?: string[];
      questionIds?: string[];
      providerPin?: 'gemini' | 'groq';
    }): Promise<
      | { kind: 'SETTLED'; result: unknown; provider: NonNullable<ResearchStepArtifactV2['provider']>; model: string; replayed: boolean }
      | { kind: 'WAIT_CAPACITY'; retryAt: Date; dimension: string; stepId: string }
      | { kind: 'CAPACITY_EXHAUSTED'; dimension: string }
      | { kind: 'REQUEST_TOO_LARGE'; maxFitTokens: number }
      | { kind: 'UNCERTAIN' }
      | { kind: 'FENCED_OR_EXPIRED' }
      | { kind: 'FAILED'; reason: string }
    > => {
      if (!(await stillOwned())) {
        return { kind: 'FENCED_OR_EXPIRED' };
      }

      const basisHash = serviceBodyHash({
        stepId: params.stepId,
        phase: params.phase,
        inputSchema: params.inputSchema,
        inputPayload: params.inputPayload,
        maxOutputTokens: params.maxOutputTokens,
      });
      const existingStep = currentJournal.steps[params.stepId];
      if (existingStep?.status === 'BLOCKED_UNKNOWN') {
        return { kind: 'UNCERTAIN' };
      }

      if (existingStep?.status === 'SETTLED' && existingStep.basisHash === basisHash) {
        if (params.phase === 'ANALYZE' && currentJournal.artifacts[params.stepId]) {
          return {
            kind: 'SETTLED',
            result: { artifact: currentJournal.artifacts[params.stepId] },
            provider: currentJournal.artifacts[params.stepId]!.provider ?? 'gemini',
            model: currentJournal.artifacts[params.stepId]!.model ?? '',
            replayed: true,
          };
        }
        if (params.phase === 'PLAN' && currentJournal.plan) {
          return { kind: 'SETTLED', result: currentJournal.plan, provider: 'gemini', model: '', replayed: true };
        }
        if (params.phase === 'SYNTH' && currentJournal.resultCandidate) {
          return { kind: 'SETTLED', result: currentJournal.resultCandidate, provider: 'gemini', model: '', replayed: true };
        }
      }

      const nowMs = Date.now();
      if (nowMs >= lease.deadlineAt.getTime() - 2_000) {
        return { kind: 'FENCED_OR_EXPIRED' };
      }

      const effectiveProviderPin =
        params.providerPin ?? deps.resolveProviderPin?.({ stepId: params.stepId, phase: params.phase });

      const canReuseIntent =
        existingStep?.currentIntent !== undefined &&
        existingStep.basisHash === basisHash &&
        existingStep.status !== 'WAIT_CAPACITY';

      const attemptOrdinal = canReuseIntent
        ? existingStep!.currentIntent!.attemptOrdinal
        : (existingStep?.currentIntent?.attemptOrdinal ?? existingStep?.attemptIds.length ?? 0) + 1;

      const intent: ResearchStepIntentV2 = canReuseIntent
        ? existingStep!.currentIntent!
        : {
            requestId: deriveStepUuid(params.stepId, attemptOrdinal, basisHash),
            stepId: params.stepId,
            phase: params.phase,
            logicalRevision: (existingStep?.logicalRevision ?? 0) + 1,
            attemptOrdinal,
            basisHash,
            taskWorkflowEpoch: lease.workflowEpoch,
            resourceRevision: taskRevision,
            asOf: new Date(nowMs).toISOString(),
            effectiveDeadlineAt: new Date(
              Math.min(
                lease.deadlineAt.getTime(),
                nowMs +
                  (params.phase === 'PLAN'
                    ? RESEARCH_GRAPH_V2_BOUNDS.planTimeoutMs
                    : params.phase === 'DECIDE'
                      ? RESEARCH_GRAPH_V2_BOUNDS.decideTimeoutMs
                      : params.phase === 'ANALYZE'
                        ? RESEARCH_GRAPH_V2_BOUNDS.analyzeTimeoutMs
                        : RESEARCH_GRAPH_V2_BOUNDS.synthTimeoutMs),
              ),
            ).toISOString(),
            inputHash: serviceBodyHash(params.inputPayload),
            sourcePolicyVersion: lease.sourcePolicyVersion,
            ...(effectiveProviderPin ? { providerPin: effectiveProviderPin } : {}),
          };

      const nextAttemptIds = existingStep?.attemptIds.includes(intent.requestId)
        ? existingStep.attemptIds
        : [...(existingStep?.attemptIds ?? []), intent.requestId];

      const claimedStep: ResearchStepRecordV2 = {
        stepId: params.stepId,
        phase: params.phase,
        dependencyIds: params.dependencyIds ?? existingStep?.dependencyIds ?? [],
        status: 'CLAIMED',
        logicalRevision: intent.logicalRevision,
        basisHash,
        ...(params.questionIds ? { questionIds: params.questionIds } : {}),
        attemptIds: nextAttemptIds,
        currentIntent: intent,
      };

      const recordedOk = await persistJournal({
        ...currentJournal,
        steps: { ...currentJournal.steps, [params.stepId]: claimedStep },
      });
      if (!recordedOk) {
        return { kind: 'FENCED_OR_EXPIRED' };
      }

      const capReq = {
        requestId: intent.requestId,
        purpose: 'research-text' as const,
        resource: { kind: 'RESEARCH_TASK' as const, id: lease.taskId, revision: taskRevision },
        provenance: { source: 'SYSTEM' as const, actorId: lease.ownerId, taskId: lease.taskId },
        inputHash: intent.inputHash,
        inputSchema: params.inputSchema,
        dataPolicy: 'GENERAL' as const,
        consent: lease.input.consent,
        ...(lease.input.backupConsent ? { backupConsent: lease.input.backupConsent } : {}),
        input: params.inputPayload,
        options: { maxOutputTokens: params.maxOutputTokens },
        deadlineAt: intent.effectiveDeadlineAt,
      };

      const subRes = await this.capabilityService.submitResearchV2Step(
        'ai-service',
        capReq,
        ['ai:research:use'],
        signal,
        { taskId: lease.taskId, workflowEpoch: lease.workflowEpoch, leaseToken: lease.leaseToken },
        {
          ...(effectiveProviderPin ? { providerPin: effectiveProviderPin } : {}),
          interactiveReserveTokens: 1_500,
        },
      );

      if (subRes.kind === 'SETTLED') {
        const usage = subRes.view.usage;
        const cached = subRes.tokenDetails?.cachedTokens ?? usage?.cachedTokens ?? 0;
        const reasoning = subRes.tokenDetails?.reasoningTokens ?? usage?.reasoningTokens ?? 0;
        const isSwitch = Boolean(lastSettledProvider && lastSettledProvider !== subRes.provider);
        lastSettledProvider = subRes.provider;
        const settledStep: ResearchStepRecordV2 = {
          ...claimedStep,
          status: 'SETTLED',
        };
        const updatedMetrics = canReuseIntent && existingStep?.status === 'SETTLED'
          ? currentJournal.metrics
          : {
              ...currentJournal.metrics,
              physicalCalls: currentJournal.metrics.physicalCalls + (subRes.provider === 'gemini' ? 2 : 1),
              countCalls: currentJournal.metrics.countCalls + (subRes.provider === 'gemini' ? 1 : 0),
              generateCalls: currentJournal.metrics.generateCalls + 1,
              grossInputTokens: currentJournal.metrics.grossInputTokens + (usage?.inputTokens ?? 0),
              grossOutputTokens: currentJournal.metrics.grossOutputTokens + (usage?.outputTokens ?? 0),
              cachedTokens: currentJournal.metrics.cachedTokens + cached,
              reasoningTokens: currentJournal.metrics.reasoningTokens + reasoning,
              providerSwitches: currentJournal.metrics.providerSwitches + (isSwitch ? 1 : 0),
            };
        const savedOk = await persistJournal({
          ...currentJournal,
          logicalStepOrdinal: currentJournal.logicalStepOrdinal + 1,
          steps: { ...currentJournal.steps, [params.stepId]: settledStep },
          metrics: updatedMetrics,
        });
        if (!savedOk) return { kind: 'FENCED_OR_EXPIRED' };
        return {
          kind: 'SETTLED',
          result: subRes.view.result,
          provider: subRes.provider,
          model: subRes.model,
          replayed: false,
        };
      }

      if (subRes.kind === 'WAIT_CAPACITY') {
        const now = Date.now();
        const retryAtMs = Math.max(subRes.retryAtMs, now + 1_000);
        if (
          retryAtMs >= lease.deadlineAt.getTime() - 10_000 ||
          currentJournal.metrics.waitCount >= 8
        ) {
          return { kind: 'CAPACITY_EXHAUSTED', dimension: subRes.dimension };
        }
        const retryAtIso = new Date(retryAtMs).toISOString();
        const { currentIntent: _prevIntent, ...stepWithoutIntent } = claimedStep;
        const waitingStep: ResearchStepRecordV2 = {
          ...stepWithoutIntent,
          ...(subRes.intentConsumed ? {} : { currentIntent: intent }),
          status: 'WAIT_CAPACITY',
          resumeAt: retryAtIso,
          waitDimension: subRes.dimension,
        };
        const waitJournal: ResearchExecutionJournalV2 = {
          ...currentJournal,
          steps: { ...currentJournal.steps, [params.stepId]: waitingStep },
          waitState: {
            stepId: params.stepId,
            resumeAt: retryAtIso,
            dimension: subRes.dimension,
            recordedAt: new Date(now).toISOString(),
          },
          metrics: {
            ...currentJournal.metrics,
            waitCount: currentJournal.metrics.waitCount + 1,
          },
        };
        const savedWait = await persistJournal(waitJournal);
        if (!savedWait) return { kind: 'FENCED_OR_EXPIRED' };
        return { kind: 'WAIT_CAPACITY', retryAt: new Date(retryAtMs), dimension: subRes.dimension, stepId: params.stepId };
      }

      if (subRes.kind === 'REQUEST_TOO_LARGE') {
        const { currentIntent: _dropped, ...resetStep } = claimedStep;
        await persistJournal({
          ...currentJournal,
          steps: { ...currentJournal.steps, [params.stepId]: { ...resetStep, status: 'PENDING', lastReason: subRes.reason } },
        });
        return { kind: 'REQUEST_TOO_LARGE', maxFitTokens: subRes.maxFitTokens };
      }

      if (subRes.kind === 'BLOCKED_UNKNOWN') {
        await persistJournal({
          ...currentJournal,
          lastStopReason: subRes.reason,
          steps: { ...currentJournal.steps, [params.stepId]: { ...claimedStep, status: 'BLOCKED_UNKNOWN', lastReason: subRes.reason } },
        });
        return { kind: 'UNCERTAIN' };
      }

      const { currentIntent: _failedIntent, ...failedBase } = claimedStep;
      await persistJournal({
        ...currentJournal,
        lastStopReason: subRes.reason,
        steps: { ...currentJournal.steps, [params.stepId]: { ...failedBase, status: 'FAILED', lastReason: subRes.reason } },
      });
      return { kind: 'FAILED', reason: subRes.reason };
    };

    const buildSafePartial = (
      subQuestions: ResearchPlanV2['subQuestions'],
      evidence: ResearchEvidenceV1[],
      limitationText: string,
      statusOverride: 'PARTIAL' | 'INSUFFICIENT_EVIDENCE' = 'PARTIAL',
    ): ResearchResultV1 => {
      const artifacts = Object.values(currentJournal.artifacts);
      const validIds = new Set(evidence.map((e) => e.evidenceId));
      const groundedFindings: ResearchResultV1['findings'] = [];
      for (const art of artifacts) {
        for (const c of art.claims) {
          const evIds = c.evidenceIds.filter((id) => validIds.has(id));
          if (c.status === 'SUPPORTED' && evIds.length === 0) continue;
          groundedFindings.push({
            findingId: `f-${groundedFindings.length + 1}`.slice(0, 64),
            questionId: c.questionId,
            claim: c.statement,
            status: evIds.length > 0 ? c.status : 'INSUFFICIENT',
            evidenceIds: evIds,
            scopeOrVersion: c.scopeOrVersion,
          });
        }
      }
      if (groundedFindings.length === 0) {
        for (const q of subQuestions.slice(0, 4)) {
          groundedFindings.push({
            findingId: `f-${groundedFindings.length + 1}`,
            questionId: q.questionId,
            claim: limitationText,
            status: 'INSUFFICIENT',
            evidenceIds: [],
            scopeOrVersion: lease.input.versionConstraint ?? 'N/A',
          });
        }
      }
      return researchResultV1Schema.parse({
        version: 1,
        status: statusOverride,
        summary:
          evidence.length === 0
            ? (lease.input.language === 'vi'
                ? 'Chưa thu thập được nguồn tài liệu công khai đạt chuẩn để kết luận đầy đủ.'
                : 'No qualifying verified public sources were collected to support a complete report.')
            : (lease.input.language === 'vi'
                ? `Đã tổng hợp ${evidence.length} nguồn xác minh nhưng báo cáo chỉ đạt trạng thái một phần: ${limitationText}`
                : `Collected ${evidence.length} verified sources, but synthesis completed only partially: ${limitationText}`),
        findings: groundedFindings.slice(0, RESEARCH_BOUNDS.maxFindings),
        sources: evidence.slice(0, RESEARCH_GRAPH_V2_BOUNDS.maxSources).map((ev) => ({
          evidenceId: ev.evidenceId,
          publisherKey: ev.publisherKey,
          title: ev.title,
          ...(ev.normalizedUrl ? { url: ev.normalizedUrl } : {}),
          ...(ev.entityId ? { entityId: ev.entityId } : {}),
          retrievedAt: ev.retrievedAt,
          ...(ev.publishedAtOrVersion ? { publishedAtOrVersion: ev.publishedAtOrVersion } : {}),
          rightsRef: ev.rightsRef,
        })),
        conflicts: [],
        limitations: [limitationText.slice(0, 500)],
        asOf: new Date().toISOString(),
        reportMeta: {
          researchMode: effectiveMode,
          generatedAt: new Date().toISOString(),
        },
      });
    };

    // --- 1. PLAN ---
    let plan: ResearchPlanV2 | null = currentJournal.plan;
    if (!plan) {
      const planInput = {
        goal: lease.input.goal,
        language: lease.input.language,
        researchMode: effectiveMode,
        ...(lease.input.constraints ? { constraints: lease.input.constraints } : {}),
        ...(lease.input.asOf ? { asOf: lease.input.asOf } : {}),
        ...(lease.input.versionConstraint ? { versionConstraint: lease.input.versionConstraint } : {}),
        allowedPublishers: APPROVED_PUBLISHERS.map((p) => p.publisherKey),
      };
      const planStep = await executeV2Step({
        stepId: 'plan-1',
        phase: 'PLAN',
        inputSchema: 'research.plan.v2',
        inputPayload: planInput,
        maxOutputTokens: RESEARCH_GRAPH_V2_BOUNDS.planOutputTokens,
      });
      if (planStep.kind === 'WAIT_CAPACITY') {
        return { kind: 'WAIT_CAPACITY', retryAt: planStep.retryAt, dimension: planStep.dimension, stepId: planStep.stepId, usageJournal: currentJournal };
      }
      if (planStep.kind === 'FENCED_OR_EXPIRED') return isExpired() ? 'EXPIRED' : 'FENCED';
      if (planStep.kind === 'UNCERTAIN') return 'UNCERTAIN';
      if (planStep.kind === 'CAPACITY_EXHAUSTED' || planStep.kind === 'FAILED' || planStep.kind === 'REQUEST_TOO_LARGE') {
        return this.commitTerminalFailed(
          lease,
          planStep.kind === 'CAPACITY_EXHAUSTED' ? 'PROVIDER_QUOTA_EXHAUSTED' : 'PROVIDER_TEMPORARILY_UNAVAILABLE',
          [],
          currentJournal,
        );
      }
      const rawPlan =
        planStep.result && typeof planStep.result === 'object' && !Array.isArray(planStep.result) && 'plan' in planStep.result
          ? (planStep.result as { plan: unknown }).plan
          : planStep.result;
      const parsedPlan = researchPlanV2Schema.safeParse(rawPlan);
      if (!parsedPlan.success) {
        return this.commitTerminalFailed(lease, 'PROVIDER_TEMPORARILY_UNAVAILABLE', [], currentJournal);
      }
      plan = parsedPlan.data;
      const savedPlan = await persistJournal({
        ...currentJournal,
        cursor: 'ACT',
        plan,
      });
      if (!savedPlan) return isExpired() ? 'EXPIRED' : 'FENCED';
    }

    if (plan.clarificationNeeded && plan.clarificationPrompt) {
      const clarifyResult = buildSafePartial(plan.subQuestions, [], plan.clarificationPrompt, 'PARTIAL');
      return this.commitTerminal(lease, 'PARTIAL', 'CLARIFICATION_REQUIRED', clarifyResult, [], traceId, currentJournal);
    }

    // --- 2. RETRIEVE & VERIFY (Deterministic, zero LLM calls, durable checkpoint) ---
    let evidence: ResearchEvidenceV1[] = currentJournal.evidenceRefs;
    if (evidence.length === 0 && !currentJournal.observation) {
      if (!(await stillOwned())) return isExpired() ? 'EXPIRED' : 'FENCED';
      await persistJournal({ ...currentJournal, cursor: 'ACT' });

      const allowedPublishers = new Set(APPROVED_PUBLISHERS.map((p) => p.publisherKey));
      const publisherFamilies = plan.publisherFamilies.filter((p) => allowedPublishers.has(p));
      const fallbackFamilies = inferPublisherFamiliesFromGoal(
        lease.input.goal,
        lease.input.seeds ?? [],
        effectiveMode,
        lease.input.constraints,
      );
      const planForSearch: ResearchPlanV1 = {
        version: 1,
        researchMode: effectiveMode,
        subQuestions: plan.subQuestions,
        queries: plan.queries,
        publisherFamilies: publisherFamilies.length > 0 ? publisherFamilies : fallbackFamilies,
        clarificationNeeded: false,
      };
      const collectSignal = AbortSignal.any([
        signal,
        AbortSignal.timeout(Math.max(4_000, Math.min(RESEARCH_GRAPH_BOUNDS.readTimeoutMs * 3, lease.deadlineAt.getTime() - Date.now() - 5_000))),
      ]);

      const searchCandidates = await searchIndexFn(
        planForSearch,
        {
          policyVersion: PUBLISHER_INDEX_POLICY_VERSION,
          maxIndexGets: RESEARCH_GRAPH_V2_BOUNDS.maxIndexGets,
          ...(lease.input.versionConstraint ? { versionConstraint: lease.input.versionConstraint } : {}),
          seeds: lease.input.seeds ?? [],
        },
        collectSignal,
      ).catch(() => [] as ExternalSearchCandidate[]);

      const allCandidates = searchCandidates.slice(0, RESEARCH_GRAPH_V2_BOUNDS.maxSourceGets * 2);
      const shouldCollectCatalog =
        effectiveMode === 'APP_BLUEPRINT' ||
        effectiveMode === 'PROJECT_TO_SKILL' ||
        plan.subQuestions.some((q) => q.desiredEvidenceKind === 'CATALOG_PUBLIC');

      const queryTokens = [
        ...new Set([
          ...plan.queries.flatMap(tokenizeResearchTerms),
          ...plan.subQuestions.flatMap((q) => tokenizeResearchTerms(q.question)),
          ...tokenizeResearchTerms(lease.input.goal),
          ...(lease.input.versionConstraint ? tokenizeResearchTerms(lease.input.versionConstraint) : []),
        ]),
      ];

      const [extResult, catEvidence] = await Promise.all([
        collectExternalFn(
          allCandidates,
          {
            policyVersion: PUBLISHER_INDEX_POLICY_VERSION,
            maxWireBytes: 512 * 1024,
            maxDecodedBytes: 2 * 1024 * 1024,
            maxChars: 24_000,
            maxSourceGets: RESEARCH_GRAPH_V2_BOUNDS.maxSourceGets,
            queryTokens,
            ...(lease.input.versionConstraint ? { versionConstraint: lease.input.versionConstraint } : {}),
          },
          collectSignal,
        ).catch(() => ({ evidence: [] as ResearchEvidenceV1[], failedUrls: [], sourceGets: 0 })),
        shouldCollectCatalog
          ? collectCatalogFn(planForSearch, lease.input.goal, collectSignal).catch(() => [] as ResearchEvidenceV1[])
          : Promise.resolve([] as ResearchEvidenceV1[]),
      ]);

      const seenEv = new Set<string>();
      const mergedEvidence: ResearchEvidenceV1[] = [];
      for (const item of [...extResult.evidence, ...catEvidence]) {
        if (mergedEvidence.length >= RESEARCH_GRAPH_V2_BOUNDS.maxSources) break;
        if (seenEv.has(item.evidenceId)) continue;
        if (!isResearchEvidenceProviderExportable(item)) continue;
        const parsedEv = researchEvidenceV1Schema.safeParse(item);
        if (!parsedEv.success) continue;
        seenEv.add(parsedEv.data.evidenceId);
        mergedEvidence.push(parsedEv.data);
      }
      evidence = mergedEvidence;

      const candidateRefs: ResearchCandidateRef[] = allCandidates.slice(0, 24).map((c) => ({
        candidateId: c.evidenceId,
        publisherKey: c.publisherKey,
        normalizedUrl: c.normalizedUrl,
        title: c.title,
        epoch: 1,
      }));
      const supportedQIds = evidence.length > 0 ? plan.subQuestions.map((q) => q.questionId) : [];
      const missingQIds = evidence.length > 0 ? [] : plan.subQuestions.map((q) => q.questionId);

      const savedObs = await persistJournal({
        ...currentJournal,
        cursor: 'OBSERVE',
        candidateRefs,
        evidenceRefs: evidence,
        observation: {
          evidenceIds: evidence.map((e) => e.evidenceId),
          supportedQuestionIds: supportedQIds,
          missingQuestionIds: missingQIds,
          conflicts: [],
          catalogStatus: !shouldCollectCatalog ? 'NOT_REQUESTED' : catEvidence.length > 0 ? 'FOUND' : 'MISS',
          availableCandidateIds: candidateRefs.slice(0, 12).map((c) => c.candidateId),
          remainingCalls: Math.max(0, RESEARCH_GRAPH_V2_BOUNDS.maxGenerateCalls - currentJournal.metrics.generateCalls),
          remainingIndexGets: Math.max(0, RESEARCH_GRAPH_V2_BOUNDS.maxIndexGets - 1),
          remainingSourceGets: Math.max(0, RESEARCH_GRAPH_V2_BOUNDS.maxSourceGets - extResult.sourceGets),
        },
        readDebits: [
          ...currentJournal.readDebits,
          {
            stepOrdinal: currentJournal.logicalStepOrdinal,
            actionFingerprint: 'v2-initial-retrieve',
            indexGetsUsed: 1,
            sourceGetsUsed: extResult.sourceGets,
            catalogCallsUsed: shouldCollectCatalog ? 1 : 0,
            recordedAt: new Date().toISOString(),
          },
        ],
      });
      if (!savedObs) return isExpired() ? 'EXPIRED' : 'FENCED';
    }

    if (evidence.length === 0) {
      const insufficientMsg = lease.input.language === 'vi'
        ? 'Không tìm thấy nguồn tài liệu công khai được phê duyệt phù hợp để kiểm chứng các câu hỏi nghiên cứu.'
        : 'No matching approved public sources were found to verify the research questions.';
      const insufficientResult = buildSafePartial(plan.subQuestions, [], insufficientMsg, 'INSUFFICIENT_EVIDENCE');
      return this.commitTerminal(lease, 'PARTIAL', 'INSUFFICIENT_EVIDENCE', insufficientResult, [], traceId, currentJournal);
    }

    // --- 3. FAST PATH vs INCREMENTAL ANALYZE + SYNTH V2 ---
    await persistJournal({ ...currentJournal, cursor: 'SYNTHESIZE' });
    const routeEval = await this.capabilityService.evaluateCapabilityRoutes?.('research-text').catch(() => undefined);
    const synthPin = deps.resolveProviderPin?.({ stepId: 'synth-fast', phase: 'SYNTH' });
    const analyzePin = deps.resolveProviderPin?.({ stepId: 'analyze-1', phase: 'ANALYZE' });
    const geminiReady =
      synthPin !== 'groq' &&
      analyzePin !== 'groq' &&
      (!routeEval || routeEval.routes.some((r) => r.provider === 'gemini' && r.capacityState === 'AVAILABLE'));
    const shouldTryFastPath =
      evidence.length <= 3 &&
      !currentJournal.adaptationUsed &&
      Object.keys(currentJournal.artifacts).length === 0 &&
      geminiReady;

    let rawCandidateResult: unknown;

    if (shouldTryFastPath) {
      const synthFast = await executeV2Step({
        stepId: 'synth-fast',
        phase: 'SYNTH',
        inputSchema: 'research.synthesize.v1',
        inputPayload: {
          goal: lease.input.goal,
          language: lease.input.language,
          researchMode: effectiveMode,
          ...(lease.input.constraints ? { constraints: lease.input.constraints } : {}),
          asOf: currentJournal.asOf,
          subQuestions: plan.subQuestions,
          evidencePacket: evidence.slice(0, 3),
          ...(currentJournal.observation ? { observation: currentJournal.observation } : {}),
        },
        maxOutputTokens: RESEARCH_GRAPH_V2_BOUNDS.synthOutputTokens,
        dependencyIds: ['plan-1'],
        questionIds: plan.subQuestions.map((q) => q.questionId),
      });
      if (synthFast.kind === 'WAIT_CAPACITY') {
        return { kind: 'WAIT_CAPACITY', retryAt: synthFast.retryAt, dimension: synthFast.dimension, stepId: synthFast.stepId, usageJournal: currentJournal };
      }
      if (synthFast.kind === 'FENCED_OR_EXPIRED') return isExpired() ? 'EXPIRED' : 'FENCED';
      if (synthFast.kind === 'UNCERTAIN') return 'UNCERTAIN';
      if (synthFast.kind === 'SETTLED') {
        rawCandidateResult = synthFast.result;
      } else if (synthFast.kind === 'REQUEST_TOO_LARGE') {
        await persistJournal({ ...currentJournal, adaptationUsed: true });
      } else {
        const partial = buildSafePartial(
          plan.subQuestions,
          evidence,
          lease.input.language === 'vi'
            ? 'Không đủ ngân sách hoặc khả năng đáp ứng của AI để hoàn tất tổng hợp.'
            : 'Insufficient AI capacity or budget to complete synthesis.',
        );
        return this.commitTerminal(
          lease,
          'PARTIAL',
          synthFast.kind === 'CAPACITY_EXHAUSTED' ? 'PROVIDER_QUOTA_EXHAUSTED' : 'SYNTHESIS_FALLBACK',
          partial,
          evidence,
          traceId,
          currentJournal,
        );
      }
    }

    // Split path: chunked ANALYZE V2 + SYNTH V2
    if (!rawCandidateResult) {
      const chunkSize = currentJournal.adaptationUsed ? 1 : 2;
      const maxAnalyzeChunks = Math.max(1, RESEARCH_GRAPH_V2_BOUNDS.maxGenerateCalls - 2);
      const rankedEvidence =
        evidence.length > maxAnalyzeChunks * chunkSize
          ? selectRelevantEvidenceForQuestions(evidence, plan.subQuestions, maxAnalyzeChunks * chunkSize, 2_000)
          : evidence;
      const chunks: ResearchEvidenceV1[][] = [];
      for (let i = 0; i < rankedEvidence.length && chunks.length < maxAnalyzeChunks; i += chunkSize) {
        chunks.push(rankedEvidence.slice(i, i + chunkSize));
      }
      const allowedEvSet = new Set(evidence.map((e) => e.evidenceId));
      const allowedQSet = new Set(plan.subQuestions.map((q) => q.questionId));
      const chunkStepIds: string[] = [];

      for (let i = 0; i < chunks.length; i += 1) {
        let chunk = chunks[i]!;
        const stepId = `analyze-${i + 1}`;
        chunkStepIds.push(stepId);
        if (currentJournal.artifacts[stepId]) continue;

        const buildAnalyzePayload = (refs: ResearchEvidenceV1[]) => {
          const basePayload = {
            goal: lease.input.goal,
            language: lease.input.language,
            researchMode: effectiveMode,
            ...(lease.input.constraints ? { constraints: lease.input.constraints } : {}),
            asOf: currentJournal.asOf,
            ...(lease.input.versionConstraint ? { versionConstraint: lease.input.versionConstraint } : {}),
            questionIds: plan.subQuestions.map((q) => q.questionId),
            subQuestions: plan.subQuestions,
            evidenceRefs: refs,
          };
          return {
            basisHash: serviceBodyHash(basePayload),
            basePayload,
          };
        };

        let { basisHash: chunkBasisHash, basePayload: analyzeBasisPayload } = buildAnalyzePayload(chunk);
        let analyzeStep = await executeV2Step({
          stepId,
          phase: 'ANALYZE',
          inputSchema: 'research.analyze.v2',
          inputPayload: {
            stepId,
            basisHash: chunkBasisHash,
            ...analyzeBasisPayload,
          },
          maxOutputTokens: RESEARCH_GRAPH_V2_BOUNDS.analyzeOutputTokens,
          dependencyIds: ['plan-1'],
          questionIds: plan.subQuestions.map((q) => q.questionId),
        });
        if (analyzeStep.kind === 'REQUEST_TOO_LARGE' && chunk.length > 1) {
          await persistJournal({ ...currentJournal, adaptationUsed: true });
          chunk = selectRelevantEvidenceForQuestions(chunk, plan.subQuestions, 1, 2_000).slice(0, 1);
          const narrowed = buildAnalyzePayload(chunk);
          chunkBasisHash = narrowed.basisHash;
          analyzeBasisPayload = narrowed.basePayload;
          analyzeStep = await executeV2Step({
            stepId,
            phase: 'ANALYZE',
            inputSchema: 'research.analyze.v2',
            inputPayload: {
              stepId,
              basisHash: chunkBasisHash,
              ...analyzeBasisPayload,
            },
            maxOutputTokens: RESEARCH_GRAPH_V2_BOUNDS.analyzeOutputTokens,
            dependencyIds: ['plan-1'],
            questionIds: plan.subQuestions.map((q) => q.questionId),
          });
        }
        if (analyzeStep.kind === 'WAIT_CAPACITY') {
          return { kind: 'WAIT_CAPACITY', retryAt: analyzeStep.retryAt, dimension: analyzeStep.dimension, stepId: analyzeStep.stepId, usageJournal: currentJournal };
        }
        if (analyzeStep.kind === 'FENCED_OR_EXPIRED') return isExpired() ? 'EXPIRED' : 'FENCED';
        if (analyzeStep.kind === 'UNCERTAIN') return 'UNCERTAIN';
        if (analyzeStep.kind !== 'SETTLED') {
          const partial = buildSafePartial(
            plan.subQuestions,
            evidence,
            lease.input.language === 'vi'
              ? `Bước phân tích nguồn (${stepId}) tạm gián đoạn.`
              : `Evidence analysis step (${stepId}) was interrupted.`,
          );
          return this.commitTerminal(
            lease,
            'PARTIAL',
            analyzeStep.kind === 'CAPACITY_EXHAUSTED' ? 'PROVIDER_QUOTA_EXHAUSTED' : 'SYNTHESIS_FALLBACK',
            partial,
            evidence,
            traceId,
            currentJournal,
          );
        }

        const rawArt = (analyzeStep.result as { artifact?: unknown })?.artifact ?? analyzeStep.result;
        const parsedArt = researchStepArtifactV2Schema.safeParse(
          rawArt && typeof rawArt === 'object' && !Array.isArray(rawArt)
            ? {
                ...(rawArt as Record<string, unknown>),
                stepId,
                phase: 'ANALYZE',
                basisHash: chunkBasisHash,
                provider: analyzeStep.provider,
                model: analyzeStep.model,
              }
            : rawArt,
        );
        if (!parsedArt.success) {
          const partial = buildSafePartial(plan.subQuestions, evidence, 'Step artifact validation failed.');
          return this.commitTerminal(lease, 'PARTIAL', 'SYNTHESIS_FALLBACK', partial, evidence, traceId, currentJournal);
        }
        const artCheck = validateResearchStepArtifactV2(parsedArt.data, allowedEvSet, allowedQSet);
        if (!artCheck.valid) {
          const filteredClaims = parsedArt.data.claims.filter(
            (c) => allowedQSet.has(c.questionId) && c.evidenceIds.every((id) => allowedEvSet.has(id)) && (c.status !== 'SUPPORTED' || c.evidenceIds.length > 0),
          );
          parsedArt.data.claims = filteredClaims;
        }
        const savedArt = await persistJournal({
          ...currentJournal,
          artifacts: { ...currentJournal.artifacts, [stepId]: parsedArt.data },
        });
        if (!savedArt) return isExpired() ? 'EXPIRED' : 'FENCED';
      }

      const settledArtifacts = chunkStepIds
        .map((id) => currentJournal.artifacts[id])
        .filter((a): a is ResearchStepArtifactV2 => Boolean(a));

      let synthV2 = await executeV2Step({
        stepId: 'synth-v2',
        phase: 'SYNTH',
        inputSchema: 'research.synthesize.v2',
        inputPayload: {
          goal: lease.input.goal,
          language: lease.input.language,
          researchMode: effectiveMode,
          ...(lease.input.constraints ? { constraints: lease.input.constraints } : {}),
          asOf: currentJournal.asOf,
          ...(lease.input.versionConstraint ? { versionConstraint: lease.input.versionConstraint } : {}),
          subQuestions: plan.subQuestions,
          artifacts: settledArtifacts,
          selectedExcerpts: currentJournal.adaptationUsed ? [] : evidence.slice(0, 2),
          ...(currentJournal.observation ? { observation: currentJournal.observation } : {}),
        },
        maxOutputTokens: RESEARCH_GRAPH_V2_BOUNDS.synthOutputTokens,
        dependencyIds: chunkStepIds,
        questionIds: plan.subQuestions.map((q) => q.questionId),
      });

      if (synthV2.kind === 'REQUEST_TOO_LARGE') {
        await persistJournal({ ...currentJournal, adaptationUsed: true });
        synthV2 = await executeV2Step({
          stepId: 'synth-v2-compact',
          phase: 'SYNTH',
          inputSchema: 'research.synthesize.v2',
          inputPayload: {
            goal: lease.input.goal,
            language: lease.input.language,
            researchMode: effectiveMode,
            ...(lease.input.constraints ? { constraints: lease.input.constraints } : {}),
            asOf: currentJournal.asOf,
            ...(lease.input.versionConstraint ? { versionConstraint: lease.input.versionConstraint } : {}),
            subQuestions: plan.subQuestions,
            artifacts: settledArtifacts,
            selectedExcerpts: [],
          },
          maxOutputTokens: RESEARCH_GRAPH_V2_BOUNDS.synthOutputTokens,
          dependencyIds: chunkStepIds,
          questionIds: plan.subQuestions.map((q) => q.questionId),
        });
      }

      if (synthV2.kind === 'WAIT_CAPACITY') {
        return { kind: 'WAIT_CAPACITY', retryAt: synthV2.retryAt, dimension: synthV2.dimension, stepId: synthV2.stepId, usageJournal: currentJournal };
      }
      if (synthV2.kind === 'FENCED_OR_EXPIRED') return isExpired() ? 'EXPIRED' : 'FENCED';
      if (synthV2.kind === 'UNCERTAIN') return 'UNCERTAIN';
      if (synthV2.kind !== 'SETTLED') {
        const partial = buildSafePartial(
          plan.subQuestions,
          evidence,
          lease.input.language === 'vi'
            ? 'Không đủ năng lực tổng hợp để hoàn tất báo cáo; các phát hiện đã phân tích được lưu bên dưới.'
            : 'Insufficient synthesis capacity to finish the final report; analyzed findings have been preserved below.',
        );
        return this.commitTerminal(
          lease,
          'PARTIAL',
          synthV2.kind === 'CAPACITY_EXHAUSTED' ? 'PROVIDER_QUOTA_EXHAUSTED' : 'SYNTHESIS_FALLBACK',
          partial,
          evidence,
          traceId,
          currentJournal,
        );
      }
      rawCandidateResult = synthV2.result;
    }

    // --- 4. STRICT V2 VALIDATION & BOUNDED REPAIR ---
    const requiredQIds = plan.subQuestions.map((q) => q.questionId);
    const validateScope = {
      allowedQuestionIds: requiredQIds,
      requiredQuestionIds: requiredQIds,
      versionConstraint: lease.input.versionConstraint,
      researchMode: effectiveMode,
      strictV2: true,
    };

    const unwrapAndHydrateSynth = (raw: unknown): unknown => {
      const unwrapped =
        raw && typeof raw === 'object' && !Array.isArray(raw) && 'result' in raw
          ? (raw as { result: unknown }).result
          : raw;
      return normalizeResearchSynthesisProviderOutput(unwrapped, evidence);
    };

    const parsedCandidate = researchResultV1Schema.safeParse(unwrapAndHydrateSynth(rawCandidateResult));
    let validation = parsedCandidate.success
      ? validateResearchResult(parsedCandidate.data, evidence, validateScope)
      : { valid: false as const, errors: ['Synthesized output failed schema parsing'] };

    if (!validation.valid && !currentJournal.steps['synth-repair'] && Date.now() + 15_000 < lease.deadlineAt.getTime()) {
      const settledArtifacts = Object.values(currentJournal.artifacts);
      const repairStep = settledArtifacts.length > 0
        ? await executeV2Step({
            stepId: 'synth-repair',
            phase: 'SYNTH',
            inputSchema: 'research.synthesize.v2',
            inputPayload: {
              goal: lease.input.goal,
              language: lease.input.language,
              researchMode: effectiveMode,
              ...(lease.input.constraints ? { constraints: lease.input.constraints } : {}),
              asOf: currentJournal.asOf,
              ...(lease.input.versionConstraint ? { versionConstraint: lease.input.versionConstraint } : {}),
              subQuestions: plan.subQuestions,
              artifacts: settledArtifacts.map((a, idx) =>
                idx === 0 ? { ...a, limitations: [...a.limitations, ...validation.errors.slice(0, 2)].slice(0, 6) } : a,
              ),
              selectedExcerpts: [],
              effort: 'HIGH',
            },
            maxOutputTokens: RESEARCH_GRAPH_V2_BOUNDS.synthOutputTokens,
            dependencyIds: Object.keys(currentJournal.artifacts),
            questionIds: requiredQIds,
          })
        : await executeV2Step({
            stepId: 'synth-repair',
            phase: 'SYNTH',
            inputSchema: 'research.synthesize.v1',
            inputPayload: {
              goal: lease.input.goal,
              language: lease.input.language,
              researchMode: effectiveMode,
              constraints: {
                ...(lease.input.constraints ?? {}),
                customFields: [
                  ...(lease.input.constraints?.customFields ?? []),
                  {
                    key: 'validationRepairErrors',
                    value: validation.errors.slice(0, 2).join('; ').slice(0, 240),
                    requirementLevel: 'REQUIRED' as const,
                  },
                ].slice(0, 8),
              },
              asOf: currentJournal.asOf,
              subQuestions: plan.subQuestions,
              evidencePacket: evidence.slice(0, 3),
              ...(currentJournal.observation ? { observation: currentJournal.observation } : {}),
            },
            maxOutputTokens: RESEARCH_GRAPH_V2_BOUNDS.synthOutputTokens,
            dependencyIds: ['plan-1'],
            questionIds: requiredQIds,
          });
      if (repairStep.kind === 'WAIT_CAPACITY') {
        return { kind: 'WAIT_CAPACITY', retryAt: repairStep.retryAt, dimension: repairStep.dimension, stepId: repairStep.stepId, usageJournal: currentJournal };
      }
      if (repairStep.kind === 'FENCED_OR_EXPIRED') return isExpired() ? 'EXPIRED' : 'FENCED';
      if (repairStep.kind === 'UNCERTAIN') return 'UNCERTAIN';
      if (repairStep.kind === 'SETTLED') {
        const parsedRepair = researchResultV1Schema.safeParse(unwrapAndHydrateSynth(repairStep.result));
        if (parsedRepair.success) {
          validation = validateResearchResult(parsedRepair.data, evidence, validateScope);
        }
      }
    }

    if (validation.valid && validation.normalizedResult) {
      const finalResult: ResearchResultV1 = {
        ...validation.normalizedResult,
        reportMeta: {
          researchMode: effectiveMode,
          generatedAt: validation.normalizedResult.reportMeta?.generatedAt ?? new Date().toISOString(),
        },
      };
      const terminalStatus = finalResult.status === 'COMPLETE' ? ('COMPLETED' as const) : ('PARTIAL' as const);
      const terminalReason = finalResult.status === 'INSUFFICIENT_EVIDENCE' ? 'INSUFFICIENT_EVIDENCE' : undefined;
      return this.commitTerminal(lease, terminalStatus, terminalReason, finalResult, evidence, traceId, {
        ...currentJournal,
        cursor: 'TERMINAL',
        resultCandidate: finalResult,
      });
    }

    const fallbackPartial = buildSafePartial(
      plan.subQuestions,
      evidence,
      lease.input.language === 'vi'
        ? `Báo cáo chưa đáp ứng đầy đủ tiêu chí kiểm chứng nghiêm ngặt: ${validation.errors[0] ?? 'thiếu bằng chứng'}`
        : `Report did not satisfy strict verification criteria: ${validation.errors[0] ?? 'insufficient grounding'}`,
    );
    return this.commitTerminal(lease, 'PARTIAL', 'SYNTHESIS_VALIDATION_PARTIAL', fallbackPartial, evidence, traceId, {
      ...currentJournal,
      cursor: 'TERMINAL',
      resultCandidate: fallbackPartial,
    });
  }
}
