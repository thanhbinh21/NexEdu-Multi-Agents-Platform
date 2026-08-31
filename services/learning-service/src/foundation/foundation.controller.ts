import { Controller, Get, Post, Req, Res, UseGuards } from '@nestjs/common';
import { z } from 'zod';
import type { ApiResponse } from '@lms/types';
import { AuthGuard, InstructorGuard } from '@lms/nestjs-common';
import type { Request, Response } from '../common/http.js';
import { PrismaService } from '../prisma/prisma.service.js';

const goalSchema = z.object({
  goalId: z.enum(['FOUNDATION', 'INTERVIEW', 'TECHNOLOGY_UPDATE']),
  timeframe: z.enum(['FLEXIBLE', 'ONE_MONTH', 'THREE_MONTHS']),
  experience: z.enum(['BEGINNER', 'SOME_EXPERIENCE', 'WORKING_DEVELOPER']),
});
const journeyEventSchema = z.object({
  eventType: z.string().trim().min(2).max(80),
  entityType: z.string().trim().max(80).optional(),
  entityId: z.string().trim().max(120).optional(),
  metadata: z.record(z.unknown()).default({}),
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
    weight: z.number().int().min(1).max(100),
    description: z.string().trim().max(1000),
  })).min(1),
  evidenceMapping: z.array(z.string().trim().min(1)).default([]),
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
  expectedAnswer: z.string().trim().max(5000).optional(),
  sourceType: z.enum(['LESSON', 'ASSESSMENT', 'PRACTICAL_TASK']),
  sourceId: z.string().trim().min(1).max(160),
});
const reviewAnswerSchema = z.object({
  isCorrect: z.boolean(),
  response: z.string().trim().max(5000).optional(),
});

const DELAYED_RECALL_TERMINATION_DAYS = 3650;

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

function addDays(date: Date, days: number): Date {
  return new Date(date.getTime() + days * 24 * 60 * 60 * 1000);
}

function nextReviewState(current: { intervalDays: number; repetitions: number; easeFactor: number }, isCorrect: boolean) {
  if (!isCorrect) {
    return { intervalDays: 1, repetitions: 0, easeFactor: Math.max(1.3, current.easeFactor - 0.2), dueAt: addDays(new Date(), 1) };
  }
  const repetitions = current.repetitions + 1;
  const intervalDays = repetitions === 1 ? 1 : repetitions === 2 ? 3 : Math.max(1, Math.round(current.intervalDays * current.easeFactor));
  return { intervalDays, repetitions, easeFactor: Math.min(3.0, current.easeFactor + 0.05), dueAt: addDays(new Date(), intervalDays) };
}

@Controller()
export class FoundationController {
  constructor(private readonly prisma: PrismaService) {}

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
      const plan = await this.prisma.$transaction(async (tx) => {
        await tx.goalPlan.updateMany({ where: { userId: id, status: 'ACTIVE' }, data: { status: 'ARCHIVED' } });
        const next = await tx.goalPlan.create({ data: { userId: id, ...parsed.data } });
        await tx.learningJourneyEvent.create({ data: { userId: id, goalPlanId: next.id, eventType: 'GOAL_SELECTED', dedupeKey: `${next.id}:GOAL_SELECTED`, metadata: parsed.data } });
        return next;
      });
      return created(res, trace, plan, 'Goal plan đã được lưu');
    } catch {
      return fail(res, trace, 500, 'Không thể lưu goal plan');
    }
  }

  @Post('api/journey-events')
  @UseGuards(AuthGuard)
  async recordJourneyEvent(@Req() req: Request, @Res() res: Response): Promise<Response> {
    const trace = traceId(req);
    const parsed = journeyEventSchema.safeParse(req.body);
    if (!parsed.success) return fail(res, trace, 400, 'Journey event không hợp lệ');
    try {
      const plan = await this.prisma.goalPlan.findFirst({ where: { userId: userId(req), status: 'ACTIVE' }, orderBy: { updatedAt: 'desc' }, select: { id: true } });
      const eventData: Record<string, unknown> = { userId: userId(req), eventType: parsed.data.eventType, metadata: parsed.data.metadata };
      if (plan?.id) eventData.goalPlanId = plan.id;
      if (parsed.data.entityType) eventData.entityType = parsed.data.entityType;
      if (parsed.data.entityId) eventData.entityId = parsed.data.entityId;
      const event = await this.prisma.learningJourneyEvent.create({ data: eventData as any });
      return created(res, trace, event, 'Journey event đã được ghi nhận');
    } catch {
      return fail(res, trace, 500, 'Không thể ghi journey event');
    }
  }

  @Get('api/recommendations/next')
  @UseGuards(AuthGuard)
  async nextRecommendation(@Req() req: Request, @Res() res: Response): Promise<Response> {
    const trace = traceId(req);
    const id = userId(req);
    const now = new Date();
    try {
      const [plan, dueReviews, activeTask, activeEnrollment] = await Promise.all([
        this.prisma.goalPlan.findFirst({ where: { userId: id, status: 'ACTIVE' }, orderBy: { updatedAt: 'desc' } }),
        this.prisma.spacedReviewItem.findFirst({
          where: {
            userId: id,
            OR: [
              { dueAt: { lte: now } },
              { cohort: { delayedRecallAt: { lte: now } } },
            ],
          },
          orderBy: { dueAt: 'asc' },
        }),
        this.prisma.practicalSubmission.findFirst({ where: { userId: id, status: 'SUBMITTED' }, orderBy: { submittedAt: 'asc' }, include: { task: true } }),
        this.prisma.enrollment.findFirst({ where: { userId: id, revokedAt: null }, orderBy: { enrolledAt: 'desc' }, select: { courseId: true, id: true } }),
      ]);
      if (!plan) return ok(res, trace, { action: 'SET_GOAL', reason: 'Chọn goal để tạo path phù hợp', goalPlan: null });
      if (activeTask) return ok(res, trace, { action: 'REVIEW_PRACTICE', reason: 'Submission đang chờ Instructor review', taskId: activeTask.taskId, title: activeTask.task.title, goalPlan: plan });
      if (dueReviews) return ok(res, trace, { action: 'SPACED_REVIEW', reason: 'Có câu hỏi đến hạn ôn tập', reviewItemId: dueReviews.id, skillKey: dueReviews.skillKey, goalPlan: plan });
      if (activeEnrollment) return ok(res, trace, { action: 'CONTINUE_LEARNING', reason: 'Tiếp tục course đang học để tạo evidence', courseId: activeEnrollment.courseId, goalPlan: plan });
      return ok(res, trace, { action: 'CHOOSE_PATH', reason: 'Chọn curated path theo goal', goalPlan: plan });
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
      return ok(res, trace, { evidence, bySkill: [...bySkill.entries()].map(([skillKey, items]) => ({ skillKey, items })) });
    } catch {
      return fail(res, trace, 500, 'Không thể tải mastery evidence');
    }
  }

  @Get('api/practical-tasks')
  @UseGuards(AuthGuard)
  async listTasks(@Req() req: Request, @Res() res: Response): Promise<Response> {
    const trace = traceId(req);
    const goalId = typeof req.query.goalId === 'string' ? req.query.goalId : undefined;
    try {
      const tasks = await this.prisma.practicalTask.findMany({
        where: { status: 'PUBLISHED', ...(goalId ? { goalId } : {}) },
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
      const task = await this.prisma.practicalTask.findUnique({ where: { id: req.params.taskId }, select: { id: true, status: true, goalId: true } });
      if (!task || task.status !== 'PUBLISHED') return fail(res, trace, 404, 'Practical task chưa published');
      const latest = await this.prisma.practicalSubmission.findFirst({ where: { taskId: task.id, userId: userId(req) }, orderBy: { attemptNumber: 'desc' }, select: { attemptNumber: true } });
      const submission = await this.prisma.$transaction(async (tx) => {
        const item = await tx.practicalSubmission.create({ data: { taskId: task.id, userId: userId(req), attemptNumber: (latest?.attemptNumber || 0) + 1, ...parsed.data } });
        const plan = await tx.goalPlan.findFirst({ where: { userId: userId(req), status: 'ACTIVE' }, select: { id: true } });
        const previousPractice = await tx.learningJourneyEvent.findFirst({
          where: {
            userId: userId(req),
            eventType: 'FIRST_PRACTICE_SUBMITTED',
            ...(plan?.id ? { goalPlanId: plan.id } : {}),
          },
          select: { id: true },
        });
        if (!previousPractice) {
          await tx.learningJourneyEvent.create({ data: { userId: userId(req), goalPlanId: plan?.id ?? null, eventType: 'FIRST_PRACTICE_SUBMITTED', entityType: 'PRACTICAL_TASK', entityId: task.id, dedupeKey: `${item.id}:FIRST_PRACTICE_SUBMITTED`, metadata: { submissionId: item.id } } });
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
      const submission = await this.prisma.practicalSubmission.findUnique({ where: { id: req.params.submissionId }, include: { task: true, reviews: { orderBy: { reviewedAt: 'asc' } } } });
      if (!submission) return fail(res, trace, 404, 'Không tìm thấy submission');
      if (role(req) !== 'ADMIN' && submission.task.createdBy !== userId(req)) return fail(res, trace, 403, 'Không có quyền review submission');
      const reviewed = await this.prisma.$transaction(async (tx) => {
        await tx.practicalReview.upsert({
          where: { submissionId_reviewerId: { submissionId: submission.id, reviewerId: userId(req) } },
          update: { score: parsed.data.score, reviewNotes: parsed.data.reviewNotes, rubricResult: parsed.data.rubricResult, reviewedAt: new Date() },
          create: { submissionId: submission.id, reviewerId: userId(req), score: parsed.data.score, reviewNotes: parsed.data.reviewNotes, rubricResult: parsed.data.rubricResult },
        });
        const reviews = await tx.practicalReview.findMany({
          where: { submissionId: submission.id },
          select: { reviewerId: true, score: true },
          orderBy: { reviewedAt: 'asc' },
        });
        const scores = reviews.length > 0 ? reviews.map((review) => review.score) : [parsed.data.score];
        const aggregateScore = Math.round(scores.reduce((sum, score) => sum + score, 0) / scores.length);
        const status = aggregateScore >= 70 ? 'APPROVED' : 'NEEDS_REVISION';
        const item = await tx.practicalSubmission.update({ where: { id: submission.id }, data: { ...parsed.data, score: aggregateScore, status, reviewerId: userId(req), reviewedAt: new Date() } });
        if (status === 'APPROVED') {
          const skills = jsonStrings(submission.task.skillKeys);
          for (const skillKey of skills) {
            await tx.masteryEvidence.upsert({
              where: { userId_sourceType_sourceId_skillKey: { userId: submission.userId, sourceType: 'PRACTICAL_TASK', sourceId: submission.taskId, skillKey } },
              update: { score: aggregateScore, evidence: { submissionId: submission.id, rubricResult: parsed.data.rubricResult, reviewerCount: reviews.length }, verifiedAt: new Date(), sourceTaskId: submission.taskId, sourceSubmissionId: submission.id },
              create: { userId: submission.userId, skillKey, sourceType: 'PRACTICAL_TASK', sourceId: submission.taskId, score: aggregateScore, evidence: { submissionId: submission.id, rubricResult: parsed.data.rubricResult, reviewerCount: reviews.length }, verifiedAt: new Date(), sourceTaskId: submission.taskId, sourceSubmissionId: submission.id },
            });
          }
        }
        const reviewerCount = new Set(reviews.map((review) => review.reviewerId)).size;
        return { ...item, reviewCount: reviewerCount, agreementReady: reviewerCount >= 2 };
      });
      return ok(res, trace, reviewed, 'Submission đã được review');
    } catch {
      return fail(res, trace, 500, 'Không thể review submission');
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
      const items = await this.prisma.spacedReviewItem.findMany({
        where: {
          userId: userId(req),
          OR: [
            { dueAt: { lte: now } },
            { cohort: { delayedRecallAt: { lte: now } } },
          ],
        },
        orderBy: { dueAt: 'asc' },
        take: limit,
      });
      return ok(res, trace, items);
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
        update: { skillKey: parsed.data.skillKey, prompt: parsed.data.prompt, expectedAnswer: parsed.data.expectedAnswer },
        create: { userId: userId(req), ...parsed.data },
      });
      return created(res, trace, item, 'Review item đã được thêm');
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
    try {
      const item = await this.prisma.spacedReviewItem.findFirst({ where: { id: req.params.itemId, userId: userId(req) }, include: { cohort: true } });
      if (!item) return fail(res, trace, 404, 'Không tìm thấy review item');
      const next = nextReviewState(item, parsed.data.isCorrect);
      const now = new Date();
      const attemptType = item.cohort && now >= item.cohort.delayedRecallAt ? 'DELAYED_RECALL' : 'TRAINING';
      const updated = await this.prisma.$transaction(async (tx) => {
        await tx.spacedReviewAttempt.create({ data: { itemId: item.id, userId: userId(req), attemptType, ...parsed.data } });
        const itemUpdate = attemptType === 'DELAYED_RECALL'
          ? { dueAt: addDays(now, DELAYED_RECALL_TERMINATION_DAYS), lastCorrect: parsed.data.isCorrect, lastReviewedAt: now }
          : { ...next, lastCorrect: parsed.data.isCorrect, lastReviewedAt: now };
        return tx.spacedReviewItem.update({ where: { id: item.id }, data: itemUpdate });
      });
      return ok(res, trace, updated, 'Đã ghi nhận spaced review');
    } catch {
      return fail(res, trace, 500, 'Không thể ghi spaced review');
    }
  }
}
