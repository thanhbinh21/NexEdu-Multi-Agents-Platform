'use server';

import { callApi, type ApiResponse } from '@/lib/server/api-client';
import type {
  AdminOrderDto,
  OrderEventHistoryDto,
} from './types';

export type AdminOrderStatus = AdminOrderDto['status'];

export interface AdminOrdersSummaryDto {
  totalOrders: number;
  totalAmount: number;
  byStatus: Record<AdminOrderStatus, number>;
}

export interface AdminOrderStatusTimelineDto {
  bucketKey: string;
  pending: number;
  completed: number;
  failed: number;
  expired: number;
  refunded: number;
}

export interface AdminOrdersResultDto {
  orders: AdminOrderDto[];
  pagination: { page: number; limit: number; total: number; totalPages: number };
  summary: AdminOrdersSummaryDto;
  statusTimeline: AdminOrderStatusTimelineDto[];
}

export interface AdminOrderRefundDto {
  id: string;
  orderId: string;
  status: 'REQUESTED' | 'EXECUTION_PENDING' | 'CONFIRMED' | 'FAILED' | string;
  amount: number;
  currency: string;
  reason: string;
  requestedBy: string;
  providerReference: string | null;
  failureReason: string | null;
  attemptCount: number;
  requestedAt: string;
  executionPendingAt: string | null;
  confirmedAt: string | null;
  failedAt: string | null;
}

export interface AdminOrderEventHistoryDetailDto extends Omit<OrderEventHistoryDto, 'currentState'> {
  currentState: OrderEventHistoryDto['currentState'] & {
    productType?: 'COURSE' | 'CREATOR_PATH';
    courseTitle?: string | null;
    creatorPathId?: string | null;
    creatorPathTitle?: string | null;
  };
  refunds?: AdminOrderRefundDto[];
}

type AdminOrderAction = 'load' | 'history' | 'refund';

function safeAdminOrderFailureMessage(code: number, action: AdminOrderAction): string {
  if (code === 401) return 'Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.';
  if (code === 403) return 'Bạn không có quyền xem hoặc xử lý đơn hàng này.';
  if (code === 404) return action === 'refund'
    ? 'Không tìm thấy đơn hàng hoặc yêu cầu hoàn tiền cần xử lý. Hãy tải lại danh sách.'
    : 'Không tìm thấy thông tin đơn hàng. Hãy tải lại rồi thử lại.';
  if (code === 409) return 'Trạng thái đơn hàng hoặc hoàn tiền vừa thay đổi hoặc không đủ điều kiện. Hãy tải lại rồi thử lại.';
  if (code === 400 || code === 422) return 'Thông tin yêu cầu chưa hợp lệ. Hãy kiểm tra lại rồi thử lại.';
  if (code === 503) return action === 'refund'
    ? 'Chưa thể hoàn tất thao tác hoàn tiền lúc này. Hãy thử lại sau.'
    : 'Dữ liệu đơn hàng tạm thời chưa khả dụng. Hãy thử lại sau.';
  if (code >= 500) return action === 'load'
    ? 'Chưa thể tải danh sách đơn hàng. Hãy thử lại sau.'
    : 'Chưa thể hoàn tất yêu cầu đơn hàng. Hãy thử lại sau.';
  if (action === 'history') return 'Chưa thể tải lịch sử đơn hàng. Hãy thử lại sau.';
  if (action === 'refund') return 'Chưa thể xử lý yêu cầu hoàn tiền. Hãy thử lại sau.';
  return 'Chưa thể tải danh sách đơn hàng. Hãy thử lại sau.';
}

function sanitizeAdminOrderFailure<T>(response: ApiResponse<T>, action: AdminOrderAction): ApiResponse<T> {
  return response.success
    ? response
    : { ...response, message: safeAdminOrderFailureMessage(response.code, action) };
}

export async function getAdminOrdersAction(params?: {
  page?: number;
  limit?: number;
  status?: string;
  userId?: string;
  search?: string;
  from?: string;
  to?: string;
  toExclusive?: boolean;
  interval?: 'hour' | 'day' | 'month';
}): Promise<ApiResponse<AdminOrdersResultDto>> {
  const query = new URLSearchParams();
  if (params?.page) query.set('page', String(params.page));
  if (params?.limit) query.set('limit', String(params.limit));
  if (params?.status) query.set('status', params.status);
  if (params?.userId) query.set('userId', params.userId);
  if (params?.search) query.set('search', params.search);
  if (params?.from) query.set('from', params.from);
  if (params?.to) query.set('to', params.to);
  if (params?.toExclusive !== undefined) query.set('toExclusive', String(params.toExclusive));
  if (params?.interval) query.set('interval', params.interval);
  const suffix = query.toString() ? `?${query.toString()}` : '';
  const response = await callApi<AdminOrdersResultDto>(
    `/payment/api/admin/orders${suffix}`,
    { method: 'GET' },
    true,
  );
  return sanitizeAdminOrderFailure(response, 'load');
}

export async function getAdminOrderEventHistoryAction(
  orderId: string,
): Promise<ApiResponse<AdminOrderEventHistoryDetailDto>> {
  const response = await callApi<AdminOrderEventHistoryDetailDto>(
    `/payment/api/admin/orders/${encodeURIComponent(orderId)}/events`,
    { method: 'GET' },
    true,
  );
  return sanitizeAdminOrderFailure(response, 'history');
}

export async function getAdminOrderRefundsAction(
  orderId: string,
): Promise<ApiResponse<{ orderId: string; refunds: AdminOrderRefundDto[] }>> {
  const response = await callApi<{ orderId: string; refunds: AdminOrderRefundDto[] }>(
    `/payment/api/admin/orders/${encodeURIComponent(orderId)}/refunds`,
    { method: 'GET' },
    true,
  );
  return sanitizeAdminOrderFailure(response, 'refund');
}

export async function refundAdminOrderAction(orderId: string, input: { refundReason: string; externalRefundReference?: string }) {
  const response = await callApi<AdminOrderDto>(
    `/payment/api/admin/orders/${encodeURIComponent(orderId)}/refund`,
    { method: 'POST', body: JSON.stringify(input) },
    true,
  );
  return sanitizeAdminOrderFailure(response, 'refund');
}

export async function confirmAdminRefundAction(
  refundId: string,
  input: { settlementReference: string },
): Promise<ApiResponse<AdminOrderRefundDto>> {
  const response = await callApi<AdminOrderRefundDto>(
    `/payment/api/admin/refunds/${encodeURIComponent(refundId)}/confirm`,
    { method: 'POST', body: JSON.stringify(input) },
    true,
  );
  return sanitizeAdminOrderFailure(response, 'refund');
}

export async function failAdminRefundAction(
  refundId: string,
  input: { reason: string },
): Promise<ApiResponse<AdminOrderRefundDto>> {
  const response = await callApi<AdminOrderRefundDto>(
    `/payment/api/admin/refunds/${encodeURIComponent(refundId)}/fail`,
    { method: 'POST', body: JSON.stringify(input) },
    true,
  );
  return sanitizeAdminOrderFailure(response, 'refund');
}
