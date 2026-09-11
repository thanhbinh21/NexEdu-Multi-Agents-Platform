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
  AdminUserDto,
  AdminUserStatsDto,
  PaginationDto,
} from './types';

export async function getAdminUsers(params: {
  page?: number;
  limit?: number;
  search?: string;
  role?: string;
  status?: string;
}): Promise<ApiResponse<{ users: AdminUserDto[]; pagination: PaginationDto }>> {
  const query = new URLSearchParams();
  if (params.page) query.set('page', String(params.page));
  if (params.limit) query.set('limit', String(params.limit));
  if (params.search) query.set('search', params.search);
  if (params.role) query.set('role', params.role);
  if (params.status) query.set('status', params.status);

  return callApi<{ users: AdminUserDto[]; pagination: PaginationDto }>(
    `/auth/admin/users?${query.toString()}`,
    { method: 'GET' },
    true,
  );
}

export async function getAdminUser(
  userId: string,
): Promise<ApiResponse<AdminUserDto>> {
  return callApi<AdminUserDto>(
    `/auth/admin/users/${userId}`,
    { method: 'GET' },
    true,
  );
}

export async function updateAdminUserRole(
  userId: string,
  role: string,
  reason?: string,
): Promise<ApiResponse<AdminUserDto>> {
  return callApi<AdminUserDto>(
    `/auth/admin/users/${userId}/role`,
    { method: 'PATCH', body: JSON.stringify({ role, ...(reason ? { reason } : {}) }) },
    true,
  );
}

export async function updateAdminUserStatus(
  userId: string,
  status: string,
): Promise<ApiResponse<AdminUserDto>> {
  return callApi<AdminUserDto>(
    `/auth/admin/users/${userId}/status`,
    { method: 'PATCH', body: JSON.stringify({ status }) },
    true,
  );
}

export async function updateAdminUserPassword(
  userId: string,
  password: string,
): Promise<ApiResponse<{ id: string }>> {
  return callApi<{ id: string }>(
    `/auth/admin/users/${userId}/password`,
    { method: 'PATCH', body: JSON.stringify({ password }) },
    true,
  );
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
      studentCount: usersByRole.STUDENT ?? 0,
      instructorCount: (usersByRole.CREATOR ?? 0) + (usersByRole.INSTRUCTOR ?? 0),
      adminCount: usersByRole.ADMIN ?? 0,
      usersByRole,
      usersByStatus,
      newUsersThisMonth: res.data.newUsersThisMonth ?? 0,
    },
  };
}
