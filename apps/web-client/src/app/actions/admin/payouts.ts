'use server';

import { callApi, type ApiResponse } from '@/lib/server/api-client';
import type { AdminPayoutDto, PaginationDto } from './types';

export type AdminPayoutStatus = 'PENDING' | 'APPROVED' | 'REJECTED' | 'PAID';

export interface AdminPayoutAnalyticsDto {
  totalRequests: number;
  uniqueCreators: number;
  totalAmount: number;
  statusTotals: Record<AdminPayoutStatus, { count: number; amount: number }>;
  series: Array<{
    bucketKey: string;
    status: AdminPayoutStatus;
    count: number;
    amount: number;
  }>;
}

export async function getAdminPayoutsAction(params: {
  page?: number;
  limit?: number;
  status?: string;
  instructorId?: string;
  from?: string;
  to?: string;
  interval?: 'hour' | 'day' | 'month';
}): Promise<ApiResponse<{
  items: AdminPayoutDto[];
  pagination: PaginationDto;
  analytics: AdminPayoutAnalyticsDto;
}>> {
  const query = new URLSearchParams();
  if (params.page) query.set('page', String(params.page));
  if (params.limit) query.set('limit', String(params.limit));
  if (params.status) query.set('status', params.status);
  if (params.instructorId) query.set('instructorId', params.instructorId);
  if (params.from) query.set('from', params.from);
  if (params.to) query.set('to', params.to);
  if (params.interval) query.set('interval', params.interval);
  if (params.from && params.to) query.set('toExclusive', 'true');

  return callApi<{
    items: AdminPayoutDto[];
    pagination: PaginationDto;
    analytics: AdminPayoutAnalyticsDto;
  }>(
    `/payment/api/admin/payouts?${query.toString()}`,
    { method: 'GET' },
    true,
  );
}

export async function updateAdminPayoutAction(
  payoutId: string,
  status: 'APPROVED' | 'REJECTED',
  adminNote?: string,
): Promise<ApiResponse<AdminPayoutDto>> {
  return callApi<AdminPayoutDto>(
    `/payment/api/admin/payouts/${payoutId}`,
    { method: 'PATCH', body: JSON.stringify({ status, adminNote }) },
    true,
  );
}

export interface AdminPayoutTransferDetailsDto {
  payoutId: string;
  status: string;
  amount: number;
  bankName: string;
  bankAccount: string;
  bankAccountMasked: string;
  accountHolder: string;
}

export async function getAdminPayoutTransferDetailsAction(payoutId: string) {
  return callApi<AdminPayoutTransferDetailsDto>(`/payment/api/admin/payouts/${encodeURIComponent(payoutId)}/details`, { method: 'GET' }, true);
}

export async function approveManualAdminPayoutAction(payoutId: string) {
  return callApi<AdminPayoutDto>(
    `/payment/api/admin/payouts/${encodeURIComponent(payoutId)}/settle`,
    {
      method: 'POST',
      headers: { 'Idempotency-Key': `manual-approval:${payoutId}` },
      body: JSON.stringify({ manualTransferConfirmed: true }),
    },
    true,
  );
}
