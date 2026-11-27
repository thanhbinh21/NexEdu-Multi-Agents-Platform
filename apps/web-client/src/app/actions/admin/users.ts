'use server';

import crypto from 'node:crypto';
import { revalidatePath, revalidateTag } from 'next/cache';
import { callApi, type ApiResponse } from '@/lib/server/api-client';

function canonicalizeEvidence(value: unknown): string {
  if (value === null || typeof value !== 'object') return JSON.stringify(value);
  if (Array.isArray(value)) return `[${value.map(canonicalizeEvidence).join(',')}]`;
  return `{${Object.keys(value as Record<string, unknown>)
    .sort()
    .map((key) => `${JSON.stringify(key)}:${canonicalizeEvidence((value as Record<string, unknown>)[key])}`)
    .join(',')}}`;
}

function hashReauthPayload(value: unknown): string {
  return crypto.createHash('sha256').update(canonicalizeEvidence(value)).digest('hex');
}
import type {
  AdminCategoryDto,
  AdminPayoutDto,
  AdminAuditLogDto,
  AdminRevenueAnalyticsDto,
  AdminNotificationHistoryDto,
  AdminSystemConfigDto,
  AdminOrderDto,
  OrderEventHistoryDto,
  AdminUserDto,
  AdminUserStatsDto,
  PaginationDto,
} from './types';

export interface AdminUserRegistrationBucketDto {
  bucketKey: string;
  students: number;
  creators: number;
  admins: number;
}

export interface AdminUserAnalyticsDto {
  activeUsers: number;
  creators: number;
  bannedUsers: number;
  registrations: AdminUserRegistrationBucketDto[];
}

export interface AdminUsersResultDto {
  users: AdminUserDto[];
  pagination: PaginationDto;
  analytics?: AdminUserAnalyticsDto;
}

type UserAdminAction = 'load' | 'role' | 'status' | 'password';

function safeAdminUserFailureMessage(code: number, action: UserAdminAction): string {
  if (code === 401) return 'Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.';
  if (code === 403) return 'Bạn không có quyền thực hiện thao tác này.';
  if (code === 404) return 'Không tìm thấy người dùng. Hãy tải lại danh sách.';
  if (code === 409) return 'Thông tin người dùng vừa thay đổi. Hãy tải lại danh sách rồi thử lại.';
  if (code === 400) return 'Thông tin yêu cầu chưa hợp lệ. Hãy kiểm tra lại rồi thử lại.';
  if (code >= 500) return 'Hệ thống chưa thể hoàn tất yêu cầu. Vui lòng thử lại sau.';
  if (action === 'load') return 'Không thể tải danh sách người dùng. Vui lòng thử lại.';
  if (action === 'role') return 'Không thể cập nhật vai trò. Vui lòng thử lại.';
  if (action === 'status') return 'Không thể cập nhật trạng thái. Vui lòng thử lại.';
  return 'Không thể đổi mật khẩu. Vui lòng thử lại.';
}

async function sanitizeFailure<T>(response: ApiResponse<T>, action: UserAdminAction): Promise<ApiResponse<T>> {
  return response.success
    ? response
    : { ...response, message: safeAdminUserFailureMessage(response.code, action) };
}

export async function getAdminUsers(params: {
  page?: number;
  limit?: number;
  search?: string;
  role?: string;
  status?: string;
  from?: string;
  to?: string;
  interval?: 'hour' | 'day' | 'month';
}): Promise<ApiResponse<AdminUsersResultDto>> {
  const query = new URLSearchParams();
  if (params.page) query.set('page', String(params.page));
  if (params.limit) query.set('limit', String(params.limit));
  if (params.search) query.set('search', params.search);
  if (params.role) query.set('role', params.role);
  if (params.status) query.set('status', params.status);
  if (params.from) query.set('from', params.from);
  if (params.to) query.set('to', params.to);
  if (params.interval) query.set('interval', params.interval);

  const response = await callApi<AdminUsersResultDto>(
    `/auth/admin/users?${query.toString()}`,
    { method: 'GET' },
    true,
  );
  return sanitizeFailure(response, 'load');
}

export async function getAdminUser(
  userId: string,
): Promise<ApiResponse<AdminUserDto>> {
  const response = await callApi<AdminUserDto>(
    `/auth/admin/users/${userId}`,
    { method: 'GET' },
    true,
  );
  return sanitizeFailure(response, 'load');
}

export async function updateAdminUserRole(
  userId: string,
  role: string,
  reason?: string,
): Promise<ApiResponse<AdminUserDto>> {
  const response = await callApi<AdminUserDto>(
    `/auth/admin/users/${userId}/role`,
    { method: 'PATCH', body: JSON.stringify({ role, ...(reason ? { reason } : {}) }) },
    true,
  );
  return sanitizeFailure(response, 'role');
}

export async function updateAdminUserStatus(
  userId: string,
  status: string,
): Promise<ApiResponse<AdminUserDto>> {
  const response = await callApi<AdminUserDto>(
    `/auth/admin/users/${userId}/status`,
    { method: 'PATCH', body: JSON.stringify({ status }) },
    true,
  );
  return sanitizeFailure(response, 'status');
}

export async function updateAdminUserPassword(
  userId: string,
  input: string | { password: string; reason: string; reauthToken: string },
  legacyReason?: string,
  legacyReauthToken?: string,
): Promise<ApiResponse<{ id: string }>> {
  const payload =
    typeof input === 'string'
      ? { password: input, reason: legacyReason ?? '', reauthToken: legacyReauthToken ?? '' }
      : input;
  const response = await callApi<{ id: string }>(
    `/auth/admin/users/${encodeURIComponent(userId)}/password`,
    { method: 'PATCH', body: JSON.stringify(payload) },
    true,
  );
  return sanitizeFailure(response, 'password');
}

export async function verifyAdminReauthAction(input: {
  password: string;
  operation: string;
  targetId: string;
  payload?: unknown;
}): Promise<ApiResponse<{ reauthToken: string; expiresAt: string }>> {
  const payloadHash = hashReauthPayload(input.payload ?? {});
  return callApi<{ reauthToken: string; expiresAt: string }>(
    '/auth/admin/reauth/verify',
    {
      method: 'POST',
      body: JSON.stringify({
        password: input.password,
        operation: input.operation,
        targetId: input.targetId,
        payloadHash,
      }),
    },
    true,
  );
}

export interface AdminCapabilityGrantDto {
  id: string;
  granteeId: string;
  granteeName?: string | null;
  granteeUsername?: string | null;
  capability: string;
  scope?: string;
  reason?: string | null;
  approvalRef?: string | null;
  grantedBy: string;
  validFrom?: string;
  expiresAt?: string | null;
  revokedAt?: string | null;
  revokedBy?: string | null;
  effectiveStatus?: string;
  createdAt?: string;
}

export async function listAdminGrantsAction(userId?: string): Promise<
  ApiResponse<{ items: AdminCapabilityGrantDto[]; capabilities?: string[] }>
> {
  const res = await callApi<{
    capabilities?: string[];
    grants?: AdminCapabilityGrantDto[];
    items?: AdminCapabilityGrantDto[];
  }>('/auth/admin/grants', { method: 'GET' }, true);

  if (!res.success || !res.data) {
    return {
      ...res,
      data: null as unknown as { items: AdminCapabilityGrantDto[]; capabilities?: string[] },
    };
  }
  const raw = Array.isArray(res.data.grants)
    ? res.data.grants
    : Array.isArray(res.data.items)
      ? res.data.items
      : [];
  const items = userId ? raw.filter((g) => g.granteeId === userId) : raw;
  return {
    ...res,
    data: { items, capabilities: res.data.capabilities ?? [] },
  };
}

export async function getMyAdminGrantsAction(): Promise<
  ApiResponse<{ capabilities: string[] }>
> {
  const res = await callApi<{ capabilities?: string[] }>(
    '/auth/admin/grants/me',
    { method: 'GET' },
    true,
  );
  if (!res.success || !res.data) {
    return { ...res, data: null as unknown as { capabilities: string[] } };
  }
  return {
    ...res,
    data: { capabilities: Array.isArray(res.data.capabilities) ? res.data.capabilities : [] },
  };
}

export async function createAdminGrantAction(input: {
  granteeId: string;
  capability: string;
  scope?: string;
  approvalRef: string;
  reason: string;
}): Promise<ApiResponse<AdminCapabilityGrantDto>> {
  return callApi<AdminCapabilityGrantDto>(
    '/auth/admin/grants',
    {
      method: 'POST',
      body: JSON.stringify({
        granteeId: input.granteeId,
        capability: input.capability,
        scope: input.scope || 'GLOBAL',
        approvalRef: input.approvalRef,
        reason: input.reason,
      }),
    },
    true,
  );
}

export async function revokeAdminGrantAction(
  grantId: string,
  reason: string,
): Promise<ApiResponse<AdminCapabilityGrantDto>> {
  return callApi<AdminCapabilityGrantDto>(
    `/auth/admin/grants/${encodeURIComponent(grantId)}/revoke`,
    { method: 'POST', body: JSON.stringify({ reason }) },
    true,
  );
}

export interface AdminUserSessionDto {
  id: string;
  method?: string;
  persistence?: string;
  deviceLabel?: string;
  expiresAt: string;
  revokedAt?: string | null;
  active?: boolean;
  createdAt: string;
}

export async function listAdminUserSessionsAction(userId: string): Promise<
  ApiResponse<{ userId: string; items: AdminUserSessionDto[] }>
> {
  const res = await callApi<{ userId?: string; sessions?: AdminUserSessionDto[]; items?: AdminUserSessionDto[] }>(
    `/auth/admin/users/${encodeURIComponent(userId)}/sessions`,
    { method: 'GET' },
    true,
  );
  if (!res.success || !res.data) {
    return { ...res, data: null as unknown as { userId: string; items: AdminUserSessionDto[] } };
  }
  const items = Array.isArray(res.data.sessions)
    ? res.data.sessions
    : Array.isArray(res.data.items)
      ? res.data.items
      : [];
  return {
    ...res,
    data: { userId: res.data.userId ?? userId, items },
  };
}

export async function revokeAdminUserSessionAction(
  userId: string,
  sessionId: string,
  reason = 'Thu hồi phiên bởi Admin quản trị',
): Promise<ApiResponse<{ revoked: boolean }>> {
  return callApi<{ revoked: boolean }>(
    `/auth/admin/users/${encodeURIComponent(userId)}/sessions/${encodeURIComponent(sessionId)}/revoke`,
    { method: 'POST', body: JSON.stringify({ reason }) },
    true,
  );
}

export async function exportAdminUsersAction(input: {
  role?: string;
  status?: string;
  search?: string;
  includeEmail?: boolean;
  reason?: string;
  reauthToken?: string;
}): Promise<
  ApiResponse<{
    filename: string;
    mimeType: string;
    rowCount: number;
    truncated: boolean;
    csv: string;
  }>
> {
  return callApi<{
    filename: string;
    mimeType: string;
    rowCount: number;
    truncated: boolean;
    csv: string;
  }>(
    '/auth/admin/users/export',
    { method: 'POST', body: JSON.stringify(input) },
    true,
  );
}

export async function updateAdminUserCreatorCredential(
  userId: string,
  status: 'ACTIVE' | 'REVOKED' | 'SUSPENDED',
  reason?: string,
): Promise<ApiResponse<AdminUserDto>> {
  const safeReason =
    reason && reason.trim().length >= 10
      ? reason.trim()
      : `Điều chỉnh quyền Creator (${status}) bởi Admin`;
  const response = await callApi<AdminUserDto>(
    `/auth/admin/users/${encodeURIComponent(userId)}/creator-credential`,
    {
      method: 'PATCH',
      body: JSON.stringify({
        status,
        reason: safeReason,
        idempotencyKey: `creator-cred:${userId}:${status}:${Date.now()}`,
      }),
    },
    true,
  );
  return sanitizeFailure(response, 'role');
}

export async function getAdminUserStats(): Promise<ApiResponse<AdminUserStatsDto>> {
  const res = await callApi<AdminUserStatsDto>(
    `/auth/admin/stats`,
    { method: 'GET' },
    true,
  );

  if (!res.success || !res.data) return res;

  const usersByRole = (res.data.usersByRole ?? {}) as Record<string, number>;
  const usersByStatus = (res.data.usersByStatus ?? {}) as Record<string, number>;

  return {
    ...res,
    data: {
      totalUsers: res.data.totalUsers ?? 0,
      activeUsers: usersByStatus.ACTIVE ?? 0,
      studentCount: (usersByRole.LEARNER ?? 0) + (usersByRole.STUDENT ?? 0),
      instructorCount: usersByRole.CREATOR ?? 0,
      adminCount: usersByRole.ADMIN ?? 0,
      usersByRole,
      usersByStatus,
      newUsersThisMonth: res.data.newUsersThisMonth ?? 0,
    },
  };
}
