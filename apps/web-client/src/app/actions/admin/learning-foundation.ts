'use server';

import { callApi } from '@/lib/server/api-client';
import type { CreatorGoalPackDraftDto, CreatorGoalPackDraftInput } from '@/app/actions/instructor';
import type { LearningPathCatalogInput } from '@lms/types';

export interface AdminGoalPackVersionDto {
  id: string;
  version: number;
  goalId: string;
  status: string;
  publishedAt: string | null;
  updatedAt: string;
  unitCount: number;
  internalReview?: { authority?: string; reviewedBy?: string; reviewedAt?: string; contentHash?: string; note?: string } | Record<string, unknown>;
  changeSummary?: string | null;
  replacementVersionId?: string | null;
  withdrawalReason?: string | null;
  lifecycleEvents?: unknown[];
}

export interface AdminGoalPackDto {
  id: string;
  key: string;
  title: string;
  description: string | null;
  ownerId: string;
  isFoundation: boolean;
  versions: AdminGoalPackVersionDto[];
}

export interface AdminFoundationDraftDto extends CreatorGoalPackDraftDto {
  isFoundation: true;
  changeSummary: string | null;
  internalReview: { authority?: string; reviewedBy?: string; reviewedAt?: string; contentHash?: string; note?: string } | Record<string, unknown>;
  lifecycleEvents: unknown[];
  replacementVersionId: string | null;
  withdrawalReason: string | null;
}

export interface FoundationDraftVersionResultDto {
  id: string;
  packId: string;
  version: number;
  updatedAt: string;
  status: string;
}

export interface AdminSkillFrameworkDto {
  id: string;
  framework: { key: string; name: string; description: string | null };
  version: number;
  status: string;
  skills: Array<{ key: string; name: string; description: string | null; descriptors: Array<{ level: number; label: string; behavior: string }> }>;
  associations: Array<{ fromSkillKey: string; toSkillKey: string; relationType: string }>;
}

export interface AdminPathVersionDto {
  id: string;
  pathKey: string;
  version: number;
  goalId: string;
  topicKey: string | null;
  title: string;
  frameworkVersionId: string;
  frameworkVersion: number;
  items: Array<{ id: string; courseId: string; courseVersionId: string | null; courseVersion: { versionNumber: number; status: string; title: string } | null }>;
}

export async function getAdminSkillFrameworkAction() {
  return callApi<AdminSkillFrameworkDto | null>('/course/api/skill-frameworks/current', { method: 'GET' }, true);
}

export async function getAdminPathVersionsAction() {
  return callApi<AdminPathVersionDto[]>('/course/api/learning-path-versions', { method: 'GET' }, true);
}

export async function getAdminLearningPathCatalogAction() {
  return callApi<AdminLearningPathCatalogDto[]>('/course/api/admin/learning-path-catalog', { method: 'GET' }, true);
}

export async function getAdminLearningPathCatalogVersionAction(key: string, versionId: string) {
  return callApi<AdminLearningPathCatalogVersionDto>(`/course/api/admin/learning-path-catalog/${encodeURIComponent(key)}/versions/${encodeURIComponent(versionId)}`, { method: 'GET' }, true);
}

export async function createAdminLearningPathCatalogAction(input: LearningPathCatalogInput) {
  return callApi<{ id: string; key: string; version: number; updatedAt: string }>('/course/api/admin/learning-path-catalog', { method: 'POST', body: JSON.stringify(input) }, true);
}

export async function createAdminLearningPathCatalogVersionAction(key: string) {
  return callApi<{ id: string; key: string; version: number; updatedAt: string }>(`/course/api/admin/learning-path-catalog/${encodeURIComponent(key)}/versions`, { method: 'POST' }, true);
}

export async function updateAdminLearningPathCatalogAction(key: string, versionId: string, input: LearningPathCatalogInput & { expectedUpdatedAt: string }) {
  return callApi<{ id: string; version: number; updatedAt: string }>(`/course/api/admin/learning-path-catalog/${encodeURIComponent(key)}/versions/${encodeURIComponent(versionId)}`, { method: 'PUT', body: JSON.stringify(input) }, true);
}

export async function reviewAdminLearningPathCatalogAction(key: string, versionId: string, input: { expectedUpdatedAt: string; decision: 'APPROVED' | 'REJECTED'; note: string }) {
  return callApi<{ id: string; version: number; reviewStatus: string; updatedAt: string }>(`/course/api/admin/learning-path-catalog/${encodeURIComponent(key)}/versions/${encodeURIComponent(versionId)}/review`, { method: 'POST', body: JSON.stringify(input) }, true);
}

export async function publishAdminLearningPathCatalogAction(key: string, versionId: string, expectedUpdatedAt: string) {
  return callApi<{ id: string; key: string; version: number; status: string }>(`/course/api/admin/learning-path-catalog/${encodeURIComponent(key)}/versions/${encodeURIComponent(versionId)}/publish`, { method: 'POST', body: JSON.stringify({ expectedUpdatedAt }) }, true);
}

export async function withdrawAdminLearningPathCatalogAction(key: string, versionId: string, input: { expectedUpdatedAt: string; reason: string; replacementVersion?: number }) {
  return callApi<{ id: string; key: string; version: number; status: string }>(`/course/api/admin/learning-path-catalog/${encodeURIComponent(key)}/versions/${encodeURIComponent(versionId)}/withdraw`, { method: 'POST', body: JSON.stringify(input) }, true);
}

export interface AdminLearningPathCatalogVersionSummaryDto {
  id: string;
  version: number;
  status: string;
  title: string;
  updatedAt: string;
  publishedAt: string | null;
  reviewStatus: string;
  reviewedBy: string | null;
  reviewNote: string | null;
}

export interface AdminLearningPathCatalogDto {
  key: string;
  versions: AdminLearningPathCatalogVersionSummaryDto[];
}

export interface AdminLearningPathCatalogVersionDto extends LearningPathCatalogInput {
  id: string;
  version: number;
  status: string;
  updatedAt: string;
  publishedAt: string | null;
  ownerId: string;
  reviewStatus: string;
  reviewedBy: string | null;
  reviewNote: string | null;
  reviewContentHash: string | null;
  contentHash: string | null;
  lifecycleNotice: string | null;
}

export async function getAdminGoalPacksAction() {
  return callApi<AdminGoalPackDto[]>('/course/api/admin/goal-packs', { method: 'GET' }, true);
}

export async function publishGoalPackVersionAction(versionId: string, expectedUpdatedAt: string) {
  if (!expectedUpdatedAt?.trim()) {
    return {
      success: false,
      code: 400,
      message: 'Tải lại bản nháp để publish đúng revision đang hiển thị.',
      data: null,
      trace_id: '',
    };
  }

  return callApi<{ id: string; version: number; status: string; publishedAt: string | null }>(
    `/course/api/goal-pack-versions/${encodeURIComponent(versionId)}/publish`,
    { method: 'POST', body: JSON.stringify({ expectedUpdatedAt }) },
    true,
  );
}

export async function getAdminFoundationDraftAction(versionId: string) {
  return callApi<AdminFoundationDraftDto>(`/course/api/admin/foundation-pack-versions/${encodeURIComponent(versionId)}`, { method: 'GET' }, true);
}

export async function createAdminFoundationDraftAction(input: CreatorGoalPackDraftInput & { changeSummary: string }) {
  return callApi<FoundationDraftVersionResultDto>('/course/api/admin/foundation-packs', { method: 'POST', body: JSON.stringify(input) }, true);
}

export async function updateAdminFoundationDraftAction(versionId: string, input: CreatorGoalPackDraftInput & { changeSummary: string; expectedUpdatedAt: string }) {
  return callApi<FoundationDraftVersionResultDto>(`/course/api/admin/foundation-pack-versions/${encodeURIComponent(versionId)}`, { method: 'PUT', body: JSON.stringify(input) }, true);
}

export async function reviewAdminFoundationDraftAction(versionId: string, input: { expectedUpdatedAt: string; note: string }) {
  return callApi<{ id: string; updatedAt: string; internalReview: AdminFoundationDraftDto['internalReview'] }>(`/course/api/admin/foundation-pack-versions/${encodeURIComponent(versionId)}/review`, { method: 'POST', body: JSON.stringify(input) }, true);
}

export async function publishAdminFoundationDraftAction(versionId: string, expectedUpdatedAt: string) {
  return callApi<{ id: string; version: number; status: string; publishedAt: string | null }>(`/course/api/goal-pack-versions/${encodeURIComponent(versionId)}/publish`, { method: 'POST', body: JSON.stringify({ expectedUpdatedAt }) }, true);
}

export async function withdrawAdminFoundationVersionAction(versionId: string, input: { expectedUpdatedAt: string; reason: string; commandId: string }) {
  return callApi<{ id: string; status: string; replacementVersionId: string | null; withdrawalReason: string }>(`/course/api/admin/foundation-pack-versions/${encodeURIComponent(versionId)}/withdraw`, { method: 'POST', body: JSON.stringify(input) }, true);
}

export async function restoreAdminFoundationVersionAction(versionId: string, input: { expectedUpdatedAt: string; reason: string; commandId: string }) {
  return callApi<FoundationDraftVersionResultDto>(`/course/api/admin/foundation-pack-versions/${encodeURIComponent(versionId)}/restore`, { method: 'POST', body: JSON.stringify(input) }, true);
}

export async function exportAdminFoundationPackAction(key: string) {
  return callApi<{ exportVersion: number; exportedAt: string; pack: unknown }>(`/course/api/admin/foundation-packs/${encodeURIComponent(key)}/export`, { method: 'GET' }, true);
}
