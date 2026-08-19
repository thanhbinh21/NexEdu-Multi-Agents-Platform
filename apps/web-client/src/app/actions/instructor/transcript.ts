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

export async function getLessonTranscriptAction(
  lessonId: string,
): Promise<ApiResponse<TranscriptDto>> {
  return callApi<TranscriptDto>(
    `/course/api/lessons/${lessonId}/transcript`,
    { method: 'GET' },
    true,
  );
}

export async function createManualTranscriptAction(
  lessonId: string,
  fullText: string,
): Promise<ApiResponse<TranscriptDto>> {
  return callApi<TranscriptDto>(
    `/course/api/lessons/${lessonId}/transcript/manual`,
    {
      method: 'POST',
      body: JSON.stringify({ fullText }),
    },
    true,
  );
}

export async function retryTranscriptAction(
  lessonId: string,
): Promise<ApiResponse<unknown>> {
  return callApi<unknown>(
    `/course/api/lessons/${lessonId}/transcript/retry`,
    { method: 'POST' },
    true,
  );
}

export async function reviewTranscriptAction(
  lessonId: string,
  transcriptId: string,
  decision: 'APPROVED' | 'REJECTED',
): Promise<ApiResponse<TranscriptDto>> {
  return callApi<TranscriptDto>(
    `/course/api/lessons/${lessonId}/transcript/review`,
    { method: 'POST', body: JSON.stringify({ transcriptId, decision }) },
    true,
  );
}
