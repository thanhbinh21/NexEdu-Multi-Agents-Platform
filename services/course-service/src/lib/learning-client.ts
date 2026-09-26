import { fetchWithTimeout } from './http.js';

const LEARNING_SERVICE_URL = (process.env.LEARNING_SERVICE_URL || 'http://localhost:3006').replace(/\/$/, '');
const INTERNAL_SERVICE_SECRET = process.env.INTERNAL_SERVICE_SECRET || '';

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
          'Content-Type': 'application/json',
          'x-internal-call': 'course-service',
          'x-internal-secret': INTERNAL_SERVICE_SECRET,
          'x-trace-id': traceId || '',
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
        'Content-Type': 'application/json',
        'x-internal-call': 'course-service',
        'x-internal-secret': INTERNAL_SERVICE_SECRET,
        'x-trace-id': traceId || '',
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
