import {
  Controller,
  Post,
  Get,
  HttpCode,
  Param,
  Body,
  Query,
  UseGuards,
  Res,
} from '@nestjs/common';
import type { Response } from 'express';
import { AuthGuard } from '../common/guards/auth.guard';
import { InternalGuard } from '../common/guards/internal.guard';
import { UserId } from '../common/decorators/user-id.decorator';
import { TraceId } from '../common/decorators/trace-id.decorator';
import { QuizService } from './quiz.service';

@Controller('api/quiz')
@UseGuards(AuthGuard)
export class QuizController {
  constructor(private readonly quizService: QuizService) {}

  @Post('generate')
  @HttpCode(201)
  async generate(
    @Body() body: any,
    @UserId() userId: string,
    @TraceId() traceId: string,
    @Res({ passthrough: true }) res: Response,
  ) {
    const response = await this.quizService.generateQuiz(body, userId, traceId);
    res.status(response.code);
    return response;
  }

  @Post('submit')
  @HttpCode(200)
  async submit(
    @Body() body: any,
    @UserId() userId: string,
    @TraceId() traceId: string,
  ) {
    return this.quizService.submitQuiz(body, userId, traceId);
  }

  @Get('history')
  async getHistory(
    @Query() query: any,
    @UserId() userId: string,
    @TraceId() traceId: string,
  ) {
    return this.quizService.getQuizHistory(query, userId, traceId);
  }

  @Get('lesson/:lessonId')
  async getLessonQuiz(
    @Param('lessonId') lessonId: string,
    @UserId() userId: string,
    @TraceId() traceId: string,
  ) {
    return this.quizService.getLessonQuiz(lessonId, userId, traceId);
  }

  @Get('course/:courseId/status')
  async getCourseQuizStatus(
    @Param('courseId') courseId: string,
    @UserId() userId: string,
    @TraceId() traceId: string,
  ) {
    return this.quizService.getCourseQuizStatus(courseId, userId, traceId);
  }
}

@Controller('internal/quiz')
@UseGuards(InternalGuard)
export class InternalQuizController {
  constructor(private readonly quizService: QuizService) {}

  @Get('check')
  async checkQuizPassed(@Query() query: any, @TraceId() traceId: string) {
    return this.quizService.checkQuizPassedInternal(query, traceId);
  }
}
