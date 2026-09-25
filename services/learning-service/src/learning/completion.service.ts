import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import type { CompletionPolicySnapshot } from '@lms/types';
import type { Prisma } from '../generated/prisma/index.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { getCourseVersionById } from '../lib/course-client.js';
import { enqueueCertificateIssuedOutbox, enqueueCompletionDecidedOutbox } from '../lib/outbox.js';
import { evaluateCourseCompletion, generateCertificateNumber } from './completion-evaluator.js';
import { getUserDisplayName } from '../lib/auth-client.js';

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
    const [lessonEvidence, passedAttempts, recipientName] = await Promise.all([
      this.prisma.lessonCompletionEvidence.findMany({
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
      this.prisma.assessmentAttempt.findMany({
        where: {
          enrollmentId,
          isPassed: true,
          assessmentVersionId: { in: policy.requiredAssessmentKeys },
          // Enforce minPassScore khi policy yêu cầu — isPassed từ grader có thể dùng
          // passScore của AssessmentVersion, không phải policy.minPassScore của Course.
          // Filter thêm để đảm bảo score đáp ứng ngưỡng Course đã công bố.
          ...(policy.minPassScore !== undefined && policy.minPassScore !== null
            ? { percentage: { gte: policy.minPassScore } }
            : {}),
        },
        select: { assessmentVersionId: true },
      }),
      getUserDisplayName(enrollment.userId),
    ]);

    const evaluated = evaluateCourseCompletion({
      enrollmentId,
      courseId: enrollment.courseId,
      courseVersionId: enrollment.courseVersionId,
      policy,
      completedLessonKeys: lessonEvidence.map((item) => item.stableLessonKey),
      passedAssessmentKeys: passedAttempts.map((item) => item.assessmentVersionId),
    });

    return this.prisma.$transaction(async (tx) => {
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

      await enqueueCompletionDecidedOutbox(tx, {
        enrollment_id: enrollment.id,
        user_id: enrollment.userId,
        course_id: enrollment.courseId,
        course_version_id: enrollment.courseVersionId!,
        outcome: decision.outcome,
        decision_fingerprint: decision.decisionFingerprint,
        evaluated_at: decision.evaluatedAt.toISOString(),
      }, traceId);

      if (decision.outcome !== 'COMPLETED') return { decision, certificate: null };

      let certificate = await tx.certificate.findUnique({
        where: { completionDecisionId: decision.id },
      });
      if (!certificate) {
        await tx.certificate.updateMany({
          where: { enrollmentId, status: 'ISSUED' },
          data: { status: 'SUPERSEDED' },
        });
        certificate = await tx.certificate.create({
          data: {
            certificateNumber: generateCertificateNumber(enrollment.courseId, enrollment.userId, enrollment.courseVersionId!),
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
      }

      await enqueueCertificateIssuedOutbox(tx, {
        certificate_number: certificate.certificateNumber,
        user_id: enrollment.userId,
        course_id: enrollment.courseId,
        course_version_id: enrollment.courseVersionId!,
        enrollment_id: enrollment.id,
        completion_decision_id: decision.id,
        issued_at: certificate.issuedAt.toISOString(),
      }, traceId);

      return { decision, certificate };
    });
  }
}
