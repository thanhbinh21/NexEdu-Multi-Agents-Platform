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

export async function requestLessonUploadAction(params: {
  filename: string;
  mimeType: string;
  size: number;
  courseId: string;
  lessonId: string;
}) {
  return requestMediaUploadAction({
    filename: params.filename,
    mimeType: params.mimeType,
    size: params.size,
    type: 'VIDEO',
    courseId: params.courseId,
    lessonId: params.lessonId,
  });
}

export async function requestCourseThumbnailUploadAction(params: {
  filename: string;
  mimeType: string;
  size: number;
  courseId: string;
}) {
  return requestMediaUploadAction({
    filename: params.filename,
    mimeType: params.mimeType,
    size: params.size,
    type: 'IMAGE',
    accessClass: 'PUBLIC_CATALOG',
    courseId: params.courseId,
  });
}

export async function requestCreatorPathThumbnailUploadAction(params: {
  filename: string;
  mimeType: string;
  size: number;
  creatorPathId: string;
}) {
  return requestMediaUploadAction({
    filename: params.filename,
    mimeType: params.mimeType,
    size: params.size,
    type: 'IMAGE',
    accessClass: 'PUBLIC_CATALOG',
    creatorPathId: params.creatorPathId,
  });
}

export async function requestMediaUploadAction(params: MediaUploadRequestInput, expectedUserId?: string) {
  const payload: Record<string, string | number> = {
    filename: params.filename,
    mimeType: params.mimeType,
    size: params.size,
    type: params.type,
  };

  if (params.accessClass) {
    payload.accessClass = params.accessClass;
  }

  if (params.courseId) {
    payload.courseId = params.courseId;
  }

  if (params.lessonId) {
    payload.lessonId = params.lessonId;
  }

  if (params.creatorPathId) {
    payload.creatorPathId = params.creatorPathId;
  }

  return callApi<PresignedUploadDto>(
    `/media/api/upload/presigned`,
    {
      method: 'POST',
      body: JSON.stringify(payload),
    },
    true,
    undefined,
    expectedUserId,
  );
}

export async function confirmLessonUploadAction(mediaId: string) {
  return confirmMediaUploadAction(mediaId);
}

export async function confirmMediaUploadAction(mediaId: string, expectedUserId?: string) {
  return callApi<MediaUploadDto>(
    `/media/api/upload/complete`,
    {
      method: 'POST',
      body: JSON.stringify({ mediaId }),
      // Give the gateway's seven-minute confirmation window time to return.
      signal: AbortSignal.timeout(435_000),
    },
    true,
    undefined,
    expectedUserId,
  );
}

export async function registerYoutubeMediaAction(params: {
  title: string;
  youtubeUrl: string;
  courseId: string;
  lessonId: string;
}) {
  return callApi<MediaUploadDto>(
    `/media/api/upload/external`,
    {
      method: 'POST',
      body: JSON.stringify({
        filename: params.title,
        sourceType: 'YOUTUBE',
        externalUrl: params.youtubeUrl,
        courseId: params.courseId,
        lessonId: params.lessonId,
      }),
    },
    true,
  );
}

export async function getMediaAssetAction(mediaAssetId: string) {
  return callApi<{
    id: string;
    filename: string;
    mimeType: string;
    size: number;
    type: 'VIDEO' | 'IMAGE' | 'DOCUMENT';
    status: 'PENDING' | 'UPLOADED' | 'PROCESSED' | 'FAILED';
    url?: string | null;
    courseId?: string | null;
    lessonId?: string | null;
    sourceType?: 'UPLOAD' | 'YOUTUBE';
    createdAt?: string;
  }>(
    `/media/api/media/${encodeURIComponent(mediaAssetId)}`,
    { method: 'GET', cache: 'no-store' },
    true,
  );
}

export async function getLessonPlaybackAction(courseVersionId: string, lessonVersionId: string) {
  return callApi<{ lessonId: string; lessonVersionId: string; courseId: string; courseVersionId: string; videoUrl: string | null; mediaAssetId: string | null; sourceType: 'UPLOAD' | 'YOUTUBE'; isFree: boolean; duration: number }>(
    `/course/api/course-versions/${encodeURIComponent(courseVersionId)}/lessons/${encodeURIComponent(lessonVersionId)}/playback`,
    { method: 'GET' },
    true,
  );
}
