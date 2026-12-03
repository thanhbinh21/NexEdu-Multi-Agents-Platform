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

  revalidatePath('/creator/studio/profile');
  return result;
}

export type InstructorDirectoryFilters = {
  expertise?: string;
  verified?: 'true';
  hasPaths?: 'true';
};

export type InstructorDirectoryFacets = {
  expertise: Array<{ value: string; count: number }>;
  verified: number;
  hasPaths: number;
};

export type InstructorDirectoryPageDto = {
  items: PublicInstructorCardDto[];
  total: number;
  page: number;
  limit: number;
  facets: InstructorDirectoryFacets;
};

export async function listInstructorsAction(
  page = 1,
  limit = 12,
  q?: string,
  sortBy?: string,
  filters: InstructorDirectoryFilters = {},
) {
  const params = new URLSearchParams({
    page: page.toString(),
    limit: limit.toString(),
  });
  if (q) params.append('q', q);
  if (sortBy) params.append('sortBy', sortBy);
  if (filters.expertise) params.set('expertise', filters.expertise);
  if (filters.verified) params.set('verified', filters.verified);
  if (filters.hasPaths) params.set('hasPaths', filters.hasPaths);

  return callApi<InstructorDirectoryPageDto>(
    `/course/api/instructors?${params.toString()}`,
    { method: 'GET' },
  );
}

export async function getInstructorBySlugAction(slug: string) {
  return callApi<InstructorPublicProfileDto>(`/course/api/instructors/${slug}`, { method: 'GET' });
}

export async function listInstructorCoursesBySlugAction(slug: string, page = 1, limit = 12, creatorResourceKind?: 'COURSE' | 'CONTENT' | 'SKILL') {
  const params = new URLSearchParams({
    page: page.toString(),
    limit: limit.toString(),
  });
  if (creatorResourceKind) params.set('creatorResourceKind', creatorResourceKind);
  return callApi<{ items: InstructorCourseSummaryDto[]; total: number; page: number; limit: number }>(
    `/course/api/instructors/${slug}/courses?${params.toString()}`,
    { method: 'GET' },
  );
}
