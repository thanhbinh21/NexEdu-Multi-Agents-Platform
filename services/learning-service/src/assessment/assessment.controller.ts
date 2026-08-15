import {
  Controller,
  Post,
  Get,
  HttpCode,
  Param,
  Body,
  Query,
  UseGuards,
  HttpException,
  HttpStatus,
} from '@nestjs/common';
import { AuthGuard, InternalGuard, TraceId, UserId } from '@lms/nestjs-common';
import { createErrorResponse } from '@lms/types';
import { AssessmentService } from './assessment.service.js';
import {
  SubmitQuizDtoSchema,
  QuizHistoryQuerySchema,
  CheckQuizPassedInternalQuerySchema,
  type SubmitQuizDto,
  type QuizHistoryQuery,
  type CheckQuizPassedInternalQuery,
} from './assessment.dto.js';

@Controller(['api/quiz', 'ai/api/quiz'])
@UseGuards(AuthGuard)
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

@Controller(['internal/quiz', 'ai/internal/quiz'])
@UseGuards(InternalGuard)
export class InternalAssessmentQuizController {
  constructor(private readonly assessmentService: AssessmentService) {}

  @Get('check')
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
}

