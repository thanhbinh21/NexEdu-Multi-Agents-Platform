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
  AdminFailedEventDto,
  AdminFailedEventStatsDto,
  PaginationDto,
} from './types';

export interface AdminPaymentOutboxDto {
  id: string;
  topic: string;
  status: string;
  attemptCount: number;
  nextAttemptAt: string;
  errorCode: string;
  traceId: string | null;
  createdAt: string;
  updatedAt: string;
}

export type AdminLearningOutboxDto = AdminPaymentOutboxDto;

export async function getAdminFailedPaymentOutboxAction() {
  return callApi<AdminPaymentOutboxDto[]>('/payment/api/admin/payment-outbox', { method: 'GET' }, true);
}

export async function requeueAdminPaymentOutboxAction(id: string, reason: string) {
  return callApi<{ id: string; status: string; topic: string }>(
    `/payment/api/admin/payment-outbox/${encodeURIComponent(id)}/requeue`,
    { method: 'POST', body: JSON.stringify({ reason }) },
    true,
  );
}

export async function getAdminFailedLearningOutboxAction() {
  return callApi<AdminLearningOutboxDto[]>('/learning/api/admin/dlq/outbox', { method: 'GET' }, true);
}

export async function requeueAdminLearningOutboxAction(id: string, reason: string) {
  return callApi<{ id: string; status: string; topic: string }>(
    `/learning/api/admin/dlq/outbox/${encodeURIComponent(id)}/requeue`,
    { method: 'POST', body: JSON.stringify({ reason }) },
    true,
  );
}

export async function getAdminFailedEvents(params: {
  page?: number;
  limit?: number;
  status?: string;
  topic?: string;
}): Promise<ApiResponse<{ events: AdminFailedEventDto[]; pagination: PaginationDto }>> {
  const query = new URLSearchParams();
  if (params.page) query.set('page', String(params.page));
  if (params.limit) query.set('limit', String(params.limit));
  if (params.status) query.set('status', params.status);
  if (params.topic) query.set('topic', params.topic);

  return callApi<{ events: AdminFailedEventDto[]; pagination: PaginationDto }>(
    `/learning/api/admin/dlq?${query.toString()}`,
    { method: 'GET' },
    true,
  );
}

export async function getAdminFailedEventStats(): Promise<ApiResponse<AdminFailedEventStatsDto>> {
  return callApi<AdminFailedEventStatsDto>(
    `/learning/api/admin/dlq/stats`,
    { method: 'GET' },
    true,
  );
}

export async function getAdminFailedEvent(
  eventId: string,
): Promise<ApiResponse<AdminFailedEventDto>> {
  return callApi<AdminFailedEventDto>(
    `/learning/api/admin/dlq/${encodeURIComponent(eventId)}`,
    { method: 'GET' },
    true,
  );
}

export async function retryAdminFailedEvent(
  eventId: string,
): Promise<ApiResponse<{
  failedEvent: AdminFailedEventDto;
  result: unknown;
  verification: { verified: boolean; reason?: string; checks?: Record<string, unknown> };
}>> {
  return callApi<{
    failedEvent: AdminFailedEventDto;
    result: unknown;
    verification: { verified: boolean; reason?: string; checks?: Record<string, unknown> };
  }>(
    `/learning/api/admin/dlq/${encodeURIComponent(eventId)}/retry`,
    { method: 'POST', signal: AbortSignal.timeout(25_000) },
    true,
  );
}

export async function resolveAdminFailedEvent(
  eventId: string,
  status: 'RESOLVED' | 'IGNORED',
): Promise<ApiResponse<AdminFailedEventDto>> {
  return callApi<AdminFailedEventDto>(
    `/learning/api/admin/dlq/${encodeURIComponent(eventId)}/resolve`,
    { method: 'PATCH', body: JSON.stringify({ status }) },
    true,
  );
}
