import { Injectable, HttpException, HttpStatus } from '@nestjs/common';
import { createSuccessResponse, createErrorResponse } from '@lms/types';
import { logger } from '@lms/logger';
import { PrismaService } from '../../prisma/prisma.service.js';
import { lockAssessmentAttempt } from './assessment-attempt-lock.js';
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
    const outcome = await this.prisma.$transaction(async (tx) => {
      const lockedReference = await lockAssessmentAttempt(tx, attemptId);
      if (!lockedReference) {
        throw new HttpException(createErrorResponse('Attempt not found', 404), HttpStatus.NOT_FOUND);
      }
      const attempt = await tx.assessmentAttempt.findUnique({
        where: { id: attemptId },
        include: {
          enrollment: { select: { userId: true, revokedAt: true } },
          assessmentVersion: { include: { items: true } },
          answers: true,
        },
      });
      if (!attempt) {
        throw new HttpException(createErrorResponse('Attempt not found', 404), HttpStatus.NOT_FOUND);
      }
      if (attempt.enrollmentId !== lockedReference.enrollmentId) {
        throw new HttpException(createErrorResponse('Attempt enrollment changed', 409), HttpStatus.CONFLICT);
      }

      if (gradedBy === 'SYSTEM_DETERMINISTIC') {
        if (attempt.enrollment.revokedAt && !attempt.submittedAt) {
          throw new HttpException(createErrorResponse('Enrollment access has been revoked', 403), HttpStatus.FORBIDDEN);
        }
        if (!attempt.submittedAt) {
          throw new HttpException(createErrorResponse('A verified submission is required before grading', 409), HttpStatus.CONFLICT);
        }
      }

      const lastDecision = await tx.gradingDecision.findFirst({
        where: { attemptId },
        orderBy: { gradedAt: 'desc' },
      });
      if (gradedBy === 'SYSTEM_DETERMINISTIC' && lastDecision) {
        if (attempt.status === 'SUBMITTED') {
          await tx.assessmentAttempt.update({
            where: { id: attemptId },
            data: {
              status: 'GRADED',
              scoreEarned: lastDecision.scoreEarned,
              totalPoints: lastDecision.totalPoints,
              percentage: lastDecision.percentage,
              isPassed: lastDecision.isPassed,
            },
          });
        }
        return { decision: lastDecision, created: false };
      }
      if (gradedBy === 'SYSTEM_DETERMINISTIC' && attempt.status !== 'SUBMITTED') {
        throw new HttpException(
          createErrorResponse(`Cannot grade attempt with status ${attempt.status}`, 400),
          HttpStatus.BAD_REQUEST,
        );
      }

      const answerSnapshot = gradedBy === 'SYSTEM_DETERMINISTIC'
        ? attempt.answers.map((answer) => ({ itemKey: answer.itemKey, selectedKey: answer.selectedKey }))
        : answers;
      const answersMap = new Map(answerSnapshot.map((answer) => [answer.itemKey, answer.selectedKey]));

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
          maxPoints: item.points,
          rationale: item.rationale,
        });
      }

      const percentage = totalPoints > 0 ? Math.round((scoreEarned / totalPoints) * 100) : 0;
      const isPassed = totalPoints > 0 ? percentage >= attempt.assessmentVersion.passScore : false;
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

      if (attempt.assessmentVersion.purpose === 'KNOWLEDGE_CHECK') {
        // A learner's next knowledge-check attempt is a new decision about
        // the same published definition. Keep the old evidence for audit,
        // but link the new decision to the currently effective one even when
        // it belongs to a different attempt. Without this chain a normal
        // retry can leave an old PASS and a new FAIL both active, producing a
        // misleading conflict in the learning state.
        const priorEvidence = await tx.objectiveAssessmentEvidence.findFirst({
          where: {
            userId: attempt.enrollment.userId,
            assessmentVersionId: attempt.assessmentVersion.id,
            purpose: attempt.assessmentVersion.purpose,
            status: 'ACTIVE',
          },
          orderBy: { createdAt: 'desc' },
          select: { id: true },
        });
        if (priorEvidence) {
          await tx.objectiveAssessmentEvidence.update({
            where: { id: priorEvidence.id },
            data: { status: 'SUPERSEDED' },
          });
        }
        await tx.objectiveAssessmentEvidence.create({
          data: {
            userId: attempt.enrollment.userId,
            attemptId,
            assessmentVersionId: attempt.assessmentVersion.id,
            gradingDecisionId: decision.id,
            purpose: attempt.assessmentVersion.purpose,
            status: 'ACTIVE',
            conceptKeys: (attempt.assessmentVersion.conceptKeys ?? []) as any,
            skillKeys: (attempt.assessmentVersion.skillKeys ?? []) as any,
            definitionVersion: attempt.assessmentVersion.definitionVersion,
            scoreEarned,
            totalPoints,
            percentage,
            isPassed,
            provenance: {
              assessmentId: attempt.assessmentVersion.assessmentId,
              assessmentVersionId: attempt.assessmentVersion.id,
              assessmentVersionNumber: attempt.assessmentVersion.versionNumber,
              gradingDecisionId: decision.id,
              itemResults,
              sourceReferences: attempt.assessmentVersion.sourceReferences,
              supersedesEvidenceId: priorEvidence?.id ?? null,
            } as any,
            supersedesEvidenceId: priorEvidence?.id ?? null,
          },
        });
      }

      return { decision, created: true };
    });

    const { decision: gradingDecision } = outcome;
    if (outcome.created) {
      logger.info(
        { attemptId, percentage: gradingDecision.percentage, isPassed: gradingDecision.isPassed, gradedBy },
        'Deterministic grading completed',
      );
    }

    return {
      id: gradingDecision.id,
      attemptId: gradingDecision.attemptId,
      totalPoints: gradingDecision.totalPoints,
      scoreEarned: gradingDecision.scoreEarned,
      percentage: gradingDecision.percentage,
      isPassed: gradingDecision.isPassed,
      gradedBy: gradingDecision.gradedBy as any,
      supersedesDecisionId: gradingDecision.supersedesDecisionId,
      itemResults: gradingDecision.itemResults as unknown as ItemGradingResult[],
      gradedAt: gradingDecision.gradedAt.toISOString(),
    };
  }
}
