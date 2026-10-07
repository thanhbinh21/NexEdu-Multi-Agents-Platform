'use server';

import { callApi, type ApiResponse } from '@/lib/api-client';

export type AssessmentChoice = { key: string; text: string };
export type AssessmentItemInput = {
  itemKey: string;
  prompt: string;
  choices: AssessmentChoice[];
  correctKey: string;
  rationale?: string;
  points: number;
};

export type AssessmentSourceReference = {
  title: string;
  uri: string;
  version: string;
  reviewedAt?: string;
};

export type AssessmentVersionResult = {
  id: string;
  assessmentId: string;
  title: string;
  status: string;
  versionNumber?: number;
  updatedAt: string;
  purpose?: string;
  contentUnitKey?: string | null;
  conceptKeys?: unknown;
  skillKeys?: unknown;
  definitionVersion?: string;
  items?: Array<{ itemKey: string }>;
};

export type AssessmentDraftVersion = {
  id: string;
  assessmentId: string;
  versionNumber: number;
  status: string;
  purpose: 'COURSE_COMPLETION' | 'KNOWLEDGE_CHECK';
  contentUnitKey?: string | null;
  conceptKeys: unknown;
  skillKeys: unknown;
  definitionVersion: string;
  sourceReferences: unknown;
  title: string;
  description?: string | null;
  passScore: number;
  attemptLimit: number;
  retryDelaySec: number;
  timeLimitSec?: number | null;
  feedbackPolicy: 'IMMEDIATE' | 'ON_SUBMIT' | 'AFTER_PASS';
  updatedAt: string;
  items: AssessmentItemInput[];
};

export type AssessmentDraft = {
  id: string;
  courseId: string;
  versions: AssessmentDraftVersion[];
};

export type AssessmentDraftInput = {
  purpose: 'COURSE_COMPLETION' | 'KNOWLEDGE_CHECK';
  contentUnitKey?: string;
  conceptKeys: string[];
  skillKeys: string[];
  definitionVersion: string;
  sourceReferences: AssessmentSourceReference[];
  title: string;
  description?: string;
  passScore: number;
  attemptLimit: number;
  retryDelaySec: number;
  timeLimitSec?: number;
  feedbackPolicy: 'IMMEDIATE' | 'ON_SUBMIT' | 'AFTER_PASS';
  items: AssessmentItemInput[];
};

export type AssessmentAttemptView = {
  attempt: {
    id: string;
    assessmentVersionId: string;
    attemptNumber: number;
    status: string;
    percentage?: number | null;
    isPassed?: boolean | null;
    expiresAt?: string | null;
  };
  assessment: {
    id?: string;
    title: string;
    description?: string | null;
    feedbackPolicy: string;
    purpose?: string;
    contentUnitKey?: string | null;
    conceptKeys?: unknown;
    skillKeys?: unknown;
    definitionVersion?: string;
  };
  items?: Array<{ itemKey: string; prompt: string; choices: AssessmentChoice[]; points: number }>;
  answers?: Array<{ itemKey: string; selectedKey: string; revision: number }>;
  review?: Array<{ itemKey: string; selectedKey: string; isCorrect: boolean; pointsEarned: number; rationale?: string | null }> | null;
  evidence?: {
    id: string;
    status: string;
    gradingDecisionId: string;
    assessmentVersionId: string;
    purpose: string;
    conceptKeys: unknown;
    skillKeys: unknown;
    definitionVersion: string;
    provenance: unknown;
    createdAt: string;
  } | null;
};

export type KnowledgeCheckSummary = {
  id: string;
  assessmentId: string;
  title: string;
  description: string | null;
  contentUnitKey: string | null;
  conceptKeys: unknown;
  skillKeys: unknown;
  definitionVersion: string;
  sourceReferences: unknown;
  feedbackPolicy: string;
};

export async function createAssessmentAction(input: {
  courseId: string;
  title: string;
  description?: string;
  passScore: number;
  attemptLimit: number;
  retryDelaySec: number;
  feedbackPolicy: 'IMMEDIATE' | 'ON_SUBMIT' | 'AFTER_PASS';
  items: AssessmentItemInput[];
  purpose?: 'COURSE_COMPLETION' | 'KNOWLEDGE_CHECK';
  contentUnitKey?: string;
  conceptKeys?: string[];
  skillKeys?: string[];
  definitionVersion?: string;
  sourceReferences?: AssessmentSourceReference[];
}): Promise<ApiResponse<{ id: string; versions: AssessmentVersionResult[] }>> {
  return callApi('/learning/api/assessments', {
    method: 'POST',
    body: JSON.stringify({ ...input, scope: 'FINAL_COURSE' }),
  }, true);
}

export async function listKnowledgeChecksAction(courseId: string, contentUnitKey: string): Promise<ApiResponse<KnowledgeCheckSummary[]>> {
  const query = new URLSearchParams({ courseId, contentUnitKey });
  return callApi(`/learning/api/assessment-attempts/knowledge-checks?${query.toString()}`, { method: 'GET' }, true);
}

export async function publishAssessmentAction(assessmentId: string, expectedUpdatedAt?: string): Promise<ApiResponse<AssessmentVersionResult>> {
  return callApi(`/learning/api/assessments/${assessmentId}/publish`, {
    method: 'POST', ...(expectedUpdatedAt ? { body: JSON.stringify({ expectedUpdatedAt }) } : {}),
  }, true);
}

export async function listAssessmentDraftsAction(courseId: string): Promise<ApiResponse<AssessmentDraft[]>> {
  return callApi(`/learning/api/assessments/authoring?courseId=${encodeURIComponent(courseId)}`, { method: 'GET' }, true);
}

export async function updateAssessmentDraftAction(
  assessmentId: string,
  input: AssessmentDraftInput & { expectedUpdatedAt: string },
): Promise<ApiResponse<AssessmentDraftVersion>> {
  return callApi(`/learning/api/assessments/${assessmentId}/draft`, {
    method: 'PUT', body: JSON.stringify(input),
  }, true);
}

export async function listPublishedCourseAssessmentsAction(courseId: string): Promise<ApiResponse<Array<AssessmentVersionResult & { versionNumber: number }>>> {
  return callApi(`/learning/api/assessments?courseId=${encodeURIComponent(courseId)}`, { method: 'GET' }, true);
}

export async function startAssessmentAttemptAction(assessmentVersionId: string): Promise<ApiResponse<AssessmentAttemptView>> {
  return callApi('/learning/api/assessment-attempts/start', {
    method: 'POST', body: JSON.stringify({ assessmentVersionId }),
  }, true);
}

export async function saveAssessmentAnswerAction(
  attemptId: string,
  itemKey: string,
  selectedKey: string,
  revision: number,
): Promise<ApiResponse<{ itemKey: string; selectedKey: string; revision: number }>> {
  return callApi(`/learning/api/assessment-attempts/${attemptId}/answers`, {
    method: 'POST', body: JSON.stringify({ itemKey, selectedKey, revision }),
  }, true);
}

export async function submitAssessmentAttemptAction(attemptId: string): Promise<ApiResponse<AssessmentAttemptView>> {
  return callApi(`/learning/api/assessment-attempts/${attemptId}/submit`, { method: 'POST', signal: AbortSignal.timeout(45_000) }, true);
}

export async function getAssessmentAttemptAction(attemptId: string): Promise<ApiResponse<AssessmentAttemptView>> {
  return callApi(`/learning/api/assessment-attempts/${attemptId}`, { method: 'GET' }, true);
}
