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
