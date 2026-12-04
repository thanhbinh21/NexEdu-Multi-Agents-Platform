import { createHash } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import {
  creatorPracticeSubmissionStatusSchema,
  parseCreatorContentDocument,
  type CreatorPracticeSubmissionDto,
  type CreatorPracticeSubmissionInput,
  type CreatorPracticeSubmissionQueueItemDto,
  type CreatorPracticeSubmissionQueuePageDto,
  type CreatorPracticeSubmissionReviewInput,
  type CreatorPracticeSubmissionStatus,
} from '@lms/types';
import { Prisma } from '../../../generated/prisma/index.js';
import { checkCreatorMutationEligibility, getUsersBatch } from '../../../infrastructure/clients/auth-client.js';
import {
  getCourseById,
  getCourseVersionById,
  getCreatorCourseCatalog,
  type CourseVersionInfo,
} from '../../../infrastructure/clients/course-client.js';
import { PrismaService } from '../../../prisma/prisma.service.js';

type PracticeSnapshot = {
  courseTitle: string;
  creatorId: string;
  courseVersionId: string;
  lessonVersionId: string;
  practiceKey: string;
  practiceTitle: string;
  practicePrompt: string;
  practiceSuccessCriteria: string[];
};

type QueueCursor = { submittedAt: string; id: string };
type QueueRow = {
  id: string;
  courseId: string;
  courseVersionId: string;
  lessonVersionId: string;
  practiceKey: string;
  attemptNumber: number;
  textContent: string | null;
  linkUrl: string | null;
  status: CreatorPracticeSubmissionStatus;
  reviewNotes: string | null;
  submittedAt: Date;
  reviewedAt: Date | null;
  updatedAt: Date;
  practiceTitle: string;
  practicePrompt: string;
  practiceSuccessCriteria: unknown;
  courseTitle: string;
  learnerId: string;
};

export class CreatorPracticeSubmissionServiceError extends Error {
  constructor(readonly code: string, readonly statusCode: number, message: string) {
    super(message);
    this.name = 'CreatorPracticeSubmissionServiceError';
  }
}

function failure(code: string, statusCode: number, message: string): CreatorPracticeSubmissionServiceError {
  return new CreatorPracticeSubmissionServiceError(code, statusCode, message);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function errorCode(error: unknown): string | null {
  if (!isRecord(error)) return null;
  return typeof error.code === 'string' ? error.code : null;
}

function encodeCursor(cursor: QueueCursor): string {
  return Buffer.from(JSON.stringify(cursor), 'utf8').toString('base64url');
}

function decodeCursor(value: string | undefined): QueueCursor | null {
  if (!value) return null;
  try {
    const decoded: unknown = JSON.parse(Buffer.from(value, 'base64url').toString('utf8'));
    if (!isRecord(decoded) || typeof decoded.id !== 'string' || !decoded.id.trim()
      || typeof decoded.submittedAt !== 'string' || !Number.isFinite(Date.parse(decoded.submittedAt))) {
      throw new Error('cursor');
    }
    const submittedAt = new Date(decoded.submittedAt);
    if (submittedAt.toISOString() !== decoded.submittedAt) throw new Error('cursor');
    return { id: decoded.id, submittedAt: decoded.submittedAt };
  } catch {
    throw failure('INVALID_CURSOR', 400, 'Không thể tải thêm bài nộp. Hãy tải lại hàng chờ.');
  }
}

function toDto(row: {
  id: string;
  courseId: string;
  courseVersionId: string;
  lessonVersionId: string;
  practiceKey: string;
  attemptNumber: number;
  textContent: string | null;
  linkUrl: string | null;
  status: string;
  reviewNotes: string | null;
  submittedAt: Date;
  reviewedAt: Date | null;
  updatedAt: Date;
}): CreatorPracticeSubmissionDto {
  const status = creatorPracticeSubmissionStatusSchema.parse(row.status);
  return {
    id: row.id,
    courseId: row.courseId,
    courseVersionId: row.courseVersionId,
    lessonVersionId: row.lessonVersionId,
    practiceKey: row.practiceKey,
    attemptNumber: row.attemptNumber,
    textContent: row.textContent,
    linkUrl: row.linkUrl,
    status,
    reviewNotes: row.reviewNotes,
    submittedAt: row.submittedAt.toISOString(),
    reviewedAt: row.reviewedAt?.toISOString() ?? null,
    updatedAt: row.updatedAt.toISOString(),
  };
}

function contentPracticeForLesson(version: CourseVersionInfo, lessonVersionId: string, practiceKey: string) {
  const lesson = version.sections.flatMap((section) => section.lessons).find((entry) => entry.id === lessonVersionId);
  if (!lesson) return null;

  try {
    const document = version.creatorContentDocument
      ? parseCreatorContentDocument(version.creatorContentDocument)
      : null;
    if (!document || document.lesson.stableLessonKey !== lesson.stableLessonKey) return null;
    return document.practice.find((practice) => practice.key === practiceKey) ?? null;
  } catch {
    return null;
  }
}

@Injectable()
export class CreatorPracticeSubmissionService {
  constructor(private readonly prisma: PrismaService) {}

  async submit(input: {
    actorId: string;
    courseId: string;
    practiceKey: string;
    idempotencyKey: string;
    input: CreatorPracticeSubmissionInput;
    traceId?: string;
  }): Promise<{ submission: CreatorPracticeSubmissionDto; replayed: boolean }> {
    const snapshot = await this.resolvePinnedPractice(input.actorId, input.courseId, input.practiceKey, input.input);
    const requestHash = createHash('sha256').update(JSON.stringify({
      actorId: input.actorId,
      courseId: input.courseId,
      courseVersionId: input.input.courseVersionId,
      lessonVersionId: input.input.lessonVersionId,
      practiceKey: input.practiceKey,
      textContent: input.input.textContent ?? null,
      linkUrl: input.input.linkUrl ?? null,
    })).digest('hex');

    const createAttempt = () => this.runSerializable(async (tx) => {
      const enrollment = await tx.enrollment.findUnique({
        where: { userId_courseId: { userId: input.actorId, courseId: input.courseId } },
        select: { id: true, courseVersionId: true, revokedAt: true },
      });
      this.assertEnrollment(enrollment, input.input.courseVersionId);

      const priorRequest = await tx.creatorPracticeSubmission.findUnique({
        where: { submissionIdempotencyKey: input.idempotencyKey },
        include: { enrollment: { select: { userId: true } } },
      });
      if (priorRequest) return { row: this.resolveIdempotentReplay(priorRequest, input.actorId, requestHash), replayed: true };

      const latest = await tx.creatorPracticeSubmission.findFirst({
        where: {
          enrollmentId: enrollment.id,
          courseVersionId: input.input.courseVersionId,
          lessonVersionId: input.input.lessonVersionId,
          practiceKey: input.practiceKey,
        },
        orderBy: { attemptNumber: 'desc' },
      });
      if (latest && latest.status !== 'NEEDS_REVISION') {
        throw failure('SUBMISSION_NOT_REVISABLE', 409, 'Bài thực hành đang chờ Creator kiểm tra hoặc đã đạt.');
      }

      const row = await tx.creatorPracticeSubmission.create({
        data: {
          enrollmentId: enrollment.id,
          courseId: input.courseId,
          courseVersionId: input.input.courseVersionId,
          lessonVersionId: input.input.lessonVersionId,
          practiceKey: input.practiceKey,
          creatorId: snapshot.creatorId,
          courseTitle: snapshot.courseTitle,
          practiceTitle: snapshot.practiceTitle,
          practicePrompt: snapshot.practicePrompt,
          practiceSuccessCriteria: snapshot.practiceSuccessCriteria,
          attemptNumber: (latest?.attemptNumber ?? 0) + 1,
          textContent: input.input.textContent ?? null,
          linkUrl: input.input.linkUrl ?? null,
          requestHash,
          submissionIdempotencyKey: input.idempotencyKey,
        },
      });
      return { row, replayed: false };
    });

    try {
      const result = await createAttempt();
      return { submission: toDto(result.row), replayed: result.replayed };
    } catch (error) {
      if (error instanceof CreatorPracticeSubmissionServiceError) throw error;
      if (errorCode(error) === 'P2002') {
        const existing = await this.prisma.creatorPracticeSubmission.findUnique({
          where: { submissionIdempotencyKey: input.idempotencyKey },
          include: { enrollment: { select: { userId: true } } },
        });
        if (existing) return { submission: toDto(this.resolveIdempotentReplay(existing, input.actorId, requestHash)), replayed: true };
        throw failure('SUBMISSION_CONFLICT', 409, 'Bài thực hành vừa được gửi ở một yêu cầu khác. Hãy tải lại trước khi thử lại.');
      }
      throw error;
    }
  }

  async listMine(input: {
    actorId: string;
    courseId: string;
    practiceKey: string;
    courseVersionId: string;
    lessonVersionId: string;
  }): Promise<CreatorPracticeSubmissionDto[]> {
    const enrollment = await this.prisma.enrollment.findUnique({
      where: { userId_courseId: { userId: input.actorId, courseId: input.courseId } },
      select: { id: true, courseVersionId: true, revokedAt: true },
    });
    this.assertEnrollment(enrollment, input.courseVersionId);
    await this.resolvePinnedPractice(input.actorId, input.courseId, input.practiceKey, {
      courseVersionId: input.courseVersionId,
      lessonVersionId: input.lessonVersionId,
    });
    const rows = await this.prisma.creatorPracticeSubmission.findMany({
      where: {
        enrollmentId: enrollment.id,
        courseVersionId: input.courseVersionId,
        lessonVersionId: input.lessonVersionId,
        practiceKey: input.practiceKey,
      },
      orderBy: { attemptNumber: 'desc' },
    });
    return rows.map(toDto);
  }

  async listCreatorQueue(input: {
    actorId: string;
    traceId?: string;
    status: CreatorPracticeSubmissionStatus;
    limit: number;
    cursor?: string;
  }): Promise<CreatorPracticeSubmissionQueuePageDto> {
    await this.assertCreatorEligible(input.actorId, input.traceId);
    const cursor = decodeCursor(input.cursor);
    const courses = await this.getOwnedCourses(input.actorId, input.traceId);
    const ownedCourseIds = [...new Set(courses.map((course) => course.id).filter(Boolean))];
    if (!ownedCourseIds.length) return { items: [], nextCursor: null };

    const paging = cursor
      ? Prisma.sql`AND (s."submitted_at" > ${new Date(cursor.submittedAt)} OR (s."submitted_at" = ${new Date(cursor.submittedAt)} AND s."id" > ${cursor.id}))`
      : Prisma.empty;
    const rows = await this.prisma.$queryRaw<QueueRow[]>(Prisma.sql`
      SELECT
        s."id",
        s."course_id" AS "courseId",
        s."course_version_id" AS "courseVersionId",
        s."lesson_version_id" AS "lessonVersionId",
        s."practice_key" AS "practiceKey",
        s."attempt_number" AS "attemptNumber",
        s."text_content" AS "textContent",
        s."link_url" AS "linkUrl",
        s."status",
        s."review_notes" AS "reviewNotes",
        s."submitted_at" AS "submittedAt",
        s."reviewed_at" AS "reviewedAt",
        s."updated_at" AS "updatedAt",
        s."practice_title" AS "practiceTitle",
        s."practice_prompt" AS "practicePrompt",
        s."practice_success_criteria" AS "practiceSuccessCriteria",
        s."course_title" AS "courseTitle",
        e."user_id" AS "learnerId"
      FROM "creator_practice_submissions" s
      JOIN "enrollments" e ON e."id" = s."enrollment_id"
      WHERE s."course_id" IN (${Prisma.join(ownedCourseIds)})
        AND s."status" = ${input.status}
        AND NOT EXISTS (
          SELECT 1 FROM "creator_practice_submissions" newer
          WHERE newer."enrollment_id" = s."enrollment_id"
            AND newer."course_version_id" = s."course_version_id"
            AND newer."lesson_version_id" = s."lesson_version_id"
            AND newer."practice_key" = s."practice_key"
            AND newer."attempt_number" > s."attempt_number"
        )
        ${paging}
      ORDER BY s."submitted_at" ASC, s."id" ASC
      LIMIT ${input.limit + 1}
    `);
    const hasMore = rows.length > input.limit;
    const pageRows = rows.slice(0, input.limit);
    const users = await getUsersBatch([...new Set(pageRows.map((row) => row.learnerId))]);
    const items: CreatorPracticeSubmissionQueueItemDto[] = pageRows.map((row) => ({
      ...toDto(row),
      practiceTitle: row.practiceTitle,
      prompt: row.practicePrompt,
      successCriteria: Array.isArray(row.practiceSuccessCriteria)
        ? row.practiceSuccessCriteria.filter((item): item is string => typeof item === 'string')
        : [],
      courseTitle: row.courseTitle,
      learnerId: row.learnerId,
      learnerName: typeof users[row.learnerId]?.name === 'string' ? users[row.learnerId].name.trim().slice(0, 200) || null : null,
    }));
    const last = pageRows.at(-1);
    return {
      items,
      nextCursor: hasMore && last ? encodeCursor({ id: last.id, submittedAt: last.submittedAt.toISOString() }) : null,
    };
  }

  async listCreatorHistory(input: {
    actorId: string;
    submissionId: string;
    traceId?: string;
  }): Promise<CreatorPracticeSubmissionDto[]> {
    await this.assertCreatorEligible(input.actorId, input.traceId);
    const submission = await this.prisma.creatorPracticeSubmission.findUnique({ where: { id: input.submissionId } });
    if (!submission) throw failure('SUBMISSION_NOT_FOUND', 404, 'Không tìm thấy bài nộp thực hành.');
    const courses = await this.getOwnedCourses(input.actorId, input.traceId);
    if (!courses.some((course) => course.id === submission.courseId)) {
      throw failure('CREATOR_OWNERSHIP_REQUIRED', 403, 'Bạn không có quyền xem lịch sử bài nộp này.');
    }
    const rows = await this.prisma.creatorPracticeSubmission.findMany({
      where: {
        enrollmentId: submission.enrollmentId,
        courseVersionId: submission.courseVersionId,
        lessonVersionId: submission.lessonVersionId,
        practiceKey: submission.practiceKey,
      },
      orderBy: { attemptNumber: 'desc' },
    });
    return rows.map(toDto);
  }

  async review(input: {
    actorId: string;
    submissionId: string;
    traceId?: string;
    input: CreatorPracticeSubmissionReviewInput;
  }): Promise<CreatorPracticeSubmissionDto> {
    await this.assertCreatorEligible(input.actorId, input.traceId);
    const submission = await this.prisma.creatorPracticeSubmission.findUnique({ where: { id: input.submissionId } });
    if (!submission) throw failure('SUBMISSION_NOT_FOUND', 404, 'Không tìm thấy bài nộp thực hành.');
    const courses = await this.getOwnedCourses(input.actorId, input.traceId);
    if (!courses.some((course) => course.id === submission.courseId)) {
      throw failure('CREATOR_OWNERSHIP_REQUIRED', 403, 'Bạn không có quyền kiểm tra bài nộp này.');
    }
    const expectedUpdatedAt = new Date(input.input.expectedUpdatedAt);
    if (!Number.isFinite(expectedUpdatedAt.getTime()) || expectedUpdatedAt.toISOString() !== input.input.expectedUpdatedAt) {
      throw failure('INVALID_REVIEW_REVISION', 400, 'Phiên bản đánh giá không hợp lệ. Hãy tải lại hàng chờ.');
    }
    const reviewedAt = new Date(Math.max(Date.now(), expectedUpdatedAt.getTime() + 1));
    const updated = await this.prisma.creatorPracticeSubmission.updateMany({
      where: { id: submission.id, status: 'SUBMITTED', updatedAt: expectedUpdatedAt },
      data: {
        status: input.input.status,
        reviewNotes: input.input.reviewNotes ?? null,
        reviewerId: input.actorId,
        reviewedAt,
        updatedAt: reviewedAt,
      },
    });
    if (updated.count !== 1) throw failure('SUBMISSION_CHANGED', 409, 'Bài nộp đã thay đổi. Hãy tải lại hàng chờ để tiếp tục kiểm tra.');
    const result = await this.prisma.creatorPracticeSubmission.findUnique({ where: { id: submission.id } });
    if (!result) throw failure('SUBMISSION_NOT_FOUND', 404, 'Không tìm thấy bài nộp thực hành.');
    return toDto(result);
  }

  private async resolvePinnedPractice(
    actorId: string,
    courseId: string,
    practiceKey: string,
    input: Pick<CreatorPracticeSubmissionInput, 'courseVersionId' | 'lessonVersionId'> & Partial<CreatorPracticeSubmissionInput>,
  ): Promise<PracticeSnapshot> {
    const enrollment = await this.prisma.enrollment.findUnique({
      where: { userId_courseId: { userId: actorId, courseId } },
      select: { id: true, courseVersionId: true, revokedAt: true },
    });
    this.assertEnrollment(enrollment, input.courseVersionId);

    let course;
    let version: CourseVersionInfo | null;
    try {
      [course, version] = await Promise.all([
        getCourseById(courseId, { throwOnUnavailable: true }),
        getCourseVersionById(input.courseVersionId, { throwOnUnavailable: true }),
      ]);
    } catch {
      throw failure('CATALOG_UNAVAILABLE', 503, 'Chưa xác minh được phiên bản bài thực hành. Hãy thử lại sau.');
    }
    if (!course || course.id !== courseId || course.creatorResourceKind !== 'CONTENT' || !course.instructorId
      || !version || version.courseId !== courseId || !['PUBLISHED', 'RETIRED'].includes(version.status)) {
      throw failure('PRACTICE_NOT_FOUND', 404, 'Không tìm thấy bài thực hành trong phiên bản Content đã xuất bản.');
    }
    const practice = contentPracticeForLesson(version, input.lessonVersionId, practiceKey);
    if (!practice) throw failure('PRACTICE_NOT_FOUND', 404, 'Không tìm thấy bài thực hành trong phiên bản Content đã xuất bản.');
    return {
      courseTitle: course.title,
      creatorId: course.instructorId,
      courseVersionId: input.courseVersionId,
      lessonVersionId: input.lessonVersionId,
      practiceKey,
      practiceTitle: practice.title,
      practicePrompt: practice.prompt,
      practiceSuccessCriteria: practice.successCriteria,
    };
  }

  private assertEnrollment(enrollment: { id?: string; courseVersionId: string | null; revokedAt: Date | null } | null, courseVersionId: string): asserts enrollment is { id: string; courseVersionId: string; revokedAt: null } {
    if (!enrollment || enrollment.revokedAt || enrollment.courseVersionId !== courseVersionId) {
      throw failure('PRACTICE_ACCESS_REQUIRED', 403, 'Bạn cần ghi danh vào đúng phiên bản Content để gửi bài thực hành.');
    }
  }

  private resolveIdempotentReplay<T extends { requestHash: string; enrollment?: { userId: string } | null }>(
    row: T,
    actorId: string,
    requestHash: string,
  ): T {
    const ownerId = row.enrollment?.userId;
    if (ownerId !== actorId || row.requestHash !== requestHash) {
      throw failure('IDEMPOTENCY_CONFLICT', 409, 'Mã yêu cầu đã được dùng cho một bài nộp khác.');
    }
    return row;
  }

  private async assertCreatorEligible(actorId: string, traceId = ''): Promise<void> {
    const eligibility = await checkCreatorMutationEligibility(actorId, 'CREATOR', traceId);
    if (!eligibility.allowed) {
      throw failure('CREATOR_NOT_ELIGIBLE', eligibility.statusCode, eligibility.statusCode === 403
        ? 'Quyền Creator hiện chưa đủ điều kiện để kiểm tra bài nộp.'
        : 'Chưa xác minh được quyền Creator. Hãy thử lại sau.');
    }
  }

  private async getOwnedCourses(actorId: string, traceId = '') {
    try {
      return await getCreatorCourseCatalog(actorId, traceId);
    } catch {
      throw failure('CATALOG_UNAVAILABLE', 503, 'Chưa xác minh được quyền sở hữu Content. Hãy thử lại sau.');
    }
  }

  private async runSerializable<T>(work: (tx: Prisma.TransactionClient) => Promise<T>): Promise<T> {
    for (let attempt = 0; attempt < 3; attempt += 1) {
      try {
        return await this.prisma.$transaction(work, { isolationLevel: 'Serializable', maxWait: 10_000, timeout: 10_000 });
      } catch (error) {
        if (errorCode(error) !== 'P2034' || attempt === 2) {
          if (errorCode(error) === 'P2034') throw failure('SUBMISSION_CONFLICT', 409, 'Bài thực hành vừa được cập nhật. Hãy tải lại rồi thử lại.');
          throw error;
        }
      }
    }
    throw failure('SUBMISSION_CONFLICT', 409, 'Bài thực hành vừa được cập nhật. Hãy tải lại rồi thử lại.');
  }
}
