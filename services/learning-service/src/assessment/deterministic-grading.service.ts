import { Injectable, HttpException, HttpStatus } from '@nestjs/common';
import { createSuccessResponse, createErrorResponse } from '@lms/types';
import { logger } from '@lms/logger';
import { PrismaService } from '../prisma/prisma.service.js';
import type { ItemGradingResult, GradingDecisionDto } from '@lms/types';

export interface GradeAttemptInput {
  attemptId: string;
  answers: Array<{ itemKey: string; selectedKey: string }>;
}

@Injectable()
export class DeterministicGradingService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Deterministically grades an attempt against the immutable AssessmentItemVersion snapshot.
   */
  async gradeAttempt(
    attemptId: string,
    answers: Array<{ itemKey: string; selectedKey: string }>,
    gradedBy: 'SYSTEM_DETERMINISTIC' | 'INSTRUCTOR_REGRADE' = 'SYSTEM_DETERMINISTIC',
  ): Promise<GradingDecisionDto> {
    const attempt = await this.prisma.assessmentAttempt.findUnique({
      where: { id: attemptId },
      include: {
        assessmentVersion: {
          include: {
            items: true,
          },
        },
      },
    });

    if (!attempt) {
      throw new HttpException(
        createErrorResponse('Attempt not found', 404),
        HttpStatus.NOT_FOUND,
      );
    }

    if (gradedBy === 'SYSTEM_DETERMINISTIC' && attempt.status !== 'SUBMITTED') {
      throw new HttpException(
        createErrorResponse(`Cannot grade attempt with status ${attempt.status}`, 400),
        HttpStatus.BAD_REQUEST,
      );
    }

    const answersMap = new Map(answers.map((a) => [a.itemKey, a.selectedKey]));

    let totalPoints = 0;
    let scoreEarned = 0;
    const itemResults: ItemGradingResult[] = [];

    for (const item of attempt.assessmentVersion.items) {
      totalPoints += item.points;
      const selected = answersMap.get(item.itemKey) || '';
      const isCorrect = selected === item.correctKey;
      const pointsEarned = isCorrect ? item.points : 0;
      scoreEarned += pointsEarned;

      itemResults.push({
        itemKey: item.itemKey,
        selectedKey: selected,
        isCorrect,
        pointsEarned,
        rationale: item.rationale,
      });
    }

    const percentage = totalPoints > 0 ? Math.round((scoreEarned / totalPoints) * 100) : 0;
    const isPassed = totalPoints > 0 ? percentage >= attempt.assessmentVersion.passScore : false;

    const gradingDecision = await this.prisma.$transaction(async (tx) => {
      const lastDecision = await tx.gradingDecision.findFirst({
        where: { attemptId },
        orderBy: { gradedAt: 'desc' },
        select: { id: true },
      });

      const decision = await tx.gradingDecision.create({
        data: {
          attemptId,
          totalPoints,
          scoreEarned,
          percentage,
          isPassed,
          gradedBy,
          supersedesDecisionId: lastDecision?.id ?? null,
          itemResults: itemResults as any,
        },
      });

      await tx.assessmentAttempt.update({
        where: { id: attemptId },
        data: {
          status: 'GRADED',
          scoreEarned,
          totalPoints,
          percentage,
          isPassed,
          submittedAt: attempt.submittedAt ?? new Date(),
        },
      });

      return decision;
    });

    logger.info(
      { attemptId, percentage, isPassed, gradedBy },
      'Deterministic grading completed',
    );

    return {
      id: gradingDecision.id,
      attemptId: gradingDecision.attemptId,
      totalPoints: gradingDecision.totalPoints,
      scoreEarned: gradingDecision.scoreEarned,
      percentage: gradingDecision.percentage,
      isPassed: gradingDecision.isPassed,
      gradedBy: gradingDecision.gradedBy as any,
      supersedesDecisionId: gradingDecision.supersedesDecisionId,
      itemResults: itemResults,
      gradedAt: gradingDecision.gradedAt.toISOString(),
    };
  }
}
