'use server';

import {
  creatorPracticeSubmissionInputSchema,
  creatorPracticeSubmissionReviewInputSchema,
  creatorPracticeSubmissionStatusSchema,
  type CreatorPracticeSubmissionDto,
  type CreatorPracticeSubmissionInput,
  type CreatorPracticeSubmissionQueuePageDto,
  type CreatorPracticeSubmissionReviewInput,
  type CreatorPracticeSubmissionStatus,
} from '@lms/types';
import { callApi } from '@/lib/server/api-client';
import { z } from 'zod';

const LEARNING_PREFIX = process.env.LEARNING_PREFIX || process.env.NEXT_PUBLIC_LEARNING_PREFIX || '/learning';
const LEARNING_API_PREFIX = `${LEARNING_PREFIX}/api`;
const routeIdSchema = (maximum = 180) => z.string().trim().min(1).max(maximum);

type CreatorPracticeActionFailure = { success: false; reason?: 'CONFLICT' | 'UNAVAILABLE' | 'FAILED' };
export type CreatorPracticeActionResult<T> = { success: true; data: T } | CreatorPracticeActionFailure;

function safeResult<T>(result: { success: boolean; code: number; data: T | null }): CreatorPracticeActionResult<T> {
  if (result.success && result.data !== null) return { success: true, data: result.data };
  return { success: false, reason: result.code === 409 ? 'CONFLICT' : result.code >= 500 ? 'UNAVAILABLE' : 'FAILED' };
}

export async function createCreatorPracticeSubmissionAction(
  courseId: string,
  practiceKey: string,
  input: CreatorPracticeSubmissionInput,
  idempotencyKey: string,
): Promise<CreatorPracticeActionResult<CreatorPracticeSubmissionDto>> {
  const courseIdCheck = routeIdSchema().safeParse(courseId);
  const practiceKeyCheck = routeIdSchema().safeParse(practiceKey);
  const validatedInput = creatorPracticeSubmissionInputSchema.safeParse(input);
  const validatedKey = routeIdSchema(200).safeParse(idempotencyKey);
  if (!courseIdCheck.success || !practiceKeyCheck.success || !validatedInput.success || !validatedKey.success) return { success: false };

  try {
    const result = await callApi<CreatorPracticeSubmissionDto>(
      `${LEARNING_API_PREFIX}/learn/${encodeURIComponent(courseIdCheck.data)}/practices/${encodeURIComponent(practiceKeyCheck.data)}/submissions`,
      {
        method: 'POST',
        headers: { 'x-idempotency-key': validatedKey.data },
        body: JSON.stringify(validatedInput.data),
      },
      true,
    );
    return safeResult(result);
  } catch {
    return { success: false };
  }
}

export async function getCreatorPracticeSubmissionHistoryAction(input: {
  courseId: string;
  practiceKey: string;
  courseVersionId: string;
  lessonVersionId: string;
}): Promise<CreatorPracticeActionResult<CreatorPracticeSubmissionDto[]>> {
  const schema = routeIdSchema();
  const courseId = schema.safeParse(input.courseId);
  const practiceKey = schema.safeParse(input.practiceKey);
  const courseVersionId = schema.safeParse(input.courseVersionId);
  const lessonVersionId = schema.safeParse(input.lessonVersionId);
  if (!courseId.success || !practiceKey.success || !courseVersionId.success || !lessonVersionId.success) return { success: false };

  const query = new URLSearchParams({ courseVersionId: courseVersionId.data, lessonVersionId: lessonVersionId.data });
  try {
    const result = await callApi<CreatorPracticeSubmissionDto[]>(
      `${LEARNING_API_PREFIX}/learn/${encodeURIComponent(courseId.data)}/practices/${encodeURIComponent(practiceKey.data)}/submissions?${query.toString()}`,
      { method: 'GET' },
      true,
    );
    return safeResult(result);
  } catch {
    return { success: false };
  }
}

export async function getCreatorPracticeSubmissionQueueAction(input: {
  status: CreatorPracticeSubmissionStatus;
  cursor?: string | null;
  limit?: number;
}): Promise<CreatorPracticeActionResult<CreatorPracticeSubmissionQueuePageDto>> {
  const validatedStatus = creatorPracticeSubmissionStatusSchema.safeParse(input.status);
  const cursor = input.cursor ? routeIdSchema(512).safeParse(input.cursor) : null;
  const limit = Number.isInteger(input.limit) && (input.limit ?? 0) >= 1 && (input.limit ?? 0) <= 50 ? input.limit : 25;
  if (!validatedStatus.success || (cursor && !cursor.success)) return { success: false };

  const query = new URLSearchParams({ status: validatedStatus.data, limit: String(limit) });
  if (cursor?.success) query.set('cursor', cursor.data);
  try {
    const result = await callApi<CreatorPracticeSubmissionQueuePageDto>(
      `${LEARNING_API_PREFIX}/instructor/creator-practice-submissions?${query.toString()}`,
      { method: 'GET' },
      true,
    );
    return safeResult(result);
  } catch {
    return { success: false };
  }
}

export async function getCreatorPracticeReviewHistoryAction(
  submissionId: string,
): Promise<CreatorPracticeActionResult<CreatorPracticeSubmissionDto[]>> {
  const validatedId = routeIdSchema().safeParse(submissionId);
  if (!validatedId.success) return { success: false };

  try {
    const result = await callApi<CreatorPracticeSubmissionDto[]>(
      `${LEARNING_API_PREFIX}/instructor/creator-practice-submissions/${encodeURIComponent(validatedId.data)}/history`,
      { method: 'GET' },
      true,
    );
    return safeResult(result);
  } catch {
    return { success: false };
  }
}

export async function reviewCreatorPracticeSubmissionAction(
  submissionId: string,
  input: CreatorPracticeSubmissionReviewInput,
): Promise<CreatorPracticeActionResult<CreatorPracticeSubmissionDto>> {
  const validatedId = routeIdSchema().safeParse(submissionId);
  const validatedInput = creatorPracticeSubmissionReviewInputSchema.safeParse(input);
  if (!validatedId.success || !validatedInput.success) return { success: false };

  try {
    const result = await callApi<CreatorPracticeSubmissionDto>(
      `${LEARNING_API_PREFIX}/creator-practice-submissions/${encodeURIComponent(validatedId.data)}/review`,
      { method: 'POST', body: JSON.stringify(validatedInput.data) },
      true,
    );
    return safeResult(result);
  } catch {
    return { success: false };
  }
}
