'use server';

import { revalidatePath } from 'next/cache';
import type { ApiResponse } from '@/lib/server/api-client';
import { callApi } from '@/lib/server/api-client';
import type { ContributionSupportContext } from '@lms/types';
import type { GoalLearningUnitResponseDto, GoalPlanDto } from '@/app/actions/learning';
import type { SupportTicketCategory, SupportTicketPriority, SupportTicketDto } from '@/app/actions/support/support';
import {
  formatVerifiedSupportContext,
  supportLearningContextSourceRoute,
  type SupportLearningContextRequest,
  type VerifiedSupportLearningContext,
} from '@/lib/support/support-context';

interface OwnerFoundationAttempt {
  id: string;
  unitId: string;
  goalPlanId: string | null;
  packVersionId: string;
  unitKey: string;
  practiceKey: string;
  response: string;
  isCorrect: boolean;
  attemptedAt: string;
}

export type SupportContextResolution =
  | { success: true; data: VerifiedSupportLearningContext }
  | { success: false; code: number; message: string };

interface SupportTicketDraft {
  subject: string;
  description: string;
  category: SupportTicketCategory;
  priority?: SupportTicketPriority;
}

function isContextId(value: unknown): value is string {
  return typeof value === 'string' && /^[A-Za-z0-9_-]{1,120}$/.test(value);
}

function isContributionClassification(value: unknown): value is ContributionSupportContext['classification'] {
  return value === 'CONTENT_CORRECTION' || value === 'RIGHTS_DISPUTE' || value === 'RELATION_DISPUTE' || value === 'CREATOR_EXIT';
}

function failed(code: number, message: string): Extract<SupportContextResolution, { success: false }> {
  return { success: false, code, message };
}

function apiFailure<T>(result: ApiResponse<T>, fallback: string): Extract<SupportContextResolution, { success: false }> {
  const accessFailure = result.code === 401 || result.code === 403 || result.code === 404 || result.code === 409;
  return failed(accessFailure ? result.code : 503, accessFailure ? 'Không thể xác minh ngữ cảnh này trong dữ liệu của tài khoản đang đăng nhập.' : fallback);
}

async function verifyGoalPlan(goalPlanId: string, expectedUserId: string): Promise<{ success: true; data: Extract<VerifiedSupportLearningContext, { kind: 'goal' }> } | Extract<SupportContextResolution, { success: false }>> {
  const result = await callApi<GoalPlanDto[]>('/learning/api/goal-plans/history', { method: 'GET' }, true, undefined, expectedUserId);
  if (!result.success || !Array.isArray(result.data)) return apiFailure(result, 'Chưa tải được lịch sử Goal từ Learning owner. Giữ nội dung ticket và thử lại.');

  const plan = result.data.find((candidate) => candidate.id === goalPlanId && candidate.userId === expectedUserId);
  if (!plan) return failed(404, 'Không tìm thấy Goal plan này trong lịch sử của tài khoản đang đăng nhập.');
  return {
    success: true,
    data: {
      kind: 'goal',
      goalPlanId: plan.id,
      goalId: plan.goalId,
      status: plan.status,
      packVersionId: plan.packVersionId ?? null,
    },
  };
}

async function verifyFoundationUnit(
  unitId: string,
  expectedUserId: string,
  requestedAttempt?: { packVersionId?: string; unitKey?: string; attemptId?: string },
  goalContext?: Extract<VerifiedSupportLearningContext, { kind: 'goal' }>,
): Promise<SupportContextResolution> {
  const unitResult = await callApi<GoalLearningUnitResponseDto>(
    `/course/api/learning-units/${encodeURIComponent(unitId)}`,
    { method: 'GET' },
    true,
    undefined,
    expectedUserId,
  );
  if (!unitResult.success || !unitResult.data) return apiFailure(unitResult, 'Chưa xác minh được Unit từ Course owner. Giữ nội dung ticket và thử lại.');

  const unit = unitResult.data;
  const notice = unit.kind === 'CONTINUITY_NOTICE';
  if (unit.id !== unitId || !unit.packVersionId || (!notice && unit.courseId !== null)) {
    return failed(409, 'Foundation Unit hoặc version hiện không khả dụng để xác minh; lịch sử cũ không bị xem là đã mất.');
  }
  if ((requestedAttempt?.packVersionId && unit.packVersionId !== requestedAttempt.packVersionId) || (requestedAttempt?.unitKey && unit.key !== requestedAttempt.unitKey)) {
    return failed(409, 'Unit, pack version và attempt không khớp với nội dung do Course owner trả về.');
  }
  const goalPlan = goalContext ? { id: goalContext.goalPlanId, goalId: goalContext.goalId, status: goalContext.status, relation: goalContext.packVersionId === unit.packVersionId ? 'same-pack-version' as const : 'separate' as const } : null;

  const query = new URLSearchParams({ packVersionId: unit.packVersionId, unitKey: unit.key });
  if (requestedAttempt?.attemptId) query.set('attemptId', requestedAttempt.attemptId);
  const attemptsResult = await callApi<OwnerFoundationAttempt[]>(
    `/learning/api/foundation/practice-attempts?${query.toString()}`,
    { method: 'GET' },
    true,
    undefined,
    expectedUserId,
  );
  if (!attemptsResult.success || !Array.isArray(attemptsResult.data)) {
    if (requestedAttempt?.attemptId) return apiFailure(attemptsResult, 'Chưa tải được lịch sử self-check từ Learning owner. Không gửi attempt ID chưa xác minh.');
    if (attemptsResult.code === 401 || attemptsResult.code === 403 || attemptsResult.code === 409) {
      return apiFailure(attemptsResult, 'Tài khoản hoặc quyền đọc lịch sử đã thay đổi. Hãy tải lại trang hỗ trợ.');
    }
    return {
      success: true,
      data: {
        kind: 'foundation-unit',
        unitId: unit.id,
        unitKey: unit.key,
        unitTitle: unit.title,
        packKey: unit.pack.key,
        packVersion: unit.pack.version,
        packVersionId: unit.packVersionId,
        contentAvailable: !notice && unit.continuityNotice?.contentAvailable !== false,
        goalPlan,
        attempt: null,
        attemptsRead: 'unavailable',
        attemptsMessage: 'Learning owner chưa phản hồi được.',
      },
    };
  }

  const matching = attemptsResult.data.filter((attempt) => attempt.unitId === unit.id && attempt.packVersionId === unit.packVersionId && attempt.unitKey === unit.key && (!goalContext || attempt.goalPlanId === goalContext.goalPlanId));
  const requested = requestedAttempt?.attemptId
    ? matching.find((attempt) => attempt.id === requestedAttempt.attemptId)
    : matching[0];
  if (requestedAttempt?.attemptId && !requested) return failed(404, 'Không tìm thấy attempt đúng Unit, version và Goal trong owner history.');

  return {
    success: true,
    data: {
      kind: requestedAttempt?.attemptId ? 'foundation-attempt' : 'foundation-unit',
      unitId: unit.id,
      unitKey: unit.key,
      unitTitle: unit.title,
      packKey: unit.pack.key,
      packVersion: unit.pack.version,
      packVersionId: unit.packVersionId,
      contentAvailable: !notice && unit.continuityNotice?.contentAvailable !== false,
      goalPlan,
      attempt: requested ? { id: requested.id, practiceKey: requested.practiceKey, attemptedAt: requested.attemptedAt } : null,
      attemptsRead: 'available',
    },
  };
}

async function verifyContributionUnit(
  unitId: string,
  packVersionId: string,
  classification: ContributionSupportContext['classification'],
  expectedUserId: string,
): Promise<SupportContextResolution> {
  const unitResult = await callApi<GoalLearningUnitResponseDto>(
    `/course/api/learning-units/${encodeURIComponent(unitId)}`,
    { method: 'GET' },
    true,
    undefined,
    expectedUserId,
  );
  if (!unitResult.success || !unitResult.data) return apiFailure(unitResult, 'Chưa xác minh được đóng góp từ Course owner. Giữ nội dung ticket và thử lại.');

  const unit = unitResult.data;
  const packVersionMatches = unit.packVersionId === packVersionId
    && (!('id' in unit.pack) || !unit.pack.id || unit.pack.id === packVersionId);
  if (unit.id !== unitId || !packVersionMatches) {
    return failed(409, 'Unit và phiên bản đóng góp không khớp với Course owner. Giữ nội dung ticket và tải lại trang hỗ trợ.');
  }
  const metadata = unit.pack.contributionMetadata;
  const author = metadata?.author;
  if (unit.pack.isFoundation !== false || !metadata || metadata.schemaVersion !== 1 || !author
    || !isContextId(author.id) || typeof author.displayName !== 'string' || !author.displayName.trim()) {
    return failed(409, 'Unit này không có metadata Creator đã được ghi nhận; không thể gắn báo cáo với contribution.');
  }
  const notice = unit.kind === 'CONTINUITY_NOTICE';
  if (!notice && (unit.courseId !== null || unit.courseVersionId !== null || unit.lessonVersionId !== null)) {
    return failed(409, 'Unit thuộc Course không thể được gửi như một báo cáo đóng góp Course-free.');
  }

  return {
    success: true,
    data: {
      kind: 'contribution-unit',
      unitId: unit.id,
      unitKey: unit.key,
      unitTitle: unit.title,
      packKey: unit.pack.key,
      packTitle: unit.pack.title,
      packVersion: unit.pack.version,
      packVersionId,
      classification,
      contentAvailable: notice ? unit.continuityNotice.contentAvailable : unit.continuityNotice?.contentAvailable !== false,
      metadata,
    },
  };
}

async function resolveContextForUser(request: SupportLearningContextRequest, expectedUserId: string): Promise<SupportContextResolution> {
  if (!isContextId(expectedUserId)) return failed(409, 'Tài khoản đăng nhập chưa được xác nhận. Tải lại trang hỗ trợ rồi thử lại.');

  switch (request.kind) {
    case 'goal':
      return isContextId(request.goalPlanId)
        ? verifyGoalPlan(request.goalPlanId, expectedUserId)
        : failed(400, 'Goal plan ID không hợp lệ.');
    case 'foundation-unit':
      if (!isContextId(request.unitId) || [request.goalPlanId, request.packVersionId, request.unitKey, request.attemptId].some((value) => value !== undefined && !isContextId(value))) return failed(400, 'Foundation Unit context không hợp lệ.');
      if (!request.goalPlanId) return verifyFoundationUnit(request.unitId, expectedUserId, request);
      {
        const goal = await verifyGoalPlan(request.goalPlanId, expectedUserId);
        if (!goal.success) return goal;
        return verifyFoundationUnit(request.unitId, expectedUserId, request, goal.data);
      }
    case 'foundation-attempt':
      if (!isContextId(request.unitId) || !isContextId(request.packVersionId) || !isContextId(request.unitKey) || !isContextId(request.attemptId)
        || (request.goalPlanId && !isContextId(request.goalPlanId))) return failed(400, 'Foundation attempt context không hợp lệ.');
      if (!request.goalPlanId) return verifyFoundationUnit(request.unitId, expectedUserId, request);
      {
        const goal = await verifyGoalPlan(request.goalPlanId, expectedUserId);
        if (!goal.success) return goal;
        return verifyFoundationUnit(request.unitId, expectedUserId, request, goal.data);
      }
    case 'contribution-unit':
      if (!isContextId(request.unitId) || !isContextId(request.packVersionId) || !isContributionClassification(request.classification)) return failed(400, 'Ngữ cảnh đóng góp cần Unit, version và phân loại hợp lệ.');
      return verifyContributionUnit(request.unitId, request.packVersionId, request.classification, expectedUserId);
  }
}

export async function resolveSupportLearningContextAction(
  request: SupportLearningContextRequest,
  expectedUserId: string,
): Promise<SupportContextResolution> {
  return resolveContextForUser(request, expectedUserId);
}

export async function createSupportTicketWithContextAction(input: {
  ticket: SupportTicketDraft;
  contextRequest: SupportLearningContextRequest;
  expectedUserId: string;
}): Promise<ApiResponse<SupportTicketDto>> {
  const context = await resolveContextForUser(input.contextRequest, input.expectedUserId);
  if (!context.success) {
    return { success: false, code: context.code, message: context.message, data: null, trace_id: '' };
  }

  const description = `${input.ticket.description.trim()}\n\n${formatVerifiedSupportContext(context.data)}`;
  if (description.length > 5000) {
    return { success: false, code: 400, message: 'Nội dung quá dài để đính kèm ngữ cảnh đã xác minh. Hãy rút ngắn mô tả rồi thử lại.', data: null, trace_id: '' };
  }

  let sourceRoute: string;
  try { sourceRoute = supportLearningContextSourceRoute(context.data); }
  catch { return { success: false, code: 400, message: 'Ngữ cảnh vượt giới hạn đường dẫn của Support owner. Giữ bản nháp và chọn ngữ cảnh ngắn hơn.', data: null, trace_id: '' }; }
  const result = await callApi<SupportTicketDto>('/auth/support/tickets', {
    method: 'POST',
    body: JSON.stringify({
      ...input.ticket,
      description,
      sourceRoute,
      ...(context.data.kind === 'contribution-unit' ? {
        contributionContext: {
          unitId: context.data.unitId,
          packVersionId: context.data.packVersionId,
          classification: context.data.classification,
        },
      } : {}),
    }),
  }, true, undefined, input.expectedUserId);
  if (result.success) revalidatePath('/dashboard/support');
  return result;
}
