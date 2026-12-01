import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import { fetchBounded, internalHeaders } from '@lms/nestjs-common';
import { AgentRuntimeError } from '../../agent-core/agent-runtime.error.js';
import { logAgentDependencyReadFailure } from '../dependency-diagnostic.js';

const AUTH_TIMEOUT_MS = 8_000;

type Actor = { userId: string; userRole: string; traceId: string };
type CurrentAccount = { id: string; role: string; status: string };

export class AgentAccountClient {
  private readonly baseUrl = (process.env.AUTH_SERVICE_URL || 'http://localhost:3001').replace(/\/$/u, '');

  async assertActive(actor: Actor): Promise<void> {
    await this.getAccount(actor);
  }

  async getAccount(actor: Actor): Promise<CurrentAccount> {
    if (!actor.userId) throw new AgentRuntimeError('FORBIDDEN', 403);
    const path = `/internal/accounts/${encodeURIComponent(actor.userId)}/status`;
    const requestId = randomUUID();
    const secret = process.env.INTERNAL_SERVICE_SECRET;
    if (!secret) throw new AgentRuntimeError('UNAVAILABLE', 503);
    let response: Response;
    try {
      response = await fetchBounded(`${this.baseUrl}${path}`, {
        method: 'GET', headers: { ...internalHeaders('ai-service', actor.traceId, secret), 'x-request-id': requestId },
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
    const account = currentAccountSchema.safeParse(envelope.data);
    if (!account.success) {
      logAgentDependencyReadFailure({ owner: 'AUTH', operation: 'ACCOUNT_ELIGIBILITY', phase: 'SCHEMA', requestId, traceId: actor.traceId,
        httpStatus: response.status });
      throw new AgentRuntimeError('UNAVAILABLE', 503);
    }
    if (account.data.id !== actor.userId || account.data.status !== 'ACTIVE') throw new AgentRuntimeError('FORBIDDEN', 403);
    actor.userRole = account.data.role.toLowerCase();
    return account.data;
  }
}

const currentAccountSchema = z.object({ id: z.string().min(1).max(120), role: z.enum(['LEARNER', 'CREATOR', 'STUDENT', 'ADMIN']),
  status: z.enum(['ACTIVE', 'BANNED', 'SUSPENDED']) }).strict();

function isEnvelope(value: unknown, status: number): value is { success: true; code: number; data: unknown } {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
    && (value as Record<string, unknown>).success === true && (value as Record<string, unknown>).code === status
    && Object.prototype.hasOwnProperty.call(value, 'data');
}
