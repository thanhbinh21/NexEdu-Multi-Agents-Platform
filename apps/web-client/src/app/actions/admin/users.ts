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
  password: string,
): Promise<ApiResponse<{ id: string }>> {
  const response = await callApi<{ id: string }>(
    `/auth/admin/users/${userId}/password`,
    { method: 'PATCH', body: JSON.stringify({ password }) },
    true,
  );
  return sanitizeFailure(response, 'password');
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
