import { randomUUID } from 'node:crypto';
import { fetchBounded, selectServiceAuthKey, createServiceAuthHeaders } from '@lms/nestjs-common';
import { agentAccountEligibilitySchema } from '@lms/types';
import { AgentRuntimeError } from '../../agent-core/agent-runtime.error.js';
import { logAgentDependencyReadFailure } from '../dependency-diagnostic.js';

const AUTH_TIMEOUT_MS = 8_000;

type Actor = { userId: string; userRole: string; traceId: string };

export class AgentAccountClient {
  private readonly baseUrl = (process.env.AUTH_SERVICE_URL || 'http://localhost:3001').replace(/\/$/u, '');

  async assertActive(actor: Actor): Promise<void> {
    if (!actor.userId || actor.userRole.toLowerCase() !== 'learner') throw new AgentRuntimeError('FORBIDDEN', 403);
    const path = `/internal/agent-accounts/${encodeURIComponent(actor.userId)}`;
    const purpose = 'auth-agent-eligibility-read';
    const requestId = randomUUID();
    const key = selectServiceAuthKey(process.env.SERVICE_CLIENT_AUTH_KEYS, 'ai-service', 'auth-service', 'auth:agent-eligibility:read', purpose);
    if (!key) throw new AgentRuntimeError('UNAVAILABLE', 503);
    let response: Response;
    try {
      response = await fetchBounded(`${this.baseUrl}${path}`, {
        method: 'GET', headers: { ...createServiceAuthHeaders(key, { method: 'GET', path, requestId, purpose }),
          'x-trace-id': actor.traceId },
      }, { deadlineAt: Date.now() + AUTH_TIMEOUT_MS, maxResponseBytes: 16_384 });
    } catch (error) {
      logAgentDependencyReadFailure({ owner: 'AUTH', operation: 'ACCOUNT_ELIGIBILITY', phase: 'FETCH', requestId, traceId: actor.traceId, error });
      throw new AgentRuntimeError('UNAVAILABLE', 503);
    }
    let envelope: unknown;
    try { envelope = await response.json(); } catch (error) {
      logAgentDependencyReadFailure({ owner: 'AUTH', operation: 'ACCOUNT_ELIGIBILITY', phase: 'PARSE', requestId, traceId: actor.traceId,
        httpStatus: response.status, error });
      throw new AgentRuntimeError('UNAVAILABLE', 503);
    }
    if (!response.ok || !isEnvelope(envelope, response.status)) {
      logAgentDependencyReadFailure({ owner: 'AUTH', operation: 'ACCOUNT_ELIGIBILITY', phase: 'RESPONSE', requestId, traceId: actor.traceId,
        httpStatus: response.status });
      throw new AgentRuntimeError(response.status === 404 ? 'NOT_FOUND' : response.status === 401 || response.status === 403 ? 'FORBIDDEN' : 'UNAVAILABLE',
        response.status === 404 ? 404 : response.status === 401 || response.status === 403 ? 403 : 503);
    }
    const account = agentAccountEligibilitySchema.safeParse(envelope.data);
    if (!account.success) {
      logAgentDependencyReadFailure({ owner: 'AUTH', operation: 'ACCOUNT_ELIGIBILITY', phase: 'SCHEMA', requestId, traceId: actor.traceId,
        httpStatus: response.status });
      throw new AgentRuntimeError('UNAVAILABLE', 503);
    }
    if (account.data.id !== actor.userId || account.data.status !== 'ACTIVE' || account.data.role !== 'LEARNER'
      || !account.data.emailVerifiedAt) throw new AgentRuntimeError('FORBIDDEN', 403);
  }
}

function isEnvelope(value: unknown, status: number): value is { success: true; code: number; data: unknown } {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
    && (value as Record<string, unknown>).success === true && (value as Record<string, unknown>).code === status
    && Object.prototype.hasOwnProperty.call(value, 'data');
}
