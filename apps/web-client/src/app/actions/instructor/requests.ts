'use server';

import { revalidatePath, revalidateTag } from 'next/cache';
import { callApi, type ApiResponse } from '@/lib/server/api-client';
import { safeCreatorActionError } from '@/lib/creator/safe-action-error';
import type { ResolvedAdminTimeRange } from '@/lib/admin-time';
import type {
  BecomeInstructorInput,
  CreatorEligibilityDto,
  InstructorRequestDto,
  CourseDto,
  ChapterDto,
  LessonDto,
  MediaUploadDto,
  MediaUploadRequestInput,
  PresignedUploadDto,
  CourseCurriculumDto,
  CourseCategoryDto,
  InstructorProfileDto,
  PublicInstructorCardDto,
  InstructorCourseSummaryDto,
  InstructorPublicProfileDto,
  CertificateTemplateDto,
  InstructorEarningDto,
  InstructorEarningsSummary,
  InstructorPayoutProfileDto,
  InstructorPayoutDto,
  TranscriptDto,
} from './types';

export interface CreatorApplicationAnalyticsDto {
  total: number;
  pending: number;
  approved: number;
  rejected: number;
  series: Array<{ bucketKey: string; status: 'pending' | 'approved' | 'rejected'; count: number }>;
}

function creatorApplicationQuery(query?: Partial<Pick<ResolvedAdminTimeRange, 'from' | 'to'>> & { page?: number; limit?: number; status?: 'pending' | 'approved' | 'rejected' }): string {
  if (!query) return '';
  const params = new URLSearchParams();
  if (query.from) params.set('from', query.from);
  if (query.to) params.set('to', query.to);
  if (query.page !== undefined) params.set('page', String(query.page));
  if (query.limit !== undefined) params.set('limit', String(query.limit));
  if (query.status) params.set('status', query.status);
  const search = params.toString();
  return search ? `?${search}` : '';
}

export async function createInstructorRequestAction(data: BecomeInstructorInput, expectedUserId?: string): Promise<{ success: boolean; message: string; code?: number; request?: InstructorRequestDto | null }> {
  const result = await callApi<InstructorRequestDto>(
    '/auth/creator/application',
    {
      method: 'POST',
      body: JSON.stringify(data),
    },
    true,
    undefined,
    expectedUserId,
  );

  return {
    success: result.success,
    code: result.code,
    message: result.success
      ? result.message || 'Đã gửi hồ sơ thành công. Admin sẽ xem xét trong thời gian sớm nhất.'
      : result.code === 400
        ? 'Hãy kiểm tra email và các mục được đánh dấu rồi thử gửi lại.'
        : result.code === 409
          ? 'Email Creator đã được dùng hoặc hồ sơ đang được xử lý. Hãy chọn email khác hoặc kiểm tra trạng thái hồ sơ.'
          : safeCreatorActionError(result.code, 'Chưa thể gửi hồ sơ ứng tuyển Creator. Hãy thử lại.'),
    request: result.success && result.data ? result.data : null,
  };
}

export async function getMyPendingInstructorRequestAction(expectedUserId?: string): Promise<{
  success: boolean;
  message: string;
  request: InstructorRequestDto | null;
  eligibility: CreatorEligibilityDto | null;
}> {
  const result = await callApi<{ request: InstructorRequestDto | null; eligibility: CreatorEligibilityDto }>(
    '/auth/creator/application/me',
    { method: 'GET' },
    true,
    undefined,
    expectedUserId,
  );

  const eligibility = result.success && result.data?.eligibility ? result.data.eligibility : null;
  const validCredential = eligibility?.credential === null
    ? eligibility.credentialStatus === 'REVOKED' && eligibility.eligible === false
    : Boolean(eligibility?.credential
      && typeof eligibility.credential.id === 'string'
      && eligibility.credential.id.trim().length > 0
      && eligibility.credential.status === eligibility.credentialStatus);
  const validSnapshot = Boolean(eligibility
    && typeof eligibility.eligible === 'boolean'
    && typeof eligibility.role === 'string'
    && ['ACTIVE', 'BANNED', 'SUSPENDED'].includes(eligibility.accountStatus)
    && ['ACTIVE', 'SUSPENDED', 'REVOKED'].includes(eligibility.credentialStatus)
    && typeof eligibility.applicationStatus === 'string'
    && validCredential
    && (!eligibility.eligible || (eligibility.role === 'CREATOR'
      && eligibility.accountStatus === 'ACTIVE'
      && eligibility.credentialStatus === 'ACTIVE')));

  return {
    success: result.success && validSnapshot,
    message: result.success && !validSnapshot
      ? 'Không thể xác nhận trạng thái Creator hiện tại. Hãy thử tải lại.'
      : result.success ? result.message : safeCreatorActionError(result.code, 'Không thể tải trạng thái hồ sơ. Hãy thử lại.'),
    request: result.success && validSnapshot && result.data ? result.data.request : null,
    eligibility: validSnapshot ? eligibility : null,
  };
}

export async function getInstructorRequestStatsAction(range: Pick<ResolvedAdminTimeRange, 'from' | 'to' | 'interval'>): Promise<{
  success: boolean;
  message: string;
  stats: CreatorApplicationAnalyticsDto | null;
}> {
  const params = new URLSearchParams({ from: range.from, to: range.to, interval: range.interval });
  const result = await callApi<CreatorApplicationAnalyticsDto>(
    `/auth/admin/creator/applications/stats?${params.toString()}`,
    { method: 'GET' },
    true,
  );

  const stats = result.success && result.data && Array.isArray(result.data.series)
    ? result.data
    : null;
  return {
    success: result.success && stats !== null,
    message: result.message,
    stats,
  };
}

export async function listInstructorRequestsAdminAction(query?: Partial<Pick<ResolvedAdminTimeRange, 'from' | 'to'>> & { page?: number; limit?: number; status?: 'pending' | 'approved' | 'rejected' }): Promise<{
  success: boolean;
  message: string;
  requests: InstructorRequestDto[];
  total: number;
  page: number;
  totalPages: number;
}> {
  const result = await callApi<InstructorRequestDto[] | { requests: InstructorRequestDto[]; total?: number; page?: number; totalPages?: number }>(
    `/auth/admin/creator/applications${creatorApplicationQuery(query)}`,
    { method: 'GET' },
    true,
  );

  const requests = Array.isArray(result.data)
    ? result.data
    : Array.isArray(result.data?.requests)
      ? result.data.requests
      : [];
  const pageData = Array.isArray(result.data) ? null : result.data;

  return {
    success: result.success,
    message: result.message,
    requests: result.success ? requests : [],
    total: result.success ? Number(pageData?.total) || requests.length : 0,
    page: result.success ? Number(pageData?.page) || query?.page || 1 : query?.page || 1,
    totalPages: result.success ? Number(pageData?.totalPages) || 1 : 1,
  };
}

export async function getInstructorRequestByIdAdminAction(id: string): Promise<{
  success: boolean;
  message: string;
  request: InstructorRequestDto | null;
}> {
  const result = await callApi<InstructorRequestDto>(`/auth/admin/creator/applications/${id}`, { method: 'GET' }, true);

  return {
    success: result.success,
    message: result.message,
    request: result.success && result.data ? result.data : null,
  };
}

export async function approveInstructorRequestAction(id: string): Promise<{ success: boolean; message: string }> {
  const result = await callApi<unknown>(`/auth/admin/creator/applications/${id}/approve`, { method: 'PUT' }, true);
  if (result.success) {
    revalidatePath('/profile');
    revalidatePath('/admin/creator-applications');
    revalidatePath(`/admin/creator-applications/${id}`);
  }
  return { success: result.success, message: result.message };
}

export async function rejectInstructorRequestAction(id: string, reason: string): Promise<{ success: boolean; message: string }> {
  const result = await callApi<unknown>(
    `/auth/admin/creator/applications/${id}/reject`,
    {
      method: 'PUT',
      body: JSON.stringify({ reason }),
    },
    true,
  );
  if (result.success) {
    revalidatePath('/profile');
    revalidatePath('/admin/creator-applications');
    revalidatePath(`/admin/creator-applications/${id}`);
  }
  return { success: result.success, message: result.message };
}
