'use server';

import { callApi, type ApiResponse } from '@/lib/api-client';

export type QaAnswer = {
  id: string;
  content: string;
  isInstructor: boolean;
  userRole: string;
  userName?: string;
  createdAt: string;
};

export type QaQuestion = {
  id: string;
  courseId: string;
  lessonId: string | null;
  title: string;
  content: string;
  isAnswered: boolean;
  userName?: string;
  userRole?: string;
  createdAt: string;
  answers: QaAnswer[];
};

export async function listQuestionsAction(
  courseId: string,
  lessonId?: string,
  unanswered?: boolean,
): Promise<ApiResponse<QaQuestion[]>> {
  const params = new URLSearchParams();
  if (lessonId) params.set('lessonId', lessonId);
  if (unanswered) params.set('unanswered', 'true');
  const query = params.toString() ? `?${params.toString()}` : '';
  return callApi(`/learning/api/courses/${courseId}/qa${query}`, { method: 'GET' }, true);
}

export async function createQuestionAction(courseId: string, input: { title: string; content: string; lessonId?: string }): Promise<ApiResponse<QaQuestion>> {
  return callApi(`/learning/api/courses/${courseId}/qa`, { method: 'POST', body: JSON.stringify(input) }, true);
}

export async function answerQuestionAction(courseId: string, questionId: string, content: string): Promise<ApiResponse<QaAnswer>> {
  return callApi(`/learning/api/courses/${courseId}/qa/${questionId}/answers`, { method: 'POST', body: JSON.stringify({ content }) }, true);
}
