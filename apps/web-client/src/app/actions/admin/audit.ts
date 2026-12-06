'use server';

import { callApi, type ApiResponse } from '@/lib/server/api-client';
import type { AdminAuditLogDto, PaginationDto } from './types';

export interface AdminAuditLogRowDto extends AdminAuditLogDto {
  reason?: string | null;
  outcome?: string | null;
}

export async function getAdminAuditLogsAction(params: {
  page?: number;
  limit?: number;
  action?: string;
  resourceType?: string;
  actorId?: string;
  resourceId?: string;
  from?: string;
  to?: string;
  outcome?: string;
  reason?: string;
}): Promise<ApiResponse<{ items: AdminAuditLogRowDto[]; pagination: PaginationDto }>> {
  const query = new URLSearchParams();
  if (params.page) query.set('page', String(params.page));
  if (params.limit) query.set('limit', String(params.limit));
  if (params.action) query.set('action', params.action);
  if (params.resourceType) query.set('resourceType', params.resourceType);
  if (params.actorId) query.set('actorId', params.actorId);
  if (params.resourceId) query.set('resourceId', params.resourceId);
  query.set('actorRole', 'ADMIN');
  if (params.from) query.set('from', params.from);
  if (params.to) query.set('to', params.to);
  if (params.outcome) query.set('outcome', params.outcome);
  if (params.reason?.trim()) query.set('reason', params.reason.trim());

  return callApi<{ items: AdminAuditLogRowDto[]; pagination: PaginationDto }>(
    `/auth/admin/audit-logs?${query.toString()}`,
    { method: 'GET' },
    true,
  );
}
