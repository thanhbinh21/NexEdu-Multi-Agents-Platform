'use server';

import { callApi, type ApiResponse } from '@/lib/server/api-client';
import type {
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

export interface AdminFailedEventAuditDto {
  id: string;
  actorId: string;
  action: string;
  reason: string;
  traceId?: string | null;
  request?: unknown;
  result?: unknown;
  createdAt: string;
}

export interface AdminFailedEventDetailDto extends AdminFailedEventDto {
  resolvedBy?: string | null;
  resolutionReason?: string | null;
  retriedAt?: string | null;
  claimedAt?: string | null;
  payload?: unknown;
  supportActionAudit?: AdminFailedEventAuditDto[];
}

export async function getAdminFailedEvents(params: {
  page?: number;
  limit?: number;
  status?: string;
  topic?: string;
  search?: string;
}): Promise<ApiResponse<{ events: AdminFailedEventDto[]; pagination: PaginationDto }>> {
  const query = new URLSearchParams();
  if (params.page) query.set('page', String(params.page));
  if (params.limit) query.set('limit', String(params.limit));
  if (params.status) query.set('status', params.status);
  if (params.topic) query.set('topic', params.topic);
  if (params.search?.trim()) query.set('search', params.search.trim());

  return callApi<{ events: AdminFailedEventDto[]; pagination: PaginationDto }>(
    `/learning/api/admin/dlq?${query.toString()}`,
    { method: 'GET' },
    true,
  );
}

export async function getAdminFailedEventStats(): Promise<ApiResponse<AdminFailedEventStatsDto>> {
  const res = await callApi<AdminFailedEventStatsDto>(
    `/learning/api/admin/dlq/stats`,
    { method: 'GET' },
    true,
  );
  if (!res.success || !res.data) return res;
  const byStatus = res.data.byStatus ?? {};
  const pendingCount =
    typeof res.data.pendingCount === 'number'
      ? res.data.pendingCount
      : (byStatus.PENDING ?? 0) + (byStatus.FAILED_AGAIN ?? 0);
  return {
    ...res,
    data: {
      ...res.data,
      pendingCount,
    },
  };
}

export async function getAdminFailedEvent(
  eventId: string,
): Promise<ApiResponse<AdminFailedEventDetailDto>> {
  return callApi<AdminFailedEventDetailDto>(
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
