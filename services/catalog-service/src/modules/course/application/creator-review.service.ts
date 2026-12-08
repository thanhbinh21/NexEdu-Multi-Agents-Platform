import crypto from 'node:crypto';
import { selectDraftTranscripts } from '../../transcription/transcription-contract.js';
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '../../../generated/prisma/index.js';
import { PrismaService } from '../../../infrastructure/database/prisma.service.js';
import { buildPublishedSnapshot, type PublishCourseVersionInput } from './course-version.service.js';
import { CreatorContentSnapshotSchema } from '../../curriculum/domain/course-version.validator.js';
import { findExistingCreatorCommandReceipt, runCreatorWorkflowCommand } from '../../creator-path/application/creator-workflow-command.js';
import { checkCreatorMutationEligibility } from '../../../infrastructure/clients/auth-client.js';
import { fetchInternalMediaReadiness } from '../../../infrastructure/clients/media-client.js';
import { cacheInvalidate, cacheInvalidatePattern } from '@lms/cache';

async function lockCourseRow(tx: Prisma.TransactionClient, courseId: string) {
  const rows = await tx.$queryRaw<Array<{
    id: string;
    title?: string;
    status?: string;
    instructor_id?: string;
    draft_revision?: number;
    draft_editor_ids?: unknown;
  }>>`SELECT id, title, status, instructor_id, draft_revision, draft_editor_ids FROM courses WHERE id = ${courseId} FOR UPDATE`;
  if (!rows || rows.length === 0) {
    throw new NotFoundException('Course not found');
  }
  return rows[0];
}

async function invalidateCourseCachesForPublish(): Promise<void> {
  await Promise.all([
    cacheInvalidatePattern('cache:courses:list:*'),
    cacheInvalidate('cache:courses:price-range', 'cache:categories:all'),
  ]);
}

type ReviewedMediaReference = {
  mediaAssetId: string;
  type: 'VIDEO' | 'DOCUMENT';
  courseId: string;
  lessonId: string | null;
  uploaderId: string;
  label: string;
};

async function assertReviewedMediaReadiness(references: ReviewedMediaReference[], traceId: string) {
  if (references.length === 0) return;
  const ids = [...new Set(references.map((reference) => reference.mediaAssetId))];
  if (ids.length !== references.length) {
    throw new ConflictException('MEDIA_NOT_READY: Course media references must be unique.');
  }
  const readiness = await fetchInternalMediaReadiness(ids, traceId);
  for (const reference of references) {
    const media = readiness.get(reference.mediaAssetId);
    if (!media || media.type !== reference.type || !['UPLOADED', 'PROCESSED'].includes(media.status)
      || media.accessClass !== 'COURSE_CONTENT' || media.courseId !== reference.courseId
      || media.lessonId !== reference.lessonId || media.uploaderId !== reference.uploaderId) {
      throw new ConflictException(`MEDIA_NOT_READY: ${reference.label} is not ready for this Course.`);
    }
  }
  return readiness;
}

export interface CreateSubmissionInput {
  commandId: string;
  expectedRevision: number;
  expectedSourceFingerprint?: string;
  publishInput: PublishCourseVersionInput;
}

export interface WithdrawSubmissionInput {
  commandId: string;
  expectedRevision?: number;
  reason?: string;
}

export interface ReviewSubmissionInput {
  commandId: string;
  expectedRevision: number;
  sourceFingerprint?: string;
  decision: 'APPROVE' | 'REQUEST_CHANGES' | 'REJECT';
  reason?: string;
}

export interface PublishApprovedInput {
  commandId: string;
  submissionId: string;
  expectedRevision?: number;
  expectedDraftRevision?: number;
  expectedSourceFingerprint?: string;
}

@Injectable()
export class CreatorReviewService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * POST /api/instructor/courses/:id/submissions
   * Freeze draft snapshot, hash sha256, lock draft against direct mutation
   */
  async createSubmission(
    courseId: string,
    actorId: string,
    actorRole: string,
    input: CreateSubmissionInput,
    traceId: string,
  ) {
    const eligibility = await checkCreatorMutationEligibility(actorId, actorRole, traceId);
    if (!eligibility.allowed) {
      throw new ForbiddenException(eligibility.message);
    }

    const existingReceipt = await findExistingCreatorCommandReceipt(
      this.prisma,
      actorId,
      input.commandId,
      {
        operation: 'SUBMIT_COURSE_REVIEW',
        subjectType: 'COURSE',
        subjectId: courseId,
        payload: {
          expectedRevision: input.expectedRevision,
          expectedSourceFingerprint: input.expectedSourceFingerprint,
          publishInput: input.publishInput,
        },
      },
    );
    if (existingReceipt) {
      return { ...existingReceipt.result, replayed: true };
    }

    return runCreatorWorkflowCommand(
      this.prisma,
      {
        actorId,
        commandId: input.commandId,
        operation: 'SUBMIT_COURSE_REVIEW',
        subjectType: 'COURSE',
        subjectId: courseId,
        courseId,
        traceId,
        payload: {
          expectedRevision: input.expectedRevision,
          expectedSourceFingerprint: input.expectedSourceFingerprint,
          publishInput: input.publishInput,
        },
      },
      async (tx: Prisma.TransactionClient) => {
        const locked = await lockCourseRow(tx, courseId);
        if (
          locked.instructor_id &&
          locked.instructor_id !== actorId &&
          actorRole.toLowerCase() !== 'admin'
        ) {
          throw new ForbiddenException('Khong co quyen - khong phai khoa hoc cua ban');
        }

        const activeSub = await tx.courseReviewSubmission?.findFirst({
          where: { courseId, status: { in: ['SUBMITTED', 'APPROVED'] } },
        });
        if (activeSub) {
          throw new ConflictException(
            'SUBMISSION_LOCKED: Khóa học đang có bản gửi duyệt. Vui lòng rút bản gửi trước khi gửi lại.',
          );
        }

        if (
          input.expectedRevision !== undefined &&
          locked.draft_revision !== undefined &&
          locked.draft_revision !== input.expectedRevision
        ) {
          throw new ConflictException(
            `REVISION_CONFLICT: Phiên bản nháp hiện tại (${locked.draft_revision}) không khớp với phiên bản dự kiến (${input.expectedRevision}).`,
          );
        }

        // Load full course with chapters and lessons to compute frozen snapshot
        const fullCourse = await tx.course.findUnique({
          where: { id: courseId },
          include: {
            chapters: {
              where: { draftRemovedAt: null },
              orderBy: { order: 'asc' },
              include: {
                lessons: {
                  where: { draftRemovedAt: null },
                  orderBy: { order: 'asc' },
                  include: {
                    transcripts: {
                      where: {
                        lessonVersionId: null,
                        contentKind: { in: ['VERBATIM_TRANSCRIPT', 'TRANSLATED_TRANSCRIPT'] },
                        status: 'READY',
                        reviewStatus: 'APPROVED',
                      },
                    },
                  },
                },
              },
            },
          },
        });
        if (!fullCourse) throw new NotFoundException('Course not found');

        let snapshot = buildPublishedSnapshot(fullCourse as any, input.publishInput);
        for (const chapter of fullCourse.chapters) {
          for (const lesson of chapter.lessons) {
            // UPLOAD is also the legacy default for text-only ARTICLE lessons.
            // Snapshot construction classifies a lesson with no video reference
            // as ARTICLE and validates that it has usable text content.
            if (lesson.sourceType === 'UPLOAD' && !lesson.mediaAssetId && Boolean(lesson.videoUrl?.trim())) {
              throw new ConflictException(`MEDIA_NOT_READY: Uploaded video lesson "${lesson.title}" has no Media asset reference.`);
            }
          }
        }
        const mediaReferences: ReviewedMediaReference[] = fullCourse.chapters.flatMap((chapter) => chapter.lessons
          .filter((lesson) => lesson.sourceType === 'UPLOAD' && lesson.mediaAssetId)
          .map((lesson) => ({
            mediaAssetId: lesson.mediaAssetId!, type: 'VIDEO', courseId,
            lessonId: lesson.id, uploaderId: fullCourse.instructorId, label: `Video lesson "${lesson.title}"`,
          })));
        for (const resource of snapshot.creatorContent?.resources ?? []) {
          if (resource.mediaAssetId) mediaReferences.push({
            mediaAssetId: resource.mediaAssetId, type: 'DOCUMENT', courseId,
            lessonId: null, uploaderId: fullCourse.instructorId, label: `Creator resource "${resource.key}"`,
          });
        }
        const verifiedMedia = await assertReviewedMediaReadiness(mediaReferences, traceId);
        for (const chapter of fullCourse.chapters) for (const lesson of chapter.lessons) {
          lesson.transcripts = selectDraftTranscripts(lesson, lesson.transcripts).filter(transcript => !transcript.mediaAssetId
            || Boolean(verifiedMedia?.get(lesson.mediaAssetId || '')?.contentSha256
              && transcript.videoHash === verifiedMedia.get(lesson.mediaAssetId || '')?.contentSha256));
        }
        snapshot = buildPublishedSnapshot(fullCourse as any, input.publishInput);
        if (
          input.expectedSourceFingerprint &&
          input.expectedSourceFingerprint !== snapshot.sourceFingerprint
        ) {
          throw new ConflictException(
            'FINGERPRINT_MISMATCH: Dấu vân tay nội dung không khớp với bản đã xác nhận trước.',
          );
        }

        // Check if content is identical to already published or retired version
        const unchanged = await tx.courseVersion.findFirst({
          where: {
            courseId,
            sourceFingerprint: snapshot.sourceFingerprint,
            status: { in: ['PUBLISHED', 'RETIRED'] },
          },
        });
        if (unchanged) {
          throw new ConflictException(
            `CONTENT_UNCHANGED: Nội dung trùng với phiên bản đã ${unchanged.status === 'PUBLISHED' ? 'xuất bản' : 'lưu trữ'}. Không cần gửi duyệt lại.`,
          );
        }

        // Find or create frozen DRAFT courseVersion
        let draftVersion = await tx.courseVersion.findFirst({
          where: {
            courseId,
            sourceFingerprint: snapshot.sourceFingerprint,
            status: 'DRAFT',
          },
        });

        if (!draftVersion) {
          const aggregate = await tx.courseVersion.aggregate({
            where: { courseId },
            _max: { versionNumber: true },
          });
          const nextVersionNumber = (aggregate._max.versionNumber ?? 0) + 1;

          draftVersion = await tx.courseVersion.create({
            data: {
              courseId,
              versionNumber: nextVersionNumber,
              status: 'DRAFT',
              creatorResourceKind: snapshot.creatorResourceKind,
              sourceFingerprint: snapshot.sourceFingerprint,
              definitionQuality: 'NATIVE_V2',
              title: snapshot.title,
              categoryId: snapshot.categoryId,
              description: snapshot.description,
              thumbnail: snapshot.thumbnail,
              price: snapshot.price,
              level: snapshot.level,
              outcomes: snapshot.promise.outcomes,
              targetLearners: snapshot.promise.targetLearners,
              prerequisites: snapshot.promise.prerequisites,
              workload: snapshot.promise.workload,
              workloadBreakdown: snapshot.workloadBreakdown as Prisma.InputJsonValue,
              language: snapshot.promise.language,
              completionSummary: snapshot.promise.completionSummary,
              accessibilitySummary: snapshot.promise.accessibilitySummary,
              completionPolicy: snapshot.completionPolicy as unknown as Prisma.InputJsonValue,
              creatorComposition: (snapshot.creatorComposition as unknown as Prisma.InputJsonValue | undefined) ?? undefined,
              creatorContent: (snapshot.creatorContent as unknown as Prisma.InputJsonValue | undefined) ?? undefined,
              publishedAt: null,
              sections: {
                create: snapshot.sections.map((section) => ({
                  stableSectionKey: section.stableSectionKey,
                  title: section.title,
                  order: section.order,
                  lessons: {
                    create: section.lessons.map((lesson) => ({
                      ...lesson,
                      completionRule: lesson.completionRule as unknown as Prisma.InputJsonValue,
                    })),
                  },
                })),
              },
            },
          });
        }

        // C06: Copy approved verbatim transcripts to lessonTranscript for frozen version
        const createdSections = await tx.sectionVersion.findMany({
          where: { courseVersionId: draftVersion.id },
          include: { lessons: true },
        });

        for (const ch of fullCourse.chapters) {
          for (const les of ch.lessons) {
            if (les.transcripts && les.transcripts.length > 0) {
              const versionLesson = createdSections
                .flatMap((s: { lessons: Array<{ id: string; stableLessonKey: string }> }) => s.lessons)
                .find((vl: { stableLessonKey: string }) => vl.stableLessonKey === `lesson:${les.id}`);
              if (versionLesson) {
                for (const t of selectDraftTranscripts(les, les.transcripts)) {
                  const existingT = await tx.lessonTranscript.findFirst({
                    where: {
                      lessonVersionId: versionLesson.id,
                      contentKind: t.contentKind,
                      language: t.language,
                      sourceLanguage: t.sourceLanguage,
                    },
                  });
                  if (!existingT) {
                    await tx.lessonTranscript.create({
                      data: {
                        lessonId: les.id,
                        lessonVersionId: versionLesson.id,
                        sourceType: t.sourceType,
                        contentKind: t.contentKind,
                        provider: t.provider,
                        mediaAssetId: t.mediaAssetId,
                        model: t.model,
                        parentTranscriptId: t.parentTranscriptId,
                        language: t.language,
                        sourceLanguage: t.sourceLanguage,
                        status: t.status,
                        reviewStatus: t.reviewStatus,
                        reviewedBy: t.reviewedBy,
                        reviewedAt: t.reviewedAt,
                        fullText: t.fullText,
                        segments: t.segments as Prisma.InputJsonValue,
                        durationSec: t.durationSec,
                        durationExactSec: t.durationExactSec,
                        fileSizeMb: t.fileSizeMb,
                        confidence: t.confidence,
                        contentHash: t.contentHash,
                        videoHash: t.videoHash,
                        jobId: t.jobId,
                        generatedAt: t.generatedAt,
                      },
                    });
                  }
                }
              }
            }
          }
        }

        const currentEditorIds = Array.isArray(locked.draft_editor_ids)
          ? (locked.draft_editor_ids as string[])
          : [];
        const nextEditorIds = currentEditorIds.includes(actorId)
          ? currentEditorIds
          : [...currentEditorIds, actorId];

        const submission = await tx.courseReviewSubmission.create({
          data: {
            id: crypto.randomUUID(),
            courseId,
            courseVersionId: draftVersion.id,
            submittedBy: actorId,
            editorIds: nextEditorIds,
            draftRevision: locked.draft_revision ?? 0,
            sourceFingerprint: snapshot.sourceFingerprint,
            publishInput: input.publishInput as any,
            revision: 1,
            status: 'SUBMITTED',
          },
        });

        await tx.course.update({
          where: { id: courseId },
          data: { draftEditorIds: nextEditorIds },
        });

        return {
          fromState: { status: locked.status, draftRevision: locked.draft_revision },
          toState: {
            submissionId: submission.id,
            status: 'SUBMITTED',
            courseVersionId: draftVersion.id,
          },
          result: {
            submissionId: submission.id,
            courseId,
            courseVersionId: draftVersion.id,
            status: 'SUBMITTED',
            revision: 1,
            sourceFingerprint: snapshot.sourceFingerprint,
            lessonCount: snapshot.sections.reduce((acc, s) => acc + s.lessons.length, 0),
          },
        };
      },
    );
  }

  /**
   * POST /api/instructor/submissions/:id/withdraw
   * Unlock draft if active submission
   */
  async withdrawSubmission(
    submissionId: string,
    actorId: string,
    actorRole: string,
    input: WithdrawSubmissionInput,
    traceId: string,
  ) {
    const existing = await this.prisma.courseReviewSubmission.findUnique({
      where: { id: submissionId },
      include: { course: true },
    });
    if (!existing) throw new NotFoundException('Submission not found');

    const courseId = existing.courseId;
    if (
      existing.submittedBy !== actorId &&
      existing.course.instructorId !== actorId &&
      actorRole.toLowerCase() !== 'admin'
    ) {
      throw new ForbiddenException('Khong co quyen rut ban gui nay');
    }

    const existingReceipt = await findExistingCreatorCommandReceipt(
      this.prisma,
      actorId,
      input.commandId,
      {
        operation: 'WITHDRAW_COURSE_SUBMISSION',
        subjectType: 'SUBMISSION',
        subjectId: submissionId,
        payload: { expectedRevision: input.expectedRevision, reason: input.reason },
      },
    );
    if (existingReceipt) {
      return { ...existingReceipt.result, replayed: true };
    }

    return runCreatorWorkflowCommand(
      this.prisma,
      {
        actorId,
        commandId: input.commandId,
        operation: 'WITHDRAW_COURSE_SUBMISSION',
        subjectType: 'SUBMISSION',
        subjectId: submissionId,
        courseId,
        traceId,
        reason: input.reason,
        payload: { expectedRevision: input.expectedRevision, reason: input.reason },
      },
      async (tx: Prisma.TransactionClient) => {
        await lockCourseRow(tx, courseId);

        const current = await tx.courseReviewSubmission.findUnique({
          where: { id: submissionId },
        });
        if (!current) throw new NotFoundException('Submission not found');

        if (!['SUBMITTED', 'APPROVED'].includes(current.status)) {
          throw new ConflictException(
            `INVALID_STATE: Bản gửi duyệt đang ở trạng thái ${current.status}, không thể rút.`,
          );
        }

        if (input.expectedRevision !== undefined && current.revision !== input.expectedRevision) {
          throw new ConflictException(
            `REVISION_CONFLICT: Phiên bản bản gửi (${current.revision}) không khớp với phiên bản dự kiến (${input.expectedRevision}).`,
          );
        }

        const updated = await tx.courseReviewSubmission.update({
          where: { id: submissionId },
          data: {
            status: 'WITHDRAWN',
            reason: input.reason ?? current.reason,
            revision: { increment: 1 },
          },
        });

        const resObj = {
          submissionId,
          courseId,
          status: 'WITHDRAWN',
          revision: updated.revision,
        };

        return {
          fromState: { status: current.status, revision: current.revision },
          toState: { status: 'WITHDRAWN', revision: updated.revision },
          result: {
            ...resObj,
            result: resObj,
          },
        };
      },
    );
  }

  /**
   * GET /api/admin/course-submissions
   * List submissions pending review
   */
  async listAdminSubmissions(query: {
    page?: number | string;
    limit?: number | string;
    status?: string;
    courseId?: string;
    creatorId?: string;
    search?: string;
  }) {
    const page = Math.max(1, Number(query.page) || 1);
    const limit = Math.min(50, Math.max(1, Number(query.limit) || 20));
    const skip = (page - 1) * limit;

    const where: Prisma.CourseReviewSubmissionWhereInput = {};
    if (query.status && ['SUBMITTED', 'CHANGES_REQUESTED', 'REJECTED', 'APPROVED', 'WITHDRAWN', 'PUBLISHED'].includes(query.status)) {
      where.status = query.status;
    }
    if (query.courseId) where.courseId = query.courseId;
    if (query.creatorId) where.submittedBy = query.creatorId;
    if (query.search) {
      where.course = { title: { contains: query.search, mode: 'insensitive' } };
    }

    const [submissions, total] = await Promise.all([
      this.prisma.courseReviewSubmission.findMany({
        where,
        skip,
        take: limit,
        orderBy: { createdAt: 'desc' },
        include: {
          course: {
            select: {
              id: true,
              title: true,
              instructorId: true,
              thumbnail: true,
              status: true,
              slug: true,
            },
          },
        },
      }),
      this.prisma.courseReviewSubmission.count({ where }),
    ]);

    return {
      submissions,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    };
  }

  /**
   * GET /api/admin/course-submissions/:id
   * Get submission detail with snapshot and previous submissions
   */
  async getAdminSubmissionDetail(submissionId: string) {
    const submission = await this.prisma.courseReviewSubmission.findUnique({
      where: { id: submissionId },
      include: {
        course: {
          select: {
            id: true,
            title: true,
            instructorId: true,
            thumbnail: true,
            status: true,
            slug: true,
            draftRevision: true,
            price: true,
          },
        },
        courseVersion: {
          include: {
            sections: {
              orderBy: { order: 'asc' },
              include: {
                lessons: {
                  orderBy: { order: 'asc' },
                },
              },
            },
          },
        },
      },
    });

    if (!submission) throw new NotFoundException('Submission not found');

    const liveVersion = await this.prisma.courseVersion.findFirst({
      where: { courseId: submission.courseId, status: 'PUBLISHED' },
      include: {
        sections: {
          orderBy: { order: 'asc' },
          include: { lessons: { orderBy: { order: 'asc' } } },
        },
      },
    });

    const previousSubmissions = await this.prisma.courseReviewSubmission.findMany({
      where: { courseId: submission.courseId, id: { not: submissionId } },
      orderBy: { createdAt: 'desc' },
      take: 10,
      select: {
        id: true,
        revision: true,
        status: true,
        reason: true,
        reviewedBy: true,
        reviewedAt: true,
        createdAt: true,
      },
    });

    const lessonVersionIds = submission.courseVersion?.sections.flatMap((section) => section.lessons.map((lesson) => lesson.id)) ?? [];
    const versionTranscripts = lessonVersionIds.length > 0
      ? await this.prisma.lessonTranscript.findMany({
          where: {
            lessonVersionId: { in: lessonVersionIds },
            contentKind: { in: ['VERBATIM_TRANSCRIPT', 'TRANSLATED_TRANSCRIPT'] },
            status: 'READY',
            reviewStatus: 'APPROVED',
          },
          orderBy: [{ language: 'asc' }, { createdAt: 'asc' }],
        })
      : [];
    const transcriptsByVersion = new Map<string, typeof versionTranscripts>();
    for (const transcript of versionTranscripts) {
      if (!transcript.lessonVersionId) continue;
      const current = transcriptsByVersion.get(transcript.lessonVersionId) ?? [];
      current.push(transcript);
      transcriptsByVersion.set(transcript.lessonVersionId, current);
    }
    const submissionWithTranscripts = {
      ...submission,
      courseVersion: submission.courseVersion
        ? {
            ...submission.courseVersion,
            sections: submission.courseVersion.sections.map((section) => ({
              ...section,
              lessons: section.lessons.map((lesson) => ({
                ...lesson,
                transcripts: transcriptsByVersion.get(lesson.id) ?? [],
              })),
            })),
          }
        : submission.courseVersion,
    };

    return {
      submission: submissionWithTranscripts,
      liveVersion,
      previousSubmissions,
    };
  }

  /**
   * POST /api/admin/course-submissions/:id/review
   * Approve, reject, or request changes with independent reviewer enforcement
   */
  async reviewSubmission(
    submissionId: string,
    adminId: string,
    input: ReviewSubmissionInput,
    traceId: string,
  ) {
    const submission = await this.prisma.courseReviewSubmission.findUnique({
      where: { id: submissionId },
    });
    if (!submission) throw new NotFoundException('Submission not found');

    const courseId = submission.courseId;

    // Independent reviewer enforcement
    const editorIds = Array.isArray(submission.editorIds)
      ? (submission.editorIds as string[])
      : [];
    if (submission.submittedBy === adminId || editorIds.includes(adminId)) {
      throw new ForbiddenException(
        'FORBIDDEN_SELF_REVIEW: Người đánh giá phải độc lập với người gửi và tất cả người chỉnh sửa bản nháp.',
      );
    }

    if (
      ['REQUEST_CHANGES', 'REJECT'].includes(input.decision) &&
      (!input.reason || input.reason.trim().length < 5)
    ) {
      throw new BadRequestException('Lý do yêu cầu sửa đổi hoặc từ chối phải có ít nhất 5 ký tự.');
    }

    const nextStatus =
      input.decision === 'APPROVE'
        ? 'APPROVED'
        : input.decision === 'REQUEST_CHANGES'
          ? 'CHANGES_REQUESTED'
          : 'REJECTED';

    const existingReceipt = await findExistingCreatorCommandReceipt(
      this.prisma,
      adminId,
      input.commandId,
      {
        operation: 'REVIEW_COURSE_SUBMISSION',
        subjectType: 'SUBMISSION',
        subjectId: submissionId,
        payload: {
          expectedRevision: input.expectedRevision,
          sourceFingerprint: input.sourceFingerprint,
          decision: input.decision,
          reason: input.reason,
        },
      },
    );
    if (existingReceipt) {
      return { ...existingReceipt.result, replayed: true };
    }

    return runCreatorWorkflowCommand(
      this.prisma,
      {
        actorId: adminId,
        commandId: input.commandId,
        operation: 'REVIEW_COURSE_SUBMISSION',
        subjectType: 'SUBMISSION',
        subjectId: submissionId,
        courseId,
        traceId,
        reason: input.reason,
        payload: {
          expectedRevision: input.expectedRevision,
          sourceFingerprint: input.sourceFingerprint,
          decision: input.decision,
          reason: input.reason,
        },
      },
      async (tx: Prisma.TransactionClient) => {
        await lockCourseRow(tx, courseId);

        const current = await tx.courseReviewSubmission.findUnique({
          where: { id: submissionId },
        });
        if (!current) throw new NotFoundException('Submission not found');

        if (current.status !== 'SUBMITTED') {
          throw new ConflictException(
            `INVALID_STATE: Bản gửi duyệt đang ở trạng thái ${current.status}, chỉ có thể duyệt bản ở trạng thái SUBMITTED.`,
          );
        }

        if (current.revision !== input.expectedRevision) {
          throw new ConflictException(
            `REVISION_CONFLICT: Phiên bản bản gửi (${current.revision}) không khớp với phiên bản dự kiến (${input.expectedRevision}).`,
          );
        }

        if (
          input.sourceFingerprint &&
          input.sourceFingerprint !== current.sourceFingerprint
        ) {
          throw new ConflictException(
            'FINGERPRINT_MISMATCH: Dấu vân tay nội dung không khớp với bản gửi.',
          );
        }

        const updated = await tx.courseReviewSubmission.update({
          where: { id: submissionId },
          data: {
            status: nextStatus,
            reason: input.reason ?? null,
            reviewedBy: adminId,
            reviewedAt: new Date(),
            revision: { increment: 1 },
          },
        });

        const resObj = {
          submissionId,
          courseId,
          status: nextStatus,
          revision: updated.revision,
          reviewedBy: adminId,
          reviewedAt: updated.reviewedAt,
        };

        return {
          fromState: { status: current.status, revision: current.revision },
          toState: { status: nextStatus, revision: updated.revision },
          result: {
            ...resObj,
            result: resObj,
          },
        };
      },
    );
  }

  /**
   * Sole command publish from an APPROVED submission
   */
  async publishApprovedSubmission(
    courseId: string,
    actorId: string,
    actorRole: string,
    input: PublishApprovedInput,
    traceId: string,
  ) {
    const submission = await this.prisma.courseReviewSubmission.findUnique({
      where: { id: input.submissionId },
      include: {
        course: true,
        courseVersion: {
          include: {
            sections: {
              include: { lessons: true },
            },
          },
        },
      },
    });

    if (!submission) throw new NotFoundException('Submission not found');
    if (submission.courseId !== courseId) {
      throw new BadRequestException('Submission does not belong to this course');
    }
    if (submission.course.instructorId !== actorId && actorRole.toLowerCase() !== 'admin') {
      throw new ForbiddenException('Khong co quyen xuat ban khoa hoc nay');
    }

    const existingReceipt = await findExistingCreatorCommandReceipt(
      this.prisma,
      actorId,
      input.commandId,
      {
        operation: 'PUBLISH_COURSE',
        subjectType: 'COURSE',
        subjectId: courseId,
        payload: {
          submissionId: input.submissionId,
          expectedRevision: input.expectedRevision,
          expectedDraftRevision: input.expectedDraftRevision,
          expectedSourceFingerprint: input.expectedSourceFingerprint,
        },
      },
    );
    if (existingReceipt) {
      return { ...existingReceipt.result, replayed: true };
    }

    if (submission.status !== 'APPROVED') {
      throw new ConflictException(
        `SUBMISSION_NOT_APPROVED: Chỉ có thể xuất bản bản gửi duyệt đã được APPROVED. Trạng thái hiện tại: ${submission.status}.`,
      );
    }
    if (
      input.expectedSourceFingerprint &&
      input.expectedSourceFingerprint !== submission.sourceFingerprint
    ) {
      throw new ConflictException(
        'FINGERPRINT_MISMATCH: Dấu vân tay nội dung không khớp với bản đã duyệt.',
      );
    }

    return runCreatorWorkflowCommand(
      this.prisma,
      {
        actorId,
        commandId: input.commandId,
        operation: 'PUBLISH_COURSE',
        subjectType: 'COURSE',
        subjectId: courseId,
        courseId,
        traceId,
        payload: {
          submissionId: input.submissionId,
          expectedRevision: input.expectedRevision,
          expectedDraftRevision: input.expectedDraftRevision,
          expectedSourceFingerprint: input.expectedSourceFingerprint,
        },
      },
      async (tx: Prisma.TransactionClient) => {
        const locked = await lockCourseRow(tx, courseId);
        if (
          input.expectedDraftRevision !== undefined &&
          locked.draft_revision !== undefined &&
          locked.draft_revision !== input.expectedDraftRevision
        ) {
          throw new ConflictException(
            `REVISION_CONFLICT: draftRevision (${locked.draft_revision}) không khớp với ${input.expectedDraftRevision}.`,
          );
        }

        // C04: Under course lock, re-read submission to prevent race with withdraw
        const currentSub = await tx.courseReviewSubmission.findUnique({
          where: { id: input.submissionId },
          include: { courseVersion: { include: { sections: { include: { lessons: true } } } } },
        });
        if (!currentSub) throw new NotFoundException('Submission not found');
        if (currentSub.status !== 'APPROVED') {
          throw new ConflictException(
            `SUBMISSION_STATE_CONFLICT: Trạng thái bản gửi duyệt hiện tại là ${currentSub.status}, không thể xuất bản (cần APPROVED).`,
          );
        }
        if (input.expectedRevision !== undefined && currentSub.revision !== input.expectedRevision) {
          throw new ConflictException(
            `SUBMISSION_REVISION_CONFLICT: Phiên bản bản gửi (${currentSub.revision}) không khớp với phiên bản dự kiến (${input.expectedRevision}).`,
          );
        }
        if (
          input.expectedSourceFingerprint &&
          input.expectedSourceFingerprint !== currentSub.sourceFingerprint
        ) {
          throw new ConflictException(
            'FINGERPRINT_MISMATCH: Dấu vân tay nội dung không khớp với bản đã duyệt.',
          );
        }

        const approvedMediaReferences: ReviewedMediaReference[] = [];
        for (const section of currentSub.courseVersion?.sections ?? []) {
          for (const lesson of section.lessons ?? []) {
            if (lesson.type === 'VIDEO' && lesson.videoSource === 'UPLOAD') {
              const underlyingLessonId = lesson.stableLessonKey.startsWith('lesson:')
                ? lesson.stableLessonKey.slice('lesson:'.length)
                : null;
              if (!lesson.mediaAssetId || !underlyingLessonId) {
                throw new ConflictException('MEDIA_NOT_READY: Approved uploaded video has no valid Media provenance.');
              }
              approvedMediaReferences.push({
                mediaAssetId: lesson.mediaAssetId,
                type: 'VIDEO',
                courseId,
                lessonId: underlyingLessonId,
                uploaderId: submission.course.instructorId,
                label: `Approved video lesson "${lesson.title}"`,
              });
            }
          }
        }
        const approvedCreatorContent = CreatorContentSnapshotSchema.safeParse(currentSub.courseVersion?.creatorContent);
        if (!approvedCreatorContent.success && currentSub.courseVersion?.creatorContent) {
          throw new ConflictException('MEDIA_NOT_READY: Approved Creator resource manifest is invalid.');
        }
        for (const resource of approvedCreatorContent.success ? approvedCreatorContent.data.resources : []) {
          if (resource.mediaAssetId) approvedMediaReferences.push({
            mediaAssetId: resource.mediaAssetId,
            type: 'DOCUMENT',
            courseId,
            lessonId: null,
            uploaderId: submission.course.instructorId,
            label: `Approved Creator resource "${resource.key}"`,
          });
        }
        await assertReviewedMediaReadiness(approvedMediaReferences, traceId);

        // Retire any currently PUBLISHED version
        await tx.courseVersion.updateMany({
          where: {
            courseId,
            status: 'PUBLISHED',
            id: { not: currentSub.courseVersionId },
          },
          data: { status: 'RETIRED' },
        });

        // Activate approved DRAFT version to PUBLISHED
        const publishedVersion = await tx.courseVersion.update({
          where: { id: currentSub.courseVersionId },
          data: {
            status: 'PUBLISHED',
            publishedAt: new Date(),
          },
          include: {
            sections: {
              orderBy: { order: 'asc' },
              include: { lessons: { orderBy: { order: 'asc' } } },
            },
          },
        });

        // C05: Sync public Course metadata, title, description, level, price & clear authoringDraft
        await tx.course.update({
          where: { id: courseId },
          data: {
            status: 'PUBLISHED',
            title: publishedVersion.title,
            description: publishedVersion.description,
            categoryId: publishedVersion.categoryId,
            level: publishedVersion.level,
            thumbnail: publishedVersion.thumbnail,
            price: publishedVersion.price,
            draftPrice: null,
            authoringDraft: Prisma.DbNull,
            totalLessons: publishedVersion.sections.reduce((acc, s) => acc + s.lessons.length, 0),
            totalDuration:
              (publishedVersion.workloadBreakdown as any)?.mediaDurationSeconds ?? 0,
          },
        });

        await tx.chapter.updateMany({ where: { courseId }, data: { isPublished: true } });
        await tx.lesson.updateMany({ where: { chapter: { courseId } }, data: { isPublished: true } });

        await tx.courseReviewSubmission.update({
          where: { id: input.submissionId },
          data: {
            status: 'PUBLISHED',
            revision: { increment: 1 },
          },
        });

        await invalidateCourseCachesForPublish();

        return {
          fromState: { courseStatus: locked.status, submissionStatus: currentSub.status },
          toState: { courseStatus: 'PUBLISHED', submissionStatus: 'PUBLISHED' },
          result: {
            courseId,
            submissionId: input.submissionId,
            publishedVersionId: publishedVersion.id,
            versionNumber: publishedVersion.versionNumber,
            status: 'PUBLISHED',
            price: Number(publishedVersion.price),
          },
        };
      },
    );
  }
}
