'use server';

import { revalidatePath, revalidateTag } from 'next/cache';
import { callApi, type ApiResponse } from '@/lib/server/api-client';
import type {
  BecomeInstructorInput,
  InstructorRequestDto,
  InstructorRequestStatsDto,
  CourseDto,
  ChapterDto,
  LessonDto,
  MediaUploadDto,
  MediaUploadRequestInput,
  PresignedUploadDto,
  CourseCurriculumDto,
  CourseCategoryDto,
  InstructorProfileDto,
  PublicInstructorCardDto,
  InstructorCourseSummaryDto,
  InstructorPublicProfileDto,
  CertificateTemplateDto,
  CoursePublishInput,
  CoursePublishPreflightDto,
  InstructorEarningDto,
  InstructorEarningsSummary,
  InstructorPayoutProfileDto,
  InstructorPayoutDto,
  InstructorCourseLearnersResponseDto,
  TranscriptDto,
} from './types';

export async function getPublicCoursesAction(page = 1, limit = 20, query = '', creatorId?: string, price?: 'all' | 'free' | 'paid', sortBy?: 'newest' | 'title' | 'price_asc' | 'price_desc') {
  const params = new URLSearchParams({ page: String(page), limit: String(limit), creatorResourceKind: 'COURSE' });
  if (query.trim()) params.set('q', query.trim().slice(0, 160));
  if (creatorId) params.set('instructorId', creatorId);
  if (price && price !== 'all') params.set('price', price);
  if (sortBy) params.set('sortBy', sortBy);
  return callApi<{ courses: CourseDto[]; total: number; page: number; limit: number }>(
    `/course/api/courses?${params.toString()}`,
    { method: 'GET' },
  );
}

export async function getPublicCourseDetailAction(slug: string) {
  return callApi<CourseCurriculumDto>(`/course/api/courses/${encodeURIComponent(slug)}`, { method: 'GET' });
}

export async function getInstructorCoursesAction() {
  return callApi<CourseDto[]>(`/course/api/instructor/courses`, { method: 'GET' }, true);
}

export async function deleteCreatorContentAction(courseId: string) {
  const result = await callApi<null>(
    `/course/api/courses/${encodeURIComponent(courseId)}`,
    { method: 'DELETE' },
    true,
  );

  if (result.success) {
    revalidatePath('/creator/studio/contents');
    revalidatePath(`/creator/studio/contents/${encodeURIComponent(courseId)}`);
    revalidatePath('/courses');
    revalidateTag('courses', 'max');
    return { success: true, code: result.code, message: 'Đã xóa Content.' };
  }

  const message = result.code === 401
    ? 'Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.'
    : result.code === 403
      ? 'Bạn không có quyền xóa Content này.'
      : result.code === 404
        ? 'Content không còn trong danh sách. Hãy tải lại để kiểm tra.'
        : result.code === 409
          ? 'Content không ở trạng thái có thể xóa. Hãy tải lại danh sách để kiểm tra.'
          : result.code === 429
            ? 'Bạn thao tác quá nhanh. Vui lòng đợi một chút rồi thử lại.'
            : 'Chưa xóa được Content. Vui lòng thử lại sau.';

  return { success: false, code: result.code, message };
}

export async function getCourseByIdAction(courseId: string) {
  return callApi<CourseDto>(`/course/api/instructor/courses/${courseId}`, { method: 'GET' }, true);
}

export async function getCourseCurriculumAction(courseId: string) {
  return callApi<CourseCurriculumDto>(`/course/api/courses/${courseId}/curriculum`, { method: 'GET' }, true);
}

export async function createCourseAction(
  title: string,
  description: string,
  creatorResourceKind: 'COURSE' | 'SKILL' | 'CONTENT' = 'COURSE',
  idempotencyKey?: string,
  price?: number,
  contentFormat?: 'VIDEO' | 'ARTICLE',
  information?: { categoryId: string; level: 'BEGINNER' | 'INTERMEDIATE' | 'ADVANCED'; language: string },
) {
  const result = await callApi<CourseDto>(
    '/course/api/courses',
    {
      method: 'POST',
      body: JSON.stringify({
        title,
        description,
        creatorResourceKind,
        ...(idempotencyKey ? { idempotencyKey } : {}),
        ...(creatorResourceKind === 'CONTENT' ? {} : { price: price ?? 0 }),
        ...(contentFormat ? { contentFormat } : {}),
        ...(information ? { categoryId: information.categoryId, level: information.level } : {}),
      }),
    },
    true,
  );

  if (!result.success || !result.data) {
    return { success: false, message: result.message, courseId: null };
  }

  if (information) {
    const current = await callApi<CourseDto>(`/course/api/instructor/courses/${encodeURIComponent(result.data.id)}`, { method: 'GET' }, true);
    const draft = current.data?.authoringDraft;
    if (!current.success || !current.data) return { success: false, message: 'Chưa tải được bản nháp vừa tạo. Thông tin đã nhập vẫn được giữ; hãy thử lại.', courseId: null };
    const promise = draft?.promise ?? {
      outcomes: [], targetLearners: [], prerequisites: [], workload: '', completionSummary: '', language: information.language,
      guidedLearningMinutes: null, optionalPracticeMinutes: null,
    };
    if (!draft?.promise || promise.language !== information.language) {
      const saved = await updateCourseAction(result.data.id, {
        expectedRevision: current.data!.draftRevision ?? 0,
        authoringDraft: {
          ...draft,
          promise: { ...promise, guidedLearningMinutes: promise.guidedLearningMinutes ?? null, optionalPracticeMinutes: promise.optionalPracticeMinutes ?? null, language: information.language },
          completionPolicy: {
            requiredAssessmentKeys: draft?.completionPolicy?.requiredAssessmentKeys ?? [],
            outcomeMappings: (draft?.completionPolicy?.outcomeMappings ?? []).map(mapping => ({ ...mapping, assessmentEvidence: mapping.assessmentEvidence ?? [] })),
          },
        },
      });
      if (!saved.success) return { success: false, message: 'Chưa lưu được ngôn ngữ. Thông tin đã nhập vẫn được giữ; hãy thử lại.', courseId: null };
    }
  }
  return { success: true, message: result.message, courseId: result.data.id };
}

export async function importCreatorSkillIntoCourseAction(courseId: string, input: {
  commandId: string;
  expectedRevision: number;
  replaceExisting?: boolean;
} & (
  | { sourceKind?: 'SKILL'; sourceSkillId: string; sourceVersionId: string }
  | { sourceKind: 'CONTENT'; sourceContentId: string; expectedSourceRevision: number }
)) {
  const result = await callApi<import('@lms/types').CreatorSkillImportResult>(
    `/course/api/instructor/courses/${encodeURIComponent(courseId)}/skill-imports`,
    { method: 'POST', body: JSON.stringify(input) },
    true,
  );
  if (result.success) {
    revalidatePath(`/creator/studio/courses/${courseId}`);
    revalidatePath('/creator/studio/courses');
    revalidatePath('/creator/studio/skills');
  }
  return { success: result.success, code: result.code, message: result.message, data: result.data };
}

export async function updateCourseAction(courseId: string, data: Partial<CourseDto> & { expectedRevision?: number }) {
  const result = await callApi<CourseDto>(
    `/course/api/courses/${courseId}`,
    {
      method: 'PUT',
      body: JSON.stringify(data),
    },
    true,
  );

  revalidatePath(`/creator/studio/courses/${courseId}`);
  revalidatePath(`/creator/studio/courses/${courseId}/detail`);
  revalidatePath('/creator/studio/contents');
  revalidatePath(`/creator/studio/skills/${courseId}`);
  revalidatePath(`/creator/studio/skills/${courseId}/detail`);
  revalidateTag('courses', 'max');
  revalidateTag('categories', 'max');
  return { success: result.success, code: result.code, message: result.message, data: result.data, traceId: result.trace_id };
}

export async function publishCourseAction(courseId: string, input: CoursePublishInput) {
  const result = await callApi<CourseDto>(
    `/course/api/courses/${courseId}/publish`,
    {
      method: 'POST',
      body: JSON.stringify(input),
      signal: AbortSignal.timeout(45_000),
    },
    true,
  );

  revalidatePath(`/creator/studio/courses/${courseId}`);
  revalidatePath(`/creator/studio/courses/${courseId}/detail`);
  revalidatePath(`/creator/studio/skills/${courseId}`);
  revalidatePath(`/creator/studio/skills/${courseId}/detail`);
  revalidatePath('/creator/studio/contents');
  revalidatePath('/courses');
  revalidateTag('courses', 'max');
  revalidateTag('categories', 'max');
  return { success: result.success, message: result.message, data: result.data };
}

export async function getCoursePublishPreflightAction(courseId: string, input: CoursePublishInput) {
  return callApi<CoursePublishPreflightDto>(
    `/course/api/instructor/courses/${courseId}/publish-preflight`,
    { method: 'POST', body: JSON.stringify(input) },
    true,
  );
}

export async function getCourseCategoriesAction() {
  return callApi<CourseCategoryDto[]>(`/course/api/categories`, { method: 'GET' });
}

export async function createCourseCategoryAction(payload: { name: string; slug?: string; order?: number }) {
  const result = await callApi<CourseCategoryDto>(
    `/course/api/instructor/categories`,
    {
      method: 'POST',
      body: JSON.stringify(payload),
    },
    true,
  );

  revalidateTag('categories', 'max');
  revalidateTag('courses', 'max');
  revalidatePath('/courses');
  return { success: result.success, message: result.message, data: result.data };
}

export async function getInstructorCertificateTemplatesAction() {
  return callApi<CertificateTemplateDto[]>(
    `/course/api/instructor/certificate-templates`,
    { method: 'GET' },
    true,
  );
}

export async function createInstructorCertificateTemplateAction(payload: {
  name: string;
  description?: string;
  previewUrl?: string;
}) {
  return callApi<CertificateTemplateDto>(
    `/course/api/instructor/certificate-templates`,
    {
      method: 'POST',
      body: JSON.stringify(payload),
    },
    true,
  );
}

export async function updateInstructorCertificateTemplateAction(templateId: string, payload: {
  name?: string;
  description?: string;
  previewUrl?: string;
}) {
  return callApi<CertificateTemplateDto>(
    `/course/api/instructor/certificate-templates/${templateId}`,
    {
      method: 'PUT',
      body: JSON.stringify(payload),
    },
    true,
  );
}

export async function deleteInstructorCertificateTemplateAction(templateId: string) {
  return callApi<null>(
    `/course/api/instructor/certificate-templates/${templateId}`,
    { method: 'DELETE' },
    true,
  );
}

export async function getCourseCertificateTemplatesAction(courseId: string) {
  return callApi<string[]>(
    `/course/api/instructor/courses/${courseId}/certificate-templates`,
    { method: 'GET' },
    true,
  );
}

export async function updateCourseCertificateTemplatesAction(courseId: string, templateIds: string[]) {
  return callApi<string[]>(
    `/course/api/instructor/courses/${courseId}/certificate-templates`,
    {
      method: 'PUT',
      body: JSON.stringify({ templateIds }),
    },
    true,
  );
}

export async function getInstructorCourseLearnersAction(
  courseId: string,
  page = 1,
  pageSize = 20,
  filters?: { search?: string; status?: string; attention?: string; inactiveDays?: number },
) {
  const params = new URLSearchParams({ page: String(page), pageSize: String(pageSize) });
  if (filters?.search) params.set('search', filters.search);
  if (filters?.status && filters.status !== 'all') params.set('status', filters.status);
  if (filters?.attention && filters.attention !== 'all') params.set('attention', filters.attention);
  if (filters?.inactiveDays) params.set('inactiveDays', String(filters.inactiveDays));
  return callApi<InstructorCourseLearnersResponseDto>(
    `/learning/api/instructor/courses/${encodeURIComponent(courseId)}/learners?${params.toString()}`,
    { method: 'GET' },
    true,
  );
}
