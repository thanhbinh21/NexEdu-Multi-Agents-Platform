export interface EarningsSummaryRow {
  grossAmount: number;
  platformFee: number;
  netAmount: number;
  status: string;
  orderStatus: string | null;
  payoutStatus: string | null;
  reservedAmount?: number;
  withdrawnAmount?: number;
  sourceMode?: 'test' | 'live' | null;
}

export interface CreatorEarningsSummary {
  grossSales: number;
  platformFees: number;
  totalEarned: number;
  availableBalance: number;
  pendingBalance: number;
  allocatedBalance: number;
  withdrawnBalance: number;
  totalOrders: number;
  refundGrossAmount: number;
  refundNetAmount: number;
  refundOrderCount: number;
  refundedAfterPayoutGrossAmount: number;
  refundedAfterPayoutNetAmount: number;
  refundedAfterPayoutCount: number;
}

function isStatus(value: string | null, expected: string): boolean {
  return value?.trim().toUpperCase() === expected;
}

function sum(rows: EarningsSummaryRow[], field: 'grossAmount' | 'platformFee' | 'netAmount'): number {
  return rows.reduce((total, row) => total + row[field], 0);
}

export function summarizeCreatorEarnings(rows: EarningsSummaryRow[], currentMode: 'test' | 'live' | null = null): CreatorEarningsSummary {
  const refunded: EarningsSummaryRow[] = [];
  const retained: EarningsSummaryRow[] = [];
  for (const row of rows) {
    (isStatus(row.status, 'REFUNDED') || isStatus(row.orderStatus, 'REFUNDED') ? refunded : retained).push(row);
  }
  const available = retained.filter((row) => isStatus(row.status, 'AVAILABLE'));
  const withdrawable = currentMode
    ? available.filter((row) => row.sourceMode === currentMode)
    : [];
  const pending = retained.filter((row) => isStatus(row.status, 'PENDING'));
  const legacyAllocated = pending.filter((row) =>
    isStatus(row.payoutStatus, 'PENDING') || isStatus(row.payoutStatus, 'APPROVED'));
  const awaitingEarning = pending.filter((row) => !legacyAllocated.includes(row));
  const withdrawn = rows.filter((row) => isStatus(row.status, 'WITHDRAWN'));
  const refundedAfterPayout = refunded.filter((row) =>
    isStatus(row.status, 'WITHDRAWN') || (row.withdrawnAmount ?? 0) > 0);

  return {
    grossSales: sum(retained, 'grossAmount'),
    platformFees: sum(retained, 'platformFee'),
    totalEarned: sum(retained, 'netAmount'),
    availableBalance: withdrawable.reduce((total, row) => total + row.netAmount - (row.reservedAmount ?? 0) - (row.withdrawnAmount ?? 0), 0),
    pendingBalance: sum(awaitingEarning, 'netAmount'),
    allocatedBalance: legacyAllocated.reduce((total, row) => total + row.netAmount, 0)
      + available.reduce((total, row) => total + (row.reservedAmount ?? 0), 0),
    withdrawnBalance: sum(withdrawn, 'netAmount')
      + available.reduce((total, row) => total + (row.withdrawnAmount ?? 0), 0)
      + refunded.filter((row) => !isStatus(row.status, 'WITHDRAWN')).reduce((total, row) => total + (row.withdrawnAmount ?? 0), 0),
    totalOrders: retained.length,
    refundGrossAmount: sum(refunded, 'grossAmount'),
    refundNetAmount: sum(refunded, 'netAmount'),
    refundOrderCount: refunded.length,
    refundedAfterPayoutGrossAmount: sum(refundedAfterPayout, 'grossAmount'),
    refundedAfterPayoutNetAmount: refundedAfterPayout.reduce((total, row) =>
      total + (row.withdrawnAmount ?? (isStatus(row.status, 'WITHDRAWN') ? row.netAmount : 0)), 0),
    refundedAfterPayoutCount: refundedAfterPayout.length,
  };
}
