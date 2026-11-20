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

type AdminOrderAction = 'load' | 'history' | 'refund';

function safeAdminOrderFailureMessage(code: number, action: AdminOrderAction): string {
  if (code === 401) return 'Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.';
  if (code === 403) return 'Bạn không có quyền xem hoặc xử lý đơn hàng này.';
  if (code === 404) return action === 'refund'
    ? 'Không tìm thấy đơn hàng cần xử lý. Hãy tải lại danh sách.'
    : 'Không tìm thấy thông tin đơn hàng. Hãy tải lại rồi thử lại.';
  if (code === 409) return 'Trạng thái đơn hàng vừa thay đổi. Hãy tải lại rồi thử lại.';
  if (code === 400 || code === 422) return 'Thông tin yêu cầu chưa hợp lệ. Hãy kiểm tra lại rồi thử lại.';
  if (code === 503) return action === 'refund'
    ? 'Chưa thể hoàn tất thao tác lúc này. Hãy thử lại sau.'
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
): Promise<ApiResponse<OrderEventHistoryDto>> {
  const response = await callApi<OrderEventHistoryDto>(
    `/payment/api/admin/orders/${orderId}/events`,
    { method: 'GET' },
    true,
  );
  return sanitizeAdminOrderFailure(response, 'history');
}

export async function refundAdminOrderAction(orderId: string, input: { refundReason: string; externalRefundReference?: string }) {
  const response = await callApi<AdminOrderDto>(
    `/payment/api/admin/orders/${encodeURIComponent(orderId)}/refund`,
    { method: 'POST', body: JSON.stringify(input) },
    true,
  );
  return sanitizeAdminOrderFailure(response, 'refund');
}
