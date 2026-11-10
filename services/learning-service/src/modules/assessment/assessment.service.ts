import { Injectable, HttpException, HttpStatus, Optional } from '@nestjs/common';
import { createSuccessResponse, createErrorResponse } from '@lms/types';
import { logger } from '@lms/logger';
import { PrismaService } from '../../prisma/prisma.service.js';
import { CompletionService } from '../learning/completion.service.js';
import type {
  SubmitQuizDto,
  QuizHistoryQuery,
  CheckQuizPassedInternalQuery,
} from './assessment.dto.js';

export const QUIZ_PASS_SCORE = 70;

export interface QuizCorrectData {
  question: string;
  options: string[];
  correctIndex: number;
  explanation: string;
}

@Injectable()
export class AssessmentService {
  constructor(
    private readonly prisma: PrismaService,
    @Optional() private readonly completionService?: CompletionService,
  ) {}

  async submitQuiz(body: SubmitQuizDto, userId: string, traceId: string) {
    if (!body?.sessionId || !Array.isArray(body?.answers)) {
      throw new HttpException(
        createErrorResponse('Missing or invalid sessionId or answers', 400, traceId),
        HttpStatus.BAD_REQUEST,
      );
    }
    const { sessionId, answers } = body;

    const result = await this.prisma.$transaction(async (tx) => {
      const session = await tx.assessmentSession.findUnique({ where: { id: sessionId } });
      if (!session) return { error: 'NOT_FOUND', code: 404, message: 'Quiz session not found' };
      if (session.userId !== userId) return { error: 'FORBIDDEN', code: 403, message: 'Forbidden' };
      if (session.status === 'SUBMITTED') return { error: 'ALREADY_SUBMITTED', code: 409, message: 'Quiz đã được nộp rồi.' };
      if (session.status === 'EXPIRED' || session.expiresAt < new Date()) return { error: 'EXPIRED', code: 410, message: 'Quiz đã hết hạn (30 phút). Vui lòng tạo quiz mới.' };
      if (answers.length !== session.totalQ) return { error: 'INVALID_ANSWER_COUNT', code: 400, message: 'Số câu trả lời không khớp với phiên quiz.' };

      const correctData = session.correctData as unknown as QuizCorrectData[];
      let correctCount = 0;
      const results = answers.map((answer, idx) => {
        const correct = correctData[idx]?.correctIndex ?? -1;
        const isCorrect = answer === correct;
        if (isCorrect) correctCount++;
        return {
          questionIndex: idx,
          question: correctData[idx]?.question || '',
          options: correctData[idx]?.options || [],
          selected: answer,
          correct,
          selectedAnswer: correctData[idx]?.options?.[answer] || '',
          correctAnswer: correctData[idx]?.options?.[correct] || '',
          isCorrect,
          explanation: correctData[idx]?.explanation || '',
        };
      });

      const score = Math.round((correctCount / session.totalQ) * 100);
      const passed = score >= QUIZ_PASS_SCORE;

      await tx.assessmentSession.update({
        where: { id: sessionId },
        data: { status: 'SUBMITTED', score, correctQ: correctCount, submittedAt: new Date() },
      });

      logger.info({ userId, sessionId, score, passed, traceId }, 'Assessment quiz submitted');
      return {
        error: null,
        score,
        correctQ: correctCount,
        totalQ: session.totalQ,
        passed,
        results,
        quizType: session.quizType,
        contextSnapshot: session.contextSnapshot,
        qualityReport: session.qualityReport,
      };
    });

    if (result.error) {
      throw new HttpException(createErrorResponse(result.message as string, result.code as number, traceId), result.code as number);
    }

    return createSuccessResponse({
      score: result.score,
      correctQ: result.correctQ,
      totalQ: result.totalQ,
      passed: result.passed,
      passScore: QUIZ_PASS_SCORE,
      results: result.results,
      contextSnapshot: result.contextSnapshot,
      qualityReport: result.qualityReport,
    }, 'Quiz submitted', traceId);
  }

  async getQuizHistory(query: QuizHistoryQuery, userId: string, traceId: string) {
    const courseId = query?.courseId;
    const quizType = query?.quizType;
    const where: Record<string, unknown> = { userId, status: 'SUBMITTED' };
    if (courseId) where.courseId = courseId;
    if (quizType) where.quizType = quizType;

    const history = await this.prisma.assessmentSession.findMany({
      where,
      orderBy: { submittedAt: 'desc' },
      take: 50,
      select: {
        id: true,
        courseId: true,
        lessonId: true,
        quizType: true,
        score: true,
        totalQ: true,
        correctQ: true,
        submittedAt: true,
        createdAt: true,
      },
    });

    return createSuccessResponse({ history }, 'OK', traceId);
  }

  async getLessonQuiz(lessonId: string, userId: string, traceId: string) {
    const session = await this.prisma.assessmentSession.findFirst({
      where: { userId, lessonId, status: 'SUBMITTED' },
      orderBy: { score: 'desc' },
      select: { id: true, score: true, correctQ: true, totalQ: true, submittedAt: true, quizType: true },
    });
    return createSuccessResponse(session, 'OK', traceId);
  }

  async getCourseQuizStatus(courseId: string, userId: string, traceId: string) {
    const sessions = await this.prisma.assessmentSession.findMany({
      where: { userId, courseId, quizType: 'FINAL_COURSE', status: 'SUBMITTED' },
      orderBy: { score: 'desc' },
      select: { id: true, score: true, correctQ: true, totalQ: true, submittedAt: true },
    });
    const bestScore = sessions[0]?.score || 0;
    const passed = bestScore >= QUIZ_PASS_SCORE;
    return createSuccessResponse({
      bestScore,
      passed,
      attemptCount: sessions.length,
      passedAt: passed ? sessions[0]?.submittedAt : null,
    }, 'OK', traceId);
  }

  async checkQuizPassedInternal(query: CheckQuizPassedInternalQuery, traceId: string) {
    const userId = query.userId;
    const courseId = query.courseId;
    const result = await this.evaluateCourseFinalQuiz(userId, courseId);
    return createSuccessResponse(result, 'OK', traceId);
  }

  /**
   * Evaluate directly in-process without any HTTP request
   */
  async evaluateCourseFinalQuiz(userId: string, courseId: string): Promise<{
    passed: boolean;
    bestScore: number;
    attemptCount: number;
  }> {
    const sessions = await this.prisma.assessmentSession.findMany({
      where: { userId, courseId, quizType: 'FINAL_COURSE', status: 'SUBMITTED' },
      select: { score: true },
      orderBy: { score: 'desc' },
    });
    const bestScore = sessions[0]?.score || 0;
    return {
      passed: bestScore >= QUIZ_PASS_SCORE,
      bestScore,
      attemptCount: sessions.length,
    };
  }

  /**
   * Support Case 3: Regrade Attempt Dispute
   */
  async regradeAttemptInternal(
    attemptId: string,
    traceId: string,
    command: { actorId: string; reason: string; idempotencyKey: string },
  ) {
    const priorAudit = await this.prisma.supportActionAudit.findUnique({ where: { idempotencyKey: command.idempotencyKey } });
    const attempt = await this.prisma.assessmentAttempt.findUnique({
      where: { id: attemptId },
      include: {
        answers: true,
        assessmentVersion: {
          include: { items: true },
        },
      },
    });

    if (!attempt) {
      throw new HttpException(
        createErrorResponse('Attempt not found', 404, traceId),
        HttpStatus.NOT_FOUND,
      );
    }

    if (priorAudit) {
      await this.completionService?.reconcileEnrollment(attempt.enrollmentId, traceId);
      return createSuccessResponse(priorAudit.result, 'Command already applied', traceId);
    }

    const { DeterministicGradingService } = await import('./deterministic-grading.service.js');
    const grader = new DeterministicGradingService(this.prisma);
    const answers = attempt.answers.map((a) => ({ itemKey: a.itemKey, selectedKey: a.selectedKey }));
    const result = await grader.gradeAttempt(attemptId, answers, 'INSTRUCTOR_REGRADE');
    await this.prisma.supportActionAudit.create({
      data: {
        actorId: command.actorId,
        action: 'REGRADE_ASSESSMENT',
        resourceType: 'ASSESSMENT_ATTEMPT',
        resourceId: attemptId,
        reason: command.reason,
        idempotencyKey: command.idempotencyKey,
        request: { attemptId },
        result: result as any,
        traceId,
      },
    });
    await this.completionService?.reconcileEnrollment(attempt.enrollmentId, traceId);

    return createSuccessResponse(result, 'Attempt regraded successfully', traceId);
  }
}
