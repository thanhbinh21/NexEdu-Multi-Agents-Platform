import { fetchWithTimeout } from '../../../infrastructure/clients/http.js';
import crypto from 'node:crypto';
import { CallHandler, Controller, ExecutionContext, Get, Injectable, NestInterceptor, Patch, Post, Req, Res, ServiceUnavailableException, UseGuards, UseInterceptors } from '@nestjs/common';
import { of, from, mergeMap, type Observable } from 'rxjs';
import { z } from 'zod';
import { type ApiResponse } from '@lms/types';

type ProficiencyLevel = 0 | 1 | 2 | 3 | 4;
import { AuthGuard, CreatorGuard, hashEvidence, internalHeaders } from '@lms/nestjs-common';
import { ActiveAccountGuard } from '../../../common/auth/active-account.guard.js';
import type { Request, Response } from '../../../common/http.js';
import { PrismaService } from '../../../prisma/prisma.service.js';
import { checkCreatorMutationEligibility } from '../../../infrastructure/clients/auth-client.js';
import {
  classifyRetrievalPurpose,
  deterministicRetrievalGrader,
  FIXED_RETRIEVAL_SCHEDULER_VERSION,
  nextFixedRetrievalState,
  type RetrievalPurpose,
} from '../knowledge/retrieval-policy.js';

const taskSchema = z.object({
  courseId: z.string().trim().min(1).max(160),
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
  rubricResult: z.record(z.string(), z.object({ score: z.number().int().min(0).max(100), note: z.string().max(2000).optional() })).default({}),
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
const DELAYED_RECALL_TERMINATION_DAYS = 3650;
const IDEMPOTENCY_KEY_PATTERN = /^[A-Za-z0-9._:-]{8,128}$/;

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
  constructor(private readonly prisma: PrismaService) {}


  @Get('api/creator/practical-tasks')
  @UseGuards(AuthGuard, ActiveAccountGuard, CreatorGuard)
  async listCreatorTasks(@Req() req: Request, @Res() res: Response): Promise<Response> {
    const trace = traceId(req);
    if (role(req) !== 'CREATOR' && role(req) !== 'ADMIN') {
      return fail(res, trace, 403, 'Yêu cầu quyền Creator, Instructor hoặc Admin');
    }
    try {
      const tasks = await this.prisma.practicalTask.findMany({
        where: {
          ...(role(req) === 'ADMIN' ? {} : { createdBy: userId(req) }),
        },
        orderBy: { updatedAt: 'desc' },
        take: 200,
        select: {
          id: true,
          courseId: true,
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
    const courseId = typeof req.query.courseId === 'string' && req.query.courseId.trim() ? req.query.courseId.trim() : undefined;
    if (!courseId) {
      return fail(res, trace, 400, 'Yêu cầu courseId để tải practical tasks');
    }
    try {
      if (role(req) !== 'ADMIN' && role(req) !== 'CREATOR') {
        const enrollment = await this.prisma.enrollment.findFirst({
          where: { userId: userId(req), courseId, revokedAt: null },
          select: { id: true },
        });
        if (!enrollment) {
          return fail(res, trace, 403, 'Bạn cần đăng ký khóa học để xem practical tasks');
        }
      }
      const tasks = await this.prisma.practicalTask.findMany({
        where: {
          status: 'PUBLISHED',
          courseId,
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
      const task = await this.prisma.practicalTask.findUnique({ where: { id: req.params.taskId }, select: { id: true, status: true, definitionVersion: true, rubricVersion: true, skillKeys: true, rubric: true } });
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
        const previousPractice = await tx.learningJourneyEvent.findFirst({
          where: {
            userId: userId(req),
            eventType: 'FIRST_PRACTICE_SUBMITTED',
          },
          select: { id: true },
        });
        if (!previousPractice) {
          await tx.learningJourneyEvent.create({ data: {
            userId: userId(req),
            eventType: 'FIRST_PRACTICE_SUBMITTED',
            entityType: 'PRACTICAL_TASK',
            entityId: task.id,
            dedupeKey: `${item.id}:FIRST_PRACTICE_SUBMITTED`,
            metadata: {
              submissionId: item.id,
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
      const items = await this.prisma.spacedReviewItem.findMany({
        where: {
          userId: userId(req),
          outcomeItem: false,
          purpose: { not: 'OUTCOME' },
          OR: [
            { purpose: { in: ['PERSONAL', 'TRAINING'] }, dueAt: { lte: now } },
            {
              purpose: 'DELAYED_RECALL',
              dueAt: { lte: now },
              attempts: { none: { attemptType: 'DELAYED_RECALL', isCorrect: true } },
            },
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
