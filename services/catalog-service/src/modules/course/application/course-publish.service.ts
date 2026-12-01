import crypto from 'node:crypto';
import { BadRequestException, ForbiddenException, HttpException, Injectable, NotFoundException } from '@nestjs/common';
import { CreatorContentDocumentSchema, CreatorSkillCompositionSchema, type ApiResponse } from '@lms/types';
import { PrismaService } from '../../../infrastructure/database/prisma.service.js';
import type { Course } from '../../../generated/prisma/index.js';
import { checkCreatorMutationEligibility } from '../../../infrastructure/clients/auth-client.js';
import { assertCreatorContentNotDeleted, computeEffectiveCourseMetadata } from '../../curriculum/application/course-authoring-command.js';
import { hasUsableLessonContent } from '../../curriculum/domain/course-version.validator.js';
import { CourseVersionService } from './course-version.service.js';
import { CreatorReviewService } from './creator-review.service.js';
import { invalidateCourseDiscoveryCaches } from './course-cache.js';
import { publishCourseSchema, type PublishCourseRequest } from './course-publish.contract.js';

export interface PublishGuardState {
  hasThumbnail: boolean;
  hasAtLeastOneLesson: boolean;
  priceValidForPaidCourse: boolean;
  lessonCount: number;
  paidLessonCount: number;
  emptyArticleLessonTitles: string[];
}

export type CoursePublishPreflightResult =
  | { kind: 'failure'; statusCode: number; message: string }
  | { kind: 'blocker'; code: string; message: string; statusCode?: number }
  | { kind: 'ready'; result: { ready: true; sourceFingerprint?: string; lessonCount?: number; assessmentCount?: number }; draftRevision: number };

export interface CoursePublishPreflightInput {
  courseId: string;
  instructorId: string;
  userRole: string;
  payload: unknown;
  traceId: string;
}

function serializeCourse<T extends { price: unknown; draftPrice?: unknown; authoringDraft?: unknown }>(course: T) {
  const { price, draftPrice, authoringDraft: _authoringDraft, ...rest } = course;
  return {
    ...rest,
    price: Number(price),
    ...(draftPrice === undefined ? {} : { draftPrice: draftPrice === null ? null : Number(draftPrice) }),
  };
}

@Injectable()
export class CoursePublishService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly courseVersionService: CourseVersionService,
    private readonly reviewService: CreatorReviewService,
  ) {}

  async getGuard(courseId: string, instructorId: string, userRole: string): Promise<PublishGuardState> {
    const course = await this.prisma.course.findUnique({ where: { id: courseId } });
    if (!course) throw new NotFoundException('Course not found');
    if (course.instructorId !== instructorId && userRole.toLowerCase() !== 'admin') {
      throw new ForbiddenException('Forbidden — not your course');
    }
    assertCreatorContentNotDeleted(course);
    return this.computeGuard(course);
  }

  private async computeGuard(course: Course): Promise<PublishGuardState> {
    const courseId = course.id;
    const authoringDraft = course.authoringDraft && typeof course.authoringDraft === 'object' && !Array.isArray(course.authoringDraft)
      ? course.authoringDraft : null;
    const composition = CreatorSkillCompositionSchema.safeParse(authoringDraft?.creatorComposition);
    // Library lessons require enrollment even in a free course; they are not paid lessons.
    const libraryLessonIds = composition.success
      ? composition.data.imports.filter((entry) => entry.sourceKind === 'CONTENT')
        .flatMap((entry) => entry.targetLessonKeys.map((key) => key.replace(/^lesson:/, '')))
      : [];
    const [lessonCount, paidLessonCount, articleLessons] = await this.prisma.$transaction([
      this.prisma.lesson.count({ where: { chapter: { courseId } } }),
      this.prisma.lesson.count({ where: { chapter: { courseId }, isFree: false, ...(libraryLessonIds.length ? { id: { notIn: libraryLessonIds } } : {}) } }),
      this.prisma.lesson.findMany({
        where: {
          chapter: { courseId },
          OR: [{ videoUrl: null }, { videoUrl: '' }],
        },
        select: { id: true, title: true, content: true, sourceType: true, mediaAssetId: true },
      }),
    ]);

    const importedPdfLessonKeys = new Set(composition.success
      ? composition.data.imports.filter((entry) => entry.sourceKind === 'CONTENT'
        && entry.sourceContentDocument?.lesson.format === 'ARTICLE'
        && entry.sourceContentDocument.lesson.source.kind === 'PDF').flatMap((entry) => entry.targetLessonKeys)
      : []);
    const creatorContentDocument = course.creatorResourceKind === 'CONTENT' && authoringDraft
      ? CreatorContentDocumentSchema.safeParse(authoringDraft.creatorContentDocument)
      : null;
    const contentArticleHasUsablePrimarySource = creatorContentDocument?.success
      && creatorContentDocument.data.lesson.format === 'ARTICLE'
      ? (lessonId: string) => {
        const lesson = creatorContentDocument.data.lesson;
        if (lesson.stableLessonKey !== `lesson:${lessonId}`) return false;
        return lesson.source.kind === 'PDF'
          || (lesson.source.kind === 'TEXT' && hasUsableLessonContent(lesson.source.body));
      }
      : () => false;

    const { thumbnail, price } = computeEffectiveCourseMetadata({
      ...course, price: Number(course.price), draftPrice: course.draftPrice == null ? null : Number(course.draftPrice), authoringDraft,
    }, course.status === 'PUBLISHED');
    const hasThumbnail = Boolean(thumbnail?.trim());
    const hasAtLeastOneLesson = lessonCount > 0;
    const priceValidForPaidCourse = paidLessonCount === 0 || price > 0;

    return {
      hasThumbnail,
      hasAtLeastOneLesson,
      priceValidForPaidCourse,
      lessonCount,
      paidLessonCount,
      emptyArticleLessonTitles: articleLessons.filter((lesson) => {
        if (lesson.sourceType === 'UPLOAD' && lesson.mediaAssetId) return false;
        if (lesson.id && importedPdfLessonKeys.has(`lesson:${lesson.id}`)) return false;
        if (contentArticleHasUsablePrimarySource(lesson.id)) return false;
        return !hasUsableLessonContent(lesson.content);
      }).map((lesson) => lesson.title),
    };
  }

    async preflight(input: CoursePublishPreflightInput): Promise<CoursePublishPreflightResult> {
    const { courseId, instructorId, userRole, traceId } = input;
    const course = await this.prisma.course.findUnique({ where: { id: courseId } });
    if (!course) return { kind: 'failure', statusCode: 404, message: 'Course not found' };
    if (course.instructorId !== instructorId && userRole.toLowerCase() !== 'admin') {
      return { kind: 'failure', statusCode: 403, message: 'Forbidden — not your course' };
    }
    if (course.creatorResourceKind === 'CONTENT' && course.creatorDeletedAt != null) {
      return { kind: 'failure', statusCode: 404, message: 'Course not found' };
    }
    const eligibility = await checkCreatorMutationEligibility(instructorId, userRole, traceId);
    if (!eligibility.allowed) {
      if (eligibility.statusCode === 503) {
        return { kind: 'failure', statusCode: 503, message: eligibility.message };
      }
      return { kind: 'blocker', code: 'CREATOR_REVIEW_REQUIRED', message: eligibility.message };
    }

    const payload = publishCourseSchema.parse(input.payload ?? {});
    const blocker = await this.validateBeforePublish(course, traceId);
    if (blocker) return { kind: 'blocker', code: 'COURSE_CONTENT_NOT_READY', message: blocker.message };
    if (!payload.promise) {
      return { kind: 'blocker', code: 'COURSE_CONTENT_NOT_READY', message: 'promise is required for course publish preflight' };
    }

    const result = await this.courseVersionService.preflight(course.id, {
      requirePaidCreatorQa: userRole.toUpperCase() === 'CREATOR' && course.creatorResourceKind === 'COURSE',
      promise: payload.promise,
      completionMode: payload.completionMode,
      requiredAssessmentKeys: payload.requiredAssessmentKeys,
      minPassScore: payload.minPassScore,
      outcomeMappings: payload.outcomeMappings,
      traceId,
    });
    if (course.draftRevision !== result.draftRevision) {
      return { kind: 'blocker', code: 'COURSE_DRAFT_CHANGED', message: 'Bản nháp vừa thay đổi. Hãy kiểm tra lại trước khi xuất bản.' };
    }
    return { kind: 'ready', result, draftRevision: result.draftRevision };
  }

  private async validateBeforePublish(course: Course, traceId: string): Promise<ApiResponse<null> | null> {
    const guard = await this.computeGuard(course);

    if (course.creatorResourceKind !== 'CONTENT' && !guard.hasThumbnail) {
      return {
        success: false,
        code: 400,
        message: 'Khong the xuat ban khi chua co thumbnail',
        data: null,
        trace_id: traceId,
      };
    }

    if (!guard.hasAtLeastOneLesson) {
      return {
        success: false,
        code: 400,
        message: 'Khong the xuat ban khi chua co bai hoc',
        data: null,
        trace_id: traceId,
      };
    }

    if (!guard.priceValidForPaidCourse) {
      return {
        success: false,
        code: 400,
        message: 'Khoa hoc co bai hoc tra phi thi gia phai lon hon 0',
        data: null,
        trace_id: traceId,
      };
    }

    // Chặn ARTICLE lesson không có video và không có content: Learner không có gì để học
    if (guard.emptyArticleLessonTitles.length > 0) {
      const titles = guard.emptyArticleLessonTitles.slice(0, 3).join(', ');
      const more = guard.emptyArticleLessonTitles.length > 3 ? ` và ${guard.emptyArticleLessonTitles.length - 3} bài khác` : '';
      return {
        success: false,
        code: 400,
        message: `Không thể xuất bản khi có bài học chưa có nội dung: ${titles}${more}. Thêm video hoặc nội dung văn bản trước khi xuất bản.`,
        data: null,
        trace_id: traceId,
      };
    }

    return null;
  }

    async publish(
    courseId: string,
    instructorId: string,
    userRole: string,
    payload: PublishCourseRequest,
    traceId: string,
    eligibilityActor = { userId: instructorId, userRole },
  ) {
    const course = await this.prisma.course.findUnique({ where: { id: courseId } });
    if (!course) throw new NotFoundException('Khong tim thay khoa hoc');
    if (course.instructorId !== instructorId && userRole?.toLowerCase() !== 'admin') {
      throw new ForbiddenException('Khong co quyen - khong phai khoa hoc cua ban');
    }
    assertCreatorContentNotDeleted(course);
    if (course.creatorResourceKind === 'CONTENT') {
      throw new ForbiddenException('Nội dung trong thư viện riêng không thể xuất bản thành sản phẩm.');
    }
    const eligibility = await checkCreatorMutationEligibility(eligibilityActor.userId, eligibilityActor.userRole, traceId);
    if (!eligibility.allowed) throw new HttpException(eligibility.message, eligibility.statusCode);

    const creatorMaySelfPublish = userRole.toUpperCase() === 'CREATOR'
      && ['COURSE', 'SKILL', 'CONTENT'].includes(course.creatorResourceKind);
    if (creatorMaySelfPublish) {
      if (!payload.promise || !payload.expectedSourceFingerprint) {
        throw new BadRequestException('Run publish readiness and include its source fingerprint before publishing.');
      }
      const publishResult = await this.courseVersionService.publish(course.id, {
        requirePaidCreatorQa: course.creatorResourceKind === 'COURSE',
        promise: payload.promise,
        completionMode: payload.completionMode,
        requiredAssessmentKeys: payload.requiredAssessmentKeys,
        minPassScore: payload.minPassScore,
        outcomeMappings: payload.outcomeMappings,
        expectedSourceFingerprint: payload.expectedSourceFingerprint,
        expectedDraftRevision: payload.expectedDraftRevision,
        traceId,
      });
      const publishedCourse = await this.prisma.course.findUnique({ where: { id: course.id } });
      if (!publishedCourse) throw new Error('Published course projection could not be reloaded');
      await invalidateCourseDiscoveryCaches({ includePriceRange: true, includeCategories: true });
      return {
        message: 'Creator resource published successfully',
        data: {
          ...serializeCourse(publishedCourse), status: 'PUBLISHED',
          activeVersionId: (publishResult as any).id,
          activeVersionNumber: (publishResult as any).versionNumber,
          commandResult: publishResult,
        },
      };
    }

    if (!payload.submissionId) {
      throw new ForbiddenException('Direct publication is available only to an eligible Creator publishing an owned Course or Skill; other resources require an approved review submission.');
    }
    const publishResult = await this.reviewService.publishApprovedSubmission(
      course.id,
      instructorId,
      userRole,
      {
        commandId: payload.commandId || crypto.randomUUID(),
        submissionId: payload.submissionId,
        expectedRevision: payload.expectedRevision,
        expectedDraftRevision: payload.expectedDraftRevision,
        expectedSourceFingerprint: payload.expectedSourceFingerprint,
      },
      traceId,
    );
    const publishedCourse = await this.prisma.course.findUnique({ where: { id: course.id } });
    if (!publishedCourse) throw new Error('Published course projection could not be reloaded');
    await invalidateCourseDiscoveryCaches({ includePriceRange: true, includeCategories: true });
    return {
      message: 'Course published successfully via approved review submission',
      data: {
        ...serializeCourse(publishedCourse), status: 'PUBLISHED',
        activeVersionId: (publishResult as any).publishedVersionId,
        activeVersionNumber: (publishResult as any).versionNumber,
        commandResult: publishResult,
      },
    };
  }
}
