'use server';

import { revalidatePath } from 'next/cache';
import type {
  CreateKnowledgeResourceMappingInput,
  KnowledgeCreatorResourceOption,
  KnowledgeResourceMappingDto,
  PublicKnowledgeResourceMapping,
  ReplaceKnowledgeResourceMappingInput,
  ReviewKnowledgeResourceMappingInput,
} from '@lms/types';
import { callApi } from '@/lib/server/api-client';

export async function getCreatorKnowledgeResources(courseId: string, courseVersionId: string) {
  const params = new URLSearchParams({ courseId, courseVersionId });
  return callApi<KnowledgeCreatorResourceOption[]>(`/course/api/creator/knowledge/resources?${params.toString()}`, { method: 'GET' }, true);
}

export async function getCreatorKnowledgeMappings(courseVersionId?: string) {
  const params = new URLSearchParams();
  if (courseVersionId) params.set('courseVersionId', courseVersionId);
  return callApi<KnowledgeResourceMappingDto[]>(`/course/api/creator/knowledge/mappings${params.size ? `?${params.toString()}` : ''}`, { method: 'GET' }, true);
}

export async function createCreatorKnowledgeMapping(input: CreateKnowledgeResourceMappingInput) {
  const result = await callApi<KnowledgeResourceMappingDto>('/course/api/creator/knowledge/mappings', { method: 'POST', body: JSON.stringify(input) }, true);
  if (result.success) revalidatePath('/creator/studio/knowledge-mappings');
  return result;
}

export async function replaceCreatorKnowledgeMapping(id: string, input: ReplaceKnowledgeResourceMappingInput) {
  const result = await callApi<KnowledgeResourceMappingDto>(`/course/api/creator/knowledge/mappings/${encodeURIComponent(id)}`, { method: 'PUT', body: JSON.stringify(input) }, true);
  if (result.success) revalidatePath('/creator/studio/knowledge-mappings');
  return result;
}

export async function withdrawCreatorKnowledgeMapping(id: string, expectedRevision: number) {
  const result = await callApi<KnowledgeResourceMappingDto>(`/course/api/creator/knowledge/mappings/${encodeURIComponent(id)}/withdraw`, { method: 'POST', body: JSON.stringify({ expectedRevision }) }, true);
  if (result.success) revalidatePath('/creator/studio/knowledge-mappings');
  return result;
}

export async function getAdminKnowledgeMappings(status?: string) {
  const params = new URLSearchParams();
  if (status) params.set('status', status);
  return callApi<KnowledgeResourceMappingDto[]>(`/course/api/admin/knowledge/mappings${params.size ? `?${params.toString()}` : ''}`, { method: 'GET' }, true);
}

export async function reviewAdminKnowledgeMapping(id: string, input: ReviewKnowledgeResourceMappingInput) {
  const result = await callApi<KnowledgeResourceMappingDto>(`/course/api/admin/knowledge/mappings/${encodeURIComponent(id)}/review`, { method: 'POST', body: JSON.stringify(input) }, true);
  if (result.success) revalidatePath('/admin/knowledge/mappings');
  return result;
}

export async function withdrawAdminKnowledgeMapping(id: string, expectedRevision: number) {
  const result = await callApi<KnowledgeResourceMappingDto>(`/course/api/admin/knowledge/mappings/${encodeURIComponent(id)}/withdraw`, { method: 'POST', body: JSON.stringify({ expectedRevision }) }, true);
  if (result.success) revalidatePath('/admin/knowledge/mappings');
  return result;
}

export async function replaceAdminKnowledgeMapping(id: string, input: ReplaceKnowledgeResourceMappingInput) {
  const result = await callApi<KnowledgeResourceMappingDto>(`/course/api/admin/knowledge/mappings/${encodeURIComponent(id)}`, { method: 'PUT', body: JSON.stringify(input) }, true);
  if (result.success) revalidatePath('/admin/knowledge/mappings');
  return result;
}

export async function getPublicKnowledgeResources(nodeId: string) {
  return callApi<PublicKnowledgeResourceMapping[]>(`/course/api/public/knowledge/nodes/${encodeURIComponent(nodeId)}/resources`, { method: 'GET' });
}
