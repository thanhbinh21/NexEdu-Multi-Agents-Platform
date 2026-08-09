'use server';

import { revalidatePath, revalidateTag } from 'next/cache';
import { callApi, type ApiResponse } from '@/lib/api-client';
import type {
  AdminCategoryDto,
  AdminPayoutDto,
  AdminAuditLogDto,
  AdminRevenueAnalyticsDto,
  AdminNotificationHistoryDto,
  AdminSystemConfigDto,
  AdminOrderDto,
  OrderEventHistoryDto,
} from './types';

export async function getAdminCourses(params: {
  page?: number;
  limit?: number;
  status?: string;
  search?: string;
}): Promise<ApiResponse<{ courses: any[]; pagination: any }>> {
  const query = new URLSearchParams();
  if (params.page) query.set('page', String(params.page));
  if (params.limit) query.set('limit', String(params.limit));
  if (params.status) query.set('status', params.status);
  if (params.search) query.set('search', params.search);

  return callApi<{ courses: any[]; pagination: any }>(
    `/course/api/admin/courses?${query.toString()}`,
    { method: 'GET' },
    true,
  );
}

export async function updateAdminCourseStatus(
  courseId: string,
  status: string,
): Promise<ApiResponse<any>> {
  const result = await callApi<any>(
    `/course/api/admin/courses/${courseId}/status`,
    { method: 'PATCH', body: JSON.stringify({ status }) },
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

export async function getAdminCourseStats(): Promise<ApiResponse<any>> {
  const res = await callApi<any>(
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
      totalReviews: res.data.totalReviews ?? 0,
      flaggedReviews: res.data.flaggedReviews ?? 0,
    },
  };
}
