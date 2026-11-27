'use server';

import { revalidatePath } from 'next/cache';
import { callApi } from '@/lib/server/api-client';

export interface SupportTimelineItem {
  type: string;
  occurredAt: string;
  resourceId: string;
  summary: string;
}

export interface SupportEvidenceDto {
  enrollment: null | {
    id: string;
    userId: string;
    courseId: string;
    courseVersionId: string | null;
    orderId: string;
    enrolledAt: string;
  };
  lessonEvidence: unknown[];
  completionDecisions: unknown[];
  certificates: unknown[];
  attempts: Array<{ id: string; attemptNumber: number; status: string; percentage: number | null; isPassed: boolean | null }>;
  supportActions: unknown[];
  timeline: SupportTimelineItem[];
  snapshotHash?: string;
}

export async function getAdminSupportEvidenceAction(userId: string, courseId: string) {
  const query = new URLSearchParams({ userId, courseId });
  return callApi<SupportEvidenceDto>(`/learning/api/admin/support/evidence?${query.toString()}`, { method: 'GET' }, true);
}

export async function reconcileEnrollmentAction(input: {
  userId: string;
  courseId: string;
  orderId: string;
  courseVersionId: string;
  reason: string;
  idempotencyKey: string;
  expectedPaymentEvidenceHash?: string;
  ticketId?: string;
}) {
  const result = await callApi<unknown>('/learning/api/admin/support/reconcile-enrollment', {
    method: 'POST', body: JSON.stringify(input),
  }, true);
  if (result.success) revalidatePath('/admin/support');
  return result;
}

export async function revokeEnrollmentAction(input: {
  userId: string;
  courseId: string;
  reason: string;
  idempotencyKey: string;
  ticketId?: string;
}) {
  const result = await callApi<unknown>('/learning/api/admin/support/revoke-enrollment', {
    method: 'POST', body: JSON.stringify(input),
  }, true);
  if (result.success) revalidatePath('/admin/support');
  return result;
}

export async function reconcileCompletionAction(input: {
  userId: string;
  courseId: string;
  reason: string;
  idempotencyKey: string;
  ticketId?: string;
}) {
  const result = await callApi<unknown>('/learning/api/admin/support/reconcile-completion', {
    method: 'POST', body: JSON.stringify(input),
  }, true);
  if (result.success) revalidatePath('/admin/support');
  return result;
}

export async function regradeAssessmentAttemptAction(input: {
  attemptId: string;
  reason: string;
  idempotencyKey: string;
  ticketId?: string;
}) {
  const result = await callApi<unknown>('/learning/api/admin/support/assessment/regrade', {
    method: 'POST', body: JSON.stringify(input),
  }, true);
  if (result.success) revalidatePath('/admin/support');
  return result;
}
