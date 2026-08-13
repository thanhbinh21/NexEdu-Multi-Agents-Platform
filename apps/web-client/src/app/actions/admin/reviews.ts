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
  AdminReviewDto,
  PaginationDto,
} from './types';

export async function getAdminReviews(params: {
  page?: number;
  limit?: number;
  isFlagged?: boolean;
  courseId?: string;
  search?: string;
}): Promise<ApiResponse<{ reviews: AdminReviewDto[]; pagination: PaginationDto }>> {
  const query = new URLSearchParams();
  if (params.page) query.set('page', String(params.page));
  if (params.limit) query.set('limit', String(params.limit));
  if (params.isFlagged !== undefined) query.set('isFlagged', String(params.isFlagged));
  if (params.courseId) query.set('courseId', params.courseId);
  if (params.search) query.set('search', params.search);

  return callApi<{ reviews: AdminReviewDto[]; pagination: PaginationDto }>(
    `/course/api/admin/reviews?${query.toString()}`,
    { method: 'GET' },
    true,
  );
}

export async function flagAdminReview(
  reviewId: string,
  isFlagged: boolean,
): Promise<ApiResponse<unknown>> {
  const result = await callApi<unknown>(
    `/course/api/admin/reviews/${reviewId}/flag`,
    { method: 'PATCH', body: JSON.stringify({ isFlagged }) },
    true,
  );
  if (result.success) {
    revalidateTag('courses', 'max');
    revalidatePath('/courses');
    revalidatePath('/admin/reviews');
  }
  return result;
}

export async function deleteAdminReview(
  reviewId: string,
): Promise<ApiResponse<unknown>> {
  const result = await callApi<unknown>(
    `/course/api/admin/reviews/${reviewId}`,
    { method: 'DELETE' },
    true,
  );
  if (result.success) {
    revalidateTag('courses', 'max');
    revalidatePath('/courses');
    revalidatePath('/admin/reviews');
  }
  return result;
}
