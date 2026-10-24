'use server';

import { revalidatePath, revalidateTag } from 'next/cache';
import { callApi } from '@/lib/server/api-client';
import type { CreatorContentSnapshot, CreatorResourcePublicView, CreatorResourceAccessView } from '@lms/types';
import { creatorSelectorKey } from '@lms/types';
import { restoreSessionAction } from './auth';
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

  if (result.success) revalidatePath('/creator/studio/courses');
  return { success: result.success, code: result.code, message: result.message, data: result.data };
}

export async function saveSingleVideoCourseDraftAction(courseId: string, input: {
  commandId?: string;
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
  primaryLessonPatch?: {
    title?: string;
    videoUrl?: string | null;
    mediaAssetId?: string | null;
    content?: string | null;
    isFree?: boolean;
  };
}) {
  const commandId = input.commandId || crypto.randomUUID();
  const result = await callApi<Record<string, unknown>>(`/course/api/instructor/courses/${encodeURIComponent(courseId)}/draft-save`, {
    method: 'POST',
    body: JSON.stringify({
      commandId,
      expectedRevision: input.expectedRevision,
      metadata: {
        title: input.title,
        description: input.description,
        price: input.price,
        ...(input.thumbnail ? { thumbnail: input.thumbnail } : {}),
      },
      authoringDraft: {
        promise: input.promise,
        completionPolicy: { requiredAssessmentKeys: [], outcomeMappings: [] },
        creatorContent: input.creatorContent,
      },
      ...(input.primaryLessonPatch ? { primaryLessonPatch: input.primaryLessonPatch } : {}),
    }),
  }, true);

  revalidatePath(`/creator/studio/courses/${courseId}`);
  revalidatePath(`/creator/studio/courses/${courseId}/detail`);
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

  revalidatePath(`/creator/studio/courses/${courseId}`);
  revalidatePath(`/creator/studio/courses/${courseId}/detail`);
  revalidatePath('/courses');
  revalidateTag('courses', 'max');
  return { success: result.success, code: result.code, message: result.message, data: result.data };
}

export interface CourseReviewSubmissionDto {
  id: string;
  courseId: string;
  status: 'SUBMITTED' | 'CHANGES_REQUESTED' | 'REJECTED' | 'APPROVED' | 'WITHDRAWN' | 'PUBLISHED';
  revision: number;
  sourceFingerprint: string;
  submittedBy: string;
  reviewedBy?: string | null;
  reviewedAt?: string | null;
  reason?: string | null;
  createdAt: string;
  updatedAt: string;
  courseVersionId?: string | null;
  contentHash?: string;
  snapshot?: Record<string, unknown>;
  course?: {
    id: string;
    title: string;
    instructorId: string;
    thumbnail?: string | null;
    status: string;
    slug?: string;
    draftRevision?: number;
    price?: number;
  };
  courseVersion?: {
    [key: string]: unknown;
    id: string;
    versionNumber: number;
    title: string;
    description?: string | null;
    thumbnail?: string | null;
    price?: string | number;
    sections: Array<{
      id: string;
      title: string;
      order: number;
      lessons: Array<{
        id: string;
        title: string;
        order: number;
        type: string;
        isFree?: boolean;
        content?: string | null;
        videoSource?: 'UPLOAD' | 'YOUTUBE' | null;
        mediaAssetId?: string | null;
        videoUrl?: string | null;
        transcripts?: Array<{
          id: string;
          language: string;
          status: string;
          reviewStatus: string;
          fullText?: string | null;
          segments?: unknown;
        }>;
      }>;
    }>;
  };
}

export async function submitCourseForReviewAction(courseId: string, input: {
  commandId?: string;
  expectedRevision: number;
  expectedSourceFingerprint?: string;
  publishInput: {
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
    completionMode?: 'CONTENT_ONLY' | 'ASSESSED';
    requiredAssessmentKeys?: string[];
    outcomeMappings?: unknown[];
    thumbnail?: string;
  };
}) {
  const commandId = input.commandId || crypto.randomUUID();
  const result = await callApi<{
    submissionId: string;
    status: string;
    revision: number;
  }>(`/course/api/instructor/courses/${encodeURIComponent(courseId)}/submissions`, {
    method: 'POST',
    body: JSON.stringify({
      commandId,
      expectedRevision: input.expectedRevision,
      expectedSourceFingerprint: input.expectedSourceFingerprint,
      publishInput: input.publishInput,
    }),
  }, true);

  if (result.success) {
    revalidatePath(`/creator/studio/courses/${courseId}`);
    revalidatePath(`/creator/studio/courses/${courseId}/detail`);
    revalidatePath('/creator/studio/courses');
    revalidatePath('/admin/courses');
  }
  return result;
}

export async function withdrawCourseSubmissionAction(submissionId: string, input: {
  commandId?: string;
  reason: string;
  expectedRevision?: number;
}) {
  const commandId = input.commandId || crypto.randomUUID();
  const result = await callApi<{
    submissionId: string;
    status: string;
    revision: number;
  }>(`/course/api/instructor/submissions/${encodeURIComponent(submissionId)}/withdraw`, {
    method: 'POST',
    body: JSON.stringify({
      commandId,
      reason: input.reason,
      expectedRevision: input.expectedRevision,
    }),
  }, true);

  if (result.success) {
    revalidatePath('/creator/studio/courses');
    revalidatePath('/admin/courses');
  }
  return result;
}

export async function getCourseSubmissionsAction(courseId: string) {
  return callApi<{
    courseId: string;
    draftRevision: number;
    activeSubmission: CourseReviewSubmissionDto | null;
    publishedVersion: { id: string; versionNumber: number; publishedAt: string; title: string } | null;
    submissions: CourseReviewSubmissionDto[];
  }>(`/course/api/instructor/courses/${encodeURIComponent(courseId)}/workflow`, {
    method: 'GET',
  }, true);
}

export async function getInstructorCoursePreviewAction(courseId: string) {
  return callApi<Record<string, unknown>>(`/course/api/instructor/courses/${encodeURIComponent(courseId)}/preview`, {
    method: 'GET',
  }, true);
}

export async function listCreatorRoadmapResourcesAction(courseId: string, courseVersionId: string) {
  return callApi<{
    course: { id: string; title: string };
    courseVersion: { id: string; versionNumber: number };
    resources: Array<{
      key: string;
      kind: 'SECTION' | 'LESSON' | 'RESOURCE';
      title: string;
      selector: Record<string, unknown>;
      suggestedOutcomes: string[];
      previewText?: string;
    }>;
  }>(`/course/api/creator/roadmap/resources?courseId=${encodeURIComponent(courseId)}&courseVersionId=${encodeURIComponent(courseVersionId)}`, {
    method: 'GET',
  }, true);
}

export async function listCreatorItemMappingsAction(courseVersionId?: string) {
  const qs = courseVersionId ? `?courseVersionId=${encodeURIComponent(courseVersionId)}` : '';
  const res = await callApi<{
    items?: Array<Record<string, unknown>>;
    mappings?: Array<Record<string, unknown>>;
    catalogRevision: number;
  }>(`/course/api/creator/roadmap/mappings${qs}`, {
    method: 'GET',
  }, true);

  if (res.success && res.data) {
    const list = res.data.mappings || res.data.items || [];
    return {
      ...res,
      data: {
        catalogRevision: res.data.catalogRevision ?? 0,
        mappings: list,
        items: list,
      },
    };
  }
  return res;
}

export async function proposeItemMappingAction(input: {
  commandId?: string;
  expectedCatalogRevision: number;
  source: Record<string, unknown>;
  targetItemId: string;
  outcomeIds: string[];
  context: string;
  additionalValue?: string;
  rightsBasis: string;
}) {
  const commandId = input.commandId || crypto.randomUUID();
  const result = await callApi<Record<string, unknown>>('/course/api/creator/roadmap/mappings', {
    method: 'POST',
    body: JSON.stringify({
      ...input,
      commandId,
    }),
  }, true);

  if (result.success) {
    revalidatePath('/creator/studio/courses');
    revalidatePath('/admin/roadmaps');
  }
  return result;
}

export async function updateItemMappingProposalAction(id: string, input: {
  commandId?: string;
  expectedRevision: number;
  expectedCatalogRevision: number;
  context: string;
  additionalValue?: string;
  outcomeIds: string[];
  rightsBasis: string;
}) {
  const commandId = input.commandId || crypto.randomUUID();
  const result = await callApi<Record<string, unknown>>(`/course/api/creator/roadmap/mappings/${encodeURIComponent(id)}`, {
    method: 'PUT',
    body: JSON.stringify({
      ...input,
      commandId,
    }),
  }, true);

  if (result.success) {
    revalidatePath('/creator/studio/courses');
    revalidatePath('/admin/roadmaps');
  }
  return result;
}

export async function withdrawItemMappingProposalAction(id: string, input: {
  commandId?: string;
  expectedRevision: number;
  expectedCatalogRevision: number;
  reason?: string;
}) {
  const commandId = input.commandId || crypto.randomUUID();
  const result = await callApi<Record<string, unknown>>(`/course/api/creator/roadmap/mappings/${encodeURIComponent(id)}/withdraw`, {
    method: 'POST',
    body: JSON.stringify({
      ...input,
      commandId,
    }),
  }, true);

  if (result.success) {
    revalidatePath('/creator/studio/courses');
    revalidatePath('/admin/roadmaps');
  }
  return result;
}

// ---------------------------------------------------------------------------
// Admin Review Actions (WP10)
// ---------------------------------------------------------------------------

export async function listAdminCourseSubmissionsAction(query?: {
  page?: number;
  limit?: number;
  status?: string;
  search?: string;
}) {
  const params = new URLSearchParams();
  if (query?.page) params.set('page', String(query.page));
  if (query?.limit) params.set('limit', String(query.limit));
  if (query?.status && query.status !== 'ALL') params.set('status', query.status);
  if (query?.search) params.set('search', query.search);

  const qs = params.toString() ? `?${params.toString()}` : '';
  return callApi<{
    submissions: CourseReviewSubmissionDto[];
    pagination: {
      page: number;
      limit: number;
      total: number;
      totalPages: number;
    };
  }>(`/course/api/admin/course-submissions${qs}`, {
    method: 'GET',
  }, true);
}

export interface AdminCourseSubmissionDetailResponse {
  submission: CourseReviewSubmissionDto;
  liveVersion?: Record<string, unknown> | null;
  previousSubmissions?: Array<{
    id: string;
    revision: number;
    status: string;
    reason: string | null;
    reviewedBy: string | null;
    reviewedAt: string | null;
    createdAt: string;
  }>;
}

export async function getAdminCourseSubmissionDetailAction(id: string) {
  return callApi<AdminCourseSubmissionDetailResponse>(`/course/api/admin/course-submissions/${encodeURIComponent(id)}`, {
    method: 'GET',
  }, true);
}

export async function reviewAdminCourseSubmissionAction(id: string, input: {
  commandId?: string;
  decision: 'APPROVE' | 'REQUEST_CHANGES' | 'REJECT';
  reason: string;
  expectedRevision: number;
  sourceFingerprint?: string;
}) {
  const commandId = input.commandId || crypto.randomUUID();
  const result = await callApi<Record<string, unknown>>(`/course/api/admin/course-submissions/${encodeURIComponent(id)}/review`, {
    method: 'POST',
    body: JSON.stringify({
      commandId,
      decision: input.decision,
      reason: input.reason,
      expectedRevision: input.expectedRevision,
      sourceFingerprint: input.sourceFingerprint,
    }),
  }, true);

  if (result.success) {
    revalidatePath('/admin/courses');
    revalidatePath(`/admin/courses/submissions/${id}`);
    revalidatePath('/creator/studio/courses');
  }
  return result;
}

export async function publishApprovedCourseSubmissionAction(courseId: string, submissionId: string, input: {
  commandId: string;
  expectedRevision: number;
  expectedSourceFingerprint: string;
}) {
  const result = await callApi<CourseDto>(`/course/api/courses/${encodeURIComponent(courseId)}/publish`, {
    method: 'POST',
    body: JSON.stringify({
      submissionId,
      ...input,
    }),
  }, true);

  if (result.success) {
    revalidatePath(`/admin/courses`);
    revalidatePath(`/creator/studio/courses/${courseId}`);
    revalidatePath('/courses');
  }
  return result;
}

export async function listAdminRoadmapMappingsAction(status?: string) {
  const qs = status && status !== 'ALL' ? `?status=${encodeURIComponent(status)}` : '';
  const res = await callApi<{
    items?: Array<Record<string, unknown>>;
    mappings?: Array<Record<string, unknown>>;
    catalogRevision: number;
  }>(`/course/api/admin/roadmap-mappings${qs}`, {
    method: 'GET',
  }, true);

  if (res.success && res.data) {
    const list = res.data.mappings || res.data.items || [];
    return {
      ...res,
      data: {
        catalogRevision: res.data.catalogRevision ?? 0,
        mappings: list,
        items: list,
      },
    };
  }
  return res;
}

export async function reviewAdminRoadmapMappingAction(id: string, input: {
  commandId?: string;
  decision: 'APPROVE' | 'REQUEST_CHANGES' | 'REJECT';
  reason?: string;
  expectedRevision: number;
  expectedCatalogRevision: number;
}) {
  const commandId = input.commandId || crypto.randomUUID();
  const result = await callApi<Record<string, unknown>>(`/course/api/admin/roadmap-mappings/${encodeURIComponent(id)}/review`, {
    method: 'POST',
    body: JSON.stringify({
      commandId,
      decision: input.decision,
      reason: input.reason,
      expectedRevision: input.expectedRevision,
      expectedCatalogRevision: input.expectedCatalogRevision,
    }),
  }, true);

  if (result.success) {
    revalidatePath('/admin/roadmaps');
    revalidatePath('/creator/studio/courses');
  }
  return result;
}

export async function getCreatorResourceCardsAction(resourceIds: string[]) {
  const ids = [...new Set(resourceIds)].slice(0, 50);
  const [session, views] = await Promise.all([
    restoreSessionAction(),
    Promise.all(ids.map(async id => ({ id, result: await callApi<CreatorResourcePublicView>(`/course/api/public/creator-resources/${encodeURIComponent(id)}`, { cache: 'no-store' }) }))),
  ]);
  const valid = views.filter(view => view.result.success && view.result.data);
  const access = valid.length ? await callApi<CreatorResourceAccessView[]>('/learning/api/resource-access/resolve', {
    method: 'POST', body: JSON.stringify({ requests: valid.map(view => ({ courseId: view.result.data!.courseId, selector: view.result.data!.selector })) }),
  }, Boolean(session.success && session.user), undefined, session.user?.id) : null;
  return views.map(view => ({
    id: view.id,
    resource: view.result.success ? view.result.data : null,
    access: access?.success && view.result.data ? access.data?.find(value => value.courseId === view.result.data!.courseId && creatorSelectorKey(value.selector) === creatorSelectorKey(view.result.data!.selector)) ?? null : null,
    message: view.result.success && access?.success ? null : 'Chưa kiểm chứng được giá hoặc quyền truy cập. Thử lại.',
  }));
}
