'use server';

import { createHash } from 'node:crypto';
import { callApi, type ApiResponse } from '@/lib/server/api-client';
import type { PayoutSettlementMode } from '@/lib/creator/payout-transfer-mode';
import type { AdminPayoutDto, PaginationDto } from './types';

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/iu;
const SETTLEMENT_INPUT_ERROR = 'Thông tin xác nhận chi trả chưa hợp lệ. Hãy kiểm tra lại rồi thử tiếp.';

function invalidSettlementInput<T>(): ApiResponse<T> {
  return { success: false, code: 400, message: SETTLEMENT_INPUT_ERROR, data: null, trace_id: '' };
}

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
  cancellation?: { attemptId: string; neverSubmitted: true; noDebitOrPending: true; evidenceReference: string; reauthToken?: string },
): Promise<ApiResponse<AdminPayoutDto>> {
  return callApi<AdminPayoutDto>(
    `/payment/api/admin/payouts/${payoutId}`,
    { method: 'PATCH', body: JSON.stringify({ status, adminNote, cancellation }) },
    true,
  );
}

export interface AdminPayoutAttemptDto {
  id: string;
  attemptNumber: number;
  status: string;
  providerReference?: string | null;
  failureReason?: string | null;
  actorId?: string | null;
  startedByMe: boolean;
  canCancelWithSession?: boolean;
  amountVnd: number;
  destinationFingerprint: string | null;
  reconciliationOutcome: 'VERIFIED_SENT' | 'FAILED' | null;
  createdAt: string;
  settledAt?: string | null;
}

export interface AdminPayoutTransferDetailsDto {
  payoutId: string;
  instructorId: string;
  status: string;
  simulation?: true;
  settlementMode: PayoutSettlementMode;
  automaticVerification?: boolean;
  matchedDebitCount?: number;
  simulationContent: string | null;
  amount: number;
  bankName: string;
  bankAccount?: string | null;
  bankAccountMasked: string;
  accountHolder: string;
  hasBankSnapshot?: boolean;
  approvedBy?: string | null;
  processedBy?: string | null;
  adminNote?: string | null;
  policyVersion?: string | null;
  settlementReference?: string | null;
  transferStartedAt?: string | null;
  settledAt?: string | null;
  processedAt?: string | null;
  createdAt: string;
  attempts?: AdminPayoutAttemptDto[];
}

export async function getAdminPayoutTransferDetailsAction(payoutId: string) {
  return callApi<AdminPayoutTransferDetailsDto>(
    `/payment/api/admin/payouts/${encodeURIComponent(payoutId)}/details`,
    { method: 'GET' },
    true,
  );
}

export async function revealAdminPayoutBankAction(payoutId: string) {
  return callApi<{
    payoutId: string;
    bankName: string;
    bankAccount: string;
    qrAttemptId: string | null;
    bankAccountMasked: string;
    accountHolder: string;
  }>(
    `/payment/api/admin/payouts/${encodeURIComponent(payoutId)}/bank-details/reveal`,
    { method: 'POST', cache: 'no-store' },
    true,
  );
}

export async function startAdminPayoutTransferAction(payoutId: string, attemptNumber: number) {
  if (!UUID_PATTERN.test(payoutId) || !Number.isInteger(attemptNumber) || attemptNumber < 1) {
    return invalidSettlementInput<{ attemptId: string; status: string; attemptNumber: number }>();
  }
  return callApi<{ attemptId: string; status: string; attemptNumber: number }>(
    `/payment/api/admin/payouts/${encodeURIComponent(payoutId)}/transfer/start`,
    {
      method: 'POST',
      headers: { 'Idempotency-Key': `payout-start:${payoutId}:${attemptNumber}` },
      body: JSON.stringify({}),
    },
    true,
  );
}

export async function markAdminPayoutUncertainAction(payoutId: string, attemptId: string, reason: string) {
  return callApi<{ status: string }>(
    `/payment/api/admin/payouts/${encodeURIComponent(payoutId)}/transfer/uncertain`,
    { method: 'POST', body: JSON.stringify({ attemptId, reason }) },
    true,
  );
}

export interface PayoutReconciliationCommand {
  commandId: string;
  attemptId: string;
  outcome: 'SENT' | 'NOT_SENT';
  reason: string;
  evidence: {
    reference: string;
    instructionReference: string;
    documentSha256: string;
    observedAt: string;
    amountVnd: number;
    destinationFingerprint: string;
    reviewedBankEvidence: true;
    finalResult: 'DEBIT_CONFIRMED' | 'NOT_EXECUTED_NO_PENDING';
  };
  bankTransferReference?: string;
}

export async function reconcileAdminPayoutTransferAction(payoutId: string, command: PayoutReconciliationCommand, reauthToken: string) {
  return callApi<{ attemptId: string; status: string; duplicate: boolean }>(
    `/payment/api/admin/payouts/${encodeURIComponent(payoutId)}/transfer/reconcile`,
    { method: 'POST', body: JSON.stringify({ ...command, reauthToken }) },
    true,
  );
}

export async function approveManualAdminPayoutAction(
  payoutId: string,
  input: { attemptId: string; debitConfirmed: true; reauthToken: string; bankReference: string; note?: string; simulation?: true },
) {
  const candidate = input as unknown as Record<string, unknown> | null;
  if (!candidate || typeof candidate !== 'object') return invalidSettlementInput<AdminPayoutDto>();
  const attemptId = typeof candidate.attemptId === 'string' ? candidate.attemptId : '';
  const reauthToken = typeof candidate.reauthToken === 'string' ? candidate.reauthToken : '';
  const bankReference = typeof candidate.bankReference === 'string' ? candidate.bankReference.trim() : '';
  const noteValue = candidate.note;
  const note = typeof noteValue === 'string' ? noteValue.trim() : undefined;
  if (!UUID_PATTERN.test(payoutId) || !UUID_PATTERN.test(attemptId) || candidate.debitConfirmed !== true
    || (candidate.simulation !== undefined && candidate.simulation !== true)
    || !reauthToken.trim() || reauthToken.length > 256 || bankReference.length < 3 || bankReference.length > 200
    || (noteValue !== undefined && typeof noteValue !== 'string') || (note !== undefined && note.length > 500)) {
    return invalidSettlementInput<AdminPayoutDto>();
  }
  const referenceDigest = createHash('sha256').update(bankReference).digest('hex');
  return callApi<AdminPayoutDto>(
    `/payment/api/admin/payouts/${encodeURIComponent(payoutId)}/settle`,
    {
      method: 'POST',
      headers: { 'Idempotency-Key': `manual-settle:${payoutId}:${attemptId}:${referenceDigest}` },
      body: JSON.stringify({
        manualTransferConfirmed: true,
        attemptId,
        debitConfirmed: true,
        reauthToken,
        bankReference,
        ...(note ? { note } : {}),
        ...(candidate.simulation === true ? { simulation: true } : {}),
      }),
    },
    true,
  );
}
