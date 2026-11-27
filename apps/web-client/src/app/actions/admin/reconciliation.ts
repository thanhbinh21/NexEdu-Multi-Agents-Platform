'use server';

import { callApi, type ApiResponse } from '@/lib/server/api-client';
import { buildAdminQueryString, safeAdminErrorMessage } from '@/lib/admin-api';
import type { PaginationDto } from './types';

export type AdminTransactionsTab = 'inflow' | 'refund' | 'payout' | 'earning';

export interface AdminTransactionsResultDto {
  tab: AdminTransactionsTab;
  asOf?: string;
  items: Array<Record<string, unknown>>;
  pagination: PaginationDto;
  summary: {
    totalCount: number;
    totalAmount?: number;
    currency?: string;
    totalsByCurrency?: Record<string, { count: number; totalAmountMinor: string; totalAmountDecimal: string }>;
    basis?: string;
    asOf?: string;
  };
}

export interface AdminReconciliationFindingDto {
  id: string;
  invariantKey: string;
  invariantType: string;
  ownerService: string;
  severity: string;
  classification: string;
  status: string;
  evidenceHash: string;
  snapshot: Record<string, unknown>;
  firstSeenAt: string;
  lastSeenAt: string;
}

export interface AdminReconciliationScanDto {
  summary: {
    checkedOrders: number;
    checkedCreatorEarnings: number;
    activeFindings: number;
    clearedFindings: number;
    checkedAt: string;
  };
  findings: AdminReconciliationFindingDto[];
}

export async function getAdminReconciliationFindingsAction() {
  return callApi<AdminReconciliationFindingDto[]>(
    '/payment/api/admin/reconciliation?status=OPEN&limit=100',
    { method: 'GET' },
    true,
  );
}

export async function scanAdminReconciliationAction() {
  return callApi<AdminReconciliationScanDto>(
    '/payment/api/admin/reconciliation/scan',
    { method: 'POST', body: JSON.stringify({ limit: 1000 }) },
    true,
  );
}

export async function repairAdminReconciliationFindingAction(id: string, reason: string) {
  return callApi<{
    finding: AdminReconciliationFindingDto | null;
    verification: { verified: boolean; status: string };
  }>(
    `/payment/api/admin/reconciliation/${encodeURIComponent(id)}/resolve`,
    { method: 'POST', body: JSON.stringify({ action: 'REPAIR_OWNER', reason }) },
    true,
  );
}

export async function getAdminTransactionsAction(params: {
  tab: AdminTransactionsTab;
  page?: number;
  limit?: number;
  search?: string;
}): Promise<ApiResponse<AdminTransactionsResultDto>> {
  const qs = buildAdminQueryString(params);
  const res = await callApi<AdminTransactionsResultDto>(
    `/payment/api/admin/transactions${qs ? `?${qs}` : ''}`,
    { method: 'GET' },
    true,
  );
  return res.success
    ? res
    : { ...res, message: safeAdminErrorMessage(res.code, 'Chưa thể tải sổ phát sinh tài chính.') };
}
