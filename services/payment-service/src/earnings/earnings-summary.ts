export interface EarningsSummaryRow {
  grossAmount: number;
  platformFee: number;
  netAmount: number;
  status: string;
  orderStatus: string | null;
  payoutStatus: string | null;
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

export function summarizeCreatorEarnings(rows: EarningsSummaryRow[]): CreatorEarningsSummary {
  const refunded: EarningsSummaryRow[] = [];
  const retained: EarningsSummaryRow[] = [];
  for (const row of rows) {
    (isStatus(row.status, 'REFUNDED') || isStatus(row.orderStatus, 'REFUNDED') ? refunded : retained).push(row);
  }
  const available = retained.filter((row) => isStatus(row.status, 'AVAILABLE'));
  const pending = retained.filter((row) => isStatus(row.status, 'PENDING'));
  const allocated = pending.filter((row) =>
    isStatus(row.payoutStatus, 'PENDING') || isStatus(row.payoutStatus, 'APPROVED'));
  const awaitingEarning = pending.filter((row) => !allocated.includes(row));
  const withdrawn = rows.filter((row) => isStatus(row.status, 'WITHDRAWN'));
  const refundedAfterPayout = refunded.filter((row) => isStatus(row.status, 'WITHDRAWN'));

  return {
    grossSales: sum(retained, 'grossAmount'),
    platformFees: sum(retained, 'platformFee'),
    totalEarned: sum(retained, 'netAmount'),
    availableBalance: sum(available, 'netAmount'),
    pendingBalance: sum(awaitingEarning, 'netAmount'),
    allocatedBalance: sum(allocated, 'netAmount'),
    withdrawnBalance: sum(withdrawn, 'netAmount'),
    totalOrders: retained.length,
    refundGrossAmount: sum(refunded, 'grossAmount'),
    refundNetAmount: sum(refunded, 'netAmount'),
    refundOrderCount: refunded.length,
    refundedAfterPayoutGrossAmount: sum(refundedAfterPayout, 'grossAmount'),
    refundedAfterPayoutNetAmount: sum(refundedAfterPayout, 'netAmount'),
    refundedAfterPayoutCount: refundedAfterPayout.length,
  };
}
