'use server';

import { revalidatePath, revalidateTag } from 'next/cache';
import { callApi, type ApiResponse } from '@/lib/api-client';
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
  PublishGuardDto,
  InstructorEarningDto,
  InstructorEarningsSummary,
  InstructorPayoutProfileDto,
  InstructorPayoutDto,
  InstructorCourseLearnersResponseDto,
  TranscriptDto,
} from './types';

export async function getPublicCoursesAction(page = 1, limit = 20) {
  return callApi<{ courses: CourseDto[]; total: number; page: number; limit: number }>(
    `/course/api/courses?page=${page}&limit=${limit}`,
    { method: 'GET' },
  );
}

export async function getPublicCourseDetailAction(slug: string) {
  return callApi<CourseCurriculumDto>(`/course/api/courses/${slug}`, { method: 'GET' });
}

export async function getInstructorCoursesAction() {
  return callApi<CourseDto[]>(`/course/api/instructor/courses`, { method: 'GET' }, true);
}

export async function getCourseByIdAction(courseId: string) {
  return callApi<CourseDto>(`/course/api/instructor/courses/${courseId}`, { method: 'GET' }, true);
}

export async function getCourseCurriculumAction(courseId: string) {
  return callApi<CourseCurriculumDto>(`/course/api/courses/${courseId}/curriculum`, { method: 'GET' }, true);
}

export async function createCourseAction(title: string) {
  const result = await callApi<CourseDto>(
    '/course/api/courses',
    {
      method: 'POST',
      body: JSON.stringify({ title }),
    },
    true,
  );

  if (!result.success || !result.data) {
    return { success: false, message: result.message, courseId: null };
  }

  return { success: true, message: result.message, courseId: result.data.id };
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

  revalidatePath(`/instructor/courses/${courseId}`);
  revalidatePath(`/instructor/courses/${courseId}/detail`);
  revalidateTag('courses', 'max');
  revalidateTag('categories', 'max');
  return { success: result.success, code: result.code, message: result.message, data: result.data, traceId: result.trace_id };
}

export async function publishCourseAction(courseId: string, input: {
  thumbnail?: string;
  requiredAssessmentKeys?: string[];
  outcomeMappings?: import('@lms/types').CourseOutcomeMapping[];
  promise: {
    outcomes: string[];
    targetLearners: string[];
    prerequisites: string[];
    workload: string;
    guidedLearningMinutes?: number | null;
    optionalPracticeMinutes?: number | null;
    language: string;
    completionSummary: string;
    accessibilitySummary?: string;
  };
}) {
  const result = await callApi<CourseDto>(
    `/course/api/courses/${courseId}/publish`,
    {
      method: 'POST',
      body: JSON.stringify(input),
      signal: AbortSignal.timeout(45_000),
    },
    true,
  );

  revalidatePath(`/instructor/courses/${courseId}`);
  revalidatePath(`/instructor/courses/${courseId}/detail`);
  revalidatePath('/courses');
  revalidateTag('courses', 'max');
  revalidateTag('categories', 'max');
  return { success: result.success, message: result.message, data: result.data };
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

export async function getCoursePublishGuardAction(courseId: string) {
  return callApi<PublishGuardDto>(`/course/api/instructor/courses/${courseId}/publish-guard`, { method: 'GET' }, true);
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
