'use server';

import { callApi, type ApiResponse } from '@/lib/server/api-client';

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
