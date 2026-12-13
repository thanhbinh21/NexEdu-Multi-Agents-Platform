import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { CreatorPathCompletion } from './creator-path-completion.js';
import { logger } from '@lms/logger';
import { randomUUID } from 'node:crypto';
import type { CompletionPolicySnapshot } from '@lms/types';
import { isCertificateEligible } from '@lms/types';
import type { Prisma } from '../../generated/prisma/index.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import { getCourseVersionById } from '../../infrastructure/clients/course-client.js';
import { enqueueCertificateIssuedOutbox, enqueueCompletionDecidedOutbox } from '../../infrastructure/messaging/outbox.js';
import { evaluateCourseCompletion, generateCertificateNumber } from './completion-evaluator.js';
import { getUserDisplayName } from '../../infrastructure/clients/auth-client.js';

@Injectable()
export class CompletionService {
  constructor(private readonly prisma: PrismaService) {}

  async reconcileEnrollment(enrollmentId: string, traceId = '') {
    const enrollment = await this.prisma.enrollment.findUnique({ where: { id: enrollmentId } });
    if (!enrollment) throw new NotFoundException('Enrollment not found');
    if (enrollment.revokedAt) throw new ConflictException('Enrollment access has been revoked');
    if (!enrollment.courseVersionId) {
      throw new ConflictException('Enrollment has not been pinned to a course version');
    }

    const version = await getCourseVersionById(enrollment.courseVersionId);
    if (!version || version.courseId !== enrollment.courseId) {
      throw new ConflictException('Pinned course version is unavailable');
    }

    const policy = version.completionPolicy as CompletionPolicySnapshot;
    const versionLessonIds = version.sections.flatMap((section) => section.lessons).map((lesson) => lesson.id);
    const isContent = version.creatorResourceKind === 'CONTENT' || Boolean(version.creatorContentDocument);
    const recipientName = isContent ? null : await getUserDisplayName(enrollment.userId);
    const result = await this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM "enrollments" WHERE id = ${enrollmentId} FOR UPDATE`;
      const currentEnrollment = await tx.enrollment.findUnique({ where: { id: enrollmentId } });
      if (!currentEnrollment) throw new NotFoundException('Enrollment not found');
      if (currentEnrollment.revokedAt) throw new ConflictException('Enrollment access has been revoked');
      if (currentEnrollment.courseVersionId !== enrollment.courseVersionId) {
        throw new ConflictException('Enrollment course version changed during reconciliation');
      }

      // Read mutable evidence after the enrollment lock so concurrent grading and
      // lesson completion serialize with the decision that records their result.
      const [lessonEvidence, passedAttempts] = await Promise.all([
        tx.lessonCompletionEvidence.findMany({
          where: {
            enrollmentId,
            lessonVersionId: { in: versionLessonIds },
            stableLessonKey: { in: policy.requiredLessonKeys },
          },
          select: { lessonVersionId: true, stableLessonKey: true },
        }).then((rows) => rows.filter((row) => (
          versionLessonIds.includes(row.lessonVersionId)
          && policy.requiredLessonKeys.includes(row.stableLessonKey)
        ))),
        tx.assessmentAttempt.findMany({
          where: {
            enrollmentId,
            isPassed: true,
            assessmentVersionId: { in: policy.requiredAssessmentKeys },
            ...(policy.minPassScore !== undefined && policy.minPassScore !== null
              ? { percentage: { gte: policy.minPassScore } }
              : {}),
          },
          select: { assessmentVersionId: true },
        }),
      ]);
      const evaluated = evaluateCourseCompletion({
        enrollmentId,
        courseId: enrollment.courseId,
        courseVersionId: enrollment.courseVersionId!,
        policy,
        completedLessonKeys: lessonEvidence.map((item) => item.stableLessonKey),
        passedAssessmentKeys: passedAttempts.map((item) => item.assessmentVersionId),
      });

      let decision = await tx.completionDecision.findUnique({
        where: { decisionFingerprint: evaluated.decisionFingerprint },
      });
      if (!decision) {
        decision = await tx.completionDecision.create({
          data: {
            enrollmentId,
            courseId: enrollment.courseId,
            courseVersionId: enrollment.courseVersionId!,
            outcome: evaluated.outcome,
            decisionFingerprint: evaluated.decisionFingerprint,
            policySnapshot: policy as unknown as Prisma.InputJsonValue,
            evidenceSummary: {
              completedLessonKeys: evaluated.completedLessonKeys,
              passedAssessmentKeys: evaluated.passedAssessmentKeys,
            } as Prisma.InputJsonValue,
            missingRequirements: evaluated.missingRequirements as Prisma.InputJsonValue,
          },
        });
      }

      // Content decisions are evidence for pinned paths. Only their issued certificates trigger notifications.
      if (isContent) return { decision, certificate: null };

      await enqueueCompletionDecidedOutbox(tx, {
        enrollment_id: enrollment.id,
        user_id: enrollment.userId,
        course_id: enrollment.courseId,
        course_version_id: enrollment.courseVersionId!,
        outcome: decision.outcome,
        decision_fingerprint: decision.decisionFingerprint,
        evaluated_at: decision.evaluatedAt.toISOString(),
      }, traceId);

      // Consumption-only policies never issue or alter historical certificates.
      if (!isCertificateEligible(policy)) return { decision, certificate: null };

      if (decision.outcome !== 'COMPLETED') {
        await tx.certificate.updateMany({
          where: { enrollmentId, status: 'ISSUED' },
          data: {
            status: 'REVOKED',
            revokedAt: new Date(),
            revokeReason: 'Completion requirements are no longer satisfied',
          },
        });
        return { decision, certificate: null };
      }

      let certificate = await tx.certificate.findFirst({
        where: { completionDecisionId: decision.id, status: 'ISSUED' },
        orderBy: [{ issuedAt: 'desc' }, { createdAt: 'desc' }],
      });
      let issuedTransition = false;
      if (!certificate) {
        await tx.certificate.updateMany({
          where: { enrollmentId, status: 'ISSUED' },
          data: { status: 'SUPERSEDED' },
        });
        certificate = await tx.certificate.create({
          data: {
            certificateNumber: generateCertificateNumber(enrollment.courseId, enrollment.userId, `${decision.decisionFingerprint}:${randomUUID()}`),
            userId: enrollment.userId,
            courseId: enrollment.courseId,
            courseVersionId: enrollment.courseVersionId!,
            enrollmentId,
            completionDecisionId: decision.id,
            recipientName: recipientName ?? 'Học viên NexEdu',
            courseTitle: version.title,
            status: 'ISSUED',
          },
        });
        issuedTransition = true;
      }

      if (issuedTransition) {
        await enqueueCertificateIssuedOutbox(tx, {
          certificate_number: certificate.certificateNumber,
          user_id: enrollment.userId,
          course_id: enrollment.courseId,
          course_version_id: enrollment.courseVersionId!,
          enrollment_id: enrollment.id,
          completion_decision_id: decision.id,
          issued_at: certificate.issuedAt.toISOString(),
        }, traceId);
      }

      return { decision, certificate };
    });

    // Reconcile every referencing path after the evidence transaction commits, including when grading finishes last.
    if (isContent && result.decision.outcome === 'COMPLETED') {
      try {
        await new CreatorPathCompletion(this.prisma).reconcile(enrollment.userId, traceId, {
          courseId: enrollment.courseId, courseVersionId: enrollment.courseVersionId,
        });
      } catch {
        logger.warn({ event: 'creator_path_certificate.issue_failed', traceId }, 'Path certificate pending reconciliation');
      }
    }
    return { ...result, isContent };
  }
}
