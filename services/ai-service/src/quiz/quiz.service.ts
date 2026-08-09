import { Injectable, HttpException, HttpStatus } from '@nestjs/common';
import { z } from 'zod';
import { createSuccessResponse, createErrorResponse } from '@lms/types';
import { logger } from '../lib/logger';
import { PrismaService } from '../prisma/prisma.service';

const QUIZ_PASS_SCORE = 70;

interface QuizCorrectData {
  question: string;
  options: string[];
  correctIndex: number;
  explanation: string;
}

const submitQuizSchema = z.object({
  sessionId: z.string().uuid(),
  answers: z.array(z.number().int().min(0).max(3)).min(3).max(20),
});

@Injectable()
export class QuizService {
  constructor(private readonly prisma: PrismaService) {}

  async submitQuiz(body: any, userId: string, traceId: string) {
    const parsed = submitQuizSchema.safeParse(body);
    if (!parsed.success) {
      throw new HttpException(createErrorResponse(parsed.error.errors[0].message, 400, traceId), HttpStatus.BAD_REQUEST);
    }

    const { sessionId, answers } = parsed.data;

    const result = await this.prisma.$transaction(async (tx) => {
      const session = await tx.aiQuizSession.findUnique({ where: { id: sessionId } });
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
          questionIndex: idx, question: correctData[idx]?.question || '',
          options: correctData[idx]?.options || [], selected: answer, correct,
          selectedAnswer: correctData[idx]?.options?.[answer] || '',
          correctAnswer: correctData[idx]?.options?.[correct] || '',
          isCorrect, explanation: correctData[idx]?.explanation || '',
        };
      });

      const score = Math.round((correctCount / session.totalQ) * 100);
      const passed = score >= QUIZ_PASS_SCORE;

      await tx.aiQuizSession.update({
        where: { id: sessionId },
        data: { status: 'SUBMITTED', score, correctQ: correctCount, submittedAt: new Date() },
      });

      logger.info({ userId, sessionId, score, passed, traceId }, 'Quiz submitted');
      return {
        error: null, score, correctQ: correctCount, totalQ: session.totalQ, passed, results,
        quizType: session.quizType, contextSnapshot: session.contextSnapshot, qualityReport: session.qualityReport,
      };
    });

    if (result.error) {
      throw new HttpException(createErrorResponse(result.message as string, result.code as number, traceId), result.code as number);
    }

    return createSuccessResponse({
      score: result.score, correctQ: result.correctQ, totalQ: result.totalQ, passed: result.passed,
      passScore: QUIZ_PASS_SCORE, results: result.results,
      contextSnapshot: result.contextSnapshot, qualityReport: result.qualityReport,
    }, 'Quiz submitted', traceId);
  }

  async getQuizHistory(query: any, userId: string, traceId: string) {
    const courseId = query.courseId as string | undefined;
    const quizType = query.quizType as string | undefined;
    const where: Record<string, unknown> = { userId, status: 'SUBMITTED' };
    if (courseId) where.courseId = courseId;
    if (quizType) where.quizType = quizType;

    const history = await this.prisma.aiQuizSession.findMany({
      where, orderBy: { submittedAt: 'desc' }, take: 50,
      select: { id: true, courseId: true, lessonId: true, quizType: true, score: true, totalQ: true, correctQ: true, submittedAt: true, createdAt: true },
    });

    return createSuccessResponse({ history }, 'OK', traceId);
  }

  async getLessonQuiz(lessonId: string, userId: string, traceId: string) {
    const session = await this.prisma.aiQuizSession.findFirst({
      where: { userId, lessonId, status: 'SUBMITTED' },
      orderBy: { score: 'desc' },
      select: { id: true, score: true, correctQ: true, totalQ: true, submittedAt: true, quizType: true },
    });
    return createSuccessResponse(session, 'OK', traceId);
  }

  async getCourseQuizStatus(courseId: string, userId: string, traceId: string) {
    const sessions = await this.prisma.aiQuizSession.findMany({
      where: { userId, courseId, quizType: 'FINAL_COURSE', status: 'SUBMITTED' },
      orderBy: { score: 'desc' },
      select: { id: true, score: true, correctQ: true, totalQ: true, submittedAt: true },
    });
    const bestScore = sessions[0]?.score || 0;
    const passed = bestScore >= QUIZ_PASS_SCORE;
    return createSuccessResponse({
      bestScore, passed, attemptCount: sessions.length,
      passedAt: passed ? sessions[0]?.submittedAt : null,
    }, 'OK', traceId);
  }

  async checkQuizPassedInternal(query: any, traceId: string) {
    const userId = query.userId as string;
    const courseId = query.courseId as string;
    if (!userId || !courseId) {
      throw new HttpException(createErrorResponse('userId and courseId are required', 400, traceId), HttpStatus.BAD_REQUEST);
    }
    const sessions = await this.prisma.aiQuizSession.findMany({
      where: { userId, courseId, quizType: 'FINAL_COURSE', status: 'SUBMITTED' },
      select: { score: true }, orderBy: { score: 'desc' },
    });
    const bestScore = sessions[0]?.score || 0;
    return createSuccessResponse({ passed: bestScore >= QUIZ_PASS_SCORE, bestScore, attemptCount: sessions.length }, 'OK', traceId);
  }
}
