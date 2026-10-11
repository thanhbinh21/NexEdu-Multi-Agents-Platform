'use server';

import { revalidatePath, revalidateTag } from 'next/cache';
import { callApi } from '@/lib/api-client';
import type { CreatorContentSnapshot } from '@lms/types';
import type { CourseDto, CoursePublishPreflightDto } from './instructor/types';

export async function createSingleVideoCourseAction(input: {
  idempotencyKey: string;
  title: string;
  description: string;
}) {
  const result = await callApi<CourseDto>('/course/api/courses', {
    method: 'POST',
    body: JSON.stringify({ ...input, format: 'SINGLE_VIDEO', price: 0 }),
  }, true);

  if (result.success) revalidatePath('/instructor/courses');
  return { success: result.success, code: result.code, message: result.message, data: result.data };
}

export async function saveSingleVideoCourseDraftAction(courseId: string, input: {
  title: string;
  description: string;
  price: number;
  thumbnail?: string | null;
  creatorContent: CreatorContentSnapshot;
  promise: {
    outcomes: string[];
    targetLearners: string[];
    prerequisites: string[];
    workload: string;
    guidedLearningMinutes: number | null;
    optionalPracticeMinutes: number | null;
    language: string;
    completionSummary: string;
    accessibilitySummary?: string;
  };
  expectedRevision: number;
}) {
  const result = await callApi<CourseDto>(`/course/api/courses/${encodeURIComponent(courseId)}`, {
    method: 'PUT',
    body: JSON.stringify({
      title: input.title,
      description: input.description,
      price: input.price,
      ...(input.thumbnail ? { thumbnail: input.thumbnail } : {}),
      authoringDraft: {
        promise: input.promise,
        completionPolicy: { requiredAssessmentKeys: [], outcomeMappings: [] },
        creatorContent: input.creatorContent,
      },
      expectedRevision: input.expectedRevision,
    }),
  }, true);

  revalidatePath(`/instructor/courses/${courseId}`);
  revalidatePath(`/instructor/courses/${courseId}/detail`);
  revalidateTag('courses', 'max');
  return { success: result.success, code: result.code, message: result.message, data: result.data };
}

export async function preflightSingleVideoCourseAction(courseId: string, input: {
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
  thumbnail?: string;
  expectedSourceFingerprint?: string;
}) {
  return callApi<CoursePublishPreflightDto>(`/course/api/instructor/courses/${encodeURIComponent(courseId)}/publish-preflight`, {
    method: 'POST',
    body: JSON.stringify({
      completionMode: 'CONTENT_ONLY',
      requiredAssessmentKeys: [],
      outcomeMappings: [],
      ...input,
    }),
  }, true);
}

export async function publishSingleVideoCourseAction(courseId: string, input: {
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
  thumbnail?: string;
  expectedSourceFingerprint: string;
}) {
  const result = await callApi<CourseDto>(`/course/api/courses/${encodeURIComponent(courseId)}/publish`, {
    method: 'POST',
    body: JSON.stringify({
      completionMode: 'CONTENT_ONLY',
      requiredAssessmentKeys: [],
      outcomeMappings: [],
      ...input,
    }),
    signal: AbortSignal.timeout(45_000),
  }, true);

  revalidatePath(`/instructor/courses/${courseId}`);
  revalidatePath(`/instructor/courses/${courseId}/detail`);
  revalidatePath('/courses');
  revalidateTag('courses', 'max');
  return { success: result.success, code: result.code, message: result.message, data: result.data };
}
