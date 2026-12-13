import {
  ConflictException,
  BadRequestException,
  ForbiddenException,
  GoneException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { getCourseById, getCourseVersionById } from '../../infrastructure/clients/course-client.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import { CompletionService } from '../learning/completion.service.js';
import { DeterministicGradingService } from './deterministic-grading.service.js';
import { lockAssessmentAttempt } from './assessment-attempt-lock.js';
import type { CreateAssessmentDto, SaveAssessmentAnswerDto, UpdateAssessmentDraftDto } from './assessment.dto.js';
import { recordLearningJourneyEvent } from '../measurement/learning-journey.js';

@Injectable()
export class AssessmentAttemptService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly grader: DeterministicGradingService,
    private readonly completionService: CompletionService,
  ) {}

  async createAssessment(userId: string, userRole: string, input: CreateAssessmentDto) {
    const course = await getCourseById(input.courseId);
    if (!course) throw new NotFoundException('Course not found');
    if (userRole.toLowerCase() !== 'admin' && course.instructorId !== userId) {
      throw new ForbiddenException('Only the course owner can author this assessment');
    }

    return this.prisma.assessment.create({
      data: {
        courseId: input.courseId,
        scope: input.scope,
        lessonId: input.lessonId ?? null,
        versions: {
          create: {
            versionNumber: 1,
            status: 'DRAFT',
            purpose: input.purpose,
            contentUnitKey: input.contentUnitKey ?? null,
            conceptKeys: input.conceptKeys,
            skillKeys: input.skillKeys,
            definitionVersion: input.definitionVersion,
            sourceReferences: input.sourceReferences,
            title: input.title,
            description: input.description,
            passScore: input.passScore,
            attemptLimit: input.attemptLimit,
            retryDelaySec: input.retryDelaySec,
            timeLimitSec: input.timeLimitSec,
            feedbackPolicy: input.feedbackPolicy,
            items: {
              create: input.items.map((item, order) => ({ ...item, order })),
            },
          },
        },
      },
      include: { versions: { include: { items: true } } },
    });
  }

  async listPublishedAssessmentReferences(userId: string, userRole: string, courseId: string) {
    const course = await getCourseById(courseId);
    if (!course) throw new NotFoundException('Course not found');
    if (userRole.toLowerCase() !== 'admin' && course.instructorId !== userId) {
      throw new ForbiddenException('Only the course owner can select assessment references');
    }

    return this.prisma.assessmentVersion.findMany({
      where: { status: 'PUBLISHED', assessment: { courseId } },
      orderBy: [{ updatedAt: 'desc' }, { versionNumber: 'desc' }],
      select: {
        id: true,
        assessmentId: true,
        versionNumber: true,
        status: true,
        purpose: true,
        contentUnitKey: true,
        title: true,
        definitionVersion: true,
        assessment: { select: { courseId: true } },
        items: { orderBy: { order: 'asc' }, select: { itemKey: true } },
      },
    });
  }

  async listAssessmentDrafts(userId: string, userRole: string, courseId: string) {
    const course = await getCourseById(courseId);
    if (!course) throw new NotFoundException('Course not found');
    if (userRole.toLowerCase() !== 'admin' && course.instructorId !== userId) {
      throw new ForbiddenException('Only the course owner can load assessment drafts');
    }

    return this.prisma.assessment.findMany({
      where: { courseId, versions: { some: { status: 'DRAFT' } } },
      orderBy: { updatedAt: 'desc' },
      include: {
        versions: {
          where: { status: 'DRAFT' },
          orderBy: { versionNumber: 'desc' },
          take: 1,
          include: { items: { orderBy: { order: 'asc' } } },
        },
      },
    });
  }

  async updateAssessmentDraft(userId: string, userRole: string, assessmentId: string, input: UpdateAssessmentDraftDto) {
    const assessment = await this.prisma.assessment.findUnique({
      where: { id: assessmentId },
      select: { id: true, courseId: true },
    });
    if (!assessment) throw new NotFoundException('Assessment not found');
    const course = await getCourseById(assessment.courseId);
    if (!course) throw new NotFoundException('Course not found');
    if (userRole.toLowerCase() !== 'admin' && course.instructorId !== userId) {
      throw new ForbiddenException('Only the course owner can update this assessment');
    }

    const draft = await this.prisma.assessmentVersion.findFirst({
      where: { assessmentId, status: 'DRAFT' },
      orderBy: { versionNumber: 'desc' },
      select: { id: true },
    });
    if (!draft) throw new ConflictException('No editable draft assessment version is available');

    const updatedAt = new Date(input.expectedUpdatedAt);
    const { expectedUpdatedAt: _expectedUpdatedAt, items, ...content } = input;
    const saved = await this.prisma.$transaction(async (tx) => {
      const changed = await tx.assessmentVersion.updateMany({
        where: { id: draft.id, status: 'DRAFT', updatedAt },
        data: {
          ...content,
          contentUnitKey: content.contentUnitKey ?? null,
          description: content.description ?? null,
          timeLimitSec: content.timeLimitSec ?? null,
        },
      });
      if (changed.count !== 1) return null;

      await tx.assessmentItemVersion.deleteMany({ where: { assessmentVersionId: draft.id } });
      await tx.assessmentItemVersion.createMany({
        data: items.map((item, order) => ({
          assessmentVersionId: draft.id,
          itemKey: item.itemKey,
          order,
          prompt: item.prompt,
          choices: item.choices,
          correctKey: item.correctKey,
          rationale: item.rationale ?? null,
          points: item.points,
        })),
      });

      return tx.assessmentVersion.findUnique({
        where: { id: draft.id },
        include: { items: { orderBy: { order: 'asc' } } },
      });
    });
    if (!saved) {
      throw new ConflictException('Assessment draft changed since it was loaded. Reload before saving again.');
    }
    return saved;
  }

  async publishAssessment(userId: string, userRole: string, assessmentId: string, expectedUpdatedAt: string) {
    if (typeof expectedUpdatedAt !== 'string' || !Number.isFinite(Date.parse(expectedUpdatedAt))) {
      throw new BadRequestException('A valid expectedUpdatedAt revision is required to publish this assessment.');
    }
    const assessment = await this.prisma.assessment.findUnique({
      where: { id: assessmentId },
      include: { versions: { where: { status: { in: ['DRAFT', 'PUBLISHED'] } }, orderBy: { versionNumber: 'desc' }, take: 1, include: { items: true } } },
    });
    if (!assessment) throw new NotFoundException('Assessment not found');
    const course = await getCourseById(assessment.courseId);
    if (!course) throw new NotFoundException('Course not found');
    if (userRole.toLowerCase() !== 'admin' && course.instructorId !== userId) {
      throw new ForbiddenException('Only the course owner can publish this assessment');
    }
    const version = assessment.versions[0];
    if (!version) throw new ConflictException('No assessment version is available');
    if (new Date(expectedUpdatedAt).getTime() !== version.updatedAt.getTime()) {
      throw new ConflictException('Assessment draft changed since it was reviewed. Reload before publishing.');
    }
    if (version.status === 'PUBLISHED') return version;
    if (version.items.length === 0) throw new ConflictException('Assessment must contain at least one item');
    if (version.purpose === 'KNOWLEDGE_CHECK') {
      const conceptKeys = Array.isArray(version.conceptKeys) ? version.conceptKeys : [];
      const skillKeys = Array.isArray(version.skillKeys) ? version.skillKeys : [];
      const references = Array.isArray(version.sourceReferences) ? version.sourceReferences : [];
      if (!version.contentUnitKey || (conceptKeys.length === 0 && skillKeys.length === 0) || !version.definitionVersion || references.length === 0) {
        throw new ConflictException('Knowledge check must have content mapping, definition version and source references');
      }
    }
    const published = await this.prisma.assessmentVersion.updateMany({
      where: { id: version.id, status: 'DRAFT', updatedAt: new Date(expectedUpdatedAt) },
      // Keep the reviewed revision timestamp stable so a repeat of this pinned
      // publish command remains idempotent after the status transition.
      data: { status: 'PUBLISHED', updatedAt: version.updatedAt },
    });
    if (published.count !== 1) {
      const current = await this.prisma.assessmentVersion.findUnique({
        where: { id: version.id },
        include: { items: true },
      });
      if (current?.status === 'PUBLISHED' && current.updatedAt.getTime() === version.updatedAt.getTime()) return current;
      throw new ConflictException('Assessment draft changed before publish. Reload readiness and try again.');
    }
    return this.prisma.assessmentVersion.findUnique({ where: { id: version.id }, include: { items: true } });
  }

  async getAssessmentVersionInternal(assessmentVersionId: string) {
    const version = await this.prisma.assessmentVersion.findUnique({
      where: { id: assessmentVersionId },
      include: { assessment: true, items: { orderBy: { order: 'asc' }, select: { itemKey: true } } },
    });
    if (!version) {
      throw new NotFoundException('Assessment version not found');
    }
    return {
      id: version.id,
      assessmentId: version.assessmentId,
      courseId: version.assessment.courseId,
      status: version.status,
      passScore: version.passScore,
      attemptLimit: version.attemptLimit,
      timeLimitSec: version.timeLimitSec,
      versionNumber: version.versionNumber,
      purpose: version.purpose,
      contentUnitKey: version.contentUnitKey,
      conceptKeys: version.conceptKeys,
      skillKeys: version.skillKeys,
      definitionVersion: version.definitionVersion,
      sourceReferences: version.sourceReferences,
      itemKeys: version.items.map((item) => item.itemKey),
    };
  }

  async listKnowledgeChecks(userId: string, courseId: string, contentUnitKey: string) {
    const enrollment = await this.prisma.enrollment.findUnique({
      where: { userId_courseId: { userId, courseId } },
      select: { id: true, revokedAt: true },
    });
    if (!enrollment) throw new ForbiddenException('Enrollment is required');
    if (enrollment.revokedAt) throw new ForbiddenException('Enrollment access has been revoked');

    const versions = await this.prisma.assessmentVersion.findMany({
      where: {
        status: 'PUBLISHED',
        purpose: 'KNOWLEDGE_CHECK',
        contentUnitKey,
        assessment: { courseId },
      },
      orderBy: [{ contentUnitKey: 'asc' }, { versionNumber: 'desc' }],
      include: { assessment: true },
    });
    return versions.map((version) => ({
      id: version.id,
      assessmentId: version.assessmentId,
      title: version.title,
      description: version.description,
      contentUnitKey: version.contentUnitKey,
      conceptKeys: version.conceptKeys,
      skillKeys: version.skillKeys,
      definitionVersion: version.definitionVersion,
      sourceReferences: version.sourceReferences,
      feedbackPolicy: version.feedbackPolicy,
    }));
  }

  async startAttempt(userId: string, assessmentVersionId: string, retryFailedAttempt = false) {
    const version = await this.prisma.assessmentVersion.findUnique({
      where: { id: assessmentVersionId },
      include: { assessment: true, items: { orderBy: { order: 'asc' } } },
    });
    if (!version || version.status !== 'PUBLISHED') throw new NotFoundException('Published assessment version not found');

    const enrollment = await this.prisma.enrollment.findUnique({
      where: { userId_courseId: { userId, courseId: version.assessment.courseId } },
    });
    if (!enrollment) throw new ForbiddenException('Enrollment is required');
    if (enrollment.revokedAt) throw new ForbiddenException('Enrollment access has been revoked');
    if (version.purpose !== 'KNOWLEDGE_CHECK') {
      if (!enrollment.courseVersionId) throw new ConflictException('Enrollment has not been pinned to a course version');
      const courseVersion = await getCourseVersionById(enrollment.courseVersionId);
      if (!courseVersion || courseVersion.courseId !== enrollment.courseId) {
        throw new ConflictException('Pinned course version is unavailable');
      }
      if (!courseVersion.completionPolicy.requiredAssessmentKeys.includes(version.id)) {
        throw new ConflictException('Assessment is not bound to the pinned course version');
      }
    }

    const start = await this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM "enrollments" WHERE id = ${enrollment.id} FOR UPDATE`;
      const currentEnrollment = await tx.enrollment.findUnique({ where: { id: enrollment.id } });
      if (!currentEnrollment || currentEnrollment.userId !== userId) throw new ForbiddenException('Enrollment is required');
      if (currentEnrollment.revokedAt) throw new ForbiddenException('Enrollment access has been revoked');
      if (currentEnrollment.courseVersionId !== enrollment.courseVersionId) {
        throw new ConflictException('Enrollment course version changed while opening the assessment');
      }

      const where = { enrollmentId: currentEnrollment.id, assessmentVersionId };
      const [previousAttempts, latest] = await Promise.all([
        tx.assessmentAttempt.count({ where }),
        tx.assessmentAttempt.findFirst({ where, orderBy: { createdAt: 'desc' } }),
      ]);
      if (latest && ['CREATED', 'IN_PROGRESS'].includes(latest.status)) return { kind: 'existing' as const, attemptId: latest.id };
      if (latest?.status === 'SUBMITTED') return { kind: 'submitted' as const, attemptId: latest.id };
      if (latest?.status === 'GRADED' && !retryFailedAttempt) return { kind: 'graded' as const, attemptId: latest.id };
      if (retryFailedAttempt && (!latest || latest.status !== 'GRADED')) {
        throw new ConflictException('Only a graded attempt can be retried');
      }
      if (previousAttempts >= version.attemptLimit) throw new ConflictException('Attempt limit reached');
      if (latest && version.retryDelaySec > 0) {
        const retryAt = new Date(latest.createdAt.getTime() + version.retryDelaySec * 1000);
        if (retryAt > new Date()) throw new ConflictException('Retry is not available yet');
      }

      const startedAt = new Date();
      const attempt = await tx.assessmentAttempt.create({
        data: {
          enrollmentId: currentEnrollment.id,
          assessmentVersionId,
          attemptNumber: previousAttempts + 1,
          status: 'IN_PROGRESS',
          startedAt,
          expiresAt: version.timeLimitSec ? new Date(startedAt.getTime() + version.timeLimitSec * 1000) : null,
        },
      });
      return { kind: 'created' as const, attempt, startedAt, currentEnrollment };
    });

    if (start.kind === 'submitted' || start.kind === 'graded') {
      return this.submitAttempt(userId, start.attemptId, '');
    }
    if (start.kind === 'existing') return this.getAttempt(userId, start.attemptId);

    const { attempt, startedAt, currentEnrollment } = start;
    if ((this.prisma as any).learningJourneyEvent) {
      await recordLearningJourneyEvent(this.prisma, {
        userId,
        eventType: 'PRACTICE_STARTED',
        entityType: 'ASSESSMENT_ATTEMPT',
        entityId: attempt.id,
        dedupeKey: `${attempt.id}:PRACTICE_STARTED`,
        occurredAt: startedAt,
        metadata: { enrollmentId: currentEnrollment.id, courseId: currentEnrollment.courseId, requiresAssessment: true },
      });
    }
    return {
      attempt,
      assessment: {
        id: version.id,
        title: version.title,
        description: version.description,
        feedbackPolicy: version.feedbackPolicy,
        purpose: version.purpose,
        contentUnitKey: version.contentUnitKey,
        conceptKeys: version.conceptKeys,
        skillKeys: version.skillKeys,
        definitionVersion: version.definitionVersion,
      },
      items: version.items.map(({ correctKey: _correctKey, rationale: _rationale, ...item }) => item),
    };
  }

  async saveAnswer(userId: string, attemptId: string, input: SaveAssessmentAnswerDto) {
    const result = await this.prisma.$transaction(async (tx) => {
      const reference = await lockAssessmentAttempt(tx, attemptId);
      if (!reference) throw new NotFoundException('Attempt not found');
      const attempt = await tx.assessmentAttempt.findUnique({
        where: { id: attemptId },
        include: { enrollment: true, assessmentVersion: { include: { items: true } } },
      });
      if (!attempt) throw new NotFoundException('Attempt not found');
      if (attempt.enrollmentId !== reference.enrollmentId) throw new ConflictException('Attempt enrollment changed');
      if (attempt.enrollment.userId !== userId) throw new ForbiddenException('Attempt does not belong to the current user');
      if (attempt.enrollment.revokedAt) throw new ForbiddenException('Enrollment access has been revoked');
      if (!['CREATED', 'IN_PROGRESS'].includes(attempt.status)) throw new ConflictException('Attempt is no longer editable');
      const now = new Date();
      if (attempt.expiresAt && attempt.expiresAt <= now) {
        await tx.assessmentAttempt.updateMany({
          where: { id: attemptId, status: { in: ['CREATED', 'IN_PROGRESS'] }, expiresAt: { lte: now } },
          data: { status: 'EXPIRED' },
        });
        return { expired: true as const };
      }
      const item = attempt.assessmentVersion.items.find((candidate) => candidate.itemKey === input.itemKey);
      if (!item) throw new NotFoundException('Assessment item not found');
      const choices = item.choices as Array<{ key: string }>;
      if (!choices.some((choice) => choice.key === input.selectedKey)) throw new ConflictException('Selected choice is invalid');

      const existing = await tx.attemptAnswer.findUnique({
        where: { attemptId_itemKey: { attemptId, itemKey: input.itemKey } },
      });
      if (existing && existing.revision !== input.revision) throw new ConflictException('Answer revision conflict');
      if (!existing && input.revision !== 0) throw new ConflictException('New answer revision must be 0');
      const answer = existing
        ? await tx.attemptAnswer.update({
          where: { attemptId_itemKey: { attemptId, itemKey: input.itemKey } },
          data: { selectedKey: input.selectedKey, revision: { increment: 1 }, savedAt: now },
        })
        : await tx.attemptAnswer.create({
          data: { attemptId, itemKey: input.itemKey, selectedKey: input.selectedKey, revision: 1 },
        });
      return { expired: false as const, answer };
    });
    if (result.expired) throw new GoneException('Attempt has expired');
    return result.answer;
  }

  async submitAttempt(userId: string, attemptId: string, traceId: string) {
    const result = await this.prisma.$transaction(async (tx) => {
      const reference = await lockAssessmentAttempt(tx, attemptId);
      if (!reference) throw new NotFoundException('Attempt not found');
      const attempt = await tx.assessmentAttempt.findUnique({
        where: { id: attemptId },
        include: {
          enrollment: true,
          assessmentVersion: { include: { items: true } },
          answers: true,
          gradingDecisions: { orderBy: { gradedAt: 'desc' }, take: 1 },
        },
      });
      if (!attempt) throw new NotFoundException('Attempt not found');
      if (attempt.enrollmentId !== reference.enrollmentId) throw new ConflictException('Attempt enrollment changed');
      if (attempt.enrollment.userId !== userId) throw new ForbiddenException('Attempt does not belong to the current user');
      if (attempt.enrollment.revokedAt) throw new ForbiddenException('Enrollment access has been revoked');
      if (attempt.status === 'GRADED') {
        if (!attempt.gradingDecisions[0]) throw new ConflictException('The assessment result is unavailable');
        return { expired: false as const, attempt, shouldGrade: false as const };
      }
      if (attempt.status === 'SUBMITTED') {
        if (!attempt.submittedAt) throw new ConflictException('Submitted attempt has no verified submission timestamp');
        return { expired: false as const, attempt, shouldGrade: true as const };
      }
      if (!['CREATED', 'IN_PROGRESS'].includes(attempt.status)) throw new ConflictException('Attempt cannot be submitted');
      const now = new Date();
      if (attempt.expiresAt && attempt.expiresAt <= now) {
        await tx.assessmentAttempt.updateMany({
          where: { id: attemptId, status: { in: ['CREATED', 'IN_PROGRESS'] }, expiresAt: { lte: now } },
          data: { status: 'EXPIRED' },
        });
        return { expired: true as const };
      }
      if (attempt.answers.length !== attempt.assessmentVersion.items.length) {
        throw new ConflictException('All assessment items must be answered before submission');
      }
      const submittedAt = new Date();
      const transition = await tx.assessmentAttempt.updateMany({
        where: { id: attemptId, status: { in: ['CREATED', 'IN_PROGRESS'] } },
        data: { status: 'SUBMITTED', submittedAt },
      });
      if (transition.count !== 1) throw new ConflictException('Attempt was submitted concurrently');
      attempt.status = 'SUBMITTED';
      attempt.submittedAt = submittedAt;
      return { expired: false as const, attempt, shouldGrade: true as const };
    });
    if (result.expired) throw new GoneException('Attempt has expired');

    const { attempt, shouldGrade } = result;
    if (shouldGrade) {
      await this.grader.gradeAttempt(attemptId, attempt.answers.map((answer) => ({ itemKey: answer.itemKey, selectedKey: answer.selectedKey })));
    }
    if ((this.prisma as any).learningJourneyEvent) {
      await recordLearningJourneyEvent(this.prisma, {
        userId,
        eventType: 'PRACTICE_SUBMITTED',
        entityType: 'ASSESSMENT_ATTEMPT',
        entityId: attempt.id,
        dedupeKey: `${attempt.id}:PRACTICE_SUBMITTED`,
        occurredAt: attempt.submittedAt ?? new Date(),
        metadata: { enrollmentId: attempt.enrollmentId, courseId: attempt.enrollment.courseId },
      });
    }
    const completion = attempt.assessmentVersion.purpose === 'KNOWLEDGE_CHECK'
      ? null
      : await this.completionService.reconcileEnrollment(attempt.enrollmentId, traceId);
    if (completion?.decision?.outcome === 'COMPLETED' && !completion.isContent && (this.prisma as any).learningJourneyEvent) {
      await recordLearningJourneyEvent(this.prisma, {
        userId,
        eventType: 'COURSE_COMPLETED',
        entityType: 'ENROLLMENT',
        entityId: attempt.enrollmentId,
        dedupeKey: `${attempt.enrollmentId}:COURSE_COMPLETED`,
        metadata: { courseId: attempt.enrollment.courseId },
      });
    }
    return this.getAttempt(userId, attemptId);
  }

  async getAttempt(userId: string, attemptId: string) {
    const attempt = await this.prisma.assessmentAttempt.findUnique({
      where: { id: attemptId },
      include: {
        enrollment: true,
        answers: true,
        assessmentVersion: { include: { items: { orderBy: { order: 'asc' } } } },
        gradingDecisions: { orderBy: { gradedAt: 'desc' }, take: 1, include: { objectiveEvidence: true } },
        objectiveEvidence: { orderBy: { createdAt: 'desc' }, take: 1 },
      },
    });
    if (!attempt) throw new NotFoundException('Attempt not found');
    if (attempt.enrollment.userId !== userId) throw new ForbiddenException('Attempt does not belong to the current user');
    if (attempt.enrollment.revokedAt) throw new ForbiddenException('Enrollment access has been revoked');
    const mayReview = attempt.status === 'GRADED' && (
      attempt.assessmentVersion.feedbackPolicy !== 'AFTER_PASS' || attempt.isPassed === true
    );
    const decision = attempt.gradingDecisions[0] ?? null;
    const latestEvidence = attempt.objectiveEvidence?.[0] ?? null;
    const editable = ['CREATED', 'IN_PROGRESS'].includes(attempt.status);
    return {
      attempt: {
        id: attempt.id, assessmentVersionId: attempt.assessmentVersionId, attemptNumber: attempt.attemptNumber,
        status: attempt.status, percentage: attempt.percentage, isPassed: attempt.isPassed,
        startedAt: attempt.startedAt, submittedAt: attempt.submittedAt, expiresAt: attempt.expiresAt,
      },
      assessment: {
        title: attempt.assessmentVersion.title,
        feedbackPolicy: attempt.assessmentVersion.feedbackPolicy,
        purpose: attempt.assessmentVersion.purpose,
        contentUnitKey: attempt.assessmentVersion.contentUnitKey,
        conceptKeys: attempt.assessmentVersion.conceptKeys,
        skillKeys: attempt.assessmentVersion.skillKeys,
        definitionVersion: attempt.assessmentVersion.definitionVersion,
      },
      items: editable
        ? attempt.assessmentVersion.items.map(({ correctKey: _correctKey, rationale: _rationale, ...item }) => item)
        : undefined,
      answers: attempt.answers,
      review: mayReview ? decision?.itemResults ?? [] : null,
      evidence: latestEvidence
        ? {
            id: latestEvidence.id,
            status: latestEvidence.status,
            gradingDecisionId: latestEvidence.gradingDecisionId,
            assessmentVersionId: latestEvidence.assessmentVersionId,
            purpose: latestEvidence.purpose,
            conceptKeys: latestEvidence.conceptKeys,
            skillKeys: latestEvidence.skillKeys,
            definitionVersion: latestEvidence.definitionVersion,
            provenance: mayReview
              ? latestEvidence.provenance
              : { assessmentVersionId: latestEvidence.assessmentVersionId, definitionVersion: latestEvidence.definitionVersion },
            createdAt: latestEvidence.createdAt,
          }
        : null,
    };
  }
}
