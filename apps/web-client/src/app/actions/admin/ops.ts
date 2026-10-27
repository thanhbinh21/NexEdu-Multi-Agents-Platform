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
  PaginationDto,
} from './types';

export async function getAdminRevenueAnalyticsAction(params?: {
  from?: string;
  to?: string;
}): Promise<ApiResponse<AdminRevenueAnalyticsDto>> {
  const query = new URLSearchParams();
  if (params?.from) query.set('from', params.from);
  if (params?.to) query.set('to', params.to);
  const suffix = query.toString() ? `?${query.toString()}` : '';
  return callApi<AdminRevenueAnalyticsDto>(
    `/payment/api/admin/revenue-analytics${suffix}`,
    { method: 'GET' },
    true,
  );
}

export interface AdminCommercialPolicyDto {
  id: string;
  version: string;
  status: string;
  revenueSharePct: number;
  platformFeePct: number;
  currency: string;
  effectiveFrom: string;
  effectiveTo?: string | null;
}

export async function getAdminCommercialPolicyAction(): Promise<ApiResponse<AdminCommercialPolicyDto | null>> {
  return callApi<AdminCommercialPolicyDto | null>(
    '/payment/api/admin/commercial-policy',
    { method: 'GET' },
    true,
  );
}

export async function getAdminNotificationHistoryAction(params?: {
  page?: number;
  limit?: number;
  type?: string;
  status?: string;
}): Promise<ApiResponse<{ items: AdminNotificationHistoryDto[]; pagination: PaginationDto }>> {
  const query = new URLSearchParams();
  if (params?.page) query.set('page', String(params.page));
  if (params?.limit) query.set('limit', String(params.limit));
  if (params?.type) query.set('type', params.type);
  if (params?.status) query.set('status', params.status);
  return callApi<{ items: AdminNotificationHistoryDto[]; pagination: PaginationDto }>(
    `/notification/api/admin/history?${query.toString()}`,
    { method: 'GET' },
    true,
  );
}

export async function getAdminSystemConfigsAction(): Promise<ApiResponse<AdminSystemConfigDto[]>> {
  return callApi<AdminSystemConfigDto[]>(
    `/auth/admin/system-configs`,
    { method: 'GET' },
    true,
  );
}

export async function upsertAdminSystemConfigAction(payload: {
  key: string;
  value: unknown;
  description?: string;
}): Promise<ApiResponse<AdminSystemConfigDto>> {
  const result = await callApi<AdminSystemConfigDto>(
    `/auth/admin/system-configs`,
    { method: 'PUT', body: JSON.stringify(payload) },
    true,
  );
  if (result.success) {
    revalidatePath('/admin/settings');
    revalidatePath('/admin/system-config');
    revalidatePath('/admin/audit-log');
  }
  return result;
}
