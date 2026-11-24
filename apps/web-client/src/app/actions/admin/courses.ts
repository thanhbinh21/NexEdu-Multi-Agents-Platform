'use server';

import { revalidatePath, revalidateTag } from 'next/cache';
import { callApi, type ApiResponse } from '@/lib/server/api-client';
import type {
  AdminCategoryDto,
  AdminPayoutDto,
  AdminAuditLogDto,
  AdminRevenueAnalyticsDto,
  AdminNotificationHistoryDto,
  AdminSystemConfigDto,
  AdminOrderDto,
  OrderEventHistoryDto,
  AdminCourseDto,
  AdminCourseStatsDto,
  PaginationDto,
} from './types';

export async function getAdminCourses(params: {
  page?: number;
  limit?: number;
  status?: string;
  search?: string;
}): Promise<ApiResponse<{ courses: AdminCourseDto[]; pagination: PaginationDto }>> {
  const query = new URLSearchParams();
  if (params.page) query.set('page', String(params.page));
  if (params.limit) query.set('limit', String(params.limit));
  if (params.status) query.set('status', params.status);
  if (params.search) query.set('search', params.search);

  return callApi<{ courses: AdminCourseDto[]; pagination: PaginationDto }>(
    `/course/api/admin/courses?${query.toString()}`,
    { method: 'GET' },
    true,
  );
}

export async function updateAdminCourseStatus(
  courseId: string,
  status: string,
  reason: string,
): Promise<ApiResponse<unknown>> {
  const result = await callApi<unknown>(
    `/course/api/admin/courses/${courseId}/status`,
    { method: 'PATCH', body: JSON.stringify({ status, reason }) },
    true,
  );

  if (result.success) {
    revalidateTag('courses', 'max');
    revalidateTag('categories', 'max');
    revalidatePath('/courses');
    revalidatePath('/admin/courses');
  }
  return result;
}

export async function getAdminCourseModerationHistory(courseId: string) {
  return callApi<Array<{
    id: string;
    actorId: string;
    actorRole: string;
    fromStatus: string;
    toStatus: string;
    reason: string;
    traceId?: string | null;
    createdAt: string;
  }>>(`/course/api/admin/courses/${encodeURIComponent(courseId)}/moderation-history`, { method: 'GET' }, true);
}

export async function getAdminCourseStats(): Promise<ApiResponse<AdminCourseStatsDto>> {
  const res = await callApi<AdminCourseStatsDto>(
    `/course/api/admin/stats`,
    { method: 'GET' },
    true,
  );

  if (!res.success || !res.data) return res;

  const coursesByStatus = (res.data.coursesByStatus ?? {}) as Record<string, number>;

  return {
    ...res,
    data: {
      totalCourses: res.data.totalCourses ?? 0,
      publishedCourses: coursesByStatus.PUBLISHED ?? 0,
      draftCourses: coursesByStatus.DRAFT ?? 0,
      archivedCourses: coursesByStatus.ARCHIVED ?? 0,
      coursesByStatus,
      totalEnrollments: res.data.totalEnrollments ?? 0,
      enrollmentsByCourseStatus: res.data.enrollmentsByCourseStatus,
      totalReviews: res.data.totalReviews ?? 0,
      flaggedReviews: res.data.flaggedReviews ?? 0,
    },
  };
}
