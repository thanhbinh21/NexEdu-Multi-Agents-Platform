'use server';

import type { CreatorContributionDraftMetadata, CreatorContributionMetadata } from '@lms/types';
import { callApi } from '@/lib/server/api-client';
import type { DraftAssistanceAbstentionDto } from '@/lib/creator/draft-assistance-presentation';

export type CreatorGoalId = 'FOUNDATION' | 'INTERVIEW' | 'TECHNOLOGY_UPDATE';

export interface CreatorGoalPackVersionDto {
  id: string;
  packId: string;
  version: number;
  goalId: string;
  title: string;
  description: string | null;
  status: string;
  ownerId: string;
  publishedAt: string | null;
  updatedAt: string;
  unitCount: number;
  contributionMetadata?: CreatorContributionMetadata | null;
}

export interface CreatorGoalPackDto {
  id: string;
  key: string;
  title: string;
  description: string | null;
  ownerId: string;
  versions: CreatorGoalPackVersionDto[];
}

export interface CreatorGoalPackDraftDto extends CreatorGoalPackVersionDto {
  key: string;
  targetClaims: string[];
  requirements: unknown[];
  prerequisites: string[];
  sourceReferences: unknown[];
  units: unknown[];
}

export interface CreatorGoalPackDraftInput {
  key: string;
  title: string;
  description: string | null;
  goalId: CreatorGoalId;
  contributionMetadata?: CreatorContributionDraftMetadata | null;
  targetClaims: string[];
  requirements: unknown[];
  prerequisites: string[];
  sourceReferences: unknown[];
  units: unknown[];
}

export interface CreatorGoalPackLifecycleCommandInput {
  expectedUpdatedAt: string;
  reason: string;
  commandId: string;
}

export interface CreatorGoalPackWithdrawResultDto {
  id: string;
  status: 'WITHDRAWN';
  replacementVersionId: string | null;
  withdrawalReason: string | null;
}

export interface CreatorGoalPackRestoreResultDto {
  id: string;
  packId: string;
  version: number;
  updatedAt: string;
  status: 'DRAFT';
}

export interface CreatorGoalPackPreflightDto {
  status: 'READY' | 'BLOCKED';
  blockers: Array<{ source: string; referenceId: string | null; code?: string; reason: string }>;
  local: { status: 'READY' | 'BLOCKED' };
  producer: {
    available: boolean;
    status: string;
    blockers: Array<{ source: string; referenceId: string; code?: string; reason: string }>;
    resolved: { objective: string[]; practical: string[]; retrieval: string[] };
  };
}

export interface DraftAssistanceFieldsDto {
  summary: string;
  mentalModel: string;
  examples: string[];
  counterexamples: string[];
  misconceptions: string[];
  tradeoffs: string[];
  verificationCues: string[];
}

export type DraftAssistanceFieldName = keyof DraftAssistanceFieldsDto;
export type DraftAssistanceEditIntent = 'CLARIFY' | 'SHORTEN' | 'BEGINNER_FRIENDLY';
export type DraftAssistanceOperation = 'draft' | 'rewrite' | 'summary' | 'source_digest';

export interface DraftAssistanceConfigDto {
  enabled: boolean;
  provider: string;
  model: string;
  schemaVersion: string;
  promptVersion: string;
  operations: Array<'rewrite'>;
  supportedOperations: Array<'rewrite'>;
  operationDisposition: { rewrite: 'ON'; draft: 'SAFE_OFF'; summary: 'REJECT'; source_digest: 'REJECT' };
  applyRequiresExplicitAction: boolean;
  publishRemainsSeparate: boolean;
}

export interface DraftAssistanceSourceBundleInput {
  title: string;
  uri: string;
  version: string;
  locator?: string;
  excerpt: string;
}

export interface DraftAssistanceSourceMetadataDto {
  sourceId: string;
  title: string;
  uri: string;
  version: string;
  locator?: string;
}

export interface DraftAssistanceErrorDataDto {
  abstention?: DraftAssistanceAbstentionDto;
}

export interface DraftAssistanceProposalDto {
  id: string;
  requestId: string;
  packVersionId: string;
  unitId: string;
  ownerId: string;
  baseDraftUpdatedAt: string;
  sourceBundleHash: string;
  sourceBundle: DraftAssistanceSourceMetadataDto[];
  fields: DraftAssistanceFieldsDto;
  citations: Array<{
    sourceId: string;
    version?: string;
    locator?: string;
    field?: DraftAssistanceFieldName;
    claimId?: string;
    claim?: string;
    quote?: string;
  }>;
  status: 'PROPOSED' | 'APPLIED' | 'REJECTED';
  provider: string;
  model: string;
  promptVersion: string;
  schemaVersion: string;
  usage: {
    [key: string]: unknown;
    s2?: { uncoveredSourceIds?: string[] };
  };
  appliedAt: string | null;
  appliedUpdatedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface CreatorAssessmentReferenceDto {
  id: string;
  assessmentId: string;
  versionNumber: number;
  status: string;
  purpose: string;
  contentUnitKey: string | null;
  title: string;
  definitionVersion: string;
  assessment: { courseId: string };
  items: Array<{ itemKey: string }>;
}

export interface CreatorPracticalReferenceDto {
  id: string;
  courseId: string | null;
  pathItemId: string | null;
  goalId: string | null;
  title: string;
  brief: string;
  skillKeys: unknown;
  rubric: unknown;
  evidenceMapping: unknown;
  definitionVersion: string;
  rubricVersion: string;
  estimatedMinutes: number;
  status: string;
  createdBy: string;
  updatedAt: string;
}

export interface CreatorRetrievalDefinitionDto {
  id: string;
  key: string;
  version: string;
  goalId: CreatorGoalId | null;
  claimKey: string | null;
  skillKey: string;
  prompt: string;
  sourceId: string;
  itemVersion: string;
  purpose: string;
  status: string;
  createdBy: string;
  updatedAt: string;
}

export async function getCreatorGoalPacksAction(expectedUserId?: string) {
  return callApi<CreatorGoalPackDto[]>('/course/api/creator/goal-packs', { method: 'GET' }, true, undefined, expectedUserId);
}

export async function getCreatorGoalPackDraftAction(versionId: string, expectedUserId?: string) {
  return callApi<CreatorGoalPackDraftDto>(
    `/course/api/creator/goal-pack-versions/${encodeURIComponent(versionId)}`,
    { method: 'GET' },
    true,
    undefined,
    expectedUserId,
  );
}

export async function createCreatorGoalPackDraftAction(input: CreatorGoalPackDraftInput, expectedUserId?: string) {
  return callApi<CreatorGoalPackVersionDto>(
    '/course/api/creator/goal-packs',
    { method: 'POST', body: JSON.stringify(input) },
    true,
    undefined,
    expectedUserId,
  );
}

export async function updateCreatorGoalPackDraftAction(versionId: string, input: CreatorGoalPackDraftInput & { expectedUpdatedAt: string }, expectedUserId?: string) {
  return callApi<CreatorGoalPackVersionDto>(
    `/course/api/creator/goal-pack-versions/${encodeURIComponent(versionId)}`,
    { method: 'PUT', body: JSON.stringify(input) },
    true,
    undefined,
    expectedUserId,
  );
}

export async function getCreatorGoalPackPreflightAction(versionId: string, expectedUserId?: string) {
  return callApi<CreatorGoalPackPreflightDto>(
    `/course/api/creator/goal-pack-versions/${encodeURIComponent(versionId)}/preflight`,
    { method: 'GET' },
    true,
    undefined,
    expectedUserId,
  );
}

export async function getDraftAssistanceConfigAction() {
  return callApi<DraftAssistanceConfigDto>('/course/api/creator/draft-assistance/config', { method: 'GET' }, true);
}

export async function createDraftAssistanceProposalAction(versionId: string, unitId: string, input: {
  expectedUpdatedAt: string;
  requestId?: string;
  operation?: 'draft' | 'summary' | 'source_digest';
  claim: string;
  learnerLevel: 'BEGINNER' | 'INTERMEDIATE' | 'ADVANCED';
  unitOutline: string;
  sourceBundle: DraftAssistanceSourceBundleInput[];
} | {
  expectedUpdatedAt: string;
  requestId?: string;
  operation: 'rewrite';
  selectedField: DraftAssistanceFieldName;
  editIntent: DraftAssistanceEditIntent;
  allowSelectedFieldProcessing: true;
  claim: string;
  learnerLevel: 'BEGINNER' | 'INTERMEDIATE' | 'ADVANCED';
  unitOutline: string;
  sourceBundle: DraftAssistanceSourceBundleInput[];
}) {
  return callApi<DraftAssistanceProposalDto | DraftAssistanceErrorDataDto>(
    `/course/api/creator/goal-pack-versions/${encodeURIComponent(versionId)}/units/${encodeURIComponent(unitId)}/draft-assistance`,
    { method: 'POST', body: JSON.stringify(input) },
    true,
  );
}

export async function applyDraftAssistanceProposalAction(proposalId: string, input: { expectedUpdatedAt: string; fields?: DraftAssistanceFieldsDto }) {
  return callApi<DraftAssistanceProposalDto>(
    `/course/api/creator/draft-assistance/${encodeURIComponent(proposalId)}/apply`,
    { method: 'POST', body: JSON.stringify(input) },
    true,
  );
}

export async function rejectDraftAssistanceProposalAction(proposalId: string) {
  return callApi<DraftAssistanceProposalDto>(
    `/course/api/creator/draft-assistance/${encodeURIComponent(proposalId)}/reject`,
    { method: 'POST' },
    true,
  );
}

export async function publishCreatorGoalPackAction(versionId: string, expectedUpdatedAt: string, expectedUserId?: string) {
  if (!expectedUpdatedAt?.trim()) {
    return {
      success: false,
      code: 400,
      message: 'Táº£i láº¡i báº£n nhÃ¡p Ä‘á»ƒ publish Ä‘Ãºng version Ä‘ang hiá»ƒn thá»‹.',
      data: null,
      trace_id: '',
    };
  }

  return callApi<CreatorGoalPackVersionDto>(
    `/course/api/goal-pack-versions/${encodeURIComponent(versionId)}/publish`,
    { method: 'POST', body: JSON.stringify({ expectedUpdatedAt }) },
    true,
    undefined,
    expectedUserId,
  );
}

export async function withdrawCreatorGoalPackVersionAction(versionId: string, input: CreatorGoalPackLifecycleCommandInput, expectedUserId?: string) {
  return callApi<CreatorGoalPackWithdrawResultDto>(
    `/course/api/creator/goal-pack-versions/${encodeURIComponent(versionId)}/withdraw`,
    { method: 'POST', body: JSON.stringify(input) },
    true,
    undefined,
    expectedUserId,
  );
}

export async function restoreCreatorGoalPackVersionAction(versionId: string, input: CreatorGoalPackLifecycleCommandInput, expectedUserId?: string) {
  return callApi<CreatorGoalPackRestoreResultDto>(
    `/course/api/creator/goal-pack-versions/${encodeURIComponent(versionId)}/restore`,
    { method: 'POST', body: JSON.stringify(input) },
    true,
    undefined,
    expectedUserId,
  );
}

export async function getCreatorAssessmentReferencesAction(courseId: string, expectedUserId?: string) {
  const query = new URLSearchParams({ courseId });
  return callApi<CreatorAssessmentReferenceDto[]>(`/learning/api/assessments?${query.toString()}`, { method: 'GET' }, true, undefined, expectedUserId);
}

export async function getCreatorPracticalReferencesAction(goalId?: string) {
  const query = goalId ? `?${new URLSearchParams({ goalId })}` : '';
  return callApi<CreatorPracticalReferenceDto[]>(`/learning/api/creator/practical-tasks${query}`, { method: 'GET' }, true);
}

export async function getCreatorRetrievalDefinitionsAction() {
  return callApi<CreatorRetrievalDefinitionDto[]>('/learning/api/creator/retrieval-definitions', { method: 'GET' }, true);
}

export interface ReviewedAiSource extends DraftAssistanceSourceBundleInput {
  referenceId:string; excerptHash:string; dataClass:string; providers:string[]; allowed:boolean; reviewedFields:DraftAssistanceFieldName[];
}
export async function getAiSourceReviewsAction(versionId:string,unitId:string){
  return callApi<{updatedAt:string;sources:ReviewedAiSource[]}>(`/course/api/creator/goal-pack-versions/${encodeURIComponent(versionId)}/units/${encodeURIComponent(unitId)}/ai-source-reviews`,{method:'GET'},true);
}
export async function grantAiSourceAction(versionId:string,unitId:string,input:{expectedUpdatedAt:string;referenceId:string;expectedExcerptHash:string;allow:boolean}){
  return callApi<{updatedAt:string;referenceId:string;allowed:boolean}>(`/course/api/creator/goal-pack-versions/${encodeURIComponent(versionId)}/units/${encodeURIComponent(unitId)}/ai-source-grant`,{method:'POST',body:JSON.stringify(input)},true);
}
