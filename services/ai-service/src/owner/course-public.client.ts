import { createServiceAuthHeaders, fetchBounded, selectServiceAuthKey } from '@lms/nestjs-common';
import { agentPublicRoadmapSnapshotSchema, type AgentPublicRoadmapSnapshot } from '@lms/types';
import { AgentRuntimeError } from '../agent/agent-runtime.error.js';

const SNAPSHOT_PATH = '/internal/roadmaps/agent-snapshot';
const SNAPSHOT_MAX_BYTES = 7_500_000;
const REQUEST_TIMEOUT_MS = 8_000;

export class CoursePublicClient {
  private readonly baseUrl = (process.env.COURSE_SERVICE_URL || 'http://localhost:3002').replace(/\/$/u, '');

  async getAgentSnapshot(requestId: string, traceId: string, signal?: AbortSignal): Promise<AgentPublicRoadmapSnapshot> {
    const purpose = 'course-agent-snapshot';
    const key = selectServiceAuthKey(process.env.SERVICE_CLIENT_AUTH_KEYS, 'ai-service', 'course-service', 'course:agent-public:read', purpose);
    if (!key) throw new AgentRuntimeError('UNAVAILABLE', 503);
    let response: Response;
    try {
      response = await fetchBounded(`${this.baseUrl}${SNAPSHOT_PATH}`, {
        method: 'GET', headers: { ...createServiceAuthHeaders(key, { method: 'GET', path: SNAPSHOT_PATH, requestId, purpose }),
          'x-trace-id': traceId }, signal,
      }, { deadlineAt: Date.now() + REQUEST_TIMEOUT_MS, maxResponseBytes: SNAPSHOT_MAX_BYTES });
    } catch {
      throw new AgentRuntimeError('SOURCE_UNAVAILABLE', 503);
    }
    let envelope: unknown;
    try { envelope = await response.json(); } catch { throw new AgentRuntimeError('SOURCE_UNAVAILABLE', 503); }
    if (!response.ok || !isEnvelope(envelope, response.status)) throw new AgentRuntimeError('SOURCE_UNAVAILABLE', 503);
    const snapshot = agentPublicRoadmapSnapshotSchema.safeParse(envelope.data);
    if (!snapshot.success) throw new AgentRuntimeError('SOURCE_UNAVAILABLE', 503);
    return snapshot.data as AgentPublicRoadmapSnapshot;
  }
}

function isEnvelope(value: unknown, status: number): value is { success: true; code: number; data: unknown } {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
    && (value as Record<string, unknown>).success === true && (value as Record<string, unknown>).code === status
    && Object.prototype.hasOwnProperty.call(value, 'data');
}
