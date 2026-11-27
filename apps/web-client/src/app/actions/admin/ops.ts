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
  basePolicyId?: string | null;
  proposedBy?: string | null;
  approvedBy?: string | null;
  approvedAt?: string | null;
  rejectedBy?: string | null;
  rejectedReason?: string | null;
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

export async function getAdminCommercialPolicyHistoryAction(): Promise<
  ApiResponse<{
    active: AdminCommercialPolicyDto | null;
    pendingProposals: AdminCommercialPolicyDto[];
    history: AdminCommercialPolicyDto[];
  }>
> {
  return callApi<{
    active: AdminCommercialPolicyDto | null;
    pendingProposals: AdminCommercialPolicyDto[];
    history: AdminCommercialPolicyDto[];
  }>(
    '/payment/api/admin/commercial-policy/history',
    { method: 'GET' },
    true,
  );
}

export async function proposeAdminCommercialPolicyAction(input: {
  version: string;
  creatorSharePct: number;
  earningHoldHours: number;
  payoutMinimum: number;
  payoutMaximum: number;
  reason: string;
  basePolicyId?: string | null;
}): Promise<ApiResponse<AdminCommercialPolicyDto>> {
  const res = await callApi<AdminCommercialPolicyDto>('/payment/api/admin/commercial-policy/proposals', {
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
      ...(input.basePolicyId ? { basePolicyId: input.basePolicyId } : {}),
    }),
  }, true);
  if (res.success) {
    revalidatePath('/admin/settings');
    revalidatePath('/admin/system-config');
  }
  return res;
}

export async function approveAdminCommercialPolicyAction(
  proposalId: string,
  reauthToken: string,
): Promise<ApiResponse<AdminCommercialPolicyDto>> {
  const res = await callApi<AdminCommercialPolicyDto>(
    `/payment/api/admin/commercial-policy/proposals/${encodeURIComponent(proposalId)}/approve`,
    { method: 'POST', body: JSON.stringify({ reauthToken }) },
    true,
  );
  if (res.success) {
    revalidatePath('/admin/settings');
    revalidatePath('/admin/system-config');
  }
  return res;
}

export async function rejectAdminCommercialPolicyAction(
  proposalId: string,
  reason: string,
): Promise<ApiResponse<AdminCommercialPolicyDto>> {
  const res = await callApi<AdminCommercialPolicyDto>(
    `/payment/api/admin/commercial-policy/proposals/${encodeURIComponent(proposalId)}/reject`,
    { method: 'POST', body: JSON.stringify({ reason }) },
    true,
  );
  if (res.success) {
    revalidatePath('/admin/settings');
    revalidatePath('/admin/system-config');
  }
  return res;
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

export async function getAdminNotificationAudienceCountAction(
  audience: NotificationAudience,
): Promise<ApiResponse<{ audience: NotificationAudience; recipientCount: number; snapshotHash: string }>> {
  const query = new URLSearchParams({ audience });
  return safeBroadcastResponse(
    await callApi<{ audience: NotificationAudience; recipientCount: number; snapshotHash: string }>(
      `/auth/admin/notification-audience?${query.toString()}`,
      { method: 'GET' },
      true,
    ),
  );
}

export async function createNotificationBroadcastAction(
  payload: CreateNotificationBroadcast,
): Promise<ApiResponse<NotificationBroadcastDto>> {
  const res = await callApi<NotificationBroadcastDto>(
    '/notification/api/admin/broadcasts',
    { method: 'POST', body: JSON.stringify(payload) },
    true,
  );
  if (!res.success && res.code === 409) {
    return {
      ...res,
      message: res.message || 'Danh sách người nhận vừa thay đổi so với snapshot đã xác nhận (409).',
    };
  }
  return safeBroadcastResponse(res);
}

export type DirectNotificationEmailOutcome = 'NOT_REQUESTED' | 'DISABLED_BY_CONFIG' | 'SENT' | 'DELIVERY_FAILED';

function safeDirectNotificationResponse<T>(response: ApiResponse<T>): ApiResponse<T> {
  if (response.success) return response;
  const message = response.code === 400
    ? 'Vui lòng kiểm tra lại tiêu đề, nội dung hoặc lý do gửi thông báo.'
    : response.code === 401
      ? 'Phiên đăng nhập đã hết hạn. Hãy đăng nhập lại rồi thử tiếp.'
      : response.code === 403
        ? 'Bạn không có quyền gửi thông báo trực tiếp tới tài khoản này.'
        : response.code === 404
          ? 'Không tìm thấy tài khoản người nhận.'
          : response.code === 409
            ? 'Tài khoản người nhận không đủ điều kiện nhận thông báo hoặc lệnh gửi bị trùng.'
            : 'Dịch vụ thông báo hiện tạm thời không phản hồi. Hãy thử lại sau.';
  return { ...response, message, data: null };
}

export async function sendDirectAdminNotificationAction(input: {
  recipientUserId: string;
  title: string;
  body: string;
  channel: 'IN_APP' | 'EMAIL' | 'BOTH';
  reason?: string;
}): Promise<ApiResponse<{ notification: { id: string; userId: string }; emailOutcome: DirectNotificationEmailOutcome }>> {
  const payload = {
    commandId: crypto.randomUUID(),
    recipientUserId: input.recipientUserId,
    title: input.title,
    body: input.body,
    sendEmail: input.channel !== 'IN_APP',
    ...(input.reason ? { reason: input.reason } : {}),
  };
  const res = await callApi<{ notification: { id: string; userId: string }; emailOutcome: DirectNotificationEmailOutcome }>(
    '/notification/api/admin/notifications/direct',
    { method: 'POST', body: JSON.stringify(payload) },
    true,
  );
  return safeDirectNotificationResponse(res);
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
  authority?: {
    state: string;
    generation: number;
    epoch: number;
    backgroundTransportLane: string;
    updatedAt: string;
  } | null;
  activeTasks?: number;
  heldUnknownAttempts?: number;
  alwaysEnabledPolicy?: boolean;
  asOf?: string;
}

export async function getAdminAiRuntimeStatusAction(): Promise<ApiResponse<AdminAiRuntimeStatusDto>> {
  return callApi<AdminAiRuntimeStatusDto>('/ai/api/admin/runtime', { method: 'GET' }, true);
}

export async function getAdminAiProvidersAction() {
  return callApi<{
    providerDispatchEnabled: boolean;
    capabilities: AdminAiCapabilityRuntimeDto[];
    backup: AdminAiRuntimeStatusDto['backup'] | null;
    dailyUsage: Array<{
      id: string;
      scopeKey: string;
      day: string;
      reservedUsdMicros: string;
      actualUsdMicros: string;
      updatedAt: string;
    }>;
    asOf: string;
  }>('/ai/api/admin/providers', { method: 'GET' }, true);
}

export async function getAdminAiUsageAction(params?: { limit?: number; capability?: string }) {
  const q = new URLSearchParams();
  if (params?.limit) q.set('limit', String(params.limit));
  if (params?.capability) q.set('capability', params.capability);
  const suffix = q.toString() ? `?${q.toString()}` : '';
  return callApi<{
    totalRequests: number;
    unknownAttemptCount: number;
    items: Array<{
      id: string;
      callerService: string;
      requestId: string;
      capability: string;
      purpose: string;
      profileVersion: string;
      provider: string | null;
      model: string | null;
      status: string;
      dispatchGeneration: number;
      createdAt: string;
      updatedAt: string;
      attempts: Array<{
        id: string;
        attemptNumber: number;
        attemptId: string;
        phase: string;
        dispatchState: string;
        outcome: string | null;
        observedInputTokens: number | null;
        observedOutputTokens: number | null;
        reservedUsdMicros: string;
        observedUsdMicros: string | null;
        createdAt: string;
        settledAt: string | null;
      }>;
    }>;
    asOf: string;
  }>(`/ai/api/admin/usage${suffix}`, { method: 'GET' }, true);
}

export async function getAdminAiTasksAction(params?: { status?: string; limit?: number }) {
  const q = new URLSearchParams();
  if (params?.status) q.set('status', params.status);
  if (params?.limit) q.set('limit', String(params.limit));
  const suffix = q.toString() ? `?${q.toString()}` : '';
  return callApi<{
    total: number;
    items: Array<{
      id: string;
      ownerId: string;
      kind: string;
      status: string;
      executionMode: string;
      taskRevision: number;
      consentVersion: string;
      acceptedAt: string;
      updatedAt: string;
      deadlineAt: string;
    }>;
    asOf: string;
  }>(`/ai/api/admin/tasks${suffix}`, { method: 'GET' }, true);
}

export async function getAdminAiResearchAction(limit = 25) {
  return callApi<{
    total: number;
    items: Array<{
      id: string;
      ownerId: string;
      requestId: string;
      status: string;
      phase: string;
      revision: number;
      profileVersion: string;
      handoffStatus: string;
      reason: string | null;
      acceptedAt: string;
      updatedAt: string;
      deadlineAt: string;
    }>;
    asOf: string;
  }>(`/ai/api/admin/research?limit=${encodeURIComponent(String(limit))}`, { method: 'GET' }, true);
}

export async function getAdminAiIncidentsAction() {
  return callApi<{
    unknownAttempts: Array<{
      id: string;
      attemptId: string;
      phase: string;
      dispatchState: string;
      outcome: string | null;
      quotaPool: string | null;
      createdAt: string;
      request: { id: string; requestId: string; capability: string; provider: string | null; model: string | null };
    }>;
    failedRequests: Array<{
      id: string;
      requestId: string;
      capability: string;
      provider: string | null;
      model: string | null;
      status: string;
      updatedAt: string;
    }>;
    deadJobs: Array<{
      id: string;
      dedupeKey: string;
      status: string;
      lastErrorCode: string | null;
      deadLetteredAt: string | null;
      executionAttempts: number;
    }>;
    asOf: string;
  }>('/ai/api/admin/incidents', { method: 'GET' }, true);
}
