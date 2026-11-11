import { randomUUID } from 'node:crypto';
import { childDeadlineAt, createServiceAuthHeaders, fetchBounded, getDependencyRequestContext, internalHeaders, selectServiceAuthKey } from '@lms/nestjs-common';
import { AgentRuntimeError } from '../../agent-core/agent-runtime.error.js';
import { logAgentDependencyReadFailure } from '../dependency-diagnostic.js';

const AUTH_TIMEOUT_MS = 8_000;
const AUTH_PATH = '/internal/admin-actors/verify';

type AdminActorProof = { actorId: string; role: 'ADMIN'; active: true };

export class AdminActorClient {
  async assertAdminActor(accessToken: string, expectedActorId: string, traceId: string): Promise<void> {
    if (typeof accessToken !== 'string' || accessToken.length < 1 || accessToken.length > 8_192
      || typeof expectedActorId !== 'string' || expectedActorId.length < 1 || expectedActorId.length > 120) {
      throw new AgentRuntimeError('INVALID_INPUT', 400);
    }
    const proof = await this.verifyAdminActor(accessToken, traceId);
    if (proof.actorId !== expectedActorId) throw new AgentRuntimeError('FORBIDDEN', 403);
  }

  async verifyAdminActor(accessToken: string, traceId: string): Promise<AdminActorProof> {
    if (typeof accessToken !== 'string' || accessToken.length < 1 || accessToken.length > 8_192) {
      throw new AgentRuntimeError('INVALID_INPUT', 400);
    }
    const baseUrl = process.env.AUTH_SERVICE_URL?.replace(/\/+$/u, '');
    const internalSecret = process.env.INTERNAL_SERVICE_SECRET;
    const purpose = 'auth-admin-actor-verify';
    const key = selectServiceAuthKey(process.env.SERVICE_CLIENT_AUTH_KEYS, 'ai-service', 'auth-service', 'auth:admin-actor:verify', purpose);
    if (!baseUrl || !internalSecret || !key) throw new AgentRuntimeError('UNAVAILABLE', 503);

    const parent = getDependencyRequestContext();
    const localDeadlineAt = Date.now() + AUTH_TIMEOUT_MS;
    const deadlineAtMs = parent ? childDeadlineAt(parent.deadlineAt, localDeadlineAt) : localDeadlineAt;
    const requestId = randomUUID();
    const body = { accessToken };
    const headers = {
      ...internalHeaders('ai-service', traceId, internalSecret),
      ...createServiceAuthHeaders(key, { method: 'POST', path: AUTH_PATH, body, requestId, purpose, deadlineAtMs }),
      'content-type': 'application/json',
    };
    let response: Response;
    try {
      response = await fetchBounded(`${baseUrl}${AUTH_PATH}`, {
        method: 'POST', headers, body: JSON.stringify(body), signal: parent?.signal,
      }, { deadlineAt: deadlineAtMs, maxResponseBytes: 16_384 });
    } catch (error) {
      logAgentDependencyReadFailure({ owner: 'AUTH', operation: 'ADMIN_ACTOR_VERIFY', phase: 'FETCH', requestId, traceId, error });
      throw new AgentRuntimeError('UNAVAILABLE', 503);
    }

    let envelope: unknown;
    try { envelope = await response.json(); } catch (error) {
      logAgentDependencyReadFailure({ owner: 'AUTH', operation: 'ADMIN_ACTOR_VERIFY', phase: 'PARSE', requestId, traceId,
        httpStatus: response.status, error });
      throw new AgentRuntimeError('UNAVAILABLE', 503);
    }
    if (!response.ok || !isSuccessEnvelope(envelope, response.status)) {
      logAgentDependencyReadFailure({ owner: 'AUTH', operation: 'ADMIN_ACTOR_VERIFY', phase: 'RESPONSE', requestId, traceId,
        httpStatus: response.status });
      throw new AgentRuntimeError(response.status === 401 || response.status === 403 ? 'FORBIDDEN' : 'UNAVAILABLE',
        response.status === 401 || response.status === 403 ? 403 : 503);
    }

    const proof = parseAdminActorProof(envelope.data);
    if (!proof) throw new AgentRuntimeError('FORBIDDEN', 403);
    return proof;
  }
}

function isSuccessEnvelope(value: unknown, status: number): value is { success: true; code: number; data: unknown } {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
    && (value as Record<string, unknown>).success === true && (value as Record<string, unknown>).code === status
    && Object.prototype.hasOwnProperty.call(value, 'data');
}

function parseAdminActorProof(value: unknown): AdminActorProof | null {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return null;
  const proof = value as Record<string, unknown>;
  if (Object.keys(proof).length !== 3 || Object.keys(proof).some((key) => !['actorId', 'role', 'active'].includes(key))) return null;
  return typeof proof.actorId === 'string' && proof.actorId.length > 0 && proof.actorId.length <= 120
    && proof.role === 'ADMIN' && proof.active === true
    ? { actorId: proof.actorId, role: 'ADMIN', active: true }
    : null;
}
