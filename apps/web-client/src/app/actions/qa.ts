'use server';

import { callApi, type ApiResponse } from '@/lib/server/api-client';
import type { CreatorQaInboxDto } from '@lms/types';

export type QaAnswer = {
  id: string;
  content: string;
  isCreator?: boolean;
  /** Retained while older Learning responses still expose the legacy field. */
  isInstructor?: boolean;
  userRole: string;
  userName?: string;
  createdAt: string;
};

export type QaQuestion = {
  id: string;
  courseId: string;
  lessonId: string | null;
  courseVersionId?: string | null;
  courseTitle?: string | null;
  courseSlug?: string | null;
  lessonTitle?: string | null;
  title: string;
  content: string;
  isAnswered: boolean;
  userName?: string;
  userRole?: string;
  createdAt: string;
  answers: QaAnswer[];
};

export type QaQuestionList = {
  items: QaQuestion[];
  status: 'all' | 'open' | 'answered';
  pagination: { page: number; limit: number; total: number; totalPages: number };
};

export async function listQuestionsAction(
  courseId: string,
  lessonId?: string,
  unanswered?: boolean,
  options?: { query?: string; courseVersionId?: string },
): Promise<ApiResponse<QaQuestion[]>> {
  const params = new URLSearchParams();
  if (lessonId) params.set('lessonId', lessonId);
  if (unanswered) params.set('unanswered', 'true');
  if (options?.query?.trim()) params.set('q', options.query.trim());
  if (options?.courseVersionId) params.set('courseVersionId', options.courseVersionId);
  const query = params.toString() ? `?${params.toString()}` : '';
  return callApi(`/learning/api/courses/${courseId}/qa${query}`, { method: 'GET' }, true);
}

export async function getCreatorQaInboxAction(filters: {
  courseId?: string;
  status?: 'all' | 'unanswered';
  date?: string;
  page?: number;
  questionId?: string;
} = {}): Promise<ApiResponse<CreatorQaInboxDto>> {
  const params = new URLSearchParams();
  if (filters.courseId) params.set('courseId', filters.courseId);
  if (filters.status) params.set('status', filters.status);
  if (filters.date) params.set('date', filters.date);
  if (filters.page) params.set('page', String(filters.page));
  if (filters.questionId) params.set('questionId', filters.questionId);
  const query = params.size > 0 ? `?${params.toString()}` : '';
  return callApi(`/learning/api/creator/qa-inbox${query}`, { method: 'GET' }, true);
}

export async function listMyQuestionsAction(
  status: 'all' | 'open' | 'answered' = 'all',
  page = 1,
  limit = 10,
  expectedUserId?: string,
): Promise<ApiResponse<QaQuestionList>> {
  const params = new URLSearchParams({ status, page: String(page), limit: String(limit) });
  return callApi(`/learning/api/qa/my?${params.toString()}`, { method: 'GET' }, true, undefined, expectedUserId);
}

export async function getQuestionAction(questionId: string, expectedUserId?: string): Promise<ApiResponse<QaQuestion>> {
  return callApi(`/learning/api/qa/${encodeURIComponent(questionId)}`, { method: 'GET' }, true, undefined, expectedUserId);
}

export async function createQuestionAction(courseId: string, input: { title: string; content: string; lessonId?: string; idempotencyKey: string }): Promise<ApiResponse<QaQuestion>> {
  return callApi(`/learning/api/courses/${courseId}/qa`, { method: 'POST', body: JSON.stringify(input) }, true);
}

export async function answerQuestionAction(courseId: string, questionId: string, content: string, idempotencyKey: string, expectedUserId?: string): Promise<ApiResponse<QaAnswer>> {
  return callApi(`/learning/api/courses/${courseId}/qa/${questionId}/answers`, { method: 'POST', body: JSON.stringify({ content, idempotencyKey }) }, true, undefined, expectedUserId);
}
