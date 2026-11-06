'use server';

import { callApi } from '@/lib/server/api-client';
import type {
  InstructorEarningDto,
  InstructorEarningsSummary,
  InstructorPayoutDto,
  InstructorPayoutProfileDto,
  InstructorPayoutCapabilityDto,
} from './types';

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

export async function createInstructorPayoutAction(amount: number, idempotencyKey: string) {
  return callApi<InstructorPayoutDto>(
    `/payment/api/instructor/payouts`,
    { method: 'POST', headers: { 'Idempotency-Key': idempotencyKey }, body: JSON.stringify({ amount }) },
    true,
  );
}
