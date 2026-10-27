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

export async function getAdminOrdersAction(params?: {
  page?: number;
  limit?: number;
  status?: string;
  userId?: string;
}): Promise<ApiResponse<{ orders: AdminOrderDto[]; pagination: { page: number; limit: number; total: number; totalPages: number } }>> {
  const query = new URLSearchParams();
  if (params?.page) query.set('page', String(params.page));
  if (params?.limit) query.set('limit', String(params.limit));
  if (params?.status) query.set('status', params.status);
  if (params?.userId) query.set('userId', params.userId);
  const suffix = query.toString() ? `?${query.toString()}` : '';
  return callApi<{ orders: AdminOrderDto[]; pagination: { page: number; limit: number; total: number; totalPages: number } }>(
    `/payment/api/admin/orders${suffix}`,
    { method: 'GET' },
    true,
  );
}

export async function getAdminOrderEventHistoryAction(
  orderId: string,
): Promise<ApiResponse<OrderEventHistoryDto>> {
  return callApi<OrderEventHistoryDto>(
    `/payment/api/admin/orders/${orderId}/events`,
    { method: 'GET' },
    true,
  );
}

export async function refundAdminOrderAction(orderId: string, input: { refundReason: string; externalRefundReference?: string }) {
  return callApi<AdminOrderDto>(
    `/payment/api/admin/orders/${encodeURIComponent(orderId)}/refund`,
    { method: 'POST', body: JSON.stringify(input) },
    true,
  );
}
