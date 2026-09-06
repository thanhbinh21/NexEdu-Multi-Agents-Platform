'use server';

import { callApi } from '@/lib/api-client';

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
