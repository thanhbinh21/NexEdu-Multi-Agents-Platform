'use server';

import { callApi } from '@/lib/api-client';

export interface AdminGoalPackVersionDto {
  id: string;
  version: number;
  goalId: string;
  status: string;
  publishedAt: string | null;
  unitCount: number;
}

export interface AdminGoalPackDto {
  id: string;
  key: string;
  title: string;
  description: string | null;
  ownerId: string;
  versions: AdminGoalPackVersionDto[];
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

export async function getAdminGoalPacksAction() {
  return callApi<AdminGoalPackDto[]>('/course/api/admin/goal-packs', { method: 'GET' }, true);
}

export async function publishGoalPackVersionAction(versionId: string) {
  return callApi<{ id: string; version: number; status: string; publishedAt: string | null }>(
    `/course/api/goal-pack-versions/${encodeURIComponent(versionId)}/publish`,
    { method: 'POST' },
    true,
  );
}
