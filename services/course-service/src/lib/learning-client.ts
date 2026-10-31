import { fetchWithTimeout } from './http.js';
import { internalHeaders } from '@lms/nestjs-common';
import type { ProviderJsonSchema } from '@lms/nestjs-common';

const LEARNING_SERVICE_URL = (process.env.LEARNING_SERVICE_URL || 'http://localhost:3006').replace(/\/$/, '');

export async function fetchInternalGeminiMetadata(input: {
  prompt: string;
  schema: ProviderJsonSchema;
  model?: string;
  maxOutputTokens: number;
}, traceId?: string): Promise<{
  model: string;
  text: string;
  usage: { inputTokens?: number; outputTokens?: number };
  providerCalls: number;
}> {
  const response = await fetchWithTimeout(LEARNING_SERVICE_URL + '/internal/ai/metadata/generate', {
    method: 'POST',
    headers: { ...internalHeaders('course-service', traceId), 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
  }, 30_000);
  const envelope = await response.json() as {
    success?: boolean;
    data?: { model: string; text: string; usage: { inputTokens?: number; outputTokens?: number }; providerCalls: number };
  };
  if (!response.ok || !envelope.success || !envelope.data) throw new Error('Learning Gemini metadata generation failed');
  return envelope.data;
}

export interface InternalAssessmentVersion {
  id: string;
  assessmentId: string;
  courseId: string;
  status: 'DRAFT' | 'PUBLISHED' | 'ARCHIVED';
  passScore: number;
  attemptLimit: number;
  timeLimitSec: number;
  versionNumber: number;
  itemKeys?: string[];
  purpose?: 'COURSE_COMPLETION' | 'KNOWLEDGE_CHECK';
}

export async function checkLearnerEnrollmentVersion(input: {
  userId: string;
  courseId: string;
  courseVersionId: string;
}, traceId?: string): Promise<boolean | null> {
  if (!input.userId || !input.courseId || !input.courseVersionId) return false;
  try {
    const query = new URLSearchParams({
      userId: input.userId,
      courseId: input.courseId,
      courseVersionId: input.courseVersionId,
    });
    const response = await fetchWithTimeout(`${LEARNING_SERVICE_URL}/internal/enrollment/check?${query.toString()}`, {
      method: 'GET',
      headers: internalHeaders('course-service', traceId),
    });
    if (!response.ok) return null;

    const payload = await response.json() as {
      success?: boolean;
      code?: number;
      data?: { enrolled?: boolean; courseVersionId?: string | null; reason?: string };
    };
    if (payload.success !== true || payload.code !== response.status || typeof payload.data?.enrolled !== 'boolean'
      || !['ACTIVE', 'NOT_ENROLLED', 'REVOKED', 'COURSE_VERSION_MISMATCH'].includes(String(payload.data.reason))) return null;
    return payload.data.enrolled
      && payload.data.reason === 'ACTIVE'
      && payload.data.courseVersionId === input.courseVersionId;
  } catch {
    return null;
  }
}

export async function fetchInternalAssessmentVersion(
  assessmentVersionId: string,
  traceId?: string,
): Promise<InternalAssessmentVersion | null> {
  try {
    const response = await fetchWithTimeout(
      `${LEARNING_SERVICE_URL}/internal/assessment-versions/${encodeURIComponent(assessmentVersionId)}`,
      {
        method: 'GET',
        headers: {
          ...internalHeaders('course-service', traceId),
          'Content-Type': 'application/json',
        },
      },
    );

    if (!response.ok) {
      return null;
    }

    const json = (await response.json()) as {
      success?: boolean;
      data?: InternalAssessmentVersion;
    };

    if (!json.success || !json.data) {
      return null;
    }

    return json.data;
  } catch {
    return null;
  }
}

export interface GoalPackProducerPreflightInput {
  objective: Array<{ versionId: string; courseId: string; courseVersionId: string; unitKeys: string[]; itemKeys: string[] }>;
  practical: Array<{ definitionId: string; rubricKeys: string[]; goalId?: string }>;
  retrieval: Array<{ definitionId: string; itemIds: string[] }>;
}

export interface GoalPackProducerPreflightResult {
  available: boolean;
  status: 'READY' | 'BLOCKED' | 'UNAVAILABLE' | 'NOT_REQUESTED';
  blockers: Array<{ source: 'OBJECTIVE' | 'PRACTICAL' | 'RETRIEVAL'; referenceId: string; reason: string }>;
  resolved: { objective: string[]; practical: string[]; retrieval: string[] };
}

export async function fetchGoalPackProducerPreflight(
  input: GoalPackProducerPreflightInput,
  traceId?: string,
): Promise<GoalPackProducerPreflightResult> {
  try {
    const response = await fetchWithTimeout(`${LEARNING_SERVICE_URL}/internal/goal-pack-producers/preflight`, {
      method: 'POST',
      headers: {
        ...internalHeaders('course-service', traceId),
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(input),
    });
    if (!response.ok) return { available: false, status: 'UNAVAILABLE', blockers: [], resolved: { objective: [], practical: [], retrieval: [] } };
    const json = await response.json() as { success?: boolean; data?: Omit<GoalPackProducerPreflightResult, 'available'> };
    if (!json.success || !json.data) return { available: false, status: 'UNAVAILABLE', blockers: [], resolved: { objective: [], practical: [], retrieval: [] } };
    return { available: true, ...json.data };
  } catch {
    return { available: false, status: 'UNAVAILABLE', blockers: [], resolved: { objective: [], practical: [], retrieval: [] } };
  }
}
