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

export async function getAdminAuditLogsAction(params: {
  page?: number;
  limit?: number;
  action?: string;
  resourceType?: string;
  actorId?: string;
  resourceId?: string;
}): Promise<ApiResponse<{ items: AdminAuditLogDto[]; pagination: PaginationDto }>> {
  const query = new URLSearchParams();
  if (params.page) query.set('page', String(params.page));
  if (params.limit) query.set('limit', String(params.limit));
  if (params.action) query.set('action', params.action);
  if (params.resourceType) query.set('resourceType', params.resourceType);
  if (params.actorId) query.set('actorId', params.actorId);
  if (params.resourceId) query.set('resourceId', params.resourceId);

  return callApi<{ items: AdminAuditLogDto[]; pagination: PaginationDto }>(
    `/auth/admin/audit-logs?${query.toString()}`,
    { method: 'GET' },
    true,
  );
}
