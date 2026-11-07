'use server';

import { revalidatePath, revalidateTag } from 'next/cache';
import { callApi, type ApiResponse } from '@/lib/server/api-client';
import { safeCreatorActionError } from '@/lib/creator/safe-action-error';
import type {
  BecomeInstructorInput,
  CreatorEligibilityDto,
  InstructorRequestDto,
  InstructorRequestStatsDto,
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

export async function getInstructorRequestStatsAction(): Promise<{
  success: boolean;
  message: string;
  stats: InstructorRequestStatsDto | null;
}> {
  const result = await callApi<InstructorRequestStatsDto>(
    '/auth/admin/creator/applications/stats',
    { method: 'GET' },
    true,
  );

  return {
    success: result.success,
    message: result.message,
    stats: result.success && result.data ? result.data : null,
  };
}

export async function listInstructorRequestsAdminAction(): Promise<{
  success: boolean;
  message: string;
  requests: InstructorRequestDto[];
}> {
  const result = await callApi<InstructorRequestDto[] | { requests: InstructorRequestDto[] }>(
    '/auth/admin/creator/applications',
    { method: 'GET' },
    true,
  );

  const requests = Array.isArray(result.data)
    ? result.data
    : Array.isArray(result.data?.requests)
      ? result.data.requests
      : [];

  return {
    success: result.success,
    message: result.message,
    requests: result.success ? requests : [],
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
