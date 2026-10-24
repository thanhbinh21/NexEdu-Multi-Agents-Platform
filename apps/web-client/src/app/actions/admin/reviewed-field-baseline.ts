'use server';

import type { DraftAssistanceFieldName } from '@/app/actions/instructor';
import type { CreatorGoalPackDraftDto } from '@/app/actions/instructor';
import { callApi } from '@/lib/server/api-client';

export interface AdminReviewedFieldBaselineInput {
  expectedUpdatedAt: string;
  referenceId: string;
  excerpt: string;
  dataClass: 'PUBLIC_REVIEWED_RIGHTS_VERIFIED';
  rightsConfirmed: true;
  externalProcessingAllowed: true;
  providers: Array<'gemini' | 'groq'>;
  reviewedFields: Array<{ field: DraftAssistanceFieldName; valueHash: string }>;
}

export interface AdminReviewedFieldBaselineResult {
  updatedAt: string;
  referenceId: string;
  reviewed: true;
  reviewedFields: DraftAssistanceFieldName[];
  ownerGrantRequired: true;
}

const REVIEWABLE_FIELDS: DraftAssistanceFieldName[] = [
  'summary',
  'mentalModel',
  'examples',
  'counterexamples',
  'misconceptions',
  'tradeoffs',
  'verificationCues',
];

/** Admin can read Creator drafts through the existing role-gated draft endpoint. */
export async function getAdminDraftForFieldBaselineAction(versionId: string) {
  return callApi<CreatorGoalPackDraftDto>(
    `/course/api/creator/goal-pack-versions/${encodeURIComponent(versionId)}`,
    { method: 'GET' },
    true,
  );
}

/** Captures an Admin-reviewed exact baseline; this action never calls an AI provider. */
export async function reviewAdminFieldBaselineAction(
  versionId: string,
  unitId: string,
  input: AdminReviewedFieldBaselineInput,
) {
  const validInput = Boolean(
    input
      && input.dataClass === 'PUBLIC_REVIEWED_RIGHTS_VERIFIED'
      && input.rightsConfirmed === true
      && input.externalProcessingAllowed === true
      && Number.isFinite(Date.parse(input.expectedUpdatedAt))
      && /^[a-f0-9]{64}$/.test(input.referenceId)
      && typeof input.excerpt === 'string'
      && input.excerpt.trim().length >= 20
      && input.excerpt.trim().length <= 8_000
      && Array.isArray(input.providers)
      && input.providers.length >= 1
      && input.providers.length <= 2
      && input.providers.every((provider) => provider === 'gemini' || provider === 'groq')
      && new Set(input.providers).size === input.providers.length
      && Array.isArray(input.reviewedFields)
      && input.reviewedFields.length >= 1
      && input.reviewedFields.length <= REVIEWABLE_FIELDS.length
      && input.reviewedFields.every(({ field, valueHash }) => REVIEWABLE_FIELDS.includes(field) && /^[a-f0-9]{64}$/.test(valueHash))
      && new Set(input.reviewedFields.map(({ field }) => field)).size === input.reviewedFields.length,
  );
  if (!validInput) {
    return { success: false as const, code: 400, message: 'Public source review requires confirmed rights, external processing, providers and valid saved field baselines.', data: null, trace_id: '' };
  }

  return callApi<AdminReviewedFieldBaselineResult>(
    `/course/api/admin/goal-pack-versions/${encodeURIComponent(versionId)}/units/${encodeURIComponent(unitId)}/ai-source-review`,
    { method: 'POST', body: JSON.stringify(input) },
    true,
  );
}
