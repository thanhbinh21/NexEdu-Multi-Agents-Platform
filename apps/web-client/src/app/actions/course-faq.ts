'use server';

import { revalidatePath } from 'next/cache';
import { callApi, type ApiResponse } from '@/lib/server/api-client';

export type CourseFaqDto = {
  id: string;
  courseId: string;
  courseVersionId: string;
  lessonId: string | null;
  question: string;
  answer: string;
  revision: number;
  displayOrder: number;
  isPublished: boolean;
  isHidden: boolean;
  sourceAvailable?: boolean;
  sourceQuestionId?: string | null;
  sourceAnswerId?: string | null;
  updatedAt?: string;
};

export type CourseFaqReportDto = {
  id: string;
  faqId: string;
  reason: string;
  status: string;
  createdAt: string;
  faq: Pick<CourseFaqDto, 'id' | 'lessonId' | 'question' | 'answer' | 'revision' | 'displayOrder' | 'isPublished' | 'isHidden'> & {
    courseId: string | null;
    courseVersionId: string | null;
    creatorPathId?: string | null;
    creatorPathRevision?: number | null;
  };
};

export type CreatorPathFaqDto = Omit<CourseFaqDto, 'courseId' | 'courseVersionId' | 'lessonId'> & {
  creatorPathId: string;
  creatorPathRevision: number;
  targetContentId: string | null;
};

export async function listCreatorPathFaqsAction(pathId: string, creatorPathRevision?: number, contentId?: string) {
  const params = new URLSearchParams();
  if (creatorPathRevision) params.set('creatorPathRevision', String(creatorPathRevision));
  if (contentId) params.set('contentId', contentId);
  const query = params.size ? `?${params.toString()}` : '';
  return callApi<CreatorPathFaqDto[]>(`/learning/api/creator-paths/${encodeURIComponent(pathId)}/faqs${query}`, { method: 'GET' }, true);
}

export async function createCreatorPathFaqAction(pathId: string, input: {
  commandId: string; creatorPathRevision: number; question: string; answer: string;
  targetContentId?: string | null;
  sourceQuestionId?: string | null; sourceAnswerId?: string | null;
}) {
  return callApi<CreatorPathFaqDto>(`/learning/api/creator-paths/${encodeURIComponent(pathId)}/faqs`, { method: 'POST', body: JSON.stringify(input) }, true);
}

export async function updateCreatorPathFaqAction(pathId: string, faqId: string, input: {
  expectedRevision: number; question: string; answer: string; displayOrder: number; isPublished: boolean;
  targetContentId?: string | null;
  sourceQuestionId?: string | null; sourceAnswerId?: string | null;
}) {
  return callApi<CreatorPathFaqDto>(`/learning/api/creator-paths/${encodeURIComponent(pathId)}/faqs/${encodeURIComponent(faqId)}`, { method: 'PUT', body: JSON.stringify(input) }, true);
}

export async function reportCreatorPathFaqAction(pathId: string, faqId: string, input: { reason: string; idempotencyKey: string }) {
  return callApi<{ id: string; status: string }>(`/learning/api/creator-paths/${encodeURIComponent(pathId)}/faqs/${encodeURIComponent(faqId)}/reports`, { method: 'POST', body: JSON.stringify(input) }, true);
}

export async function listCourseFaqsAction(courseId: string, courseVersionId?: string, lessonId?: string) {
  const params = new URLSearchParams();
  if (courseVersionId) params.set('courseVersionId', courseVersionId);
  if (lessonId) params.set('lessonId', lessonId);
  const query = params.size ? `?${params.toString()}` : '';
  return callApi<CourseFaqDto[]>(`/learning/api/courses/${encodeURIComponent(courseId)}/faqs${query}`, { method: 'GET' }, true);
}

export async function createCourseFaqAction(courseId: string, input: {
  commandId: string;
  courseVersionId: string;
  question: string;
  answer: string;
  lessonId?: string | null;
  sourceQuestionId?: string | null;
  sourceAnswerId?: string | null;
}): Promise<ApiResponse<CourseFaqDto>> {
  const result = await callApi<CourseFaqDto>(`/learning/api/courses/${encodeURIComponent(courseId)}/faqs`, {
    method: 'POST', body: JSON.stringify(input),
  }, true);
  return result;
}

export async function updateCourseFaqAction(courseId: string, faqId: string, input: {
  expectedRevision: number;
  question: string;
  answer: string;
  lessonId?: string | null;
  sourceQuestionId?: string | null;
  sourceAnswerId?: string | null;
  displayOrder: number;
  isPublished: boolean;
}): Promise<ApiResponse<CourseFaqDto>> {
  const result = await callApi<CourseFaqDto>(`/learning/api/courses/${encodeURIComponent(courseId)}/faqs/${encodeURIComponent(faqId)}`, {
    method: 'PUT', body: JSON.stringify(input),
  }, true);
  return result;
}

export async function reportCourseFaqAction(courseId: string, faqId: string, input: { reason: string; idempotencyKey: string }) {
  return callApi<{ id: string; status: string }>(`/learning/api/courses/${encodeURIComponent(courseId)}/faqs/${encodeURIComponent(faqId)}/reports`, {
    method: 'POST', body: JSON.stringify(input),
  }, true);
}

export async function getAdminCourseFaqReportsAction() {
  return callApi<CourseFaqReportDto[]>('/learning/api/admin/course-faq-reports', { method: 'GET' }, true);
}

export async function resolveAdminCourseFaqReportAction(reportId: string, input: {
  action: 'HIDE' | 'DISMISS';
  reason: string;
  expectedRevision?: number;
}) {
  const result = await callApi<{ reportId: string; faqId: string; status: string }>(`/learning/api/admin/course-faq-reports/${encodeURIComponent(reportId)}`, {
    method: 'PATCH', body: JSON.stringify(input),
  }, true);
  revalidatePath('/admin/course-faq-reports');
  return result;
}
