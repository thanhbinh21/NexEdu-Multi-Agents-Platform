'use server';

import { revalidatePath, revalidateTag } from 'next/cache';
import { callApi, type ApiResponse } from '@/lib/server/api-client';
import type { CreateNotificationBroadcast, NotificationAudience, NotificationBroadcastDto } from '@lms/types';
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
  interval?: 'hour' | 'day' | 'month';
  toExclusive?: boolean;
}): Promise<ApiResponse<AdminRevenueAnalyticsDto>> {
  const query = new URLSearchParams();
  if (params?.from) query.set('from', params.from);
  if (params?.to) query.set('to', params.to);
  if (params?.interval) query.set('interval', params.interval);
  if (params?.toExclusive) query.set('toExclusive', 'true');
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
  earningHoldHours: number;
  payoutMinimum: number;
  payoutMaximum: number;
  reason?: string;
}

export async function createAdminCommercialPolicyAction(input: {
  version: string;
  creatorSharePct: number;
  earningHoldHours: number;
  payoutMinimum: number;
  payoutMaximum: number;
  reason: string;
}): Promise<ApiResponse<AdminCommercialPolicyDto>> {
  return callApi<AdminCommercialPolicyDto>('/payment/api/admin/commercial-policy', {
    method: 'POST',
    body: JSON.stringify({
      version: input.version,
      revenueSharePct: input.creatorSharePct / 100,
      platformFeePct: (100 - input.creatorSharePct) / 100,
      currency: 'VND',
      earningHoldHours: input.earningHoldHours,
      payoutMinimum: input.payoutMinimum,
      payoutMaximum: input.payoutMaximum,
      reason: input.reason,
      effectiveFrom: new Date().toISOString(),
    }),
  }, true);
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
  return safeBroadcastResponse(await callApi<{ items: AdminNotificationHistoryDto[]; pagination: PaginationDto }>(
    `/notification/api/admin/history?${query.toString()}`,
    { method: 'GET' },
    true,
  ));
}

function safeBroadcastResponse<T>(response: ApiResponse<T>): ApiResponse<T> {
  if (response.success) return response;
  const message = response.code === 400
    ? 'Vui lòng kiểm tra lại nhóm nhận, tiêu đề và nội dung.'
    : response.code === 401
      ? 'Phiên đăng nhập đã hết hạn. Hãy đăng nhập lại rồi thử tiếp.'
      : response.code === 403
        ? 'Bạn không có quyền thực hiện thao tác này.'
        : response.code === 404
          ? 'Không tìm thấy đợt phát thông báo.'
          : response.code === 409
            ? 'Đợt phát vừa thay đổi hoặc mã lệnh đã gắn với nội dung khác. Hãy tải lại lịch sử.'
            : response.code === 422
              ? 'Nhóm đã chọn hiện chưa có người dùng phù hợp.'
              : 'Chưa thể hoàn tất thao tác phát thông báo. Hãy thử lại sau.';
  return { ...response, message, data: null };
}

export async function getAdminNotificationAudienceCountAction(audience: NotificationAudience): Promise<ApiResponse<{ audience: NotificationAudience; recipientCount: number }>> {
  const query = new URLSearchParams({ audience });
  return safeBroadcastResponse(await callApi<{ audience: NotificationAudience; recipientCount: number }>(
    `/auth/admin/notification-audience?${query.toString()}`,
    { method: 'GET' },
    true,
  ));
}

export async function createNotificationBroadcastAction(payload: CreateNotificationBroadcast): Promise<ApiResponse<NotificationBroadcastDto>> {
  return safeBroadcastResponse(await callApi<NotificationBroadcastDto>(
    '/notification/api/admin/broadcasts',
    { method: 'POST', body: JSON.stringify(payload) },
    true,
  ));
}

export async function getNotificationBroadcastsAction(params?: { page?: number; limit?: number }): Promise<ApiResponse<{
  items: NotificationBroadcastDto[];
  pagination: PaginationDto;
}>> {
  const query = new URLSearchParams();
  if (params?.page) query.set('page', String(params.page));
  if (params?.limit) query.set('limit', String(params.limit));
  return safeBroadcastResponse(await callApi<{ items: NotificationBroadcastDto[]; pagination: PaginationDto }>(
    `/notification/api/admin/broadcasts?${query.toString()}`,
    { method: 'GET' },
    true,
  ));
}

export async function retryNotificationBroadcastAction(id: string): Promise<ApiResponse<NotificationBroadcastDto>> {
  return safeBroadcastResponse(await callApi<NotificationBroadcastDto>(
    `/notification/api/admin/broadcasts/${encodeURIComponent(id)}/retry`,
    { method: 'POST' },
    true,
  ));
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

export interface AdminAiCapabilityRuntimeDto {
  capability: string;
  configured: boolean;
  enabled: boolean;
  health?: 'HEALTHY' | 'DEGRADED' | 'UNAVAILABLE';
  capacity?: 'AVAILABLE' | 'DEGRADED' | 'UNAVAILABLE' | 'UNKNOWN';
  availabilityReason?: string;
  provider: string | null;
  model: string | null;
}

export interface AdminAiRuntimeStatusDto {
  providerDispatchEnabled: boolean;
  capabilities: AdminAiCapabilityRuntimeDto[];
  backup?: {
    provider: string;
    model: string;
    configured: boolean;
    enabled: boolean;
    health?: 'HEALTHY' | 'DEGRADED' | 'UNAVAILABLE';
    capacity?: 'AVAILABLE' | 'DEGRADED' | 'UNAVAILABLE' | 'UNKNOWN';
  };
}

export async function getAdminAiRuntimeStatusAction(): Promise<ApiResponse<AdminAiRuntimeStatusDto>> {
  const adminCheck = await callApi<unknown>('/auth/admin/system-configs', { method: 'GET' }, true);
  if (!adminCheck.success) {
    return {
      success: false,
      code: adminCheck.code,
      message: adminCheck.message || 'Không có quyền truy cập trạng thái AI runtime.',
      data: null as unknown as AdminAiRuntimeStatusDto,
      trace_id: adminCheck.trace_id,
    };
  }
  const base = (process.env.AI_SERVICE_URL?.trim() || 'http://localhost:3007').replace(/\/+$/u, '');
  try {
    const res = await fetch(`${base}/capabilities`, {
      method: 'GET',
      cache: 'no-store',
      signal: AbortSignal.timeout(3_000),
    });
    const json = (await res.json()) as ApiResponse<AdminAiRuntimeStatusDto>;
    if (!res.ok || !json?.success || !json.data) {
      return {
        success: false,
        code: res.status || 503,
        message: 'Không thể đọc trạng thái runtime từ AI Service.',
        data: null as unknown as AdminAiRuntimeStatusDto,
        trace_id: adminCheck.trace_id,
      };
    }
    return { ...json, trace_id: json.trace_id || adminCheck.trace_id };
  } catch {
    return {
      success: false,
      code: 503,
      message: 'Không kết nối được tới AI Service.',
      data: null as unknown as AdminAiRuntimeStatusDto,
      trace_id: adminCheck.trace_id,
    };
  }
}
