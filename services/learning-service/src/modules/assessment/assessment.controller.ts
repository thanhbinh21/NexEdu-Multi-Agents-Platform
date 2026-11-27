import {
  Controller,
  Post,
  Get,
  HttpCode,
  Param,
  Body,
  Query,
  Put,
  UseGuards,
  HttpException,
  HttpStatus,
} from '@nestjs/common';
import { AdminGuard, AuthGuard, CreatorGuard, InternalGuard, InternalScopes, TraceId, UserId, UserRole, readSupportTicketStatus } from '@lms/nestjs-common';
import { createErrorResponse, createSuccessResponse } from '@lms/types';
import { AssessmentService } from './assessment.service.js';
import { AssessmentAttemptService } from './assessment-attempt.service.js';
import { ActiveAccountGuard } from '../../common/auth/active-account.guard.js';
import {
  SubmitQuizDtoSchema,
  QuizHistoryQuerySchema,
  CheckQuizPassedInternalQuerySchema,
  type SubmitQuizDto,
  type QuizHistoryQuery,
  type CheckQuizPassedInternalQuery,
  AssessmentReferenceQuerySchema,
  CreateAssessmentSchema,
  GoalPackProducerPreflightSchema,
  SaveAssessmentAnswerSchema,
  StartAssessmentAttemptSchema,
  KnowledgeCheckQuerySchema,
  UpdateAssessmentDraftSchema,
  PublishAssessmentSchema,
} from './assessment.dto.js';

@Controller('api/assessment-attempts')
@UseGuards(AuthGuard, ActiveAccountGuard)
export class AssessmentAttemptController {
  constructor(private readonly attemptService: AssessmentAttemptService) {}

  @Get('knowledge-checks')
  async listKnowledgeChecks(
    @Query() query: unknown,
    @UserId() userId: string,
    @TraceId() traceId: string,
  ) {
    const parsed = KnowledgeCheckQuerySchema.safeParse(query);
    if (!parsed.success) {
      throw new HttpException(createErrorResponse(parsed.error.errors[0]?.message || 'Invalid knowledge-check query', 400, traceId), 400);
    }
    return createSuccessResponse(
      await this.attemptService.listKnowledgeChecks(userId, parsed.data.courseId, parsed.data.contentUnitKey),
      'Knowledge checks retrieved',
      traceId,
    );
  }

  @Post('start')
  async start(@Body() body: unknown, @UserId() userId: string, @TraceId() traceId: string) {
    const parsed = StartAssessmentAttemptSchema.safeParse(body);
    if (!parsed.success) {
      throw new HttpException(createErrorResponse(parsed.error.errors[0]?.message || 'Invalid start body', 400, traceId), 400);
    }
    return createSuccessResponse(
      await this.attemptService.startAttempt(userId, parsed.data.assessmentVersionId),
      'Assessment attempt started',
      traceId,
      201,
    );
  }

  @Post(':attemptId/answers')
  async saveAnswer(
    @Param('attemptId') attemptId: string,
    @Body() body: unknown,
    @UserId() userId: string,
    @TraceId() traceId: string,
  ) {
    const parsed = SaveAssessmentAnswerSchema.safeParse(body);
    if (!parsed.success) {
      throw new HttpException(createErrorResponse(parsed.error.errors[0]?.message || 'Invalid answer body', 400, traceId), 400);
    }
    return createSuccessResponse(await this.attemptService.saveAnswer(userId, attemptId, parsed.data), 'Answer saved', traceId, 201);
  }

  @Post(':attemptId/submit')
  async submitAttempt(@Param('attemptId') attemptId: string, @UserId() userId: string, @TraceId() traceId: string) {
    return createSuccessResponse(await this.attemptService.submitAttempt(userId, attemptId, traceId), 'Assessment submitted', traceId, 201);
  }

  @Get(':attemptId')
  async getAttempt(@Param('attemptId') attemptId: string, @UserId() userId: string, @TraceId() traceId: string) {
    return createSuccessResponse(await this.attemptService.getAttempt(userId, attemptId), 'OK', traceId);
  }
}

@Controller('api/assessments')
@UseGuards(AuthGuard, ActiveAccountGuard, CreatorGuard)
export class AssessmentAuthoringController {
  constructor(private readonly attemptService: AssessmentAttemptService) {}

  @Get()
  async listPublishedReferences(
    @Query() query: unknown,
    @UserId() userId: string,
    @UserRole() userRole: string,
    @TraceId() traceId: string,
  ) {
    const parsed = AssessmentReferenceQuerySchema.safeParse(query);
    if (!parsed.success) {
      throw new HttpException(createErrorResponse(parsed.error.errors[0]?.message || 'Invalid assessment reference query', 400, traceId), 400);
    }
    return createSuccessResponse(
      await this.attemptService.listPublishedAssessmentReferences(userId, userRole, parsed.data.courseId),
      'Published assessment references retrieved',
      traceId,
    );
  }

  @Get('authoring')
  async listDrafts(
    @Query() query: unknown,
    @UserId() userId: string,
    @UserRole() userRole: string,
    @TraceId() traceId: string,
  ) {
    const parsed = AssessmentReferenceQuerySchema.safeParse(query);
    if (!parsed.success) {
      throw new HttpException(createErrorResponse(parsed.error.errors[0]?.message || 'Invalid assessment authoring query', 400, traceId), 400);
    }
    return createSuccessResponse(
      await this.attemptService.listAssessmentDrafts(userId, userRole, parsed.data.courseId),
      'Assessment drafts retrieved',
      traceId,
    );
  }

  @Post()
  async create(
    @Body() body: unknown,
    @UserId() userId: string,
    @UserRole() userRole: string,
    @TraceId() traceId: string,
  ) {
    const parsed = CreateAssessmentSchema.safeParse(body);
    if (!parsed.success) {
      throw new HttpException(createErrorResponse(parsed.error.errors[0]?.message || 'Invalid assessment body', 400, traceId), 400);
    }
    return createSuccessResponse(await this.attemptService.createAssessment(userId, userRole, parsed.data), 'Assessment draft created', traceId, 201);
  }

  @Put(':assessmentId/draft')
  async updateDraft(
    @Param('assessmentId') assessmentId: string,
    @Body() body: unknown,
    @UserId() userId: string,
    @UserRole() userRole: string,
    @TraceId() traceId: string,
  ) {
    const parsed = UpdateAssessmentDraftSchema.safeParse(body);
    if (!parsed.success) {
      throw new HttpException(createErrorResponse(parsed.error.errors[0]?.message || 'Invalid assessment draft body', 400, traceId), 400);
    }
    return createSuccessResponse(
      await this.attemptService.updateAssessmentDraft(userId, userRole, assessmentId, parsed.data),
      'Assessment draft saved',
      traceId,
    );
  }

  @Post(':assessmentId/publish')
  async publish(
    @Body() body: unknown,
    @Param('assessmentId') assessmentId: string,
    @UserId() userId: string,
    @UserRole() userRole: string,
    @TraceId() traceId: string,
  ) {
    const parsed = PublishAssessmentSchema.safeParse(body ?? {});
    if (!parsed.success) {
      throw new HttpException(createErrorResponse(parsed.error.errors[0]?.message || 'Invalid publish body', 400, traceId), 400);
    }
    return createSuccessResponse(
      await this.attemptService.publishAssessment(userId, userRole, assessmentId, parsed.data.expectedUpdatedAt),
      'Assessment version published',
      traceId,
      201,
    );
  }
}

@Controller(['api/quiz', 'ai/api/quiz'])
@UseGuards(AuthGuard, ActiveAccountGuard)
export class AssessmentQuizController {
  constructor(private readonly assessmentService: AssessmentService) {}

  @Post('submit')
  @HttpCode(200)
  async submit(
    @Body() body: unknown,
    @UserId() userId: string,
    @TraceId() traceId: string,
  ) {
    const parsed = SubmitQuizDtoSchema.safeParse(body);
    if (!parsed.success) {
      throw new HttpException(
        createErrorResponse(parsed.error.errors[0]?.message || 'Invalid submit body', 400, traceId),
        HttpStatus.BAD_REQUEST,
      );
    }
    return this.assessmentService.submitQuiz(parsed.data, userId, traceId);
  }

  @Get('history')
  async getHistory(
    @Query() query: unknown,
    @UserId() userId: string,
    @TraceId() traceId: string,
  ) {
    const parsed = QuizHistoryQuerySchema.safeParse(query);
    if (!parsed.success) {
      throw new HttpException(
        createErrorResponse(parsed.error.errors[0]?.message || 'Invalid history query', 400, traceId),
        HttpStatus.BAD_REQUEST,
      );
    }
    return this.assessmentService.getQuizHistory(parsed.data, userId, traceId);
  }

  @Get('lesson/:lessonId')
  async getLessonQuiz(
    @Param('lessonId') lessonId: string,
    @UserId() userId: string,
    @TraceId() traceId: string,
  ) {
    return this.assessmentService.getLessonQuiz(lessonId, userId, traceId);
  }

  @Get('course/:courseId/status')
  async getCourseQuizStatus(
    @Param('courseId') courseId: string,
    @UserId() userId: string,
    @TraceId() traceId: string,
  ) {
    return this.assessmentService.getCourseQuizStatus(courseId, userId, traceId);
  }
}

@Controller('internal/assessment-versions')
@UseGuards(InternalGuard)
export class InternalAssessmentVersionController {
  constructor(private readonly attemptService: AssessmentAttemptService) {}

  @Get(':id')
  @InternalScopes('learning:assessment:read')
  async getAssessmentVersion(
    @Param('id') id: string,
    @TraceId() traceId: string,
  ) {
    const version = await this.attemptService.getAssessmentVersionInternal(id);
    return createSuccessResponse(version, 'Assessment version retrieved', traceId);
  }
}

@Controller('internal/goal-pack-producers')
@UseGuards(InternalGuard)
export class InternalGoalPackProducerController {
  constructor(private readonly attemptService: AssessmentAttemptService) {}

  @Post('preflight')
  @InternalScopes('learning:producer:preflight')
  async preflight(@Body() body: unknown, @TraceId() traceId: string) {
    const parsed = GoalPackProducerPreflightSchema.safeParse(body);
    if (!parsed.success) {
      throw new HttpException(createErrorResponse(parsed.error.errors[0]?.message || 'Invalid producer preflight body', 400, traceId), 400);
    }
    return createSuccessResponse(await this.attemptService.preflightGoalPackProducers(parsed.data), 'Goal pack producer preflight completed', traceId);
  }
}

@Controller(['internal/quiz', 'ai/internal/quiz'])
@UseGuards(InternalGuard)
export class InternalAssessmentQuizController {
  constructor(private readonly assessmentService: AssessmentService) {}

  @Get('check')
  @InternalScopes('learning:quiz:check')
  async checkQuizPassed(
    @Query() query: unknown,
    @TraceId() traceId: string,
  ) {
    const parsed = CheckQuizPassedInternalQuerySchema.safeParse(query);
    if (!parsed.success) {
      throw new HttpException(
        createErrorResponse(parsed.error.errors[0]?.message || 'Invalid internal query', 400, traceId),
        HttpStatus.BAD_REQUEST,
      );
    }
    return this.assessmentService.checkQuizPassedInternal(parsed.data, traceId);
  }

  /**
   * Support Case 3: Regrade Attempt Dispute (P3-11)
   */
  @Post('regrade')
  @InternalScopes('learning:quiz:regrade')
  @HttpCode(200)
  async regradeAttempt(
    @Body() body: any,
    @TraceId() traceId: string,
  ) {
    const { attemptId, actorId, reason, idempotencyKey } = body || {};
    if (!attemptId || !actorId || !idempotencyKey || typeof reason !== 'string' || reason.trim().length < 5) {
      throw new HttpException(
        createErrorResponse('attemptId, actorId, idempotencyKey and reason are required for regrading', 400, traceId),
        HttpStatus.BAD_REQUEST,
      );
    }
    return this.assessmentService.regradeAttemptInternal(attemptId, traceId, {
      actorId,
      reason: reason.trim(),
      idempotencyKey,
    });
  }
}

@Controller('api/admin/support/assessment')
@UseGuards(AdminGuard, ActiveAccountGuard)
export class AdminAssessmentSupportController {
  constructor(private readonly assessmentService: AssessmentService) {}

  @Post('regrade')
  @HttpCode(200)
  async regradeAttempt(
    @Body() body: any,
    @UserId() actorId: string,
    @TraceId() traceId: string,
  ) {
    const { attemptId, reason, idempotencyKey, ticketId } = body || {};
    if (typeof ticketId === 'string' && ticketId.trim()) {
      const ticket = await readSupportTicketStatus({ caller: 'learning-service', ticketId: ticketId.trim(), traceId });
      if (ticket.unavailable) {
        throw new HttpException(createErrorResponse('Chưa thể xác minh trạng thái yêu cầu hỗ trợ.', 503, traceId), HttpStatus.SERVICE_UNAVAILABLE);
      }
      if (ticket.found && ticket.status === 'CLOSED') {
        throw new HttpException(
          createErrorResponse('Yêu cầu hỗ trợ đã đóng ở chế độ chỉ đọc nên không thể chấm lại bài qua hồ sơ này.', 409, traceId),
          HttpStatus.CONFLICT,
        );
      }
    }
    if (!attemptId || !idempotencyKey || typeof reason !== 'string' || reason.trim().length < 5) {
      throw new HttpException(
        createErrorResponse('attemptId, idempotencyKey and reason are required for regrading', 400, traceId),
        HttpStatus.BAD_REQUEST,
      );
    }
    return this.assessmentService.regradeAttemptInternal(attemptId, traceId, {
      actorId,
      reason: reason.trim(),
      idempotencyKey,
    });
  }
}
