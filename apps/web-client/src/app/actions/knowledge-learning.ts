'use server';

import { revalidatePath } from 'next/cache';
import type {
  CreateKnowledgeLearningPathInput,
  CreateKnowledgeReviewInput,
  CreatePathKnowledgeReviewInput,
  KnowledgeLearningPathDto,
  KnowledgeLearningPathExpansion,
  KnowledgeReviewAttemptDto,
  KnowledgeReviewQuestionSnapshot,
  UpdateKnowledgeLearningPathInput,
} from '@lms/types';
import { callApi } from '@/lib/api-client';

const API = '/learning/api';
const pathsRoute = '/dashboard/knowledge-paths';

export async function getKnowledgeLearningPaths() {
  return callApi<KnowledgeLearningPathDto[]>(`${API}/knowledge-learning-paths`, { method: 'GET' }, true);
}

export async function expandKnowledgeLearningPath(input: {
  graphRevision?: number;
  entryNodeId: string;
  technology?: string | null;
  includeOptional?: boolean;
  selectedChoices?: Record<string, string>;
}) {
  return callApi<KnowledgeLearningPathExpansion>(`${API}/knowledge-learning-paths/expand`, { method: 'POST', body: JSON.stringify(input) }, true);
}

export async function createKnowledgeLearningPath(input: CreateKnowledgeLearningPathInput) {
  const result = await callApi<KnowledgeLearningPathDto>(`${API}/knowledge-learning-paths`, { method: 'POST', body: JSON.stringify(input) }, true);
  if (result.success) revalidatePath(pathsRoute);
  return result;
}

export async function getKnowledgeLearningPath(id: string) {
  return callApi<KnowledgeLearningPathDto>(`${API}/knowledge-learning-paths/${encodeURIComponent(id)}`, { method: 'GET' }, true);
}

export async function updateKnowledgeLearningPath(id: string, input: UpdateKnowledgeLearningPathInput) {
  const result = await callApi<KnowledgeLearningPathDto>(`${API}/knowledge-learning-paths/${encodeURIComponent(id)}`, { method: 'PUT', body: JSON.stringify(input) }, true);
  if (result.success) revalidatePath(pathsRoute);
  return result;
}

export async function archiveKnowledgeLearningPath(id: string, expectedRevision: number) {
  const result = await callApi<KnowledgeLearningPathDto>(`${API}/knowledge-learning-paths/${encodeURIComponent(id)}/archive`, { method: 'POST', body: JSON.stringify({ expectedRevision }) }, true);
  if (result.success) revalidatePath(pathsRoute);
  return result;
}

export async function getKnowledgePathReviewQuestions(id: string, unitNodeId: string) {
  const params = new URLSearchParams({ unitNodeId });
  return callApi<KnowledgeReviewQuestionSnapshot[]>(`${API}/knowledge-learning-paths/${encodeURIComponent(id)}/review-questions?${params.toString()}`, { method: 'GET' }, true);
}

export async function getKnowledgePathReviewHistory(id: string, unitNodeId?: string) {
  const params = new URLSearchParams();
  if (unitNodeId) params.set('unitNodeId', unitNodeId);
  return callApi<KnowledgeReviewAttemptDto[]>(`${API}/knowledge-learning-paths/${encodeURIComponent(id)}/reviews${params.size ? `?${params.toString()}` : ''}`, { method: 'GET' }, true);
}

export async function submitKnowledgePathReview(id: string, input: CreatePathKnowledgeReviewInput) {
  const result = await callApi<KnowledgeReviewAttemptDto>(`${API}/knowledge-learning-paths/${encodeURIComponent(id)}/reviews`, { method: 'POST', body: JSON.stringify(input) }, true);
  if (result.success) revalidatePath(`${pathsRoute}/${encodeURIComponent(id)}`);
  return result;
}

export async function getKnowledgeUnitReviewHistory(unitId: string) {
  return callApi<KnowledgeReviewAttemptDto[]>(`${API}/knowledge-units/${encodeURIComponent(unitId)}/reviews`, { method: 'GET' }, true);
}

export async function submitKnowledgeUnitReview(unitId: string, input: CreateKnowledgeReviewInput) {
  const result = await callApi<KnowledgeReviewAttemptDto>(`${API}/knowledge-units/${encodeURIComponent(unitId)}/reviews`, { method: 'POST', body: JSON.stringify(input) }, true);
  if (result.success) revalidatePath(`/knowledge/${encodeURIComponent(unitId)}`);
  return result;
}
