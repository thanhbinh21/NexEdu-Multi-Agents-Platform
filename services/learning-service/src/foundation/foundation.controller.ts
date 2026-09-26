import crypto from 'node:crypto';
import { CallHandler, Controller, ExecutionContext, Get, Injectable, NestInterceptor, Optional, Post, Req, Res, UseGuards, UseInterceptors } from '@nestjs/common';
import { of, type Observable } from 'rxjs';
import { z } from 'zod';
import {
  buildCuratedPathProjection,
  projectSkillGap,
  recommendNextAction,
  type ApiResponse,
  type ProficiencyLevel,
  type RecommendationCandidate,
  type SkillEvidenceInput,
  type SkillGapProjection,
} from '@lms/types';
import { AuthGuard, InstructorGuard } from '@lms/nestjs-common';
import type { Request, Response } from '../common/http.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { getCurrentSkillFrameworkSnapshot, getGoalLearningPackVersionSnapshot, getLearningPathVersionSnapshot } from '../lib/course-client.js';
import {
  classifyRetrievalPurpose,
  deterministicRetrievalGrader,
  FIXED_RETRIEVAL_SCHEDULER_VERSION,
  nextFixedRetrievalState,
  type RetrievalPurpose,
} from './retrieval-policy.js';
import { KNOWLEDGE_STATE_POLICY_VERSION, KnowledgeStateService } from './knowledge-state.service.js';
import { GoalJourneyService } from './goal-journey.service.js';

const goalSchema = z.object({
  goalId: z.enum(['FOUNDATION', 'INTERVIEW', 'TECHNOLOGY_UPDATE']),
  timeframe: z.enum(['FLEXIBLE', 'ONE_MONTH', 'THREE_MONTHS']),
  experience: z.enum(['BEGINNER', 'SOME_EXPERIENCE', 'WORKING_DEVELOPER']),
  topicKey: z.string().trim().min(1).max(100).optional(),
  targetOutcome: z.string().trim().min(3).max(2000).optional(),
  weeklyBudgetMinutes: z.number().int().min(15).max(10080).optional(),
  implementationIntention: z.object({
    obstacle: z.string().trim().min(3).max(500),
    action: z.string().trim().min(3).max(500),
  }).optional(),
  pathVersionId: z.string().trim().min(1).max(160).optional(),
  packVersionId: z.string().trim().min(1).max(160).optional(),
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

const DELAYED_RECALL_TERMINATION_DAYS = 3650;
const IDEMPOTENCY_KEY_PATTERN = /^[A-Za-z0-9._:-]{8,128}$/;
const GAP_POLICY_VERSION = 'evidence-weighted-v1';
const RECOMMENDATION_POLICY_VERSION = 'lexicographic-v1';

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

function pinnedRetrievalProducerIds(snapshot: unknown): string[] {
  if (!Array.isArray(snapshot)) return [];
  const ids = snapshot.flatMap((requirement) => {
    if (!requirement || typeof requirement !== 'object' || Array.isArray(requirement)) return [];
    const criteria = (requirement as { criteria?: unknown }).criteria;
    if (!Array.isArray(criteria)) return [];
    return criteria.flatMap((criterion) => {
      if (!criterion || typeof criterion !== 'object' || Array.isArray(criterion)) return [];
      const item = criterion as { source?: unknown; producerVersionId?: unknown };
      return item.source === 'RETRIEVAL' && typeof item.producerVersionId === 'string' ? [item.producerVersionId] : [];
    });
  });
  return [...new Set(ids)];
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
    return next.handle();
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

function reasonForAction(action: string): string {
  const messages: Record<string, string> = {
    NEEDS_REVISION: 'Có submission cần được hoàn thiện lại.',
    RETRIEVAL_DUE: 'Có review đã đến hạn để củng cố ghi nhớ.',
    RESUME_UNIT: 'Tiếp tục unit đang học để tạo evidence.',
    PRACTICAL_TASK: 'Một practical task đã đủ điều kiện để thực hành.',
    BLOCKING_GAP: 'Ưu tiên skill gap đang chặn path hiện tại.',
    NEXT_CURATED_UNIT: 'Bắt đầu unit tiếp theo trong curated path.',
    SELECT_PATH: 'Chọn một curated path phù hợp với goal.',
    SET_GOAL: 'Chọn goal để tạo learning plan.',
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
  @UseGuards(AuthGuard)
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
  @UseGuards(AuthGuard)
  async saveGoal(@Req() req: Request, @Res() res: Response): Promise<Response> {
    const trace = traceId(req);
    const parsed = goalSchema.safeParse(req.body);
    if (!parsed.success) return fail(res, trace, 400, parsed.error.issues[0]?.message || 'Goal plan không hợp lệ');
    const id = userId(req);
    try {
      let packSnapshot: Awaited<ReturnType<typeof getGoalLearningPackVersionSnapshot>> = null;
      let requirementHash: string | null = null;
      if (parsed.data.packVersionId) {
        packSnapshot = await getGoalLearningPackVersionSnapshot(parsed.data.packVersionId);
        if (!packSnapshot || packSnapshot.status !== 'PUBLISHED' || packSnapshot.goalId !== parsed.data.goalId) return fail(res, trace, 400, 'Goal plan phải pin published pack cùng goal');
        if (packSnapshot.requirements.length === 0) return fail(res, trace, 409, 'Published pack chưa có structured requirements');
        requirementHash = crypto.createHash('sha256').update(JSON.stringify(packSnapshot.requirements)).digest('hex');
      }
      if (parsed.data.pathVersionId) {
        const path = await getLearningPathVersionSnapshot(parsed.data.pathVersionId);
        if (!path || path.status !== 'PUBLISHED' || path.goalId !== parsed.data.goalId) return fail(res, trace, 400, 'Goal plan phải pin published path cùng goal');
      }
      const plan = await this.prisma.$transaction(async (tx) => {
        if (typeof (tx as any).$executeRawUnsafe === 'function') {
          await (tx as any).$executeRawUnsafe('SELECT pg_advisory_xact_lock(hashtext($1))', id);
        }
        await tx.goalPlan.updateMany({ where: { userId: id, status: 'ACTIVE' }, data: { status: 'ARCHIVED' } });
        const next = await tx.goalPlan.create({ data: {
          userId: id,
          goalId: parsed.data.goalId,
          timeframe: parsed.data.timeframe,
          experience: parsed.data.experience,
          topicKey: parsed.data.topicKey,
          targetOutcome: parsed.data.targetOutcome,
          weeklyBudgetMinutes: parsed.data.weeklyBudgetMinutes,
          implementationObstacle: parsed.data.implementationIntention?.obstacle,
          implementationAction: parsed.data.implementationIntention?.action,
          pathVersionId: parsed.data.pathVersionId,
          packVersionId: parsed.data.packVersionId,
          requirementVersion: packSnapshot ? `pack:${packSnapshot.id}:v${packSnapshot.version}` : undefined,
          requirementHash: requirementHash ?? undefined,
          requirementSnapshot: (packSnapshot?.requirements ?? []) as any,
          knowledgeStatePolicyVersion: packSnapshot ? KNOWLEDGE_STATE_POLICY_VERSION : undefined,
          policyVersion: GAP_POLICY_VERSION,
        } });
        await tx.learningJourneyEvent.create({ data: { userId: id, goalPlanId: next.id, eventType: 'GOAL_SELECTED', dedupeKey: `${next.id}:GOAL_SELECTED`, metadata: parsed.data } });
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
      if (error instanceof Error && error.message === 'RETRIEVAL_DEFINITION_NOT_READY') return fail(res, trace, 409, 'Published pack retrieval definition is unavailable; learner state was not provisioned');
      return fail(res, trace, 500, 'Không thể lưu goal plan');
    }
  }

  @Post('api/journey-events')
  @UseGuards(AuthGuard)
  async recordJourneyEvent(@Req() req: Request, @Res() res: Response): Promise<Response> {
    return fail(res, traceId(req), 410, 'Browser journey events are deprecated; events are recorded by server-owned boundaries');
  }

  @Post('api/skill-gaps/project')
  @UseGuards(AuthGuard)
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
  @UseGuards(AuthGuard)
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
  @UseGuards(AuthGuard)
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
  @UseGuards(AuthGuard)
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
  @UseGuards(AuthGuard)
  async nextRecommendation(@Req() req: Request, @Res() res: Response): Promise<Response> {
    const trace = traceId(req);
    const id = userId(req);
    const now = new Date();
    try {
      const [plan, activeTask, activeEnrollment, gapRows, pathSnapshot] = await Promise.all([
        this.prisma.goalPlan.findFirst({ where: { userId: id, status: 'ACTIVE' }, orderBy: { updatedAt: 'desc' } }),
        this.prisma.practicalSubmission.findFirst({
          where: {
            userId: id,
            status: 'NEEDS_REVISION',
            task: {
              submissions: {
                none: {
                  userId: id,
                  status: { in: ['SUBMITTED', 'APPROVED', 'UNDER_REVIEW'] },
                },
              },
            },
          },
          orderBy: { submittedAt: 'asc' },
          include: { task: true },
        }),
        this.prisma.enrollment.findFirst({ where: { userId: id, revokedAt: null }, orderBy: { enrolledAt: 'desc' }, select: { courseId: true, id: true } }),
        this.prisma.skillGapProjection?.findMany?.({ where: { userId: id }, orderBy: [{ gapStatus: 'asc' }, { skillKey: 'asc' }] }) ?? [],
        this.prisma.learnerPathSnapshot?.findFirst?.({ where: { userId: id, status: 'ACTIVE' }, orderBy: { computedAt: 'desc' } }) ?? null,
      ]);
      const retrievalProducerIds = pinnedRetrievalProducerIds(plan?.requirementSnapshot);
      const dueReviews = plan && retrievalProducerIds.length > 0
        ? await this.prisma.spacedReviewItem.findFirst({
            where: {
              userId: id,
              outcomeItem: false,
              purpose: 'DELAYED_RECALL',
              sourceId: { in: retrievalProducerIds },
              OR: [{ dueAt: { lte: now } }, { cohort: { delayedRecallAt: { lte: now } } }],
            },
            orderBy: { dueAt: 'asc' },
          })
        : null;
      const journey = plan && this.goalJourney ? await this.goalJourney.getCurrent(id) : null;
      const goalAchieved = journey?.nextAction?.action === 'GOAL_ACHIEVED';
      const candidates: RecommendationCandidate[] = plan ? [] : [{ action: 'SET_GOAL', targetType: 'GOAL', targetId: 'goal', authorized: true, entitled: true, definitionPublished: true, prerequisitesSatisfied: true, freshnessOk: true, lifecycleAllowed: true }];
      if (plan && !goalAchieved && activeTask) candidates.push({ action: 'NEEDS_REVISION', targetType: 'PRACTICAL_SUBMISSION', targetId: activeTask.id, estimatedMinutes: 15, authorized: true, entitled: true, definitionPublished: true, prerequisitesSatisfied: true, freshnessOk: true, lifecycleAllowed: true });
      if (plan && !goalAchieved && dueReviews && !dueReviews.outcomeItem) candidates.push({ action: 'RETRIEVAL_DUE', targetType: 'RETRIEVAL_ITEM', targetId: dueReviews.id, estimatedMinutes: 5, authorized: true, entitled: true, definitionPublished: true, prerequisitesSatisfied: true, freshnessOk: true, lifecycleAllowed: true, definitionVersions: [dueReviews.itemVersion || 'v1', dueReviews.schedulerVersion || 'fixed-v1'] });
      if (plan && !goalAchieved && activeEnrollment) {
        // T5: RESUME_UNIT chỉ add khi enrollment phục vụ goal hiện tại.
        // Nếu plan có packVersionId, lấy courseIds goal yêu cầu từ pack units.
        // Nếu enrollment.courseId không nằm trong tập đó → bỏ qua (enrollment
        // là từ khóa học khác, không liên quan đến goal hiện tại).
        let enrollmentServesGoal = false;
        const goalCourseIds = new Set<string>();
        if (plan.packVersionId) {
          try {
            const packSnapshotForGoal = await getGoalLearningPackVersionSnapshot(plan.packVersionId);
            for (const unit of packSnapshotForGoal?.units ?? []) {
              const courseId = (unit as { courseId?: unknown }).courseId;
              if (typeof courseId === 'string') goalCourseIds.add(courseId);
            }
          } catch {
            // Không đủ dữ liệu scope thì không tạo recommendation sai goal.
          }
        } else if (plan.pathVersionId) {
          try {
            // Path projection items do not own courseId; resolve scope from the pinned
            // published path definition instead of trusting a derived learner snapshot.
            const pathDefinitionForGoal = await getLearningPathVersionSnapshot(plan.pathVersionId);
            if (pathDefinitionForGoal?.status === 'PUBLISHED') {
              for (const item of pathDefinitionForGoal.items) {
                if (typeof item.courseId === 'string') goalCourseIds.add(item.courseId);
              }
            }
          } catch {
            // Không đủ dữ liệu scope thì không tạo recommendation sai goal.
          }
        }
        enrollmentServesGoal = goalCourseIds.has(activeEnrollment.courseId);
        if (enrollmentServesGoal) {
          candidates.push({ action: 'RESUME_UNIT', targetType: 'COURSE', targetId: activeEnrollment.courseId, estimatedMinutes: 20, authorized: true, entitled: true, definitionPublished: true, prerequisitesSatisfied: true, freshnessOk: true, lifecycleAllowed: true });
        }
      }
      const persistedGaps = (gapRows as Array<{ skillKey: string; gapStatus: string }>).filter((gap) => gap.gapStatus === 'GAP' || gap.gapStatus === 'UNKNOWN');
      if (plan && !goalAchieved && persistedGaps[0]) candidates.push({ action: 'BLOCKING_GAP', targetType: 'SKILL', targetId: persistedGaps[0].skillKey, blockingSkillIds: [persistedGaps[0].skillKey], authorized: true, entitled: true, definitionPublished: true, prerequisitesSatisfied: true, freshnessOk: true, lifecycleAllowed: true });
      const pathItems = (pathSnapshot?.snapshot as { items?: Array<{ id: string; eligibility?: string; estimatedMinutes?: number; definitionVersions?: string[] }> } | null)?.items ?? [];
      const nextPathItem = pathItems.find((item) => item.eligibility === 'ELIGIBLE');
      if (plan && !goalAchieved && nextPathItem) candidates.push({ action: 'NEXT_CURATED_UNIT', targetType: 'LEARNING_PATH_ITEM', targetId: nextPathItem.id, estimatedMinutes: nextPathItem.estimatedMinutes ?? 20, authorized: true, entitled: true, definitionPublished: true, prerequisitesSatisfied: true, freshnessOk: true, lifecycleAllowed: true, definitionVersions: nextPathItem.definitionVersions });
      if (plan && !goalAchieved && !pathSnapshot) candidates.push({ action: 'SELECT_PATH', targetType: 'LEARNING_PATH', targetId: 'path', authorized: true, entitled: true, definitionPublished: true, prerequisitesSatisfied: true, freshnessOk: true, lifecycleAllowed: true });
      const recommendation = recommendNextAction({ candidates, policyVersion: RECOMMENDATION_POLICY_VERSION });
      if (this.prisma.recommendationSnapshot?.create) await this.prisma.recommendationSnapshot.create({ data: { userId: id, goalPlanId: plan?.id ?? null, action: recommendation.action, targetType: recommendation.targetType, targetId: recommendation.targetId, reasonCode: recommendation.reasonCode, blockingSkillIds: recommendation.blockingSkillIds, alternatives: recommendation.alternatives, policyVersion: recommendation.policyVersion, definitionVersions: recommendation.definitionVersions, generatedAt: new Date(recommendation.generatedAt) } });
      return ok(res, trace, { ...recommendation, reason: reasonForAction(recommendation.action), goalPlan: plan });

    } catch {
      return fail(res, trace, 500, 'Không thể tạo recommendation');
    }
  }

  @Get('api/mastery')
  @UseGuards(AuthGuard)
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
  @UseGuards(AuthGuard)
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
  @UseGuards(AuthGuard)
  async currentLearningJourney(@Req() req: Request, @Res() res: Response): Promise<Response> {
    const trace = traceId(req);
    if (!this.goalJourney) return fail(res, trace, 503, 'Learning journey capability is unavailable');
    try {
      return ok(res, trace, await this.goalJourney.getCurrent(userId(req)));
    } catch {
      return fail(res, trace, 500, 'Không thể tính learning journey hiện tại');
    }
  }

  @Get('api/creator/practical-tasks')
  @UseGuards(AuthGuard, InstructorGuard)
  async listCreatorTasks(@Req() req: Request, @Res() res: Response): Promise<Response> {
    const trace = traceId(req);
    if (role(req) !== 'CREATOR' && role(req) !== 'INSTRUCTOR' && role(req) !== 'ADMIN') {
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
  @UseGuards(AuthGuard)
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
      const taskScope = [...new Set(goalSkillKeys)].map((skillKey) => ({ skillKeys: { array_contains: [skillKey] } }));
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
  @UseGuards(AuthGuard)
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
  @UseGuards(AuthGuard, InstructorGuard)
  async createTask(@Req() req: Request, @Res() res: Response): Promise<Response> {
    const trace = traceId(req);
    const parsed = taskSchema.safeParse(req.body);
    if (!parsed.success) return fail(res, trace, 400, parsed.error.issues[0]?.message || 'Practical task không hợp lệ');
    try {
      const task = await this.prisma.practicalTask.create({ data: { ...parsed.data, skillKeys: parsed.data.skillKeys, rubric: parsed.data.rubric, evidenceMapping: parsed.data.evidenceMapping, createdBy: userId(req) } });
      return created(res, trace, task, 'Practical task đã được tạo');
    } catch {
      return fail(res, trace, 500, 'Không thể tạo practical task');
    }
  }

  @Post('api/practical-tasks/:taskId/submissions')
  @UseGuards(AuthGuard)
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
  @UseGuards(AuthGuard, InstructorGuard)
  async reviewSubmission(@Req() req: Request, @Res() res: Response): Promise<Response> {
    const trace = traceId(req);
    const parsed = reviewSchema.safeParse(req.body);
    if (!parsed.success) return fail(res, trace, 400, parsed.error.issues[0]?.message || 'Review không hợp lệ');
    try {
      if (role(req) !== 'INSTRUCTOR' && role(req) !== 'CREATOR' && role(req) !== 'ADMIN') {
        return fail(res, trace, 403, 'Yêu cầu quyền Creator, Instructor hoặc Admin');
      }
      const submission = await this.prisma.practicalSubmission.findUnique({ where: { id: req.params.submissionId }, include: { task: true, reviews: { orderBy: { reviewedAt: 'asc' } } } });
      if (!submission) return fail(res, trace, 404, 'Không tìm thấy submission');
      if (role(req) !== 'ADMIN' && submission.task.createdBy !== userId(req)) return fail(res, trace, 403, 'Không có quyền review submission');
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

  @Get('api/instructor/practical-reviews/queue')
  @UseGuards(AuthGuard, InstructorGuard)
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
  @UseGuards(AuthGuard)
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
  @UseGuards(AuthGuard)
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
  @UseGuards(AuthGuard)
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
