'use server';

import { revalidatePath } from 'next/cache';
import { callApi, type ApiResponse } from '@/lib/server/api-client';

function safeSupportResponse<T>(response: ApiResponse<T>): ApiResponse<T> {
  if (response.success) return response;
  const message = response.code === 400 || response.code === 422
    ? 'Thông tin chưa hợp lệ. Hãy kiểm tra lại các trường rồi thử lại.'
    : response.code === 401
      ? 'Phiên đăng nhập đã hết hạn. Hãy đăng nhập lại rồi thử tiếp.'
      : response.code === 403
        ? 'Bạn không có quyền thực hiện thao tác này.'
        : response.code === 404
          ? 'Không tìm thấy yêu cầu hỗ trợ. Hãy tải lại danh sách.'
          : response.code === 409
            ? 'Yêu cầu vừa thay đổi hoặc đã đóng. Hãy tải lại trước khi tiếp tục.'
            : 'Chưa thể hoàn tất thao tác hỗ trợ. Nội dung đã nhập được giữ lại; hãy thử lại sau.';
  return { ...response, message, data: null };
}

export type SupportTicketStatus = 'OPEN' | 'IN_PROGRESS' | 'CLOSED';
export type SupportTicketCategory = 'PAYMENT' | 'COURSE' | 'ACCOUNT' | 'SYSTEM' | 'OTHER';
export type SupportTicketPriority = 'LOW' | 'NORMAL' | 'HIGH';

export interface SupportTicketReplyDto {
  id: string;
  ticketId: string;
  authorId: string;
  authorRole: string;
  authorName?: string | null;
  authorEmail?: string | null;
  message: string;
  createdAt: string;
}

export interface SupportTicketDto {
  caseVersion?: number;
  contextEvidenceHash?: string | null;
  contextVerifiedAt?: string | null;
  caseEvents?: Array<{ eventType: string; metadata?: Record<string, unknown> | null }>;
  id: string;
  userId: string;
  userName?: string | null;
  userEmail?: string | null;
  userRole?: 'LEARNER' | 'CREATOR' | 'ADMIN' | null;
  courseId?: string | null;
  orderId?: string | null;
  sourceRoute?: string | null;
  traceId?: string | null;
  subject: string;
  description: string;
  category: SupportTicketCategory;
  status: SupportTicketStatus;
  priority: SupportTicketPriority;
  createdAt: string;
  updatedAt: string;
  closedAt?: string | null;
  replies: SupportTicketReplyDto[];
}

export interface SupportTicketAnalyticsDto {
  summary: {
    total: number;
    byStatus: Record<SupportTicketStatus, number>;
    byCategory: Record<SupportTicketCategory, number>;
  };
  timeSeries: Array<{
    bucketStart: string;
    status: SupportTicketStatus;
    count: number;
  }>;
}

export async function createSupportTicketAction(payload: {
  commandId?: string;
  subject: string;
  description: string;
  category: SupportTicketCategory;
  priority?: SupportTicketPriority;
  courseId?: string;
  orderId?: string;
  sourceRoute?: string;
  traceId?: string;
}, expectedUserId?: string): Promise<ApiResponse<SupportTicketDto>> {
  const result = safeSupportResponse(await callApi<SupportTicketDto>(
    `/auth/support/tickets`,
    { method: 'POST', body: JSON.stringify(payload) },
    true,
    undefined,
    expectedUserId,
  ));
  if (result.success) {
    revalidatePath('/dashboard/support');
    revalidatePath('/creator/studio/support');
  }
  return result;
}

export async function getMySupportTicketsAction(expectedUserId?: string): Promise<ApiResponse<SupportTicketDto[]>> {
  return safeSupportResponse(await callApi<SupportTicketDto[]>(
    `/auth/support/tickets/my`,
    { method: 'GET' },
    true,
    undefined,
    expectedUserId,
  ));
}

export async function getSupportTicketAction(ticketId: string, expectedUserId?: string): Promise<ApiResponse<SupportTicketDto>> {
  return safeSupportResponse(await callApi<SupportTicketDto>(
    `/auth/support/tickets/${ticketId}`,
    { method: 'GET' },
    true,
    undefined,
    expectedUserId,
  ));
}

export async function replySupportTicketAction(ticketId: string, message: string, expectedUserId?: string, commandId?: string): Promise<ApiResponse<SupportTicketDto>> {
  const result = safeSupportResponse(await callApi<SupportTicketDto>(
    `/auth/support/tickets/${ticketId}/replies`,
    { method: 'POST', body: JSON.stringify({ message, ...(commandId ? { commandId } : {}) }) },
    true,
    undefined,
    expectedUserId,
  ));
  if (result.success) {
    revalidatePath('/dashboard/support');
    revalidatePath('/creator/studio/support');
    revalidatePath('/admin/support');
  }
  return result;
}

export async function getAdminSupportTicketsAction(params?: {
  page?: number;
  limit?: number;
  status?: SupportTicketStatus;
  category?: SupportTicketCategory;
  role?: 'LEARNER' | 'CREATOR';
  search?: string;
  from?: string;
  to?: string;
  interval?: 'hour' | 'day' | 'month';
}): Promise<ApiResponse<{
  items: SupportTicketDto[];
  pagination: { page: number; limit: number; total: number; totalPages: number };
  analytics?: SupportTicketAnalyticsDto;
}>> {
  const query = new URLSearchParams();
  if (params?.page) query.set('page', String(params.page));
  if (params?.limit) query.set('limit', String(params.limit));
  if (params?.status) query.set('status', params.status);
  if (params?.category) query.set('category', params.category);
  if (params?.role) query.set('role', params.role);
  if (params?.search) query.set('search', params.search);
  if (params?.from) query.set('from', params.from);
  if (params?.to) query.set('to', params.to);
  if (params?.interval) query.set('interval', params.interval);
  const suffix = query.toString() ? `?${query.toString()}` : '';

  return safeSupportResponse(await callApi<{
    items: SupportTicketDto[];
    pagination: { page: number; limit: number; total: number; totalPages: number };
    analytics?: SupportTicketAnalyticsDto;
  }>(
    `/auth/admin/support/tickets${suffix}`,
    { method: 'GET' },
    true,
  ));
}

export async function updateAdminSupportTicketAction(
  ticketId: string,
  payload: { status?: SupportTicketStatus; priority?: SupportTicketPriority; expectedCaseVersion?: number; reason?: string; refreshContributionContext?: true },
  expectedUserId?: string,
): Promise<ApiResponse<SupportTicketDto>> {
  const result = safeSupportResponse(await callApi<SupportTicketDto>(
    `/auth/admin/support/tickets/${ticketId}`,
    { method: 'PATCH', body: JSON.stringify(payload) },
    true,
    undefined,
    expectedUserId,
  ));
  if (result.success) {
    revalidatePath('/admin/support');
    revalidatePath('/dashboard/support');
    revalidatePath('/creator/studio/support');
  }
  return result;
}

export async function replyAdminSupportTicketAction(ticketId: string, message: string, expectedUserId?: string, commandId?: string): Promise<ApiResponse<SupportTicketDto>> {
  const result = safeSupportResponse(await callApi<SupportTicketDto>(
    `/auth/admin/support/tickets/${ticketId}/replies`,
    { method: 'POST', body: JSON.stringify({ message, ...(commandId ? { commandId } : {}) }) },
    true,
    undefined,
    expectedUserId,
  ));
  if (result.success) revalidatePath('/admin/support');
  return result;
}
