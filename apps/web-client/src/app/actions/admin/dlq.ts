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

export async function getAdminFailedEvents(params: {
  page?: number;
  limit?: number;
  status?: string;
  topic?: string;
}): Promise<ApiResponse<{ events: any[]; pagination: any }>> {
  const query = new URLSearchParams();
  if (params.page) query.set('page', String(params.page));
  if (params.limit) query.set('limit', String(params.limit));
  if (params.status) query.set('status', params.status);
  if (params.topic) query.set('topic', params.topic);

  return callApi<{ events: any[]; pagination: any }>(
    `/learning/api/admin/dlq?${query.toString()}`,
    { method: 'GET' },
    true,
  );
}

export async function getAdminFailedEventStats(): Promise<ApiResponse<any>> {
  return callApi<any>(
    `/learning/api/admin/dlq/stats`,
    { method: 'GET' },
    true,
  );
}

export async function getAdminFailedEvent(
  eventId: string,
): Promise<ApiResponse<any>> {
  return callApi<any>(
    `/learning/api/admin/dlq/${eventId}`,
    { method: 'GET' },
    true,
  );
}

export async function retryAdminFailedEvent(
  eventId: string,
): Promise<ApiResponse<{ result: 'ENROLLMENT_CREATED' | 'ENROLLMENT_ALREADY_EXISTS' }>> {
  return callApi<{ result: 'ENROLLMENT_CREATED' | 'ENROLLMENT_ALREADY_EXISTS' }>(
    `/learning/api/admin/dlq/${eventId}/retry`,
    { method: 'POST' },
    true,
  );
}

export async function resolveAdminFailedEvent(
  eventId: string,
  status: string,
): Promise<ApiResponse<any>> {
  return callApi<any>(
    `/learning/api/admin/dlq/${eventId}/resolve`,
    { method: 'PATCH', body: JSON.stringify({ status }) },
    true,
  );
}
