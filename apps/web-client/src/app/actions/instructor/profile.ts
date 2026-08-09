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
  TranscriptDto,
} from './types';

export async function getMyInstructorProfileAction() {
  return callApi<InstructorProfileDto>(
    `/course/api/instructors/profile`,
    { method: 'GET' },
    true,
  );
}

export async function updateMyInstructorProfileAction(payload: Partial<InstructorProfileDto>) {
  const result = await callApi<InstructorProfileDto>(
    `/course/api/instructors/profile`,
    {
      method: 'PUT',
      body: JSON.stringify(payload),
    },
    true,
  );

  revalidatePath('/instructor/profile');
  return result;
}

export async function listInstructorsAction(page = 1, limit = 12, q?: string, sortBy?: string) {
  const params = new URLSearchParams({
    page: page.toString(),
    limit: limit.toString(),
  });
  if (q) params.append('q', q);
  if (sortBy) params.append('sortBy', sortBy);

  return callApi<{ items: PublicInstructorCardDto[]; total: number; page: number; limit: number }>(
    `/course/api/instructors?${params.toString()}`,
    { method: 'GET' },
  );
}

export async function getInstructorBySlugAction(slug: string) {
  return callApi<InstructorPublicProfileDto>(`/course/api/instructors/${slug}`, { method: 'GET' });
}

export async function listInstructorCoursesBySlugAction(slug: string, page = 1, limit = 12) {
  const params = new URLSearchParams({
    page: page.toString(),
    limit: limit.toString(),
  });
  return callApi<{ items: InstructorCourseSummaryDto[]; total: number; page: number; limit: number }>(
    `/course/api/instructors/${slug}/courses?${params.toString()}`,
    { method: 'GET' },
  );
}
