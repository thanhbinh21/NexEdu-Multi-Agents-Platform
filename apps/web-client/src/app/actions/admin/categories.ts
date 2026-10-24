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
} from './types';

export async function getAdminCategoriesAction(): Promise<ApiResponse<AdminCategoryDto[]>> {
  return callApi<AdminCategoryDto[]>(`/course/api/categories`, { method: 'GET' }, true);
}

export async function createAdminCategoryAction(payload: { name: string; slug?: string; order?: number }): Promise<ApiResponse<AdminCategoryDto>> {
  const result = await callApi<AdminCategoryDto>(
    `/course/api/admin/categories`,
    { method: 'POST', body: JSON.stringify(payload) },
    true,
  );
  if (result.success) {
    revalidateTag('categories', 'max');
    revalidateTag('courses', 'max');
    revalidatePath('/courses');
    revalidatePath('/admin/categories');
  }
  return result;
}

export async function updateAdminCategoryAction(
  categoryId: string,
  payload: { name?: string; slug?: string; order?: number },
): Promise<ApiResponse<AdminCategoryDto>> {
  const result = await callApi<AdminCategoryDto>(
    `/course/api/admin/categories/${categoryId}`,
    { method: 'PATCH', body: JSON.stringify(payload) },
    true,
  );
  if (result.success) {
    revalidateTag('categories', 'max');
    revalidateTag('courses', 'max');
    revalidatePath('/courses');
    revalidatePath('/admin/categories');
  }
  return result;
}

export async function deleteAdminCategoryAction(categoryId: string): Promise<ApiResponse<null>> {
  const result = await callApi<null>(`/course/api/admin/categories/${categoryId}`, { method: 'DELETE' }, true);
  if (result.success) {
    revalidateTag('categories', 'max');
    revalidateTag('courses', 'max');
    revalidatePath('/courses');
    revalidatePath('/admin/categories');
  }
  return result;
}
