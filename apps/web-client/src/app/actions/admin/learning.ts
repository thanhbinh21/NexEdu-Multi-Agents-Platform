'use server';

import { callApi, type ApiResponse } from '@/lib/server/api-client';
import { buildAdminQueryString, safeAdminErrorMessage } from '@/lib/admin-api';
import type { PaginationDto } from './types';

export interface AdminLearningSummaryDto {
  totalEnrollments: number;
  newEnrollmentsInRange?: number;
  activeEnrollments: number;
  activeEnrollmentsStock?: number;
  revokedEnrollments: number;
  completedCourses: number;
  totalCertificates: number;
  issuedCertificates: number;
  revokedCertificates: number;
  activePersonalRoadmaps: number;
  archivedPersonalRoadmaps: number;
  personalRoadmapsWithNotesStock?: number;
  totalPersonalNotesCount?: number;
  totalAssessmentAttempts: number;
  passedAssessmentAttempts: number;
  roadmapItemProgressCount: number;
  uniqueActiveLearners?: number;
  canonicalCoverage?: {
    available: boolean;
    publishedRoadmapsCount: number;
    roleRoadmapsCount: number;
    skillRoadmapsCount: number;
    publishedItemsCount: number;
  };
  range?: { from: string; to: string } | null;
  from?: string | null;
  to?: string | null;
  capturedAt: string;
}

export interface AdminEnrollmentItemDto {
  id: string;
  userId: string;
  courseId: string;
  courseVersionId: string | null;
  orderId: string | null;
  enrolledAt: string;
  revokedAt: string | null;
  revocationReason: string | null;
  _count: {
    lessonProgresses: number;
  };
}

export interface AdminPersonalRoadmapItemDto {
  id: string;
  ownerId: string;
  title: string;
  sourceRoadmapId: string | null;
  status: string;
  revision: number;
  createdAt: string;
  updatedAt: string;
  archivedAt: string | null;
}

export interface AdminLearningLearnerItemDto {
  userId: string;
  lastActivityAt: string;
  activeEnrollmentsCount: number;
  revokedEnrollmentsCount: number;
  totalEnrollmentsCount: number;
  personalRoadmapsCount: number;
  activePersonalRoadmapsCount: number;
  archivedPersonalRoadmapsCount: number;
  completedRoadmapItemsCount: number;
  inProgressRoadmapItemsCount: number;
  personalNotesCount: number;
}

export interface AdminLearningLearnerDetailDto {
  userId: string;
  enrollments: Array<{
    id: string;
    courseId: string;
    courseVersionId: string | null;
    enrolledAt: string;
    revokedAt: string | null;
    revocationReason: string | null;
    lessonProgressesCount: number;
  }>;
  personalRoadmaps: Array<{
    id: string;
    title: string;
    sourceRoadmapId: string | null;
    status: string;
    revision: number;
    createdAt: string;
    updatedAt: string;
    archivedAt: string | null;
    notesCount: number;
    itemProgressSummary: {
      totalItems: number;
      completedCount: number;
      inProgressCount: number;
      notStartedCount: number;
    };
  }>;
  roadmapItemProgressSummary: {
    completedCount: number;
    inProgressCount: number;
    learningCount: number;
    reviewedCount: number;
    totalTrackedCount: number;
  };
}

export interface AdminAssessmentAttemptItemDto {
  id: string;
  enrollmentId: string;
  assessmentVersionId: string;
  attemptNumber: number;
  status: string;
  scoreEarned: number | null;
  totalPoints: number | null;
  percentage: number | null;
  isPassed: boolean | null;
  startedAt: string;
  submittedAt: string | null;
  enrollment: { userId: string; courseId: string };
}

export interface AdminMediaAssetItemDto {
  id: string;
  filename: string;
  mimeType: string;
  size: number;
  type: 'VIDEO' | 'IMAGE' | 'DOCUMENT';
  status: 'PENDING' | 'UPLOADED' | 'PROCESSED' | 'FAILED';
  accessClass: string;
  uploaderId: string;
  courseId: string | null;
  lessonId: string | null;
  creatorPathId: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface AdminMediaAssetsResultDto {
  items: AdminMediaAssetItemDto[];
  pagination: PaginationDto;
  summary: {
    totalBytes: number;
    byStatus: Record<string, number>;
    byAccessClass: Record<string, number>;
  };
}

function sanitize<T>(res: ApiResponse<T>, fallback: string): ApiResponse<T> {
  return res.success ? res : { ...res, message: safeAdminErrorMessage(res.code, fallback) };
}

export async function getAdminLearningSummaryAction(params?: {
  from?: string;
  to?: string;
}): Promise<ApiResponse<AdminLearningSummaryDto>> {
  const qs = buildAdminQueryString(params ?? {});
  return sanitize(
    await callApi<AdminLearningSummaryDto>(
      `/learning/api/admin/learning/summary${qs ? `?${qs}` : ''}`,
      { method: 'GET' },
      true,
    ),
    'Chưa thể tải tổng quan hoạt động học tập.',
  );
}

export interface AdminEnrollmentDetailDto extends AdminEnrollmentItemDto {
  lessonProgresses: Array<{
    id: string;
    lessonId: string;
    isCompleted: boolean;
    updatedAt: string;
  }>;
}

export async function getAdminEnrollmentDetailAction(
  enrollmentId: string,
): Promise<ApiResponse<AdminEnrollmentDetailDto>> {
  return sanitize(
    await callApi<AdminEnrollmentDetailDto>(
      `/learning/api/admin/learning/enrollments/${encodeURIComponent(enrollmentId)}`,
      { method: 'GET' },
      true,
    ),
    'Chưa thể tải chi tiết ghi danh.',
  );
}

export async function getAdminLearningEnrollmentsAction(params: {
  page?: number;
  limit?: number;
  status?: string;
  search?: string;
}): Promise<ApiResponse<{ items: AdminEnrollmentItemDto[]; pagination: PaginationDto }>> {
  const qs = buildAdminQueryString(params);
  return sanitize(
    await callApi<{ items: AdminEnrollmentItemDto[]; pagination: PaginationDto }>(
      `/learning/api/admin/learning/enrollments${qs ? `?${qs}` : ''}`,
      { method: 'GET' },
      true,
    ),
    'Chưa thể tải danh sách ghi danh.',
  );
}

export async function getAdminPersonalRoadmapsAction(params: {
  page?: number;
  limit?: number;
  status?: string;
  search?: string;
}): Promise<ApiResponse<{ items: AdminPersonalRoadmapItemDto[]; pagination: PaginationDto }>> {
  const qs = buildAdminQueryString(params);
  return sanitize(
    await callApi<{ items: AdminPersonalRoadmapItemDto[]; pagination: PaginationDto }>(
      `/learning/api/admin/learning/personal-roadmaps${qs ? `?${qs}` : ''}`,
      { method: 'GET' },
      true,
    ),
    'Chưa thể tải danh sách My Roadmap.',
  );
}

export async function getAdminLearningLearnersAction(params: {
  page?: number;
  limit?: number;
  search?: string;
}): Promise<ApiResponse<{ items: AdminLearningLearnerItemDto[]; pagination: PaginationDto }>> {
  const qs = buildAdminQueryString(params);
  return sanitize(
    await callApi<{ items: AdminLearningLearnerItemDto[]; pagination: PaginationDto }>(
      `/learning/api/admin/learning/learners${qs ? `?${qs}` : ''}`,
      { method: 'GET' },
      true,
    ),
    'Chưa thể tải danh sách người học.',
  );
}

export async function getAdminAssessmentAttemptsAction(params: {
  page?: number;
  limit?: number;
  passed?: string;
  search?: string;
}): Promise<ApiResponse<{ items: AdminAssessmentAttemptItemDto[]; pagination: PaginationDto }>> {
  const qs = buildAdminQueryString(params);
  return sanitize(
    await callApi<{ items: AdminAssessmentAttemptItemDto[]; pagination: PaginationDto }>(
      `/learning/api/admin/learning/assessments${qs ? `?${qs}` : ''}`,
      { method: 'GET' },
      true,
    ),
    'Chưa thể tải danh sách đánh giá.',
  );
}

export async function getAdminLearningLearnerDetailAction(
  userId: string,
): Promise<ApiResponse<AdminLearningLearnerDetailDto>> {
  return sanitize(
    await callApi<AdminLearningLearnerDetailDto>(
      `/learning/api/admin/learning/learners/${encodeURIComponent(userId)}`,
      { method: 'GET' },
      true,
    ),
    'Chưa thể tải hồ sơ tiến độ người học.',
  );
}

export async function getAdminMediaAssetsAction(params: {
  page?: number;
  limit?: number;
  type?: string;
  accessClass?: string;
  status?: string;
  search?: string;
}): Promise<ApiResponse<AdminMediaAssetsResultDto>> {
  const qs = buildAdminQueryString(params);
  return sanitize(
    await callApi<AdminMediaAssetsResultDto>(
      `/media/api/admin/assets${qs ? `?${qs}` : ''}`,
      { method: 'GET' },
      true,
    ),
    'Chưa thể tải danh sách tài sản Media.',
  );
}

export interface AdminQaQuestionItemDto {
  id: string;
  courseId: string | null;
  lessonId: string | null;
  userId: string;
  title: string;
  content: string;
  kind: string;
  visibility: string;
  isAnswered: boolean;
  isHidden: boolean;
  hiddenReason: string | null;
  lockedAt: string | null;
  lockedReason: string | null;
  createdAt: string;
  updatedAt: string;
  _count: {
    answers: number;
    reports: number;
  };
}

export async function getAdminQaQuestionsAction(params: {
  page?: number;
  limit?: number;
  status?: string;
  search?: string;
  reportedOnly?: boolean;
}): Promise<ApiResponse<{ items: AdminQaQuestionItemDto[]; pagination: PaginationDto }>> {
  const qs = buildAdminQueryString({
    ...params,
    ...(params.reportedOnly === undefined ? {} : { reportedOnly: String(params.reportedOnly) }),
  });
  return sanitize(
    await callApi<{ items: AdminQaQuestionItemDto[]; pagination: PaginationDto }>(
      `/learning/api/admin/learning/qa${qs ? `?${qs}` : ''}`,
      { method: 'GET' },
      true,
    ),
    'Chưa thể tải danh sách Hỏi đáp.',
  );
}

export interface AdminQaAnswerItemDto {
  id: string;
  questionId: string;
  userId: string;
  content: string;
  isAccepted?: boolean;
  isHidden: boolean;
  hiddenReason?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface AdminQaDetailDto extends AdminQaQuestionItemDto {
  answers: AdminQaAnswerItemDto[];
  moderationHistory: Array<{
    id: string;
    action: string;
    reason?: string | null;
    actorId: string;
    createdAt: string;
  }>;
}

export async function getAdminQaDetailAction(id: string): Promise<ApiResponse<AdminQaDetailDto>> {
  return sanitize(
    await callApi<AdminQaDetailDto>(
      `/learning/api/admin/learning/qa/${encodeURIComponent(id)}`,
      { method: 'GET' },
      true,
    ),
    'Chưa thể tải chi tiết câu hỏi.',
  );
}

export async function moderateAdminQaQuestionAction(
  id: string,
  input: { action: 'HIDE' | 'UNHIDE' | 'LOCK' | 'UNLOCK'; reason: string },
): Promise<ApiResponse<AdminQaQuestionItemDto>> {
  return sanitize(
    await callApi<AdminQaQuestionItemDto>(
      `/learning/api/admin/learning/qa/${encodeURIComponent(id)}/moderate`,
      { method: 'PATCH', body: JSON.stringify(input) },
      true,
    ),
    'Chưa thể cập nhật kiểm duyệt câu hỏi.',
  );
}

export async function moderateAdminQaAnswerAction(
  answerId: string,
  input: { action: 'HIDE' | 'UNHIDE'; reason: string },
): Promise<ApiResponse<AdminQaAnswerItemDto>> {
  return sanitize(
    await callApi<AdminQaAnswerItemDto>(
      `/learning/api/admin/learning/qa/answers/${encodeURIComponent(answerId)}/moderate`,
      { method: 'PATCH', body: JSON.stringify(input) },
      true,
    ),
    'Chưa thể cập nhật kiểm duyệt câu trả lời.',
  );
}

export interface AdminAiOverviewDto {
  totalOperatorTasks: number;
  activeOperatorTasks: number;
  completedOperatorTasks: number;
  failedOperatorTasks: number;
  totalUsageAttempts: number;
  unknownUsageAttempts: number;
  totalCompanionConversations: number;
  recentTasks: Array<{
    id: string;
    ownerId: string;
    kind: string;
    status: string;
    executionMode: string;
    taskRevision: number;
    consentVersion: string;
    acceptedAt: string;
    updatedAt: string;
  }>;
  recentUsage: Array<{
    id: string;
    taskId: string;
    attemptNumber: number;
    profileVersion: string;
    status: string;
    outcome: string | null;
    reservedUsdMicros: string;
    actualUsdMicros: string | null;
    createdAt: string;
    settledAt: string | null;
  }>;
  capturedAt: string;
}

export async function getAdminAiOverviewAction(): Promise<ApiResponse<AdminAiOverviewDto>> {
  return sanitize(
    await callApi<AdminAiOverviewDto>('/learning/api/admin/learning/ai-overview', { method: 'GET' }, true),
    'Chưa thể tải tổng quan AI & Agents.',
  );
}
