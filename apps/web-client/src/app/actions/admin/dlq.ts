'use server';

import { callApi, type ApiResponse } from '@/lib/server/api-client';
import type {
  AdminFailedEventDto,
  AdminFailedEventStatsDto,
  PaginationDto,
} from './types';

export interface AdminPaymentOutboxDto {
  id: string;
  topic: string;
  eventKey?: string | null;
  status: string;
  attemptCount: number;
  failureVersion?: number;
  nextAttemptAt: string;
  isTerminal?: boolean;
  errorCode: string;
  traceId: string | null;
  publishedAt?: string | null;
  payloadPrunedAt?: string | null;
  ageSeconds?: number;
  createdAt: string;
  updatedAt: string;
}

export type AdminLearningOutboxDto = AdminPaymentOutboxDto;

export type PaymentOutboxReasonCode =
  | 'BROKER_RECOVERED'
  | 'WORKER_RECOVERED'
  | 'CONFIG_FIXED'
  | 'OWNER_DEPENDENCY_RECOVERED'
  | 'OPS_VERIFIED_REQUEUE';

export interface AdminPaymentOutboxSearchResultDto {
  asOf: string;
  total: number;
  hasMore: boolean;
  nextCursor: string | null;
  items: AdminPaymentOutboxDto[];
}

export interface AdminPaymentOutboxLookupMatchDto {
  orderId: string;
  productType: string;
  orderStatus: string;
  outboxEvents: Array<{ id: string; topic: string; status: string }>;
}

export interface AdminOutboxRecoveryReceiptDto {
  commandId: string;
  outboxId?: string;
  actorId?: string;
  actorRole?: string;
  expectedFailureVersion: number;
  resultingFailureVersion: number;
  reasonCode: string;
  outcome: string;
  previousStatus: string;
  resultingStatus: string;
  auditDelivered: boolean | null;
  traceId?: string | null;
  createdAt: string;
}

export interface AdminPaymentOutboxDetailDto {
  observedAt: string;
  outbox: AdminPaymentOutboxDto & {
    payloadValid: boolean;
    identityValid: boolean;
    eligibleForRequeue: boolean;
    ineligibleReasonCode: string | null;
    expectedConsumers: string[];
  };
  order: {
    id: string;
    productType: string;
    status: string;
    amountVnd: number;
    currency: string;
    hasProviderReceipt: boolean;
    receiptCount: number;
    pendingReconciliationCount: number;
    paidAt: string | null;
    createdAt: string;
    updatedAt: string;
  } | null;
  earning: {
    id: string;
    orderId: string;
    status: string;
    netAmountVnd: number;
    createdAt: string;
  } | null;
  payout: {
    id: string;
    status: string;
    amountVnd: number;
    attemptCount: number;
    unknownAttemptCount: number;
    settledAt: string | null;
    updatedAt: string;
  } | null;
  recoveryCommands: AdminOutboxRecoveryReceiptDto[];
}

export interface AdminOrderEntitlementReadbackDto {
  orderId: string;
  observedAt: string;
  courseEntitlement: {
    status: 'ACTIVE' | 'REVOKED';
    enrollmentId: string;
    courseId: string;
    courseVersionId: string | null;
    enrolledAt: string;
    revokedAt: string | null;
  } | null;
  entitlementSources: Array<{
    sourceType: string;
    sourceLineId: string;
    courseVersionId: string | null;
    grantedAt: string;
    revokedAt: string | null;
    enrollmentStatus: 'ACTIVE' | 'REVOKED';
    enrollmentCourseId: string;
    enrollmentCourseVersionId: string | null;
  }>;
  creatorPathManifest: {
    id: string;
    pathId: string;
    pathRevision: number;
    sourceOrderId: string | null;
    entryCount: number;
    createdAt: string;
  } | null;
  learningOutbox: Array<{
    id: string;
    topic: string;
    status: string;
    attemptCount: number;
    errorCode: string;
    publishedAt: string | null;
    createdAt: string;
    updatedAt: string;
  }>;
}

export interface AdminPaymentOutboxCaseDto {
  detail: AdminPaymentOutboxDetailDto | null;
  detailError: string | null;
  dlqEvents: AdminFailedEventDto[];
  dlqError: string | null;
  entitlement: AdminOrderEntitlementReadbackDto | null;
  entitlementError: string | null;
}

export async function getAdminFailedPaymentOutboxAction() {
  return callApi<AdminPaymentOutboxDto[]>('/payment/api/admin/payment-outbox', { method: 'GET' }, true);
}

export async function searchAdminPaymentOutboxAction(params: {
  outboxId?: string;
  orderId?: string;
  traceId?: string;
  status?: 'FAILED' | 'PENDING' | 'PROCESSING' | 'PUBLISHED' | 'ALL';
  topic?: string;
  limit?: number;
  cursor?: string;
  asOf?: string;
}, expectedUserId?: string) {
  const query = new URLSearchParams();
  if (params.outboxId?.trim()) query.set('outboxId', params.outboxId.trim());
  if (params.orderId?.trim()) query.set('orderId', params.orderId.trim());
  if (params.traceId?.trim()) query.set('traceId', params.traceId.trim());
  if (params.status) query.set('status', params.status);
  if (params.topic?.trim()) query.set('topic', params.topic.trim());
  if (params.limit) query.set('limit', String(params.limit));
  if (params.cursor) query.set('cursor', params.cursor);
  if (params.asOf) query.set('asOf', params.asOf);
  const suffix = query.toString() ? `?${query.toString()}` : '';
  return callApi<AdminPaymentOutboxSearchResultDto>(
    `/payment/api/admin/payment-outbox/search${suffix}`,
    { method: 'GET' },
    true,
    undefined,
    expectedUserId,
  );
}

export async function lookupAdminPaymentOutboxByFinanceRefAction(params: {
  paymentCode?: string;
  providerTransactionId?: string;
}, expectedUserId?: string) {
  const body: Record<string, string> = {};
  if (params.paymentCode?.trim()) body.paymentCode = params.paymentCode.trim();
  if (params.providerTransactionId?.trim()) body.providerTransactionId = params.providerTransactionId.trim();
  return callApi<{ matches: AdminPaymentOutboxLookupMatchDto[] }>(
    '/payment/api/admin/payment-outbox/lookup',
    { method: 'POST', body: JSON.stringify(body) },
    true,
    undefined,
    expectedUserId,
  );
}

export async function getAdminPaymentOutboxCommandAction(commandId: string, expectedUserId?: string) {
  return callApi<AdminOutboxRecoveryReceiptDto>(
    `/payment/api/admin/payment-outbox/commands/${encodeURIComponent(commandId)}`,
    { method: 'GET' },
    true,
    undefined,
    expectedUserId,
  );
}

export async function getAdminPaymentOutboxCaseAction(outboxId: string, expectedUserId?: string): Promise<AdminPaymentOutboxCaseDto> {
  const detailRes = await callApi<AdminPaymentOutboxDetailDto>(
    `/payment/api/admin/payment-outbox/${encodeURIComponent(outboxId)}/detail`,
    { method: 'GET' },
    true,
    undefined,
    expectedUserId,
  );
  const detail = detailRes.success ? detailRes.data : null;
  const detailError = detail
    ? null
    : detailRes.code === 403
        ? 'Bạn không có quyền xem chi tiết Payment Outbox.'
        : detailRes.code === 409
          ? 'Phiên đăng nhập đã thay đổi. Hãy tải lại trang trước khi tiếp tục.'
          : 'Chưa tải được chi tiết Payment Outbox.';

  const dlqRes = detail
    ? await callApi<{ events: AdminFailedEventDto[]; pagination: PaginationDto }>(
      `/learning/api/admin/dlq?eventId=${encodeURIComponent(outboxId)}&topic=${encodeURIComponent(detail.outbox.topic)}&limit=20`,
      { method: 'GET' },
      true,
      undefined,
      expectedUserId,
    )
    : null;

  const dlqEvents = dlqRes?.success && dlqRes.data
    ? dlqRes.data.events
    : [];
  const dlqError = dlqRes?.success
    ? null
    : dlqRes?.code === 403
      ? 'Bạn không có quyền xem DLQ tại Learning.'
      : dlqRes?.code === 409
        ? 'Phiên đăng nhập đã thay đổi. Hãy tải lại trang trước khi tiếp tục.'
        : 'Chưa xác định được trạng thái DLQ từ Learning.';

  let entitlement: AdminOrderEntitlementReadbackDto | null = null;
  let entitlementError: string | null = null;
  const orderId = detail?.order?.id ?? detail?.outbox?.eventKey ?? null;
  const isOrderTopic = detail?.outbox?.topic === 'payment.order.completed'
    || detail?.outbox?.topic === 'payment.creator-path.order.completed.v1';

  if (isOrderTopic && orderId) {
    const entRes = await callApi<AdminOrderEntitlementReadbackDto>(
      `/learning/api/admin/dlq/order-entitlement/${encodeURIComponent(orderId)}`,
      { method: 'GET' },
      true,
      undefined,
      expectedUserId,
    ).catch(() => null);
    if (entRes?.success && entRes.data) {
      entitlement = entRes.data;
    } else if (entRes?.code === 403) {
      entitlementError = 'Bạn không có quyền kiểm tra quyền học từ Learning.';
    } else {
      entitlementError = 'Chưa xác định được quyền học thực tế từ Learning.';
    }
  } else if (isOrderTopic) {
    entitlementError = 'Không xác định được mã đơn để kiểm tra quyền học.';
  }

  return { detail, detailError, dlqEvents, dlqError, entitlement, entitlementError };
}

export async function requeueAdminPaymentOutboxV2Action(input: {
  id: string;
  commandId: string;
  expectedFailureVersion: number;
  reasonCode: PaymentOutboxReasonCode;
  reason: string;
}, expectedUserId?: string) {
  return callApi<{
    id: string;
    status: string;
    topic: string;
    failureVersion: number;
    duplicate: boolean;
    receipt: AdminOutboxRecoveryReceiptDto;
  }>(
    `/payment/api/admin/payment-outbox/${encodeURIComponent(input.id)}/requeue`,
    {
      method: 'POST',
      body: JSON.stringify({
        commandId: input.commandId,
        expectedFailureVersion: input.expectedFailureVersion,
        reasonCode: input.reasonCode,
        reason: input.reason,
      }),
    },
    true,
    undefined,
    expectedUserId,
  );
}

export async function getAdminFailedLearningOutboxAction() {
  return callApi<AdminLearningOutboxDto[]>('/learning/api/admin/dlq/outbox', { method: 'GET' }, true);
}

export async function requeueAdminLearningOutboxAction(id: string, reason: string) {
  return callApi<{ id: string; status: string; topic: string }>(
    `/learning/api/admin/dlq/outbox/${encodeURIComponent(id)}/requeue`,
    { method: 'POST', body: JSON.stringify({ reason }) },
    true,
  );
}

export interface AdminFailedEventAuditDto {
  id: string;
  actorId: string;
  action: string;
  reason: string;
  traceId?: string | null;
  request?: unknown;
  result?: unknown;
  createdAt: string;
}

export interface AdminFailedEventDetailDto extends AdminFailedEventDto {
  resolvedBy?: string | null;
  resolutionReason?: string | null;
  retriedAt?: string | null;
  claimedAt?: string | null;
  payload?: unknown;
  supportActionAudit?: AdminFailedEventAuditDto[];
}

export async function getAdminFailedEvents(params: {
  page?: number;
  limit?: number;
  status?: string;
  topic?: string;
  eventId?: string;
  consumerId?: string;
  search?: string;
}): Promise<ApiResponse<{ events: AdminFailedEventDto[]; pagination: PaginationDto }>> {
  const query = new URLSearchParams();
  if (params.page) query.set('page', String(params.page));
  if (params.limit) query.set('limit', String(params.limit));
  if (params.status) query.set('status', params.status);
  if (params.topic) query.set('topic', params.topic);
  if (params.eventId?.trim()) query.set('eventId', params.eventId.trim());
  if (params.consumerId?.trim()) query.set('consumerId', params.consumerId.trim());
  if (params.search?.trim()) query.set('search', params.search.trim());

  return callApi<{ events: AdminFailedEventDto[]; pagination: PaginationDto }>(
    `/learning/api/admin/dlq?${query.toString()}`,
    { method: 'GET' },
    true,
  );
}

export async function getAdminFailedEventStats(): Promise<ApiResponse<AdminFailedEventStatsDto>> {
  const res = await callApi<AdminFailedEventStatsDto>(
    `/learning/api/admin/dlq/stats`,
    { method: 'GET' },
    true,
  );
  if (!res.success || !res.data) return res;
  const byStatus = res.data.byStatus ?? {};
  const pendingCount =
    typeof res.data.pendingCount === 'number'
      ? res.data.pendingCount
      : (byStatus.PENDING ?? 0) + (byStatus.FAILED_AGAIN ?? 0);
  return {
    ...res,
    data: {
      ...res.data,
      pendingCount,
    },
  };
}

export async function getAdminFailedEvent(
  eventId: string,
): Promise<ApiResponse<AdminFailedEventDetailDto>> {
  return callApi<AdminFailedEventDetailDto>(
    `/learning/api/admin/dlq/${encodeURIComponent(eventId)}`,
    { method: 'GET' },
    true,
  );
}

export async function retryAdminFailedEvent(
  eventId: string,
): Promise<ApiResponse<{
  failedEvent: AdminFailedEventDto;
  result: unknown;
  verification: { verified: boolean; reason?: string; checks?: Record<string, unknown> };
}>> {
  return callApi<{
    failedEvent: AdminFailedEventDto;
    result: unknown;
    verification: { verified: boolean; reason?: string; checks?: Record<string, unknown> };
  }>(
    `/learning/api/admin/dlq/${encodeURIComponent(eventId)}/retry`,
    { method: 'POST', signal: AbortSignal.timeout(25_000) },
    true,
  );
}

export async function resolveAdminFailedEvent(
  eventId: string,
  status: 'RESOLVED' | 'IGNORED',
): Promise<ApiResponse<AdminFailedEventDto>> {
  return callApi<AdminFailedEventDto>(
    `/learning/api/admin/dlq/${encodeURIComponent(eventId)}/resolve`,
    { method: 'PATCH', body: JSON.stringify({ status }) },
    true,
  );
}
