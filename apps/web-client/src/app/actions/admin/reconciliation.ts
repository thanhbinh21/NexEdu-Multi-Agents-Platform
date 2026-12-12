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
    statusFilter?: string;
    mixedStatuses?: boolean;
    statusBreakdown?: Record<string, { count: number; totalAmountMinor: string; totalAmountDecimal: string }>;
    basis?: string;
    asOf?: string;
  };
}

export type ReconciliationFindingStatusFilter = 'OPEN' | 'RESOLVED' | 'VERIFIED' | 'ALL';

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
  resolvedAt?: string | null;
  resolvedBy?: string | null;
  resolution?: string | null;
}

export interface AdminReconciliationScanDto {
  summary: {
    checkedOrders: number;
    effectiveLimit: number;
    truncated: boolean;
    checkedCreatorEarnings: number;
    activeFindings: number;
    documentedExpected?: number;
    clearedFindings: number;
    checkedAt: string;
  };
  findings: AdminReconciliationFindingDto[];
}

export async function getAdminReconciliationFindingsAction(params?: {
  status?: ReconciliationFindingStatusFilter;
  limit?: number;
}) {
  const status = params?.status ?? 'OPEN';
  const limit = params?.limit ?? 100;
  const qs = buildAdminQueryString({ status, limit });
  const res = await callApi<AdminReconciliationFindingDto[]>(
    `/payment/api/admin/reconciliation${qs ? `?${qs}` : ''}`,
    { method: 'GET' },
    true,
  );
  return res.success
    ? res
    : { ...res, message: safeAdminErrorMessage(res.code, 'Không tải được danh sách đối soát.') };
}

export async function scanAdminReconciliationAction() {
  const res = await callApi<AdminReconciliationScanDto>(
    '/payment/api/admin/reconciliation/scan',
    { method: 'POST', body: JSON.stringify({ limit: 1000 }) },
    true,
  );
  return res.success
    ? res
    : { ...res, message: safeAdminErrorMessage(res.code, 'Chưa quét được dữ liệu đối soát.') };
}

export async function repairAdminReconciliationFindingAction(id: string, reason: string) {
  const res = await callApi<{
    finding: AdminReconciliationFindingDto | null;
    verification: { verified: boolean; status: string; message?: string };
  }>(
    `/payment/api/admin/reconciliation/${encodeURIComponent(id)}/resolve`,
    { method: 'POST', body: JSON.stringify({ action: 'REPAIR_OWNER', reason }) },
    true,
  );
  return res.success
    ? res
    : { ...res, message: safeAdminErrorMessage(res.code, 'Chưa khôi phục được dữ liệu đối soát.') };
}

export async function documentExpectedReconciliationFindingAction(id: string, reason: string) {
  const res = await callApi<{
    finding: AdminReconciliationFindingDto | null;
    verification: { verified: boolean; status: string };
  }>(
    `/payment/api/admin/reconciliation/${encodeURIComponent(id)}/resolve`,
    { method: 'POST', body: JSON.stringify({ action: 'DOCUMENT_EXPECTED', reason }) },
    true,
  );
  return res.success
    ? res
    : { ...res, message: safeAdminErrorMessage(res.code, 'Chưa ghi nhận được ngoại lệ hợp lệ.') };
}

export async function verifyAdminReconciliationFindingAction(id: string) {
  const res = await callApi<{
    current: AdminReconciliationFindingDto | null;
    scan: AdminReconciliationScanDto['summary'];
    verification: { verified: boolean; status: string; reason?: string };
  }>(
    `/payment/api/admin/reconciliation/${encodeURIComponent(id)}/verify`,
    { method: 'POST', body: JSON.stringify({}) },
    true,
  );
  return res.success
    ? res
    : { ...res, message: safeAdminErrorMessage(res.code, 'Chưa kiểm tra lại được trạng thái đối soát.') };
}

export async function getAdminTransactionsAction(params: {
  tab: AdminTransactionsTab;
  page?: number;
  limit?: number;
  search?: string;
  status?: string;
  currency?: string;
  verification?: 'ALL' | 'PROVIDER_VERIFIED' | 'MANUAL_RECORDED' | 'UNVERIFIED';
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
