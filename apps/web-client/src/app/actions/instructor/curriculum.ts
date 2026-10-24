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

export async function updateCurriculumOrderAction(courseId: string, orderedChapterIds: string[], expectedRevision: number) {
  const payload = {
    expectedRevision,
    chapters: orderedChapterIds.map((id, order) => ({ id, order })),
  };

  const result = await callApi<null>(
    `/course/api/courses/${courseId}/chapters/reorder`,
    {
      method: 'PUT',
      body: JSON.stringify(payload),
    },
    true,
  );

  if (result.success) {
    revalidatePath(`/creator/studio/courses/${courseId}/curriculum`);
  }
  return { success: result.success, message: result.message };
}

export async function updateLessonOrderAction(courseId: string, chapterId: string, orderedLessonIds: string[]) {
  const payload = {
    lessons: orderedLessonIds.map((id, order) => ({ id, order })),
  };

  const result = await callApi<null>(
    `/course/api/courses/${courseId}/chapters/${chapterId}/lessons/reorder`,
    {
      method: 'PUT',
      body: JSON.stringify(payload),
    },
    true,
  );

  if (result.success) {
    revalidatePath(`/creator/studio/courses/${courseId}/curriculum`);
  }
  return { success: result.success, message: result.message };
}

export async function createChapterAction(courseId: string, title: string) {
  const result = await callApi<ChapterDto>(
    `/course/api/courses/${courseId}/chapters`,
    {
      method: 'POST',
      body: JSON.stringify({ title }),
    },
    true,
  );

  revalidatePath(`/creator/studio/courses/${courseId}/curriculum`);
  return { success: result.success, message: result.message, chapter: result.data };
}

export async function updateChapterAction(courseId: string, chapterId: string, data: Partial<Pick<ChapterDto, 'title' | 'isPublished'>>) {
  const result = await callApi<ChapterDto>(
    `/course/api/courses/${courseId}/chapters/${chapterId}`,
    {
      method: 'PUT',
      body: JSON.stringify(data),
    },
    true,
  );

  revalidatePath(`/creator/studio/courses/${courseId}/curriculum`);
  return { success: result.success, message: result.message, chapter: result.data };
}

export async function deleteChapterAction(courseId: string, chapterId: string, expectedRevision?: number) {
  const result = await callApi<null>(
    `/course/api/courses/${courseId}/chapters/${chapterId}`,
    {
      method: 'DELETE',
      ...(expectedRevision !== undefined ? { body: JSON.stringify({ expectedRevision }) } : {}),
    },
    true,
  );

  revalidatePath(`/creator/studio/courses/${courseId}/curriculum`);
  return { success: result.success, message: result.message };
}

export async function createLessonAction(
  courseId: string,
  chapterId: string,
  title: string,
  isFree = false,
  options?: {
    sourceType?: 'UPLOAD' | 'YOUTUBE';
    videoUrl?: string | null;
    mediaAssetId?: string | null;
    content?: string;
  },
) {
  const result = await callApi<LessonDto>(
    `/course/api/courses/${courseId}/chapters/${chapterId}/lessons`,
    {
      method: 'POST',
      body: JSON.stringify({
        title,
        isFree,
        sourceType: options?.sourceType,
        videoUrl: options?.videoUrl,
        mediaAssetId: options?.mediaAssetId,
        content: options?.content,
      }),
    },
    true,
  );

  revalidatePath(`/creator/studio/courses/${courseId}/curriculum`);
  return { success: result.success, message: result.message, lesson: result.data };
}

export async function updateLessonAction(
  courseId: string,
  chapterId: string,
  lessonId: string,
  data: {
    title?: string;
    duration?: number;
    isPublished?: boolean;
    isFree?: boolean;
    videoUrl?: string | null;
    mediaAssetId?: string | null;
    sourceType?: 'UPLOAD' | 'YOUTUBE';
    content?: string | null;
  },
) {
  const result = await callApi<LessonDto>(
    `/course/api/courses/${courseId}/chapters/${chapterId}/lessons/${lessonId}`,
    {
      method: 'PUT',
      body: JSON.stringify(data),
    },
    true,
  );

  revalidatePath(`/creator/studio/courses/${courseId}/curriculum`);
  return { success: result.success, message: result.message, lesson: result.data };
}

export async function deleteLessonAction(courseId: string, chapterId: string, lessonId: string) {
  const result = await callApi<null>(
    `/course/api/courses/${courseId}/chapters/${chapterId}/lessons/${lessonId}`,
    {
      method: 'DELETE',
    },
    true,
  );

  revalidatePath(`/creator/studio/courses/${courseId}/curriculum`);
  return { success: result.success, message: result.message };
}
