'use server';

import { callApi } from '@/lib/server/api-client';
import type {
  InstructorEarningDto,
  InstructorEarningsSummary,
  InstructorPayoutDto,
  InstructorPayoutProfileDto,
  InstructorPayoutCapabilityDto,
} from './types';

export type CreatorSaleDto = {
  id: string;
  productType: 'COURSE' | 'CREATOR_PATH';
  productTitle: string;
  amount: number;
  currency: string;
  status: 'PENDING' | 'COMPLETED' | 'FAILED' | 'EXPIRED' | 'REFUNDED';
  createdAt: string;
  paidAt: string | null;
};

export type CreatorSalesSummaryDto = {
  totalOrders: number;
  completedOrders: number;
  pendingOrders: number;
  completedAmount: number;
};

export type CreatorSalesPageDto = {
  items: CreatorSaleDto[];
  total: number;
  page: number;
  limit: number;
  hasMore: boolean;
  summary: CreatorSalesSummaryDto;
};

export async function getCreatorSalesAction(filters: {
  page?: number;
  limit?: number;
  status?: CreatorSaleDto['status'];
  q?: string;
  productType?: 'COURSE' | 'CREATOR_PATH';
  days?: 7 | 30 | 90;
} = {}) {
  const params = new URLSearchParams({ page: String(filters.page ?? 1), limit: String(filters.limit ?? 20) });
  if (filters.status) params.set('status', filters.status);
  if (filters.q?.trim()) params.set('q', filters.q.trim());
  if (filters.productType) params.set('productType', filters.productType);
  if (filters.days) params.set('days', String(filters.days));
  return callApi<CreatorSalesPageDto>(`/payment/api/instructor/orders?${params}`, { method: 'GET' }, true);
}

export async function getInstructorPayoutCapabilityAction() {
  return callApi<InstructorPayoutCapabilityDto>(
    `/payment/api/instructor/payout-capability`,
    { method: 'GET' },
    true,
  );
}

export async function getInstructorEarningsSummaryAction() {
  return callApi<InstructorEarningsSummary>(
    `/payment/api/instructor/earnings/summary`,
    { method: 'GET' },
    true,
  );
}

export async function getInstructorEarningsAction() {
  return callApi<InstructorEarningDto[]>(
    `/payment/api/instructor/earnings`,
    { method: 'GET' },
    true,
  );
}

export async function getInstructorPayoutProfileAction() {
  return callApi<InstructorPayoutProfileDto | null>(
    `/payment/api/instructor/payout-profile`,
    { method: 'GET' },
    true,
  );
}

export async function saveInstructorPayoutProfileAction(payload: {
  bankAccount: string;
  bankName: string;
  accountHolder: string;
}) {
  return callApi<InstructorPayoutProfileDto>(
    `/payment/api/instructor/payout-profile`,
    {
      method: 'PUT',
      body: JSON.stringify(payload),
    },
    true,
  );
}

export async function getMyInstructorPayoutsAction() {
  return callApi<InstructorPayoutDto[]>(
    `/payment/api/instructor/payouts/my`,
    { method: 'GET' },
    true,
  );
}

export async function createInstructorPayoutAction(amount: number, idempotencyKey: string, profileVersion: string) {
  return callApi<InstructorPayoutDto>(
    `/payment/api/instructor/payouts`,
    {
      method: 'POST',
      headers: { 'Idempotency-Key': idempotencyKey },
      body: JSON.stringify({ amount, profileVersion }),
    },
    true,
  );
}
