import { Controller, Delete, Get, HttpCode, Post, Put, Req, UseGuards } from '@nestjs/common';
import { Request } from 'express';
import { z } from 'zod';
import { AuthGuard } from '../common/guards/auth.guard';
import { QaService } from './qa.service';
import { UserId } from '../common/decorators/user-id.decorator';
import { UserRole } from '../common/decorators/user-role.decorator';
import { TraceId } from '../common/decorators/trace-id.decorator';
import { respond, rethrowHttpException } from '../common/http';
import { logger } from '@lms/logger';

const createQuestionSchema = z.object({
  title: z.string().trim().min(6).max(200),
  content: z.string().trim().min(10).max(5000),
  courseId: z.string().uuid(),
  lessonId: z.string().uuid().optional().nullable(),
});

const createAnswerSchema = z.object({
  content: z.string().trim().min(2).max(5000),
});

const updateQuestionSchema = z.object({
  title: z.string().trim().min(6).max(200).optional(),
  content: z.string().trim().min(10).max(5000).optional(),
});

const updateAnswerSchema = z.object({
  content: z.string().trim().min(2).max(5000),
});

const listQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.preprocess((value) => {
    const parsed = Number(value ?? 20);
    if (!Number.isFinite(parsed)) return 20;
    return Math.min(30, Math.max(1, Math.trunc(parsed)));
  }, z.number().int().min(1).max(30)),
  status: z.enum(['all', 'unanswered', 'resolved']).default('all'),
  sortBy: z.enum(['recent', 'popular', 'upvotes']).default('recent'),
  courseId: z.string().uuid().optional(),
  lessonId: z.string().uuid().optional(),
  search: z.string().trim().optional(),
});

@Controller('api/qa')
@UseGuards(AuthGuard)
export class QaController {
  constructor(private readonly qaService: QaService) {}

  @Get('questions')
  async listQuestions(
    @UserId() viewerId: string,
    @UserRole() viewerRole: string,
    @TraceId() traceId: string,
    @Req() req: Request,
  ) {
    try {
      const query = listQuerySchema.parse(req.query);
      const result = await this.qaService.listQuestions(viewerId, viewerRole, query, traceId);
      return respond(200, result);
    } catch (err) {
      rethrowHttpException(err);
      logger.error({ err, traceId }, 'listQuestions failed');
      return respond(500, { success: false, code: 500, message: 'Loi he thong', data: null, trace_id: traceId });
    }
  }

  @Post('questions')
  async createQuestion(
    @UserId() userId: string,
    @TraceId() traceId: string,
    @Req() req: Request,
  ) {
    try {
      const payload = createQuestionSchema.parse(req.body ?? {});
      const result = await this.qaService.createQuestion(userId, payload, traceId);
      return respond(201, result);
    } catch (err) {
      rethrowHttpException(err);
      if (err instanceof z.ZodError) {
        return respond(400, { success: false, code: 400, message: err.errors[0]?.message, data: null, trace_id: traceId });
      }
      logger.error({ err, userId, traceId }, 'createQuestion failed');
      return respond(500, { success: false, code: 500, message: 'Loi he thong', data: null, trace_id: traceId });
    }
  }

  @Get('questions/:id')
  async getQuestionDetail(
    @UserId() viewerId: string,
    @UserRole() viewerRole: string,
    @TraceId() traceId: string,
    @Req() req: Request,
  ) {
    const { id } = req.params;
    try {
      const result = await this.qaService.getQuestionDetail(id, viewerId, viewerRole, traceId);
      return respond(200, result);
    } catch (err) {
      rethrowHttpException(err);
      logger.error({ err, traceId }, 'getQuestionDetail failed');
      return respond(500, { success: false, code: 500, message: 'Loi he thong', data: null, trace_id: traceId });
    }
  }

  @Put('questions/:id')
  async updateQuestion(
    @UserId() userId: string,
    @UserRole() role: string,
    @TraceId() traceId: string,
    @Req() req: Request,
  ) {
    const { id } = req.params;
    try {
      const payload = updateQuestionSchema.parse(req.body ?? {});
      const result = await this.qaService.updateQuestion(id, userId, role, payload, traceId);
      return respond(200, result);
    } catch (err) {
      rethrowHttpException(err);
      if (err instanceof z.ZodError) {
        return respond(400, { success: false, code: 400, message: err.errors[0]?.message, data: null, trace_id: traceId });
      }
      return respond(500, { success: false, code: 500, message: 'Loi he thong', data: null, trace_id: traceId });
    }
  }

  @Delete('questions/:id')
  async deleteQuestion(
    @UserId() userId: string,
    @UserRole() role: string,
    @TraceId() traceId: string,
    @Req() req: Request,
  ) {
    const { id } = req.params;
    try {
      const result = await this.qaService.deleteQuestion(id, userId, role, traceId);
      return respond(200, result);
    } catch (err) {
      rethrowHttpException(err);
      return respond(500, { success: false, code: 500, message: 'Loi he thong', data: null, trace_id: traceId });
    }
  }

  @Post('questions/:id/answers')
  async createAnswer(
    @UserId() userId: string,
    @UserRole() role: string,
    @TraceId() traceId: string,
    @Req() req: Request,
  ) {
    const { id } = req.params;
    try {
      const payload = createAnswerSchema.parse(req.body ?? {});
      const result = await this.qaService.createAnswer(id, userId, role, payload.content, traceId);
      return respond(201, result);
    } catch (err) {
      rethrowHttpException(err);
      if (err instanceof z.ZodError) {
        return respond(400, { success: false, code: 400, message: err.errors[0]?.message, data: null, trace_id: traceId });
      }
      return respond(500, { success: false, code: 500, message: 'Loi he thong', data: null, trace_id: traceId });
    }
  }

  @Put('questions/:id/answers/:answerId/accept')
  async acceptAnswer(
    @UserId() userId: string,
    @TraceId() traceId: string,
    @Req() req: Request,
  ) {
    const { id, answerId } = req.params;
    try {
      const result = await this.qaService.acceptAnswer(id, answerId, userId, traceId);
      return respond(200, result);
    } catch (err) {
      rethrowHttpException(err);
      return respond(500, { success: false, code: 500, message: 'Loi he thong', data: null, trace_id: traceId });
    }
  }

  @Post('questions/:id/upvote')
  @HttpCode(200)
  async upvoteQuestion(
    @UserId() userId: string,
    @TraceId() traceId: string,
    @Req() req: Request,
  ) {
    const { id } = req.params;
    try {
      const result = await this.qaService.upvoteQuestion(id, userId, traceId);
      return respond(200, result);
    } catch (err) {
      rethrowHttpException(err);
      return respond(500, { success: false, code: 500, message: 'Loi he thong', data: null, trace_id: traceId });
    }
  }

  @Post('answers/:id/upvote')
  @HttpCode(200)
  async upvoteAnswer(
    @UserId() userId: string,
    @TraceId() traceId: string,
    @Req() req: Request,
  ) {
    const { id } = req.params;
    try {
      const result = await this.qaService.upvoteAnswer(id, userId, traceId);
      return respond(200, result);
    } catch (err) {
      rethrowHttpException(err);
      return respond(500, { success: false, code: 500, message: 'Loi he thong', data: null, trace_id: traceId });
    }
  }

  @Put('answers/:id')
  async updateAnswer(
    @UserId() userId: string,
    @UserRole() role: string,
    @TraceId() traceId: string,
    @Req() req: Request,
  ) {
    const { id } = req.params;
    try {
      const payload = updateAnswerSchema.parse(req.body ?? {});
      const result = await this.qaService.updateAnswer(id, userId, role, payload.content, traceId);
      return respond(200, result);
    } catch (err) {
      rethrowHttpException(err);
      if (err instanceof z.ZodError) {
        return respond(400, { success: false, code: 400, message: err.errors[0]?.message, data: null, trace_id: traceId });
      }
      return respond(500, { success: false, code: 500, message: 'Loi he thong', data: null, trace_id: traceId });
    }
  }

  @Delete('answers/:id')
  async deleteAnswer(
    @UserId() userId: string,
    @UserRole() role: string,
    @TraceId() traceId: string,
    @Req() req: Request,
  ) {
    const { id } = req.params;
    try {
      const result = await this.qaService.deleteAnswer(id, userId, role, traceId);
      return respond(200, result);
    } catch (err) {
      rethrowHttpException(err);
      return respond(500, { success: false, code: 500, message: 'Loi he thong', data: null, trace_id: traceId });
    }
  }

  @Get('count')
  async getQuestionCount(
    @UserId() viewerId: string,
    @UserRole() viewerRole: string,
    @TraceId() traceId: string,
    @Req() req: Request,
  ) {
    try {
      const result = await this.qaService.getQuestionCount(viewerId, viewerRole, traceId);
      return respond(200, result);
    } catch (err) {
      rethrowHttpException(err);
      logger.error({ err, traceId }, 'getQuestionCount failed');
      return respond(500, { success: false, code: 500, message: 'Loi he thong', data: null, trace_id: traceId });
    }
  }

  @Get('instructor/courses')
  async getInstructorCourses(
    @UserId() viewerId: string,
    @UserRole() viewerRole: string,
    @TraceId() traceId: string,
    @Req() req: Request,
  ) {
    try {
      const result = await this.qaService.getInstructorCourses(viewerId, viewerRole, traceId);
      return respond(200, result);
    } catch (err) {
      rethrowHttpException(err);
      logger.error({ err, traceId }, 'getInstructorCourses failed');
      return respond(500, { success: false, code: 500, message: 'Loi he thong', data: null, trace_id: traceId });
    }
  }

  @Get('course/:courseId/questions')
  async getCourseQuestions(
    @UserId() viewerId: string,
    @UserRole() viewerRole: string,
    @TraceId() traceId: string,
    @Req() req: Request,
  ) {
    const { courseId } = req.params;
    try {
      const query = listQuerySchema.parse(req.query);
      const result = await this.qaService.getCourseQuestions(courseId, viewerId, viewerRole, query, traceId);
      return respond(200, result);
    } catch (err) {
      rethrowHttpException(err);
      logger.error({ err, traceId }, 'getCourseQuestions failed');
      return respond(500, { success: false, code: 500, message: 'Loi he thong', data: null, trace_id: traceId });
    }
  }
}
