'use server';

import { callApi, type ApiResponse } from '@/lib/api-client';

export type QaAnswer = { id: string; content: string; isInstructor: boolean; userRole: string; createdAt: string };
export type QaQuestion = {
  id: string;
  courseId: string;
  lessonId: string | null;
  title: string;
  content: string;
  isAnswered: boolean;
  createdAt: string;
  answers: QaAnswer[];
};

export async function listQuestionsAction(courseId: string, lessonId?: string): Promise<ApiResponse<QaQuestion[]>> {
  const query = lessonId ? `?lessonId=${encodeURIComponent(lessonId)}` : '';
  return callApi(`/learning/api/courses/${courseId}/qa${query}`, { method: 'GET' }, true);
}

export async function createQuestionAction(courseId: string, input: { title: string; content: string; lessonId?: string }): Promise<ApiResponse<QaQuestion>> {
  return callApi(`/learning/api/courses/${courseId}/qa`, { method: 'POST', body: JSON.stringify(input) }, true);
}

export async function answerQuestionAction(courseId: string, questionId: string, content: string): Promise<ApiResponse<QaAnswer>> {
  return callApi(`/learning/api/courses/${courseId}/qa/${questionId}/answers`, { method: 'POST', body: JSON.stringify({ content }) }, true);
}
