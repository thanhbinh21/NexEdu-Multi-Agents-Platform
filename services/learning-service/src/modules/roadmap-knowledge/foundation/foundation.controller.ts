import { fetchWithTimeout } from '../../../infrastructure/clients/http.js';
import crypto from 'node:crypto';
import { CallHandler, Controller, ExecutionContext, Get, Injectable, NestInterceptor, Optional, Patch, Post, Req, Res, ServiceUnavailableException, UseGuards, UseInterceptors } from '@nestjs/common';
import { of, from, mergeMap, type Observable } from 'rxjs';
import { z } from 'zod';
import {
  buildCuratedPathProjection,
  projectSkillGap,
  selectJourneyScope,
  type ApiResponse,
  type CatalogSelectionInput,
  type CatalogSelectionSnapshot,
  type LearningMode,
  type ProficiencyLevel,
  type SkillEvidenceInput,
  type SkillGapProjection,
} from '@lms/types';
import { AuthGuard, CreatorGuard, hashEvidence, internalHeaders } from '@lms/nestjs-common';
import { ActiveAccountGuard } from '../../../common/auth/active-account.guard.js';
import type { Request, Response } from '../../../common/http.js';
import { PrismaService } from '../../../prisma/prisma.service.js';
import { getCatalogSelectionSnapshot, getCurrentSkillFrameworkSnapshot, getGoalLearningPackVersionSnapshot, getGoalPackVersionLifecycle, getLearningPathVersionSnapshot } from '../../../infrastructure/clients/course-client.js';
import { checkCreatorMutationEligibility } from '../../../infrastructure/clients/auth-client.js';
import {
  classifyRetrievalPurpose,
  deterministicRetrievalGrader,
  FIXED_RETRIEVAL_SCHEDULER_VERSION,
  nextFixedRetrievalState,
  type RetrievalPurpose,
} from '../knowledge/retrieval-policy.js';
import { KNOWLEDGE_STATE_POLICY_VERSION, KnowledgeStateService } from '../knowledge/knowledge-state.service.js';
import { GoalJourneyService } from './goal-journey.service.js';
import { PersonalPathService } from './personal-path.service.js';

const catalogSelectionInputSchema = z.object({
  catalogVersionId: z.string().trim().min(1).max(160),
  mode: z.enum(['KNOWLEDGE', 'INTERVIEW']),
  topicKey: z.string().trim().regex(/^[a-z0-9][a-z0-9-]{1,79}$/).optional(),
  roleKey: z.string().trim().regex(/^[a-z0-9][a-z0-9-]{1,79}$/).optional(),
  focus: z.string().trim().min(1).max(300).optional(),
  focusModuleKey: z.string().trim().min(1).max(160).optional(),
}).strict().superRefine((selection, context) => {
  if (selection.mode === 'KNOWLEDGE' && selection.roleKey) context.addIssue({ code: z.ZodIssueCode.custom, path: ['roleKey'], message: 'Knowledge selection cannot include a role key' });
  if (selection.mode === 'INTERVIEW' && selection.topicKey) context.addIssue({ code: z.ZodIssueCode.custom, path: ['topicKey'], message: 'Interview selection must use a role key' });
  if (selection.mode === 'INTERVIEW' && !selection.roleKey) context.addIssue({ code: z.ZodIssueCode.custom, path: ['roleKey'], message: 'Interview selection requires a role key' });
});
const goalSchema = z.object({
  goalId: z.enum(['FOUNDATION', 'INTERVIEW', 'TECHNOLOGY_UPDATE']).optional(),
  timeframe: z.enum(['FLEXIBLE', 'ONE_MONTH', 'THREE_MONTHS']).optional(),
  experience: z.enum(['BEGINNER', 'SOME_EXPERIENCE', 'WORKING_DEVELOPER']).optional(),
  topicKey: z.string().trim().min(1).max(100).optional(),
  targetOutcome: z.string().trim().min(3).max(2000).optional(),
  weeklyBudgetMinutes: z.number().int().min(15).max(10080).optional(),
  implementationIntention: z.object({
    obstacle: z.string().trim().min(3).max(500),
    action: z.string().trim().min(3).max(500),
  }).optional(),
  pathVersionId: z.string().trim().min(1).max(160).optional(),
  packVersionId: z.string().trim().min(1).max(160).optional(),
  catalogSelection: catalogSelectionInputSchema.optional(),
  expectedActivePlanId: z.string().max(160).nullable().optional(),
  idempotencyKey: z.string().trim().min(8).max(160).optional(),
}).superRefine((value, context) => {
  if (!value.catalogSelection) {
    if (!value.goalId) context.addIssue({ code: z.ZodIssueCode.custom, path: ['goalId'], message: 'Goal ID is required for a legacy goal plan' });
    if (!value.timeframe) context.addIssue({ code: z.ZodIssueCode.custom, path: ['timeframe'], message: 'Timeframe is required for a legacy goal plan' });
    if (!value.experience) context.addIssue({ code: z.ZodIssueCode.custom, path: ['experience'], message: 'Experience is required for a legacy goal plan' });
    return;
  }
  if (value.packVersionId || value.pathVersionId) context.addIssue({ code: z.ZodIssueCode.custom, path: ['catalogSelection'], message: 'Catalog selection cannot be mixed with legacy pack or path pins' });
  if (value.topicKey !== undefined && value.topicKey !== value.catalogSelection.topicKey) context.addIssue({ code: z.ZodIssueCode.custom, path: ['topicKey'], message: 'Catalog topic must be supplied inside catalogSelection' });
  if (value.expectedActivePlanId === undefined) context.addIssue({ code: z.ZodIssueCode.custom, path: ['expectedActivePlanId'], message: 'Expected active context is required for a catalog selection' });
  if (!value.idempotencyKey) context.addIssue({ code: z.ZodIssueCode.custom, path: ['idempotencyKey'], message: 'A logical idempotency key is required for a catalog selection' });
});
const skillGapSchema = z.object({
  goalPlanId: z.string().trim().min(1).max(160).optional(),
  targets: z.array(z.object({
    skillKey: z.string().trim().min(1).max(120),
    requiredLevel: z.number().int().min(0).max(4),
  })).min(1).max(100),
  selfReports: z.array(z.object({
    skillKey: z.string().trim().min(1).max(120),
    observedLevel: z.number().int().min(0).max(4),
  })).max(100).default([]),
});
const learnerPathSchema = z.object({
  pathVersionId: z.string().trim().min(1).max(160),
});
const taskSchema = z.object({
  courseId: z.string().uuid().optional(),
  pathItemId: z.string().uuid().optional(),
  goalId: z.enum(['FOUNDATION', 'INTERVIEW', 'TECHNOLOGY_UPDATE']).optional(),
  title: z.string().trim().min(3).max(180),
  brief: z.string().trim().min(20).max(10000),
  skillKeys: z.array(z.string().trim().min(1)).min(1),
  rubric: z.array(z.object({
    key: z.string().trim().min(1).max(80),
    label: z.string().trim().min(1).max(200),
    skillKey: z.string().trim().min(1).max(120).optional(),
    weight: z.number().int().min(1).max(100),
    description: z.string().trim().max(1000),
  })).min(1),
  evidenceMapping: z.array(z.string().trim().min(1)).default([]),
  definitionVersion: z.string().trim().min(1).max(100).default('v1'),
  rubricVersion: z.string().trim().min(1).max(100).default('v1'),
  estimatedMinutes: z.number().int().min(5).max(1440).default(30),
  status: z.enum(['DRAFT', 'PUBLISHED']).default('DRAFT'),
});
const submissionSchema = z.object({
  textContent: z.string().trim().max(20000).optional(),
  linkUrl: z.string().url().max(2000).optional(),
  fileUrl: z.string().url().max(2000).optional(),
}).refine((value) => Boolean(value.textContent || value.linkUrl || value.fileUrl), {
  message: 'Submission cần text, link hoặc file',
});
const reviewSchema = z.object({
  score: z.number().int().min(0).max(100),
  reviewNotes: z.string().trim().max(10000).optional(),
  rubricResult: z.record(z.object({ score: z.number().int().min(0).max(100), note: z.string().max(2000).optional() })).default({}),
});
const disputeSchema = z.object({
  reason: z.string().trim().min(5).max(5000),
});
const resolveDisputeSchema = z.object({
  status: z.enum(['RESOLVED', 'DISMISSED']),
  resolution: z.string().trim().min(5).max(5000),
});
const reviewItemSchema = z.object({
  skillKey: z.string().trim().min(1).max(120),
  prompt: z.string().trim().min(5).max(5000),
  expectedAnswer: z.string().trim().min(1).max(5000),
  sourceType: z.enum(['PERSONAL', 'LESSON', 'ASSESSMENT', 'PRACTICAL_TASK']),
  sourceId: z.string().trim().min(1).max(160),
  purpose: z.enum(['PERSONAL', 'TRAINING', 'DELAYED_RECALL', 'OUTCOME']).default('TRAINING'),
}).superRefine((value, context) => {
  if (value.sourceType === 'PERSONAL' && value.purpose !== 'PERSONAL') context.addIssue({ code: z.ZodIssueCode.custom, path: ['purpose'], message: 'Personal item must use PERSONAL purpose' });
  if (value.purpose === 'PERSONAL' && value.sourceType !== 'PERSONAL') context.addIssue({ code: z.ZodIssueCode.custom, path: ['sourceType'], message: 'PERSONAL purpose requires PERSONAL sourceType' });
});
const reviewAnswerSchema = z.object({
  response: z.string().trim().min(1).max(5000),
});
const foundationPracticeAttemptSchema = z.object({
  goalPlanId: z.string().max(160).nullable().optional(),
  expectedPersonalPathRevision: z.number().int().min(0).max(2_147_483_647).optional(),
  packVersionId: z.string().trim().min(1).max(160),
  unitId: z.string().trim().min(1).max(160),
  unitKey: z.string().trim().min(2).max(120),
  practiceKey: z.string().trim().min(2).max(120),
  response: z.string().trim().min(1).max(4000),
  selfReportedCorrect: z.boolean(),
  idempotencyKey: z.string().trim().min(8).max(128),
});

const DELAYED_RECALL_TERMINATION_DAYS = 3650;
const IDEMPOTENCY_KEY_PATTERN = /^[A-Za-z0-9._:-]{8,128}$/;
const GAP_POLICY_VERSION = 'evidence-weighted-v1';

function traceId(req: Request): string {
  return (req.headers['x-trace-id'] as string) || '';
}

function userId(req: Request): string {
  return req.user?.userId || (req.headers['x-user-id'] as string) || '';
}

function role(req: Request): string {
  return String(req.user?.userRole || req.headers['x-user-role'] || '').toUpperCase();
}

function ok<T>(res: Response, trace: string, data: T, message = 'OK'): Response {
  const body: ApiResponse<T> = { success: true, code: 200, message, data, trace_id: trace };
  return res.status(200).json(body);
}

function created<T>(res: Response, trace: string, data: T, message: string): Response {
  const body: ApiResponse<T> = { success: true, code: 201, message, data, trace_id: trace };
  return res.status(201).json(body);
}

function fail(res: Response, trace: string, code: number, message: string): Response {
  const body: ApiResponse<null> = { success: false, code, message, data: null, trace_id: trace };
  return res.status(code).json(body);
}

function jsonStrings(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((item): item is string => typeof item === 'string') : [];
}

function readSavedCatalogSelection(value: unknown): CatalogSelectionSnapshot | null {
  if (!isRecord(value) || value.schemaVersion !== 1 || typeof value.catalogVersionId !== 'string'
    || typeof value.catalogKey !== 'string' || typeof value.catalogVersion !== 'number'
    || typeof value.title !== 'string' || !['KNOWLEDGE', 'INTERVIEW'].includes(String(value.mode))
    || typeof value.compositionHash !== 'string' || !Array.isArray(value.modules)) return null;
  return value as unknown as CatalogSelectionSnapshot;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

@Injectable()
export class FoundationFeatureInterceptor implements NestInterceptor {
  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    if (process.env.LEARNING_FOUNDATION_ENABLED === 'false') {
      const request = context.switchToHttp().getRequest<Request>();
      const response = context.switchToHttp().getResponse<Response>();
      return of(response.status(503).json({
        success: false,
        code: 503,
        message: 'Learning foundation is temporarily disabled',
        data: null,
        trace_id: traceId(request),
      }));
    }
    const request = context.switchToHttp().getRequest<Request>();
    const actor = userId(request);
    if (!actor || request.url?.includes('/api/public/')) return next.handle();
    return from((async () => {
      const response = context.switchToHttp().getResponse<Response>();
      try {
        const owner = await fetchWithTimeout(`${(process.env.AUTH_SERVICE_URL || 'http://localhost:3001').replace(/\/$/, '')}/internal/users/${encodeURIComponent(actor)}`, { headers: internalHeaders('learning-service', traceId(request)), signal: AbortSignal.timeout(8000) });
        if (owner.status === 404) return response.status(403).json({ success: false, code: 403, message: 'Account unavailable; private history retained', data: null, trace_id: traceId(request) });
        if (!owner.ok) throw new Error('Auth dependency unavailable');
        const body: unknown = await owner.json();
        const data = isRecord(body) && body.success === true && body.code === owner.status && isRecord(body.data) ? body.data : null;
        const status = data?.status;
        if (!data || data.id !== actor || typeof status !== 'string' || !['ACTIVE', 'SUSPENDED', 'BANNED'].includes(status)) {
          throw new Error('Auth owner identity or status is unavailable');
        }
        if (status !== 'ACTIVE') return response.status(403).json({ success: false, code: 403, message: 'Account restricted; private history retained', data: null, trace_id: traceId(request) });
        return null;
      } catch { return response.status(503).json({ success: false, code: 503, message: 'Account dependency unavailable; retry with the same context', data: null, trace_id: traceId(request) }); }
    })()).pipe(mergeMap(result => result ? of(result) : next.handle()));
  }
}

function publicReviewItem<T extends { expectedAnswer?: unknown; purpose?: unknown; outcomeItem?: boolean; cohort?: unknown }>(item: T): Omit<T, 'expectedAnswer' | 'cohort'> & { purpose: RetrievalPurpose } {
  const { expectedAnswer: _expectedAnswer, cohort: _cohort, ...publicItem } = item;
  return { ...publicItem, purpose: classifyRetrievalPurpose({ purpose: item.purpose, outcomeItem: item.outcomeItem, hasCohort: Boolean(item.cohort) }) };
}

function addDays(date: Date, days: number): Date {
  return new Date(date.getTime() + days * 24 * 60 * 60 * 1000);
}

function nextLegacyReviewState(current: { intervalDays: number; repetitions: number; easeFactor: number }, isCorrect: boolean, now = new Date()) {
  if (!isCorrect) {
    return { intervalDays: 1, repetitions: 0, easeFactor: Math.max(1.3, current.easeFactor - 0.2), dueAt: addDays(now, 1), schedulerVersion: 'fixed-v1' };
  }
  const repetitions = current.repetitions + 1;
  const intervalDays = repetitions === 1 ? 1 : repetitions === 2 ? 3 : Math.max(1, Math.round(current.intervalDays * current.easeFactor));
  return { intervalDays, repetitions, easeFactor: Math.min(3.0, current.easeFactor + 0.05), dueAt: addDays(now, intervalDays), schedulerVersion: 'fixed-v1' };
}

function toProficiencyLevel(value: number): ProficiencyLevel {
  return Math.max(0, Math.min(4, Math.round(value / 25))) as ProficiencyLevel;
}

function evidenceFromMasteryRows(rows: Array<{ sourceType: string; sourceId: string; score: number | null; claimLevel?: number | null; verifiedAt?: Date | null }>): SkillEvidenceInput[] {
  return rows.flatMap((row) => {
    if (row.claimLevel === null && row.score === null) return [];
    const sourceType: SkillEvidenceInput['sourceType'] = row.sourceType === 'PRACTICAL_TASK' ? 'PRACTICAL_REVIEW' : row.sourceType === 'ASSESSMENT' ? 'ASSESSMENT' : 'FORMATIVE_DIAGNOSTIC';
    return [{
      sourceType,
      sourceId: row.sourceId,
      observedLevel: row.claimLevel === null || row.claimLevel === undefined ? toProficiencyLevel(row.score ?? 0) : toProficiencyLevel(row.claimLevel * 25),
      reviewed: sourceType === 'PRACTICAL_REVIEW' ? Boolean(row.verifiedAt) : undefined,
      graded: true,
    }];
  });
}

function persistedGap(row: { skillKey: string; requiredLevel: number; observedLevel: number | null; confidence: string; gapStatus: string; evidenceRefs: unknown; policyVersion: string; computedAt: Date }): SkillGapProjection {
  return {
    skillKey: row.skillKey,
    requiredLevel: row.requiredLevel as ProficiencyLevel,
    observedLevel: row.observedLevel === null ? null : row.observedLevel as ProficiencyLevel,
    confidence: row.confidence as SkillGapProjection['confidence'],
    gapStatus: row.gapStatus as SkillGapProjection['gapStatus'],
    evidenceRefs: jsonStrings(row.evidenceRefs),
    policyVersion: row.policyVersion,
    computedAt: row.computedAt.toISOString(),
  };
}

function reasonForGoalAction(action: string, reasonCode: string): string {
  const reasonMessages: Record<string, string> = {
    SELF_CHECK_TRY_FIRST: 'Thử tự kiểm tra trước; đọc lại mô hình khi cần.',
    FOUNDATION_READ_FIRST: 'Đọc mô hình và tự kiểm tra để tiếp tục.',
    SELF_CHECK_NEEDS_REVISIT: 'Xem lại lời giải và thử lại phần cần ôn.',
    SELF_PRACTICE_RECORDED_NOT_MASTERY: 'Đã đi qua lượt tự luyện. Bạn có thể đọc lại hoặc chọn nhu cầu khác; tự kiểm tra không tạo mastery hay VERIFIED.',
    OUTSIDE_COVERAGE: 'Trọng tâm này chưa có trong phạm vi gói. Chọn một outcome được hỗ trợ hoặc khám phá các lựa chọn có giới hạn.',
  };
  if (reasonMessages[reasonCode]) return reasonMessages[reasonCode];
  if (action === 'RESELECT_PACK') {
    if (reasonCode === 'GOAL_REQUIRED') return 'Chọn goal để xác định kiến thức cần học.';
    if (reasonCode === 'PACK_WITHDRAWN') return 'Phiên bản đã bị rút; xem lý do và bản thay thế trước khi chọn tiếp tục.';
    if (reasonCode === 'PACK_RETIRED') return 'Goal Pack đã ngừng phục vụ; chọn bản đang được xuất bản.';
    if (reasonCode === 'PACK_MISSING') return 'Không tìm thấy phiên bản đã ghim; lịch sử vẫn được giữ nguyên.';
    return 'Chọn Goal Pack đã xuất bản để tiếp tục hành trình.';
  }
  const messages: Record<string, string> = {
    REVISE_PRACTICE: 'Hoàn thiện bài thực hành cần sửa trước khi tiếp tục.',
    VERIFY_CLAIM: 'Kiểm chứng lại kiến thức bằng review đã đến hạn.',
    RETRIEVAL_DUE: 'Ôn tập claim đã đến hạn để củng cố ghi nhớ.',
    TAKE_KNOWLEDGE_CHECK: 'Kiểm tra kiến thức bằng câu hỏi gắn với unit này.',
    START_PRACTICE: 'Thực hành bằng bài tập được gắn trực tiếp với goal này.',
    LEARN_UNIT: 'Học unit kế tiếp hỗ trợ phần kiến thức còn thiếu.',
    WAIT_UNTIL: 'Bạn đã có evidence; đợi đến lịch kiểm chứng tiếp theo.',
    GOAL_ACHIEVED: 'Evidence hiện có đã đáp ứng các yêu cầu của goal.',
    BLOCKED: 'Hiện chưa có bước tiếp theo đủ điều kiện; kiểm tra blocker trước khi tiếp tục.',
    NO_ACTION: 'Hiện chưa có learning action đủ điều kiện.',
  };
  return messages[action] ?? 'Tiếp tục learning plan.';
}

function skillRubricScore(taskRubric: unknown, rubricResult: Record<string, { score: number }>, skillKey: string): number | null {
  const criteria = Array.isArray(taskRubric) ? taskRubric.filter((criterion): criterion is { key: string; skillKey?: string; weight?: number } => typeof criterion === 'object' && criterion !== null && typeof (criterion as { key?: unknown }).key === 'string') : [];
  const mapped = criteria.filter((criterion) => criterion.skillKey === skillKey);
  if (mapped.length === 0) return null;
  if (mapped.some((criterion) => typeof rubricResult[criterion.key]?.score !== 'number')) return null;
  const totalWeight = mapped.reduce((sum, criterion) => sum + (criterion.weight ?? 1), 0);
  const weighted = mapped.reduce((sum, criterion) => sum + rubricResult[criterion.key].score * (criterion.weight ?? 1), 0);
  return totalWeight > 0 ? Math.round(weighted / totalWeight) : null;
}

type ReviewSnapshot = { reviewerId: string; score: number; rubricResult: unknown; id?: string; reviewVersion?: number; status?: string };

function latestActiveReviews(reviews: ReviewSnapshot[]): ReviewSnapshot[] {
  const latest = new Map<string, ReviewSnapshot>();
  for (const review of reviews) {
    const current = latest.get(review.reviewerId);
    if (!current || (review.reviewVersion ?? 1) > (current.reviewVersion ?? 1)) latest.set(review.reviewerId, review);
  }
  return [...latest.values()];
}

function rubricCriterionSpread(reviews: ReviewSnapshot[]): number {
  const scoresByCriterion = new Map<string, number[]>();
  for (const review of reviews) {
    if (!review.rubricResult || typeof review.rubricResult !== 'object') continue;
    for (const [key, value] of Object.entries(review.rubricResult as Record<string, unknown>)) {
      if (typeof value === 'object' && value !== null && typeof (value as { score?: unknown }).score === 'number') {
        const scores = scoresByCriterion.get(key) ?? [];
        scores.push((value as { score: number }).score);
        scoresByCriterion.set(key, scores);
      }
    }
  }
  return [...scoresByCriterion.values()].reduce((max, scores) => Math.max(max, Math.max(...scores) - Math.min(...scores)), 0);
}

function aggregateRubricResult(reviews: ReviewSnapshot[]): Record<string, { score: number; note?: string }> {
  const buckets = new Map<string, number[]>();
  for (const review of reviews) {
    if (!review.rubricResult || typeof review.rubricResult !== 'object') continue;
    for (const [key, value] of Object.entries(review.rubricResult as Record<string, unknown>)) {
      if (typeof value === 'object' && value !== null && typeof (value as { score?: unknown }).score === 'number') {
        const scores = buckets.get(key) ?? [];
        scores.push((value as { score: number }).score);
        buckets.set(key, scores);
      }
    }
  }
  return Object.fromEntries([...buckets.entries()].map(([key, scores]) => [key, { score: Math.round(scores.reduce((sum, score) => sum + score, 0) / scores.length) }]));
}

@Controller()
@UseInterceptors(FoundationFeatureInterceptor)
export class FoundationController {
  constructor(private readonly prisma: PrismaService, @Optional() private readonly knowledgeState?: KnowledgeStateService, @Optional() private readonly goalJourney?: GoalJourneyService) {}

  @Get('api/goal-plans/current')
  @UseGuards(AuthGuard, ActiveAccountGuard)
  async getCurrentGoal(@Req() req: Request, @Res() res: Response): Promise<Response> {
    const trace = traceId(req);
    try {
      const plan = await this.prisma.goalPlan.findFirst({ where: { userId: userId(req), status: 'ACTIVE' }, orderBy: { updatedAt: 'desc' } });
      return ok(res, trace, plan);
    } catch {
      return fail(res, trace, 500, 'Không thể tải goal plan');
    }
  }

  @Post('api/goal-plans')
  @UseGuards(AuthGuard, ActiveAccountGuard)
  async createGoalPlan(@Req() req: Request, @Res() res: Response): Promise<Response> {
    return fail(res, traceId(req), 410, 'LEGACY_AUTHORING_RETIRED');
  }

  async saveGoal(@Req() req: Request, @Res() res: Response): Promise<Response> {
    const trace = traceId(req);
    const parsed = goalSchema.safeParse(req.body);
    if (!parsed.success) return fail(res, trace, 400, parsed.error.issues[0]?.message || 'Goal plan không hợp lệ');
    const id = userId(req);
    try {
      const selectionInput = parsed.data.catalogSelection as CatalogSelectionInput | undefined;
      const goalId = selectionInput ? (selectionInput.mode === 'INTERVIEW' ? 'INTERVIEW' : 'FOUNDATION') : parsed.data.goalId!;
      const timeframe = parsed.data.timeframe ?? 'FLEXIBLE';
      const experience = parsed.data.experience ?? 'BEGINNER';
      const catalogDedupeKey = selectionInput && parsed.data.idempotencyKey ? `${id}:M3_GOAL:${parsed.data.idempotencyKey}` : null;
      if (catalogDedupeKey) {
        const prior = await this.prisma.learningJourneyEvent.findUnique({ where: { dedupeKey: catalogDedupeKey } });
        if (prior) {
          const payloadHash = crypto.createHash('sha256').update(JSON.stringify(parsed.data)).digest('hex');
          if ((prior.metadata as any)?.payloadHash !== payloadHash) return fail(res, trace, 409, 'Goal context changed or idempotency payload conflict; reload before confirming');
          const priorPlan = await this.prisma.goalPlan.findFirst({ where: { id: prior.goalPlanId!, userId: id } });
          return priorPlan ? ok(res, trace, priorPlan, 'Catalog selection already saved') : fail(res, trace, 409, 'Saved catalog selection is unavailable; reload history before retrying');
        }
      }
      let packSnapshot: Awaited<ReturnType<typeof getGoalLearningPackVersionSnapshot>> = null;
      let catalogSnapshot: CatalogSelectionSnapshot | null = null;
      let requirementHash: string | null = null;
      if (parsed.data.packVersionId) {
        packSnapshot = await getGoalLearningPackVersionSnapshot(parsed.data.packVersionId);
        if (!packSnapshot || packSnapshot.goalId !== goalId || !['PUBLISHED', 'RETIRED'].includes(packSnapshot.status)) return fail(res, trace, 400, 'Goal plan phải pin published pack cùng goal');
        if (packSnapshot.requirements.length === 0) return fail(res, trace, 409, 'Published pack chưa có structured requirements');
        if (packSnapshot.isFoundation) {
          const units = packSnapshot.units.map(unit => ({ key: String(unit.key), conceptKey: typeof unit.conceptKey === 'string' ? unit.conceptKey : null, prerequisiteKeys: jsonStrings(unit.prerequisiteKeys) }));
          const scope = new Set(selectJourneyScope(units, parsed.data.topicKey).map(unit => unit.key));
          packSnapshot = { ...packSnapshot, requirements: packSnapshot.requirements.filter(requirement => requirement.unitKeys.some(key => scope.has(key))) };
        }
        requirementHash = crypto.createHash('sha256').update(JSON.stringify(packSnapshot.requirements)).digest('hex');
      }
      if (selectionInput) {
        const ownerSnapshot = await getCatalogSelectionSnapshot(selectionInput.catalogVersionId, { throwOnUnavailable: true });
        if (!ownerSnapshot || ownerSnapshot.catalogVersionId !== selectionInput.catalogVersionId) return fail(res, trace, 404, 'Catalog version does not exist; latest versions are never substituted');
        if (ownerSnapshot.mode !== selectionInput.mode
          || (selectionInput.topicKey !== undefined && ownerSnapshot.topicKey !== selectionInput.topicKey)
          || (selectionInput.mode === 'INTERVIEW' && ownerSnapshot.roleKey !== selectionInput.roleKey)) {
          return fail(res, trace, 400, 'Catalog selection mode or role does not match the owner version');
        }
        if (selectionInput.focusModuleKey && !ownerSnapshot.modules.some((module) => module.key === selectionInput.focusModuleKey && module.canStart && module.references.length > 0)) {
          return fail(res, trace, 400, 'Focused module does not match an actionable module in the owner version');
        }
        if (ownerSnapshot.status !== 'PUBLISHED') return fail(res, trace, 409, `Catalog version is ${String(ownerSnapshot.status).toLowerCase()}; select a currently published version`);
        if (!ownerSnapshot.modules.some((module) => module.canStart && module.references.length > 0)) return fail(res, trace, 409, 'Catalog selection has no actionable NextEdu module yet');
        catalogSnapshot = {
          ...ownerSnapshot,
          ...(selectionInput.focus ? { focus: selectionInput.focus } : {}),
          ...(selectionInput.focusModuleKey ? { focusModuleKey: selectionInput.focusModuleKey } : {}),
        };
      }
      if (parsed.data.pathVersionId) {
        const path = await getLearningPathVersionSnapshot(parsed.data.pathVersionId);
        if (!path || path.status !== 'PUBLISHED' || path.goalId !== goalId) return fail(res, trace, 400, 'Goal plan phải pin published path cùng goal');
      }
      const plan = await this.prisma.$transaction(async (tx) => {
        await tx.$executeRawUnsafe('SELECT pg_advisory_xact_lock(hashtext($1))', id);
        const current = await tx.goalPlan.findFirst({ where: { userId: id, status: 'ACTIVE' }, orderBy: { updatedAt: 'desc' } });
        const dedupeKey = parsed.data.idempotencyKey ? `${id}:M3_GOAL:${parsed.data.idempotencyKey}` : null;
        const payloadHash = crypto.createHash('sha256').update(JSON.stringify(parsed.data)).digest('hex');
        if (dedupeKey) {
          const previous = await tx.learningJourneyEvent.findUnique({ where: { dedupeKey } });
          if (previous) {
            if ((previous.metadata as any)?.payloadHash !== payloadHash) throw new Error('JOURNEY_CONTEXT_CONFLICT');
            return tx.goalPlan.findFirst({ where: { id: previous.goalPlanId!, userId: id } });
          }
        }
        if (parsed.data.expectedActivePlanId !== undefined && (current?.id ?? null) !== parsed.data.expectedActivePlanId) throw new Error('JOURNEY_CONTEXT_CONFLICT');
        if (catalogSnapshot?.status === 'WITHDRAWN') throw new Error('CATALOG_VERSION_WITHDRAWN');
        if (catalogSnapshot?.status === 'RETIRED') throw new Error('CATALOG_VERSION_RETIRED');
        if (packSnapshot?.status === 'RETIRED') {
          const previouslyPinnedPlan = await tx.goalPlan.findFirst({
            where: { userId: id, goalId, packVersionId: parsed.data.packVersionId },
            select: { id: true },
          });
          if (!previouslyPinnedPlan) throw new Error('RETIRED_PACK_NOT_PREVIOUSLY_PINNED');
        }
        await tx.goalPlan.updateMany({ where: { userId: id, status: 'ACTIVE' }, data: { status: 'ARCHIVED' } });
        const next = await tx.goalPlan.create({ data: {
          userId: id,
          goalId,
          timeframe,
          experience,
          topicKey: catalogSnapshot?.topicKey ?? parsed.data.topicKey,
          targetOutcome: parsed.data.targetOutcome,
          weeklyBudgetMinutes: parsed.data.weeklyBudgetMinutes,
          implementationObstacle: parsed.data.implementationIntention?.obstacle,
          implementationAction: parsed.data.implementationIntention?.action,
          ...(catalogSnapshot ? { catalogSelection: catalogSnapshot as any } : {
            pathVersionId: parsed.data.pathVersionId,
            packVersionId: parsed.data.packVersionId,
            requirementVersion: packSnapshot ? `pack:${packSnapshot.id}:v${packSnapshot.version}` : undefined,
            requirementHash: requirementHash ?? undefined,
            requirementSnapshot: (packSnapshot?.requirements ?? []) as any,
            knowledgeStatePolicyVersion: packSnapshot ? KNOWLEDGE_STATE_POLICY_VERSION : undefined,
            policyVersion: GAP_POLICY_VERSION,
          }),
        } });
        await tx.learningJourneyEvent.create({ data: { userId: id, goalPlanId: next.id, eventType: 'GOAL_SELECTED', dedupeKey: dedupeKey ?? `${next.id}:GOAL_SELECTED`, metadata: { ...parsed.data, payloadHash, predecessorPlanId: current?.id ?? null, explicitTransition: true } } });
        const retrievalDefinitionIds = [...new Set((packSnapshot?.requirements ?? []).flatMap((requirement) => requirement.criteria.filter((criterion) => criterion.source === 'RETRIEVAL' && criterion.producerVersionId).map((criterion) => criterion.producerVersionId!)))];
        if (retrievalDefinitionIds.length > 0) {
          const definitions = await tx.retrievalDefinition.findMany({ where: { id: { in: retrievalDefinitionIds } } });
          if (definitions.length !== retrievalDefinitionIds.length || definitions.some((definition) => definition.status !== 'PUBLISHED' || definition.purpose !== 'DELAYED_RECALL')) throw new Error('RETRIEVAL_DEFINITION_NOT_READY');
          for (const definition of definitions) {
            const now = new Date();
            await tx.spacedReviewItem.upsert({
              where: { userId_sourceType_sourceId: { userId: id, sourceType: 'GOAL_PACK_RETRIEVAL', sourceId: definition.id } },
              update: { skillKey: definition.skillKey, prompt: definition.prompt, expectedAnswer: definition.expectedAnswer, itemVersion: definition.itemVersion, schedulerVersion: definition.schedulerVersion, gradingPolicyVersion: definition.gradingPolicyVersion, purpose: 'DELAYED_RECALL', outcomeItem: false },
              create: { userId: id, skillKey: definition.skillKey, prompt: definition.prompt, expectedAnswer: definition.expectedAnswer, sourceType: 'GOAL_PACK_RETRIEVAL', sourceId: definition.id, itemVersion: definition.itemVersion, schedulerVersion: definition.schedulerVersion, gradingPolicyVersion: definition.gradingPolicyVersion, purpose: 'DELAYED_RECALL', outcomeItem: false, intervalDays: 1, repetitions: 0, easeFactor: 2.5, dueAt: addDays(now, 1) },
            });
          }
        }
        return next;
      });
      return created(res, trace, plan, 'Goal plan đã được lưu');
    } catch (error) {
      if (error instanceof Error && error.message === 'JOURNEY_CONTEXT_CONFLICT') return fail(res, trace, 409, 'Goal context changed or idempotency payload conflict; reload before confirming');
      if (error instanceof Error && error.message === 'CATALOG_VERSION_WITHDRAWN') return fail(res, trace, 409, 'Catalog version withdrawn; history is preserved and replacement requires a new explicit selection');
      if (error instanceof Error && error.message === 'CATALOG_VERSION_RETIRED') return fail(res, trace, 409, 'Catalog version retired; resume it from history if the owner still serves it');
      if (error instanceof Error && error.message === 'RETIRED_PACK_NOT_PREVIOUSLY_PINNED') return fail(res, trace, 400, 'A retired pack can only be selected by a learner who previously pinned that goal version');
      if (error instanceof Error && error.message === 'RETRIEVAL_DEFINITION_NOT_READY') return fail(res, trace, 409, 'Published pack retrieval definition is unavailable; learner state was not provisioned');
      if (error instanceof ServiceUnavailableException) return fail(res, trace, 503, 'Dịch vụ nội dung tạm gián đoạn; giữ lựa chọn và thử lại cùng lượt');
      return fail(res, trace, 500, 'Không thể lưu goal plan');
    }
  }

  @Post('api/journey-events')
  @UseGuards(AuthGuard, ActiveAccountGuard)
  async recordJourneyEvent(@Req() req: Request, @Res() res: Response): Promise<Response> {
    return fail(res, traceId(req), 410, 'Browser journey events are deprecated; events are recorded by server-owned boundaries');
  }

  @Post('api/skill-gaps/project')
  @UseGuards(AuthGuard, ActiveAccountGuard)
  async projectGaps(@Req() req: Request, @Res() res: Response): Promise<Response> {
    const trace = traceId(req);
    const parsed = skillGapSchema.safeParse(req.body);
    if (!parsed.success) return fail(res, trace, 400, parsed.error.issues[0]?.message || 'Invalid skill gap request');
    const id = userId(req);
    try {
      const plan = await this.prisma.goalPlan.findFirst({ where: { userId: id, status: 'ACTIVE', ...(parsed.data.goalPlanId ? { id: parsed.data.goalPlanId } : {}) }, orderBy: { updatedAt: 'desc' } });
      if (!plan) return fail(res, trace, 400, 'An active goal plan is required');
      const canonicalSkills = plan.pathVersionId
        ? (await getLearningPathVersionSnapshot(plan.pathVersionId))?.items.flatMap((item) => [...jsonStrings(item.skillKeys), ...jsonStrings(item.prerequisiteKeys)])
        : (await getCurrentSkillFrameworkSnapshot())?.skills.map((skill) => skill.key);
      const allowedSkills = new Set(canonicalSkills ?? []);
      if (allowedSkills.size === 0) return fail(res, trace, 409, 'No published skill framework is available');
      const unknownSkills = parsed.data.targets.filter((target) => !allowedSkills.has(target.skillKey));
      if (unknownSkills.length > 0) return fail(res, trace, 400, 'Skill gap target is outside the published framework');
      const masteryRows = await this.prisma.masteryEvidence.findMany({ where: { userId: id, skillKey: { in: parsed.data.targets.map((target) => target.skillKey) } }, select: { skillKey: true, sourceType: true, sourceId: true, score: true, claimLevel: true, verifiedAt: true } });
      const selfReports = new Map(parsed.data.selfReports.map((item) => [item.skillKey, item.observedLevel as ProficiencyLevel]));
      const computedAt = new Date();
      const projections = parsed.data.targets.map((target) => projectSkillGap({
        skillKey: target.skillKey,
        requiredLevel: target.requiredLevel as ProficiencyLevel,
        evidence: [
          ...(selfReports.has(target.skillKey) ? [{ sourceType: 'SELF_REPORT' as const, sourceId: `${plan.id}:self-report:${target.skillKey}`, observedLevel: selfReports.get(target.skillKey)! }] : []),
          ...evidenceFromMasteryRows(masteryRows.filter((row) => row.skillKey === target.skillKey)),
        ],
      }, GAP_POLICY_VERSION, computedAt.toISOString()));
      await this.prisma.$transaction(async (tx) => {
        for (const projection of projections) {
          await tx.skillGapProjection.upsert({
            where: { goalPlanId_skillKey_policyVersion: { goalPlanId: plan.id, skillKey: projection.skillKey, policyVersion: projection.policyVersion } },
            update: { requiredLevel: projection.requiredLevel, observedLevel: projection.observedLevel, confidence: projection.confidence, gapStatus: projection.gapStatus, evidenceRefs: projection.evidenceRefs, computedAt },
            create: { goalPlanId: plan.id, userId: id, skillKey: projection.skillKey, requiredLevel: projection.requiredLevel, observedLevel: projection.observedLevel, confidence: projection.confidence, gapStatus: projection.gapStatus, evidenceRefs: projection.evidenceRefs, policyVersion: projection.policyVersion, computedAt },
          });
        }
      });
      return ok(res, trace, { goalPlanId: plan.id, policyVersion: GAP_POLICY_VERSION, projections });
    } catch {
      return fail(res, trace, 500, 'Unable to project skill gaps');
    }
  }

  @Get('api/skill-gaps/current')
  @UseGuards(AuthGuard, ActiveAccountGuard)
  async currentGaps(@Req() req: Request, @Res() res: Response): Promise<Response> {
    const trace = traceId(req);
    try {
      if (this.knowledgeState) {
        const state = await this.knowledgeState.getCurrent(userId(req));
        if (state.status !== 'READY') {
          return ok(res, trace, {
            goalPlanId: state.goalPlanId ?? null,
            projections: [],
            knowledgeState: state,
          });
        }
        if (state.status === 'READY') {
          return ok(res, trace, {
            goalPlanId: state.goalPlanId,
            projections: state.projections.map((projection) => ({
              skillKey: projection.claimKey,
              requiredLevel: 4,
              observedLevel: projection.achievement === 'ATTAINED' ? 4 : projection.achievement === 'BELOW' ? 1 : null,
              confidence: projection.confidence,
              gapStatus: projection.state === 'DEMONSTRATED' || projection.state === 'VERIFIED' ? 'READY' : projection.state === 'UNKNOWN' ? 'UNKNOWN' : 'GAP',
              evidenceRefs: projection.evidenceRefs,
              policyVersion: KNOWLEDGE_STATE_POLICY_VERSION,
              computedAt: new Date().toISOString(),
            })),
            knowledgeState: state,
          });
        }
      }
      const plan = await this.prisma.goalPlan.findFirst({ where: { userId: userId(req), status: 'ACTIVE' }, orderBy: { updatedAt: 'desc' }, select: { id: true } });
      if (!plan) return ok(res, trace, { goalPlanId: null, projections: [] });
      const rows = await this.prisma.skillGapProjection.findMany({ where: { goalPlanId: plan.id }, orderBy: { skillKey: 'asc' } });
      return ok(res, trace, { goalPlanId: plan.id, projections: rows.map(persistedGap) });
    } catch {
      return fail(res, trace, 500, 'Unable to load current skill gaps');
    }
  }

  @Post('api/learner-paths')
  @UseGuards(AuthGuard, ActiveAccountGuard)
  async createLearnerPath(@Req() req: Request, @Res() res: Response): Promise<Response> {
    const trace = traceId(req);
    const parsed = learnerPathSchema.safeParse(req.body);
    if (!parsed.success) return fail(res, trace, 400, parsed.error.issues[0]?.message || 'Invalid learner path request');
    const id = userId(req);
    try {
      const plan = await this.prisma.goalPlan.findFirst({ where: { userId: id, status: 'ACTIVE' }, orderBy: { updatedAt: 'desc' } });
      if (!plan) return fail(res, trace, 400, 'An active goal plan is required');
      const [path, gapRows, enrollments] = await Promise.all([
        getLearningPathVersionSnapshot(parsed.data.pathVersionId),
        this.prisma.skillGapProjection.findMany({ where: { goalPlanId: plan.id }, orderBy: { skillKey: 'asc' } }),
        this.prisma.enrollment.findMany({ where: { userId: id, revokedAt: null }, select: { courseId: true, courseVersionId: true } }),
      ]);
      if (!path || path.status !== 'PUBLISHED') return fail(res, trace, 404, 'Published path version not found');
      if (path.goalId !== plan.goalId) return fail(res, trace, 400, 'Path version does not match the active goal');
      if (path.items.some((item) => !item.courseVersionId || item.courseVersion?.status !== 'PUBLISHED')) return fail(res, trace, 400, 'Path version contains an unpublished course version');
      const entitledCourses = new Set(enrollments.map((enrollment) => `${enrollment.courseId}:${enrollment.courseVersionId ?? ''}`));
      const projection = buildCuratedPathProjection({
        items: path.items.map((item) => ({
          id: item.id,
          version: item.courseVersionId ?? `course:${item.courseId}`,
          skillKeys: jsonStrings(item.skillKeys),
          prerequisiteKeys: jsonStrings(item.prerequisiteKeys),
          estimatedMinutes: item.estimatedMinutes,
          curatorOrder: item.order,
          entitled: entitledCourses.has(`${item.courseId}:${item.courseVersionId ?? ''}`) || entitledCourses.has(`${item.courseId}:`),
          definitionPublished: path.status === 'PUBLISHED',
          lifecycleAllowed: Boolean(item.courseVersionId ? item.courseVersion?.status !== 'RETIRED' : true),
        })),
        gaps: gapRows.map(persistedGap),
      });
      const computedAt = new Date();
      const snapshotData = { pathVersionId: path.id, pathVersion: path.version, frameworkVersionId: path.frameworkVersionId, items: projection.items, blockedItemIds: projection.blockedItemIds };
      const saved = await this.prisma.$transaction(async (tx) => {
        await tx.learnerPathSnapshot.updateMany({ where: { goalPlanId: plan.id, status: 'ACTIVE' }, data: { status: 'ARCHIVED' } });
        const snapshot = await tx.learnerPathSnapshot.upsert({
          where: { goalPlanId_pathVersionId: { goalPlanId: plan.id, pathVersionId: path.id } },
          update: { userId: id, pathVersion: path.version, frameworkVersionId: path.frameworkVersionId, snapshot: snapshotData as any, status: 'ACTIVE', computedAt },
          create: { goalPlanId: plan.id, userId: id, pathVersionId: path.id, pathVersion: path.version, frameworkVersionId: path.frameworkVersionId, snapshot: snapshotData as any, status: 'ACTIVE', computedAt },
        });
        await tx.goalPlan.update({ where: { id: plan.id }, data: { pathVersionId: path.id } });
        return snapshot;
      });
      return created(res, trace, { ...saved, projection }, 'Learner path projection created');
    } catch {
      return fail(res, trace, 500, 'Unable to create learner path projection');
    }
  }

  @Get('api/learning-plan/current')
  @UseGuards(AuthGuard, ActiveAccountGuard)
  async currentLearningPlan(@Req() req: Request, @Res() res: Response): Promise<Response> {
    const trace = traceId(req);
    try {
      const snapshot = await this.prisma.learnerPathSnapshot.findFirst({ where: { userId: userId(req), status: 'ACTIVE' }, orderBy: { computedAt: 'desc' } });
      return ok(res, trace, snapshot);
    } catch {
      return fail(res, trace, 500, 'Unable to load current learning plan');
    }
  }

  @Get('api/recommendations/next')
  @UseGuards(AuthGuard, ActiveAccountGuard)
  async nextRecommendation(@Req() req: Request, @Res() res: Response): Promise<Response> {
    const trace = traceId(req);
    const id = userId(req);
    if (!this.goalJourney) return fail(res, trace, 503, 'Learning journey capability is unavailable');
    try {
      const journey = await this.goalJourney.getCurrent(id);
      const plan = journey.goalPlanId
        ? await this.prisma.goalPlan.findFirst({ where: { id: journey.goalPlanId, userId: id } })
        : null;
      const packLifecycle = 'packLifecycle' in journey ? journey.packLifecycle : null;
      const replacement = packLifecycle?.replacement;
      const lifecycleReason = packLifecycle?.status === 'WITHDRAWN'
        ? [
            packLifecycle.reason?.trim() || (packLifecycle.status === 'WITHDRAWN' ? 'Phiên bản đã bị rút.' : null),
            replacement ? `Phiên bản thay thế: ${replacement.title} · v${replacement.version}.` : null,
          ].filter(Boolean).join(' ')
        : null;
      return ok(res, trace, {
        ...journey.nextAction,
        blockingSkillIds: [],
        alternatives: [],
        policyVersion: 'actionPolicyVersion' in journey ? journey.actionPolicyVersion : 'foundation-journey-v1',
        definitionVersions: [],
        reason: lifecycleReason || reasonForGoalAction(journey.nextAction.action, journey.nextAction.reasonCode),
        packLifecycle,
        resumeAllowed: 'resumeAllowed' in journey ? journey.resumeAllowed : false,
        availability: 'availability' in journey ? journey.availability : undefined,
        goalPlan: plan,
      });
    } catch {
      return fail(res, trace, 503, 'Chưa tải được bước học tiếp theo; giữ nguyên mục tiêu và thử lại');
    }
  }

  @Get('api/goal-plans/history')
  @UseGuards(AuthGuard, ActiveAccountGuard)
  async goalHistory(@Req() req: Request, @Res() res: Response): Promise<Response> {
    try {
      const plans = await this.prisma.goalPlan.findMany({ where: { userId: userId(req) }, orderBy: { updatedAt: 'desc' } });
      const versionIds = [...new Set(plans.map((plan) => plan.packVersionId).filter((id): id is string => Boolean(id)))];
      const lifecycleEntries = await Promise.all(versionIds.map(async (id) => [id, await getGoalPackVersionLifecycle(id)] as const));
      const lifecycleByVersionId = new Map(lifecycleEntries);
      const catalogVersionIds = [...new Set(plans.flatMap((plan) => {
        if (plan.personalPath !== null && plan.personalPath !== undefined) return [];
        const selection = readSavedCatalogSelection(plan.catalogSelection);
        return selection ? [selection.catalogVersionId] : [];
      }))];
      const catalogEntries = await Promise.all(catalogVersionIds.map(async (id) => [id, await getCatalogSelectionSnapshot(id, { throwOnUnavailable: true })] as const));
      const catalogByVersionId = new Map(catalogEntries);
      const history = plans.map((plan) => {
        const selection = readSavedCatalogSelection(plan.catalogSelection);
        if (plan.personalPath !== null && plan.personalPath !== undefined) {
          const validPersonalPath = PersonalPathService.isValidSnapshot(plan.personalPath);
          return {
            ...plan,
            catalogLifecycle: { status: 'PERSONALIZED' as const, notice: 'Mẫu gốc chỉ là tham chiếu; quyền phục vụ được kiểm tra riêng cho từng mục.' },
            resumeAllowed: validPersonalPath,
          };
        }
        if (plan.catalogSelection && !selection) {
          return { ...plan, catalogLifecycle: { status: 'UNAVAILABLE' as const, notice: 'Saved catalog snapshot is malformed.' }, resumeAllowed: false };
        }
        if (selection) {
          const owner = catalogByVersionId.get(selection.catalogVersionId) ?? null;
          const sameComposition = owner?.catalogVersionId === selection.catalogVersionId && owner.compositionHash === selection.compositionHash;
          const catalogLifecycle = !owner
            ? { status: 'MISSING' as const, notice: null }
            : sameComposition
              ? { status: owner.status, notice: owner.notice ?? null }
              : { status: 'UNAVAILABLE' as const, notice: 'Pinned catalog composition no longer matches its saved snapshot.' };
          return {
            ...plan,
            catalogLifecycle,
            resumeAllowed: Boolean(sameComposition && owner && ['PUBLISHED', 'RETIRED'].includes(owner.status ?? '')),
          };
        }
        if (!plan.packVersionId) return { ...plan, packLifecycle: null, resumeAllowed: true };
        const packLifecycle = lifecycleByVersionId.get(plan.packVersionId) ?? null;
        return {
          ...plan,
          packLifecycle,
          resumeAllowed: Boolean(packLifecycle?.contentAvailable && ['PUBLISHED', 'RETIRED'].includes(packLifecycle.status)),
        };
      });
      return ok(res, traceId(req), history);
    }
    catch { return fail(res, traceId(req), 503, 'Goal history unavailable; retry'); }
  }

  @Post('api/goal-plans/:planId/resume')
  @UseGuards(AuthGuard, ActiveAccountGuard)
  async resumeGoal(@Req() req: Request, @Res() res: Response): Promise<Response> {
    const command = z.object({ expectedActivePlanId: z.string().max(160).nullable(), idempotencyKey: z.string().min(8).max(160) }).safeParse(req.body);
    if (!command.success) return fail(res, traceId(req), 400, 'Expected active context and logical key required');
    const id = userId(req);
    const ownerDenial: { current: { code: string; message: string } | null } = { current: null };
    try {
      const target = await this.prisma.goalPlan.findFirst({ where: { id: req.params.planId, userId: id } });
      if (!target) return fail(res, traceId(req), 404, 'Owner goal not found');
      const result = await this.prisma.$transaction(async tx => {
        await tx.$executeRawUnsafe('SELECT pg_advisory_xact_lock(hashtext($1))', id);
        const dedupeKey = `${id}:M3_RESUME:${command.data.idempotencyKey}`;
        const previous = await tx.learningJourneyEvent.findUnique({ where: { dedupeKey } });
        if (previous) {
          if (previous.goalPlanId !== target.id || JSON.stringify((previous.metadata as any)?.command) !== JSON.stringify(command.data)) throw new Error('JOURNEY_CONTEXT_CONFLICT');
          return target;
        }
        if (target.packVersionId) {
          // Recheck owner state after the actor lock so a withdrawal that
          // lands while this command waits cannot be resumed or replayed.
          const packLifecycle = await getGoalPackVersionLifecycle(target.packVersionId);
          if (!packLifecycle) {
            ownerDenial.current = { code: 'GOAL_PACK_MISSING', message: 'Pinned version missing; history retained' };
            throw new Error(ownerDenial.current.code);
          }
          if (packLifecycle.status === 'WITHDRAWN') {
            const reason = packLifecycle.reason?.trim();
            const replacement = packLifecycle.replacement
              ? ` Phiên bản thay thế: ${packLifecycle.replacement.title} · v${packLifecycle.replacement.version}.`
              : ' Chưa có phiên bản thay thế.';
            ownerDenial.current = { code: 'GOAL_PACK_WITHDRAWN', message: `Phiên bản đã bị rút${reason ? `: ${reason}` : '.'}${replacement} Lịch sử và bằng chứng được giữ nguyên.` };
            throw new Error(ownerDenial.current.code);
          }
          if (!packLifecycle.contentAvailable || !['PUBLISHED', 'RETIRED'].includes(packLifecycle.status)) {
            ownerDenial.current = { code: 'GOAL_PACK_UNAVAILABLE', message: 'Pinned version unavailable; history retained' };
            throw new Error(ownerDenial.current.code);
          }
          const pinnedSnapshot = await getGoalLearningPackVersionSnapshot(target.packVersionId);
          if (!pinnedSnapshot || pinnedSnapshot.id !== target.packVersionId) {
            ownerDenial.current = { code: 'GOAL_PACK_UNAVAILABLE', message: 'Pinned version unavailable; history retained' };
            throw new Error(ownerDenial.current.code);
          }
        }
      if (target.personalPath !== null && target.personalPath !== undefined) {
        if (!PersonalPathService.isValidSnapshot(target.personalPath)) {
          ownerDenial.current = { code: 'PERSONAL_PATH_INVALID', message: 'Personal path snapshot unavailable; history retained' };
          throw new Error(ownerDenial.current.code);
        }
      } else if (target.catalogSelection) {
          const selection = readSavedCatalogSelection(target.catalogSelection);
          const catalog = selection
            ? await getCatalogSelectionSnapshot(selection.catalogVersionId, { throwOnUnavailable: true })
            : null;
          if (!selection || !catalog || catalog.catalogVersionId !== selection.catalogVersionId || catalog.compositionHash !== selection.compositionHash) {
            ownerDenial.current = { code: 'CATALOG_VERSION_MISSING', message: 'Pinned catalog version missing or changed; history retained' };
            throw new Error(ownerDenial.current.code);
          }
          if (catalog.status === 'WITHDRAWN') {
            ownerDenial.current = { code: 'CATALOG_VERSION_WITHDRAWN', message: `Catalog version withdrawn${catalog.notice ? `: ${catalog.notice}` : '.'} History is preserved.` };
            throw new Error(ownerDenial.current.code);
          }
          if (!['PUBLISHED', 'RETIRED'].includes(catalog.status ?? '')) {
            ownerDenial.current = { code: 'CATALOG_VERSION_UNAVAILABLE', message: 'Pinned catalog version unavailable; history retained' };
            throw new Error(ownerDenial.current.code);
          }
        }
        const active = await tx.goalPlan.findFirst({ where: { userId: id, status: 'ACTIVE' } });
        if ((active?.id ?? null) !== command.data.expectedActivePlanId) throw new Error('JOURNEY_CONTEXT_CONFLICT');
        await tx.goalPlan.updateMany({ where: { userId: id, status: 'ACTIVE' }, data: { status: 'ARCHIVED' } });
        const resumed = await tx.goalPlan.update({ where: { id: target.id }, data: { status: 'ACTIVE' } });
        await tx.learningJourneyEvent.create({ data: { userId: id, goalPlanId: target.id, eventType: 'GOAL_RESUMED', dedupeKey, metadata: { command: command.data, predecessorPlanId: active?.id ?? null, packVersionId: target.packVersionId, catalogVersionId: readSavedCatalogSelection(target.catalogSelection)?.catalogVersionId ?? null } } });
        return resumed;
      });
      return ok(res, traceId(req), result);
    } catch (error) {
      if (error instanceof Error && error.message === 'JOURNEY_CONTEXT_CONFLICT') return fail(res, traceId(req), 409, 'Resume unavailable or context changed; reload history before confirming');
      if (ownerDenial.current && error instanceof Error && error.message === ownerDenial.current.code) return fail(res, traceId(req), 409, ownerDenial.current.message);
      return fail(res, traceId(req), 503, 'Resume unavailable or context changed; reload history before confirming');
    }
  }

  @Get('api/mastery')
  @UseGuards(AuthGuard, ActiveAccountGuard)
  async getMastery(@Req() req: Request, @Res() res: Response): Promise<Response> {
    const trace = traceId(req);
    try {
      const evidence = await this.prisma.masteryEvidence.findMany({ where: { userId: userId(req) }, orderBy: { createdAt: 'desc' } });
      const bySkill = new Map<string, typeof evidence>();
      for (const item of evidence) bySkill.set(item.skillKey, [...(bySkill.get(item.skillKey) || []), item]);
      if (this.knowledgeState) {
        const state = await this.knowledgeState.getCurrent(userId(req));
        if (state.status === 'READY') {
          return ok(res, trace, {
            evidence,
            bySkill: [...bySkill.entries()].map(([skillKey, items]) => ({ skillKey, items })),
            projections: state.projections.map((projection) => ({
              skillKey: projection.claimKey,
              state: projection.state,
              observedLevel: projection.achievement === 'ATTAINED' ? 4 : null,
              confidence: projection.confidence,
              evidenceRefs: projection.evidenceRefs,
              policyVersion: KNOWLEDGE_STATE_POLICY_VERSION,
              computedAt: new Date().toISOString(),
            })),
            knowledgeState: state,
          });
        }
        return ok(res, trace, {
          evidence,
          bySkill: [...bySkill.entries()].map(([skillKey, items]) => ({ skillKey, items })),
          projections: [],
          knowledgeState: state,
        });
      }
      // Evidence remains visible; only the mapped knowledge policy can assert mastery.
      return ok(res, trace, {
        evidence, bySkill: [...bySkill.entries()].map(([skillKey, items]) => ({ skillKey, items })),
        projections: [], knowledgeState: { status: 'UNAVAILABLE', projections: [] },
      });
    } catch {
      return fail(res, trace, 500, 'Không thể tải mastery evidence');
    }
  }

  @Get('api/knowledge-state/current')
  @UseGuards(AuthGuard, ActiveAccountGuard)
  async currentKnowledgeState(@Req() req: Request, @Res() res: Response): Promise<Response> {
    const trace = traceId(req);
    if (!this.knowledgeState) return fail(res, trace, 503, 'Knowledge state capability is unavailable');
    try {
      const goalPlanId = typeof req.query.goalPlanId === 'string' ? req.query.goalPlanId : undefined;
      return ok(res, trace, await this.knowledgeState.getCurrent(userId(req), goalPlanId));
    } catch {
      return fail(res, trace, 500, 'Không thể tính knowledge state');
    }
  }

  @Get('api/learning-journey/current')
  @UseGuards(AuthGuard, ActiveAccountGuard)
  async currentLearningJourney(@Req() req: Request, @Res() res: Response): Promise<Response> {
    const trace = traceId(req);
    if (!this.goalJourney) return fail(res, trace, 503, 'Learning journey capability is unavailable');
    try {
      const versionId = typeof req.query.packVersionId === 'string' ? req.query.packVersionId : null;
      if (typeof req.query.goalPlanId === 'string') {
        const current = await this.prisma.goalPlan.findFirst({ where: { userId: userId(req), status: 'ACTIVE', id: req.query.goalPlanId } });
        if (!current) return fail(res, trace, 409, 'Goal context changed; return to the current journey');
        if (versionId && current.personalPath !== null && current.personalPath !== undefined) {
          if (!PersonalPathService.isPackMember(current.personalPath, versionId)) return fail(res, trace, 409, 'Pack is outside the active personal path; return to the current journey');
        } else if (versionId && current.catalogSelection) {
          const selection = readSavedCatalogSelection(current.catalogSelection);
          const containsPack = selection?.modules.some((module) => module.references.some((reference) => reference.packVersionId === versionId));
          if (!containsPack) return fail(res, trace, 409, 'Pack is outside the active catalog selection; return to the current journey');
        } else if (versionId && current.packVersionId !== versionId) {
          return fail(res, trace, 409, 'Pack does not match the active goal; return to the current journey');
        }
        const journey = await this.goalJourney.getCurrent(userId(req));
        if (journey.goalPlanId !== current.id || (versionId && 'packVersionId' in journey && journey.packVersionId !== versionId)) return fail(res, trace, 409, 'Goal context changed while loading; return to the current journey');
        return ok(res, trace, journey);
      }
      return ok(res, trace, versionId ? await this.goalJourney.getExploration(userId(req), versionId) : await this.goalJourney.getCurrent(userId(req)));
    } catch {
      return fail(res, trace, 503, 'Journey dependency unavailable; giữ nguyên phiên bản và thử lại');
    }
  }

  @Get('api/public/learning-journey')
  async publicLearningJourney(@Req() req: Request, @Res() res: Response): Promise<Response> {
    const versionId = typeof req.query.packVersionId === 'string' ? req.query.packVersionId : null;
    if (!versionId || versionId.length > 160) return fail(res, traceId(req), 400, 'Exact pack version required');
    if (!this.goalJourney) return fail(res, traceId(req), 503, 'Journey unavailable');
    try { return ok(res, traceId(req), await this.goalJourney.getExploration(null, versionId)); }
    catch { return fail(res, traceId(req), 503, 'Journey dependency unavailable; retry this version'); }
  }

  @Get('api/creator/practical-tasks')
  @UseGuards(AuthGuard, ActiveAccountGuard, CreatorGuard)
  async listCreatorTasks(@Req() req: Request, @Res() res: Response): Promise<Response> {
    const trace = traceId(req);
    if (role(req) !== 'CREATOR' && role(req) !== 'ADMIN') {
      return fail(res, trace, 403, 'Yêu cầu quyền Creator, Instructor hoặc Admin');
    }
    const goalId = typeof req.query.goalId === 'string' ? req.query.goalId : undefined;
    try {
      const tasks = await this.prisma.practicalTask.findMany({
        where: {
          ...(role(req) === 'ADMIN' ? {} : { createdBy: userId(req) }),
          ...(goalId ? { goalId } : {}),
        },
        orderBy: { updatedAt: 'desc' },
        take: 200,
        select: {
          id: true,
          courseId: true,
          pathItemId: true,
          goalId: true,
          title: true,
          brief: true,
          skillKeys: true,
          rubric: true,
          evidenceMapping: true,
          definitionVersion: true,
          rubricVersion: true,
          estimatedMinutes: true,
          status: true,
          createdBy: true,
          updatedAt: true,
        },
      });
      return ok(res, trace, tasks);
    } catch {
      return fail(res, trace, 500, 'Không thể tải practical references');
    }
  }

  @Get('api/practical-tasks')
  @UseGuards(AuthGuard, ActiveAccountGuard)
  async listTasks(@Req() req: Request, @Res() res: Response): Promise<Response> {
    const trace = traceId(req);
    const goalId = typeof req.query.goalId === 'string' ? req.query.goalId : undefined;
    try {
      const activePlan = this.prisma.goalPlan?.findFirst
        ? await this.prisma.goalPlan.findFirst({
          where: { userId: userId(req), status: 'ACTIVE' },
          orderBy: { updatedAt: 'desc' },
          select: { requirementSnapshot: true },
        })
        : null;
      const snapshot = Array.isArray(activePlan?.requirementSnapshot) ? activePlan.requirementSnapshot : [];
      const goalSkillKeys = snapshot.flatMap((candidate: unknown) => {
        if (!candidate || typeof candidate !== 'object' || Array.isArray(candidate)) return [];
        const skillKeys = (candidate as { skillKeys?: unknown }).skillKeys;
        return Array.isArray(skillKeys) ? skillKeys.filter((value): value is string => typeof value === 'string') : [];
      });
      const pinnedPracticalTaskIds = [...new Set(snapshot.flatMap((candidate: unknown) => {
        if (!candidate || typeof candidate !== 'object' || Array.isArray(candidate)) return [];
        const criteria = (candidate as { criteria?: unknown }).criteria;
        if (!Array.isArray(criteria)) return [];
        return criteria.flatMap((criterion: unknown) => {
          if (!criterion || typeof criterion !== 'object' || Array.isArray(criterion)) return [];
          const value = criterion as { source?: unknown; producerVersionId?: unknown };
          return value.source === 'PRACTICAL' && typeof value.producerVersionId === 'string'
            ? [value.producerVersionId]
            : [];
        });
      }))];
      const taskScope = [
        ...[...new Set(goalSkillKeys)].map((skillKey) => ({ skillKeys: { array_contains: [skillKey] } })),
        ...(pinnedPracticalTaskIds.length > 0 ? [{ id: { in: pinnedPracticalTaskIds } }] : []),
      ];
      const tasks = await this.prisma.practicalTask.findMany({
        where: {
          status: 'PUBLISHED',
          ...(goalId ? { goalId } : {}),
          ...(activePlan ? (taskScope.length > 0 ? { OR: taskScope } : { id: '__no_active_goal_practical_task__' }) : {}),
        },
        orderBy: { updatedAt: 'desc' },
        include: { submissions: { where: { userId: userId(req) }, orderBy: { attemptNumber: 'desc' }, take: 1 } },
      });
      return ok(res, trace, tasks);
    } catch {
      return fail(res, trace, 500, 'Không thể tải practical tasks');
    }
  }

  @Get('api/practical-tasks/:taskId')
  @UseGuards(AuthGuard, ActiveAccountGuard)
  async getTask(@Req() req: Request, @Res() res: Response): Promise<Response> {
    const trace = traceId(req);
    try {
      const task = await this.prisma.practicalTask.findUnique({ where: { id: req.params.taskId }, include: { submissions: { where: { userId: userId(req) }, orderBy: { attemptNumber: 'desc' } } } });
      if (!task || (task.status !== 'PUBLISHED' && task.createdBy !== userId(req) && role(req) !== 'ADMIN')) return fail(res, trace, 404, 'Không tìm thấy practical task');
      return ok(res, trace, task);
    } catch {
      return fail(res, trace, 500, 'Không thể tải practical task');
    }
  }

  @Post('api/practical-tasks')
  @UseGuards(AuthGuard, ActiveAccountGuard, CreatorGuard)
  async createTask(@Req() req: Request, @Res() res: Response): Promise<Response> {
    const trace = traceId(req);
    const parsed = taskSchema.safeParse(req.body);
    if (!parsed.success) return fail(res, trace, 400, parsed.error.issues[0]?.message || 'Practical task không hợp lệ');
    const eligibility = await checkCreatorMutationEligibility(userId(req), role(req), trace);
    if (!eligibility.allowed) return fail(res, trace, eligibility.statusCode, eligibility.message);
    try {
      const task = await this.prisma.practicalTask.create({ data: { ...parsed.data, skillKeys: parsed.data.skillKeys, rubric: parsed.data.rubric, evidenceMapping: parsed.data.evidenceMapping, createdBy: userId(req) } });
      return created(res, trace, task, 'Practical task đã được tạo');
    } catch {
      return fail(res, trace, 500, 'Không thể tạo practical task');
    }
  }

  @Post('api/practical-tasks/:taskId/submissions')
  @UseGuards(AuthGuard, ActiveAccountGuard)
  async submitTask(@Req() req: Request, @Res() res: Response): Promise<Response> {
    const trace = traceId(req);
    const parsed = submissionSchema.safeParse(req.body);
    if (!parsed.success) return fail(res, trace, 400, parsed.error.issues[0]?.message || 'Submission không hợp lệ');
    try {
      const requestKey = typeof req.headers['x-idempotency-key'] === 'string' ? req.headers['x-idempotency-key'] : undefined;
      if (!requestKey || !/^[A-Za-z0-9._:-]{8,128}$/.test(requestKey)) return fail(res, trace, 400, 'x-idempotency-key khÃ´ng há»£p lá»‡ hoáº·c bá»‹ thiáº¿u');
      const task = await this.prisma.practicalTask.findUnique({ where: { id: req.params.taskId }, select: { id: true, status: true, goalId: true, definitionVersion: true, rubricVersion: true, skillKeys: true, rubric: true } });
      if (!task || task.status !== 'PUBLISHED') return fail(res, trace, 404, 'Practical task chưa published');
      const prior = await this.prisma.practicalSubmission.findUnique({ where: { submissionIdempotencyKey: requestKey } });
      if (prior) {
        if (prior.taskId !== task.id || prior.userId !== userId(req)) return fail(res, trace, 409, 'Idempotency key Ä‘Ã£ Ä‘Æ°á»£c dÃ¹ng cho submission khÃ¡c');
        return ok(res, trace, prior, 'Submission Ä‘Ã£ Ä‘Æ°á»£c ghi nháº­n trÆ°á»›c Ä‘Ã³');
      }
      const latest = await this.prisma.practicalSubmission.findFirst({ where: { taskId: task.id, userId: userId(req) }, orderBy: { attemptNumber: 'desc' }, select: { attemptNumber: true } });
      const submission = await this.prisma.$transaction(async (tx) => {
        if (tx.practicalSubmission?.updateMany) {
          await tx.practicalSubmission.updateMany({
            where: { taskId: task.id, userId: userId(req), status: 'NEEDS_REVISION' },
            data: { status: 'SUPERSEDED' },
          });
        }
        const item = await tx.practicalSubmission.create({ data: {
          taskId: task.id,
          userId: userId(req),
          attemptNumber: (latest?.attemptNumber || 0) + 1,
          taskDefinitionVersion: task.definitionVersion,
          rubricVersion: task.rubricVersion,
          skillKeysSnapshot: (task.skillKeys ?? []) as any,
          rubricSnapshot: (task.rubric ?? []) as any,
          submissionIdempotencyKey: requestKey,
          ...parsed.data,
        } });
        const plan = await tx.goalPlan.findFirst({ where: { userId: userId(req), status: 'ACTIVE' }, select: { id: true, packVersionId: true, pathVersionId: true } });
        const previousPractice = await tx.learningJourneyEvent.findFirst({
          where: {
            userId: userId(req),
            eventType: 'FIRST_PRACTICE_SUBMITTED',
            ...(plan?.id ? { goalPlanId: plan.id } : {}),
          },
          select: { id: true },
        });
        if (!previousPractice) {
          await tx.learningJourneyEvent.create({ data: {
            userId: userId(req),
            goalPlanId: plan?.id ?? null,
            eventType: 'FIRST_PRACTICE_SUBMITTED',
            entityType: 'PRACTICAL_TASK',
            entityId: task.id,
            dedupeKey: `${item.id}:FIRST_PRACTICE_SUBMITTED`,
            metadata: {
              submissionId: item.id,
              packVersionId: plan?.packVersionId ?? null,
              pathVersionId: plan?.pathVersionId ?? null,
              taskDefinitionVersion: task.definitionVersion,
              rubricVersion: task.rubricVersion,
            },
          } });
        }
        return item;
      });
      return created(res, trace, submission, 'Submission đã được gửi');
    } catch {
      return fail(res, trace, 500, 'Không thể gửi submission');
    }
  }

  @Post('api/practical-submissions/:submissionId/review')
  @UseGuards(AuthGuard, ActiveAccountGuard, CreatorGuard)
  async reviewSubmission(@Req() req: Request, @Res() res: Response): Promise<Response> {
    const trace = traceId(req);
    const parsed = reviewSchema.safeParse(req.body);
    if (!parsed.success) return fail(res, trace, 400, parsed.error.issues[0]?.message || 'Review không hợp lệ');
    try {
      if (role(req) !== 'CREATOR' && role(req) !== 'ADMIN') {
        return fail(res, trace, 403, 'Yêu cầu quyền Creator hoặc Admin');
      }
      const submission = await this.prisma.practicalSubmission.findUnique({ where: { id: req.params.submissionId }, include: { task: true, reviews: { orderBy: { reviewedAt: 'asc' } } } });
      if (!submission) return fail(res, trace, 404, 'Không tìm thấy submission');
      if (role(req) === 'ADMIN') return fail(res, trace, 403, 'Admin only coordinates practical disputes');
      if (role(req) !== 'ADMIN' && submission.task.createdBy !== userId(req)) return fail(res, trace, 403, 'Không có quyền review submission');
      const eligibility = await checkCreatorMutationEligibility(userId(req), role(req), trace);
      if (!eligibility.allowed) return fail(res, trace, eligibility.statusCode, eligibility.message);
      const reviewed = await this.prisma.$transaction(async (tx) => {
        const priorReviews = await tx.practicalReview.findMany({
          where: { submissionId: submission.id, reviewerId: userId(req) },
          orderBy: { reviewVersion: 'desc' },
        });
        const priorActive = priorReviews.find((review) => review.status === 'ACTIVE');
        const review = await tx.practicalReview.create({
          data: {
            submissionId: submission.id,
            reviewerId: userId(req),
            reviewVersion: (priorReviews[0]?.reviewVersion ?? 0) + 1,
            supersedesReviewId: priorActive?.id ?? null,
            score: parsed.data.score,
            reviewNotes: parsed.data.reviewNotes,
            rubricResult: parsed.data.rubricResult,
          },
        });
        if (priorActive) {
          await tx.practicalReview.update({ where: { id: priorActive.id }, data: { status: 'SUPERSEDED' } });
        }
        const reviews = await tx.practicalReview.findMany({
          where: { submissionId: submission.id, status: 'ACTIVE' },
          select: { id: true, reviewerId: true, score: true, rubricResult: true, reviewVersion: true },
          orderBy: { reviewVersion: 'asc' },
        });
        const activeReviews = latestActiveReviews(reviews);
        const scores = activeReviews.length > 0 ? activeReviews.map((review) => review.score) : [parsed.data.score];
        const aggregateScore = Math.round(scores.reduce((sum, score) => sum + score, 0) / scores.length);
        const scoreSpread = scores.length > 1 ? Math.max(...scores) - Math.min(...scores) : 0;
        const criterionSpread = rubricCriterionSpread(activeReviews);
        const status = activeReviews.length >= 2 && (scoreSpread > 20 || criterionSpread > 30)
          ? 'REVIEW_CONFLICT'
          : aggregateScore >= 70 ? 'APPROVED' : 'NEEDS_REVISION';
        const reviewerCount = activeReviews.length;
        const independentlyVerified = status === 'APPROVED' && reviewerCount >= 2;
        const aggregateRubric = aggregateRubricResult(activeReviews);
        const item = await tx.practicalSubmission.update({ where: { id: submission.id }, data: { reviewNotes: parsed.data.reviewNotes, rubricResult: aggregateRubric, score: aggregateScore, status, reviewerId: userId(req), reviewedAt: new Date() } });
        const priorEvidence = await tx.masteryEvidence.findMany({
          where: { sourceSubmissionId: submission.id, sourceType: 'PRACTICAL_TASK', status: 'ACTIVE' },
          orderBy: { createdAt: 'desc' },
        });
        if (priorEvidence.length > 0) {
          await tx.masteryEvidence.updateMany({
            where: { id: { in: priorEvidence.map((evidence) => evidence.id) } },
            data: { status: 'SUPERSEDED' },
          });
        }
        if (status === 'APPROVED') {
          const skills = jsonStrings(submission.skillKeysSnapshot ?? submission.task.skillKeys);
          const rubricSnapshot = submission.rubricSnapshot ?? submission.task.rubric;
          for (const skillKey of skills) {
            const skillScore = skillRubricScore(rubricSnapshot, aggregateRubric, skillKey);
            if (skillScore === null) continue;
            const previousSkillEvidence = priorEvidence.find((evidence) => evidence.skillKey === skillKey);
            await tx.masteryEvidence.create({
              data: { userId: submission.userId, skillKey, sourceType: 'PRACTICAL_TASK', sourceId: `${submission.id}:review:${review.id}:${skillKey}`, score: skillScore, claimLevel: toProficiencyLevel(skillScore), evidenceLevel: toProficiencyLevel(skillScore), confidence: independentlyVerified ? 'HIGH' : 'MEDIUM', policyVersion: 'ecd-mastery-v1', evidenceHash: `${submission.id}:${review.id}:${skillKey}:${skillScore}:${reviewerCount}`, evidence: { claim: skillKey, submissionId: submission.id, taskId: submission.taskId, reviewId: review.id, reviewVersion: review.reviewVersion, rubricVersion: submission.rubricVersion, taskDefinitionVersion: submission.taskDefinitionVersion, rubricResult: aggregateRubric, reviewerCount, scoreSpread, criterionSpread, independentlyVerified, supersedesEvidenceId: previousSkillEvidence?.id ?? null }, status: 'ACTIVE', supersedesEvidenceId: previousSkillEvidence?.id ?? null, verifiedAt: independentlyVerified ? new Date() : null, sourceTaskId: submission.taskId, sourceSubmissionId: submission.id },
            });
          }
        }
        return { ...item, reviewCount: reviewerCount, agreementReady: independentlyVerified, scoreSpread, criterionSpread, reviewVersion: review.reviewVersion, status };
      });
      return ok(res, trace, reviewed, 'Submission đã được review');
    } catch {
      return fail(res, trace, 500, 'Không thể review submission');
    }
  }

  @Post('api/practical-submissions/:submissionId/disputes')
  @UseGuards(AuthGuard, ActiveAccountGuard)
  async createPracticalDispute(@Req() req: Request, @Res() res: Response): Promise<Response> {
    const trace = traceId(req);
    const parsed = disputeSchema.safeParse(req.body);
    if (!parsed.success) return fail(res, trace, 400, parsed.error.issues[0]?.message || 'Dispute is invalid');
    try {
      const submission = await this.prisma.practicalSubmission.findUnique({ where: { id: req.params.submissionId }, select: { id: true, userId: true, status: true } });
      if (!submission) return fail(res, trace, 404, 'Submission not found');
      if (submission.userId !== userId(req)) return fail(res, trace, 403, 'Only the submission owner can open a dispute');
      const open = await this.prisma.practicalDispute.findFirst({ where: { submissionId: submission.id, reporterId: userId(req), status: 'OPEN' } });
      if (open) return ok(res, trace, open, 'Dispute already exists');
      const dispute = await this.prisma.practicalDispute.create({ data: { submissionId: submission.id, reporterId: userId(req), reason: parsed.data.reason, evidenceHash: hashEvidence({ submissionId: submission.id, status: submission.status, reason: parsed.data.reason }) } });
      return created(res, trace, dispute, 'Dispute created');
    } catch {
      return fail(res, trace, 500, 'Unable to create practical dispute');
    }
  }

  @Get('api/foundation/practice-attempts')
  @UseGuards(AuthGuard, ActiveAccountGuard)
  async listFoundationPracticeAttempts(@Req() req: Request, @Res() res: Response): Promise<Response> {
    const trace = traceId(req);
    try {
      const rows = await this.prisma.foundationPracticeAttempt.findMany({
        where: {
          userId: userId(req),
          ...(typeof req.query.goalPlanId === 'string' ? { goalPlanId: req.query.goalPlanId } : {}),
          ...(typeof req.query.attemptId === 'string' ? { id: req.query.attemptId } : {}),
          ...(typeof req.query.packVersionId === 'string' ? { packVersionId: req.query.packVersionId } : {}),
          ...(typeof req.query.unitKey === 'string' ? { unitKey: req.query.unitKey } : {}),
        },
        orderBy: { attemptedAt: 'desc' },
        take: 100,
        select: { id: true, goalPlanId: true, personalPathRevision: true, packVersionId: true, unitId: true, unitKey: true, practiceKey: true, response: true, isCorrect: true, attemptedAt: true },
      });
      return ok(res, trace, rows.map((row) => ({ ...row, kind: 'SELF_CHECK', authority: 'SELF_REPORTED', affectsMastery: false })));
    } catch {
      return fail(res, trace, 500, 'Không thể tải lịch sử tự kiểm tra Foundation');
    }
  }

  @Post('api/foundation/practice-attempts')
  @UseGuards(AuthGuard, ActiveAccountGuard)
  async recordFoundationPracticeAttempt(@Req() req: Request, @Res() res: Response): Promise<Response> {
    const trace = traceId(req);
    const parsed = foundationPracticeAttemptSchema.safeParse(req.body);
    if (!parsed.success) return fail(res, trace, 400, parsed.error.issues[0]?.message || 'Practice attempt không hợp lệ');
    const input = parsed.data;
    const id = userId(req);
    if (!id) return fail(res, trace, 401, 'Authentication required');
    try {
      const prior = await this.prisma.foundationPracticeAttempt.findFirst({ where: { userId: id, idempotencyKey: input.idempotencyKey } });
      if (prior) {
        const samePathRevision = prior.personalPathRevision === null
          ? input.expectedPersonalPathRevision === undefined
          : input.expectedPersonalPathRevision === prior.personalPathRevision;
        if (prior.packVersionId !== input.packVersionId || prior.unitId !== input.unitId || prior.unitKey !== input.unitKey || prior.practiceKey !== input.practiceKey || prior.response !== input.response || prior.isCorrect !== input.selfReportedCorrect || (input.goalPlanId !== undefined && prior.goalPlanId !== input.goalPlanId) || !samePathRevision) {
          return fail(res, trace, 409, 'Idempotency key đã được dùng cho một self-check khác');
        }
        return ok(res, trace, { ...prior, kind: 'SELF_CHECK', authority: 'SELF_REPORTED', affectsMastery: false }, 'Practice attempt already recorded');
      }
      const requestedPlan = input.goalPlanId
        ? await this.prisma.goalPlan.findFirst({ where: { id: input.goalPlanId, userId: id }, select: { id: true, status: true, catalogSelection: true, personalPath: true, personalPathRevision: true } })
        : null;
      const isPersonalPath = Boolean(requestedPlan && requestedPlan.personalPath !== null && requestedPlan.personalPath !== undefined);
      if (isPersonalPath) {
        if (input.expectedPersonalPathRevision === undefined || requestedPlan!.personalPathRevision !== input.expectedPersonalPathRevision) {
          return fail(res, trace, 409, 'Personal path revision changed; reload before submitting practice');
        }
        if (!PersonalPathService.isKnowledgeMember(requestedPlan!.personalPath, input)) {
          return fail(res, trace, 409, 'Unit is no longer in this personal path; reload before submitting practice');
        }
      } else if (input.expectedPersonalPathRevision !== undefined) {
        return fail(res, trace, 409, 'Personal path revision does not match this learning path');
      }
      let savedCatalogSelection: CatalogSelectionSnapshot | null = null;
      let currentCatalog: CatalogSelectionSnapshot | null = null;
      if (requestedPlan?.catalogSelection && !isPersonalPath) {
        savedCatalogSelection = readSavedCatalogSelection(requestedPlan.catalogSelection);
        if (!savedCatalogSelection) return fail(res, trace, 409, 'Saved catalog selection is unavailable; reload before saving');
        currentCatalog = await getCatalogSelectionSnapshot(savedCatalogSelection.catalogVersionId, { throwOnUnavailable: true });
        if (!currentCatalog || currentCatalog.catalogVersionId !== savedCatalogSelection.catalogVersionId
          || currentCatalog.catalogKey !== savedCatalogSelection.catalogKey
          || currentCatalog.catalogVersion !== savedCatalogSelection.catalogVersion
          || currentCatalog.compositionHash !== savedCatalogSelection.compositionHash
          || currentCatalog.mode !== savedCatalogSelection.mode
          || currentCatalog.topicKey !== savedCatalogSelection.topicKey
          || currentCatalog.roleKey !== savedCatalogSelection.roleKey
          || !['PUBLISHED', 'RETIRED'].includes(currentCatalog.status ?? '')) {
          return fail(res, trace, 409, 'Pinned catalog version is unavailable or changed; reload before saving');
        }
        const referencedUnit = currentCatalog.modules.some((module) => module.canStart
          && module.references.some((reference) => reference.packVersionId === input.packVersionId
            && reference.unitId === input.unitId && reference.unitKey === input.unitKey));
        if (!referencedUnit) return fail(res, trace, 400, 'Practice attempt must match a Unit reference in the active catalog composition');
      }
      const pack = await getGoalLearningPackVersionSnapshot(input.packVersionId);
      if (!pack) return fail(res, trace, 409, 'Foundation version không còn được phục vụ; lịch sử được giữ nguyên');
      if (pack.id !== input.packVersionId || pack.isFoundation !== true) return fail(res, trace, 404, 'Foundation practice không tồn tại');
      if (!['PUBLISHED', 'RETIRED'].includes(pack.status)) return fail(res, trace, 409, 'Foundation version không còn nhận practice attempt mới');

      const unit = pack.units.find((candidate) => candidate.id === input.unitId && candidate.key === input.unitKey
        && candidate.courseId === null && candidate.courseVersionId === null && candidate.lessonVersionId === null);
      const practiceItems: unknown = unit?.practiceItems;
      const hasPracticeItem = Array.isArray(practiceItems) && practiceItems.some((item) =>
        Boolean(item) && typeof item === 'object' && !Array.isArray(item)
        && (item as Record<string, unknown>).key === input.practiceKey,
      );
      if (!unit || !hasPracticeItem) return fail(res, trace, 400, 'Practice attempt phải khớp unit và item trong Foundation version đã pin');

      let goalPlanId: string | null = null;
      if (pack.status === 'RETIRED' && !savedCatalogSelection && !isPersonalPath) {
        const priorPin = await this.prisma.goalPlan.findFirst({
          where: { userId: id, goalId: pack.goalId, packVersionId: pack.id },
          orderBy: { updatedAt: 'desc' },
          select: { id: true },
        });
        if (!priorPin) return fail(res, trace, 409, 'A retired pack only accepts attempts from a learner who pinned that version');
        goalPlanId = priorPin.id;
      }
      if (savedCatalogSelection) goalPlanId = input.goalPlanId ?? null;
      else if (input.goalPlanId !== undefined) goalPlanId = input.goalPlanId;
      const attempt = await this.prisma.$transaction(async tx => {
        await tx.$executeRawUnsafe('SELECT pg_advisory_xact_lock(hashtext($1))', id);
        if (input.goalPlanId) {
          const expectedPlan = await tx.goalPlan.findFirst({ where: { id: input.goalPlanId, userId: id, status: 'ACTIVE' }, select: { id: true, packVersionId: true, catalogSelection: true, personalPath: true, personalPathRevision: true } });
          if (!expectedPlan) throw new Error('JOURNEY_CONTEXT_CONFLICT');
          if (expectedPlan.personalPath !== null && expectedPlan.personalPath !== undefined) {
            if (!isPersonalPath || input.expectedPersonalPathRevision !== expectedPlan.personalPathRevision
              || !PersonalPathService.isKnowledgeMember(expectedPlan.personalPath, input)) {
              throw new Error('JOURNEY_CONTEXT_CONFLICT');
            }
            goalPlanId = expectedPlan.id;
          } else if (isPersonalPath || input.expectedPersonalPathRevision !== undefined) {
            throw new Error('JOURNEY_CONTEXT_CONFLICT');
          } else if (savedCatalogSelection) {
            const lockedSelection = readSavedCatalogSelection(expectedPlan.catalogSelection);
            if (!lockedSelection || lockedSelection.catalogVersionId !== savedCatalogSelection.catalogVersionId
              || lockedSelection.compositionHash !== savedCatalogSelection.compositionHash
              || lockedSelection.catalogKey !== savedCatalogSelection.catalogKey
              || lockedSelection.catalogVersion !== savedCatalogSelection.catalogVersion
              || !currentCatalog?.modules.some((module) => module.canStart
                && module.references.some((reference) => reference.packVersionId === pack.id
                  && reference.unitId === unit.id && reference.unitKey === input.unitKey))) {
              throw new Error('JOURNEY_CONTEXT_CONFLICT');
            }
            goalPlanId = expectedPlan.id;
          } else if (expectedPlan.catalogSelection || expectedPlan.packVersionId !== pack.id) {
            throw new Error('JOURNEY_CONTEXT_CONFLICT');
          } else {
            goalPlanId = expectedPlan.id;
          }
        } else if (input.goalPlanId === undefined && pack.status !== 'RETIRED') {
          const activePlan = await tx.goalPlan.findFirst({ where: { userId: id, status: 'ACTIVE', packVersionId: pack.id }, orderBy: { updatedAt: 'desc' }, select: { id: true } });
          goalPlanId = activePlan?.id ?? null;
        }
        return tx.foundationPracticeAttempt.create({ data: {
        userId: id,
        goalPlanId,
        personalPathRevision: isPersonalPath ? input.expectedPersonalPathRevision! : null,
        packVersionId: pack.id,
        unitId: input.unitId,
        unitKey: input.unitKey,
        practiceKey: input.practiceKey,
        response: input.response,
        isCorrect: input.selfReportedCorrect,
        idempotencyKey: input.idempotencyKey,
      } });
      });
      return created(res, trace, { ...attempt, kind: 'SELF_CHECK', authority: 'SELF_REPORTED', affectsMastery: false }, 'Foundation practice attempt saved');
    } catch (error) {
      if (error instanceof Error && error.message === 'JOURNEY_CONTEXT_CONFLICT') return fail(res, trace, 409, 'Goal context changed; reload before saving');
      if (error instanceof ServiceUnavailableException) return fail(res, trace, 503, 'Chưa xác minh được phiên bản do dịch vụ nội dung gián đoạn; thử lưu lại cùng lượt');
      if (error && typeof error === 'object' && 'code' in error && error.code === 'P2002') {
        const prior = await this.prisma.foundationPracticeAttempt.findFirst({ where: { userId: id, idempotencyKey: input.idempotencyKey } });
        const samePathRevision = prior?.personalPathRevision === null
          ? input.expectedPersonalPathRevision === undefined
          : input.expectedPersonalPathRevision === prior?.personalPathRevision;
        if (prior && prior.packVersionId === input.packVersionId && prior.unitId === input.unitId && prior.unitKey === input.unitKey && prior.practiceKey === input.practiceKey && prior.response === input.response && prior.isCorrect === input.selfReportedCorrect && (input.goalPlanId === undefined || prior.goalPlanId === input.goalPlanId) && samePathRevision) {
          return ok(res, trace, { ...prior, kind: 'SELF_CHECK', authority: 'SELF_REPORTED', affectsMastery: false }, 'Practice attempt already recorded');
        }
        return fail(res, trace, 409, 'Practice attempt conflicted with an existing request');
      }
      return fail(res, trace, 500, 'Không thể lưu lịch sử tự kiểm tra Foundation');
    }
  }

  @Get('api/admin/practical-disputes')
  @UseGuards(AuthGuard, ActiveAccountGuard)
  async listPracticalDisputes(@Req() req: Request, @Res() res: Response): Promise<Response> {
    const trace = traceId(req);
    if (role(req) !== 'ADMIN') return fail(res, trace, 403, 'Admin only');
    try {
      const status = typeof req.query.status === 'string' ? req.query.status.toUpperCase() : 'OPEN';
      const disputes = await this.prisma.practicalDispute.findMany({ where: { status }, orderBy: { createdAt: 'asc' }, take: 100, include: { submission: { include: { task: { select: { title: true, createdBy: true } } } } } });
      return ok(res, trace, disputes, 'Practical disputes fetched');
    } catch {
      return fail(res, trace, 500, 'Unable to load practical disputes');
    }
  }

  @Patch('api/admin/practical-disputes/:disputeId')
  @UseGuards(AuthGuard, ActiveAccountGuard)
  async resolvePracticalDispute(@Req() req: Request, @Res() res: Response): Promise<Response> {
    const trace = traceId(req);
    if (role(req) !== 'ADMIN') return fail(res, trace, 403, 'Admin only');
    const parsed = resolveDisputeSchema.safeParse(req.body);
    if (!parsed.success) return fail(res, trace, 400, parsed.error.issues[0]?.message || 'Resolution is invalid');
    try {
      const dispute = await this.prisma.practicalDispute.findUnique({ where: { id: req.params.disputeId } });
      if (!dispute) return fail(res, trace, 404, 'Practical dispute not found');
      if (dispute.status !== 'OPEN') return ok(res, trace, dispute, 'Practical dispute already resolved');
      const updated = await this.prisma.practicalDispute.update({ where: { id: dispute.id }, data: { status: parsed.data.status, resolution: parsed.data.resolution, resolvedById: userId(req), resolvedAt: new Date() } });
      return ok(res, trace, updated, 'Practical dispute resolved');
    } catch {
      return fail(res, trace, 500, 'Unable to resolve practical dispute');
    }
  }

  @Get('api/instructor/practical-reviews/queue')
  @UseGuards(AuthGuard, ActiveAccountGuard, CreatorGuard)
  async practicalReviewQueue(@Req() req: Request, @Res() res: Response): Promise<Response> {
    const trace = traceId(req);
    const limitRaw = Number(req.query.limit || 25);
    const take = Number.isInteger(limitRaw) ? Math.min(50, Math.max(1, limitRaw)) : 25;
    try {
      const isAdmin = role(req) === 'ADMIN';
      const submissions = await this.prisma.practicalSubmission.findMany({
        where: { status: { in: ['SUBMITTED', 'NEEDS_REVISION', 'REVIEW_CONFLICT'] }, ...(isAdmin ? {} : { task: { createdBy: userId(req) } }) },
        orderBy: { submittedAt: 'asc' },
        take,
        include: { task: true, reviews: { orderBy: { reviewedAt: 'asc' } } },
      });
      const queue = submissions.map((submission) => {
        const activeReviews = latestActiveReviews((submission.reviews as ReviewSnapshot[]).filter((review) => review.status !== 'SUPERSEDED'));
        const scores = activeReviews.map((review) => review.score);
        return {
          ...submission,
          reviewCount: activeReviews.length,
          scoreSpread: scores.length > 1 ? Math.max(...scores) - Math.min(...scores) : 0,
          criterionSpread: rubricCriterionSpread(activeReviews),
        };
      });
      return ok(res, trace, queue);
    } catch {
      return fail(res, trace, 500, 'Unable to load practical review queue');
    }
  }

  @Get('api/spaced-review/queue')
  @UseGuards(AuthGuard, ActiveAccountGuard)
  async reviewQueue(@Req() req: Request, @Res() res: Response): Promise<Response> {
    const trace = traceId(req);
    const limitRaw = Number(req.query.limit || 10);
    const limit = Number.isInteger(limitRaw) ? Math.min(50, Math.max(1, limitRaw)) : 10;
    try {
      const now = new Date();
      const activePlan = this.prisma.goalPlan?.findFirst
        ? await this.prisma.goalPlan.findFirst({
          where: { userId: userId(req), status: 'ACTIVE' },
          orderBy: { updatedAt: 'desc' },
          select: { requirementSnapshot: true },
        })
        : null;
      const snapshot = Array.isArray(activePlan?.requirementSnapshot) ? activePlan.requirementSnapshot : [];
      const scope = snapshot.flatMap((candidate: unknown) => {
        if (!candidate || typeof candidate !== 'object' || Array.isArray(candidate)) return [];
        const requirement = candidate as { skillKeys?: unknown; unitKeys?: unknown; criteria?: unknown };
        const skillKeys = Array.isArray(requirement.skillKeys) ? requirement.skillKeys.filter((value): value is string => typeof value === 'string') : [];
        const unitKeys = Array.isArray(requirement.unitKeys) ? requirement.unitKeys.filter((value): value is string => typeof value === 'string') : [];
        const criteria = Array.isArray(requirement.criteria) ? requirement.criteria : [];
        const producerIds = criteria
          .filter((c): c is { source?: string; producerVersionId?: string } => typeof c === 'object' && c !== null && c.source === 'RETRIEVAL' && typeof c.producerVersionId === 'string')
          .map((c) => c.producerVersionId!);
        return [
          ...skillKeys.map((skillKey) => ({ skillKey })),
          ...producerIds.map((sourceId) => ({ sourceId })),
          ...unitKeys.map((sourceId) => ({ sourceId })),
        ];
      });
      const items = await this.prisma.spacedReviewItem.findMany({
        where: {
          userId: userId(req),
          outcomeItem: false,
          purpose: { not: 'OUTCOME' },
          AND: [
            ...(activePlan ? [scope.length > 0 ? { OR: scope } : { id: '__no_active_goal_retrieval__' }] : []),
            { OR: [
              { purpose: { in: ['PERSONAL', 'TRAINING'] }, dueAt: { lte: now } },
              {
                purpose: 'DELAYED_RECALL',
                dueAt: { lte: now },
                attempts: { none: { attemptType: 'DELAYED_RECALL', isCorrect: true } },
              },
            ] },
          ],
        },
        orderBy: { dueAt: 'asc' },
        take: limit,
        include: { cohort: true },
      });
      return ok(res, trace, items.map((item) => publicReviewItem(item)));
    } catch {
      return fail(res, trace, 500, 'Không thể tải review queue');
    }
  }

  @Post('api/spaced-review/items')
  @UseGuards(AuthGuard, ActiveAccountGuard)
  async createReviewItem(@Req() req: Request, @Res() res: Response): Promise<Response> {
    const trace = traceId(req);
    const parsed = reviewItemSchema.safeParse(req.body);
    if (!parsed.success) return fail(res, trace, 400, parsed.error.issues[0]?.message || 'Review item không hợp lệ');
    try {
      const item = await this.prisma.spacedReviewItem.upsert({
        where: { userId_sourceType_sourceId: { userId: userId(req), sourceType: parsed.data.sourceType, sourceId: parsed.data.sourceId } },
        update: { skillKey: parsed.data.skillKey, prompt: parsed.data.prompt, expectedAnswer: parsed.data.expectedAnswer, purpose: parsed.data.purpose, schedulerVersion: FIXED_RETRIEVAL_SCHEDULER_VERSION },
        create: { userId: userId(req), schedulerVersion: FIXED_RETRIEVAL_SCHEDULER_VERSION, ...parsed.data },
      });
      return created(res, trace, publicReviewItem(item), 'Review item created');
    } catch {
      return fail(res, trace, 500, 'Không thể tạo review item');
    }
  }

  @Post('api/spaced-review/:itemId/review')
  @UseGuards(AuthGuard, ActiveAccountGuard)
  async answerReview(@Req() req: Request, @Res() res: Response): Promise<Response> {
    const trace = traceId(req);
    const parsed = reviewAnswerSchema.safeParse(req.body);
    if (!parsed.success) return fail(res, trace, 400, 'Review answer không hợp lệ');
    const requestKey = typeof req.headers['x-idempotency-key'] === 'string' ? req.headers['x-idempotency-key'] : undefined;
    if (!requestKey || !IDEMPOTENCY_KEY_PATTERN.test(requestKey)) return fail(res, trace, 400, 'x-idempotency-key không hợp lệ hoặc bị thiếu');
    try {
      const item = await this.prisma.spacedReviewItem.findFirst({ where: { id: req.params.itemId, userId: userId(req) }, include: { cohort: true } });
      if (!item) return fail(res, trace, 404, 'Không tìm thấy review item');
      if (requestKey && this.prisma.spacedReviewAttempt.findUnique) {
        const prior = await this.prisma.spacedReviewAttempt.findUnique({ where: { idempotencyKey: requestKey } });
        if (prior) {
          if (prior.itemId !== item.id || prior.userId !== userId(req)) return fail(res, trace, 409, 'Idempotency key đã được dùng cho review khác');
          return ok(res, trace, {
            item: publicReviewItem(item),
            grading: {
              isCorrect: prior.isCorrect,
              serverGraded: prior.serverGraded,
              attemptType: prior.attemptType,
              graderVersion: prior.graderVersion,
              schedulerVersion: prior.schedulerVersion || item.schedulerVersion || FIXED_RETRIEVAL_SCHEDULER_VERSION,
              nextDueAt: prior.attemptType === 'TRAINING' ? item.dueAt?.toISOString?.() ?? null : null,
              replayed: true,
            },
          }, 'Review already recorded');
        }
      }
      const now = new Date();
      const purpose = classifyRetrievalPurpose({ purpose: item.purpose, outcomeItem: item.outcomeItem, hasCohort: Boolean(item.cohort) });
      const graded = deterministicRetrievalGrader(item.expectedAnswer, parsed.data.response);
      const attemptType = purpose === 'OUTCOME' ? 'OUTCOME' : purpose === 'DELAYED_RECALL' ? 'DELAYED_RECALL' : 'TRAINING';
      const schedulerVersion = item.schedulerVersion || FIXED_RETRIEVAL_SCHEDULER_VERSION;
      const next = schedulerVersion === 'fixed-v1' ? nextLegacyReviewState(item, graded.isCorrect, now) : nextFixedRetrievalState(item, graded.isCorrect, now);
      const updated = await this.prisma.$transaction(async (tx) => {
        await tx.spacedReviewAttempt.create({ data: { itemId: item.id, userId: userId(req), purpose, itemVersion: item.itemVersion || 'v1', schedulerVersion, attemptType, response: parsed.data.response, isCorrect: graded.isCorrect, serverGraded: graded.serverGraded, graderVersion: graded.graderVersion, dueAt: item.dueAt, idempotencyKey: requestKey } });
        const itemUpdate = attemptType === 'OUTCOME'
          ? { lastCorrect: graded.isCorrect, lastReviewedAt: now }
          : attemptType === 'DELAYED_RECALL'
          ? (graded.isCorrect
              ? { dueAt: addDays(now, DELAYED_RECALL_TERMINATION_DAYS), lastCorrect: true, lastReviewedAt: now }
              : { dueAt: addDays(now, 1), lastCorrect: false, lastReviewedAt: now, repetitions: 0, intervalDays: 1 }
            )
          : { ...next, lastCorrect: graded.isCorrect, lastReviewedAt: now };
        return tx.spacedReviewItem.update({ where: { id: item.id }, data: itemUpdate });
      });
      return ok(res, trace, {
        item: publicReviewItem(updated),
        grading: {
          isCorrect: graded.isCorrect,
          serverGraded: graded.serverGraded,
          attemptType,
          graderVersion: graded.graderVersion,
          schedulerVersion,
          nextDueAt: attemptType === 'TRAINING' ? updated.dueAt?.toISOString?.() ?? null : null,
          replayed: false,
        },
      }, 'Spaced review recorded');
    } catch {
      return fail(res, trace, 500, 'Không thể ghi spaced review');
    }
  }
}
