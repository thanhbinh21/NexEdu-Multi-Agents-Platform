import {
  serviceBodyHash,
  type VerifiedUserIntent,
  createServiceAuthHeaders,
  fetchBounded,
  internalHeaders,
  selectServiceAuthKey,
} from '@lms/nestjs-common';
import { AGENT_RUNTIME_ERROR_MESSAGES, agentRuntimeErrorReasonSchema } from '@lms/types';

const AI_CLIENT_TIMEOUT_MS = 15_000;
const AI_RESPONSE_MAX_BYTES = 512 * 1024;

export class AgentAiClientError extends Error {
  constructor(readonly code: string, readonly statusCode = 503) {
    const parsedReason = agentRuntimeErrorReasonSchema.safeParse(code);
    super(AGENT_RUNTIME_ERROR_MESSAGES[parsedReason.success ? parsedReason.data : 'UNAVAILABLE'].message);
    this.name = 'AgentAiClientError';
  }
}

export type FacadeActor = {
  userId: string;
  userRole: string;
  traceId: string;
};

export class AgentAiClient {
  private readonly baseUrl: string;

  constructor(baseUrl = process.env.AI_SERVICE_URL || 'http://localhost:3007') {
    this.baseUrl = baseUrl.replace(/\/$/u, '');
  }

  private serviceKey(scope: string, purpose: string) {
    const key = selectServiceAuthKey(
      process.env.SERVICE_CLIENT_AUTH_KEYS,
      'learning-service',
      'ai-service',
      scope,
      purpose,
    );
    if (!key) throw new AgentAiClientError('UNAVAILABLE', 503);
    return key;
  }

  async request<T>(input: {
    method: 'GET' | 'POST' | 'DELETE';
    path: string;
    requestId: string;
    purpose: string;
    scope: string;
    body?: unknown;
    actor: FacadeActor;
    signal?: AbortSignal;
    timeoutMs?: number;
  }): Promise<T> {
    const key = this.serviceKey(input.scope, input.purpose);
    const deadlineAt = Date.now() + (input.timeoutMs ?? AI_CLIENT_TIMEOUT_MS);
    const headers: Record<string, string> = {
      ...internalHeaders('learning-service', input.actor.traceId),
      ...createServiceAuthHeaders(key, {
        method: input.method,
        path: input.path,
        body: input.body,
        requestId: input.requestId,
        purpose: input.purpose,
      }),
      'content-type': 'application/json',
      'x-user-id': input.actor.userId,
      'x-user-role': input.actor.userRole,
      'x-trace-id': input.actor.traceId,
    };

    let response: Response;
    try {
      response = await fetchBounded(
        `${this.baseUrl}${input.path}`,
        {
          method: input.method,
          headers,
          ...(input.body === undefined ? {} : { body: JSON.stringify(input.body) }),
          signal: input.signal,
        },
        {
          deadlineAt,
          maxRequestBytes: 65_536,
          maxResponseBytes: AI_RESPONSE_MAX_BYTES,
        },
      );
    } catch {
      throw new AgentAiClientError('UNAVAILABLE', 503);
    }

    let envelope: unknown;
    try {
      envelope = await response.json();
    } catch {
      throw new AgentAiClientError('UNAVAILABLE', response.status || 503);
    }

    if (
      typeof envelope === 'object' &&
      envelope !== null &&
      !Array.isArray(envelope) &&
      (envelope as Record<string, unknown>).success === false
    ) {
      const data = (envelope as Record<string, unknown>).data;
      const rawReason =
        typeof data === 'object' && data !== null && !Array.isArray(data)
          && typeof (data as Record<string, unknown>).reason === 'string'
          ? (data as Record<string, string>).reason
          : 'UNAVAILABLE';
      const parsedReason = agentRuntimeErrorReasonSchema.safeParse(rawReason);
      const reason = parsedReason.success ? parsedReason.data : 'UNAVAILABLE';
      throw new AgentAiClientError(reason, response.status || 503);
    }

    if (
      !response.ok ||
      typeof envelope !== 'object' ||
      envelope === null ||
      Array.isArray(envelope) ||
      (envelope as Record<string, unknown>).success !== true
    ) {
      throw new AgentAiClientError('UNAVAILABLE', response.status || 503);
    }

    return (envelope as Record<string, unknown>).data as T;
  }

  async requestBinary(input: {
    method: 'GET';
    path: string;
    requestId: string;
    purpose: string;
    scope: string;
    actor: FacadeActor;
    signal?: AbortSignal;
    timeoutMs?: number;
    maxResponseBytes?: number;
  }): Promise<{ buffer: Buffer; contentType: string; contentDisposition?: string }> {
    const key = this.serviceKey(input.scope, input.purpose);
    const deadlineAt = Date.now() + (input.timeoutMs ?? 25_000);
    const headers: Record<string, string> = {
      ...internalHeaders('learning-service', input.actor.traceId),
      ...createServiceAuthHeaders(key, {
        method: input.method,
        path: input.path,
        requestId: input.requestId,
        purpose: input.purpose,
      }),
      'x-user-id': input.actor.userId,
      'x-user-role': input.actor.userRole,
      'x-trace-id': input.actor.traceId,
    };

    let response: Response;
    try {
      response = await fetchBounded(
        `${this.baseUrl}${input.path}`,
        {
          method: input.method,
          headers,
          signal: input.signal,
        },
        {
          deadlineAt,
          maxRequestBytes: 0,
          maxResponseBytes: input.maxResponseBytes ?? 5 * 1024 * 1024,
        },
      );
    } catch {
      throw new AgentAiClientError('UNAVAILABLE', 503);
    }

    if (!response.ok) {
      let envelope: unknown = null;
      try {
        envelope = await response.json();
      } catch {
        throw new AgentAiClientError('UNAVAILABLE', response.status || 503);
      }
      if (typeof envelope === 'object' && envelope !== null && !Array.isArray(envelope)) {
        const data = (envelope as Record<string, unknown>).data;
        const rawReason =
          typeof data === 'object' && data !== null && !Array.isArray(data)
            && typeof (data as Record<string, unknown>).reason === 'string'
            ? (data as Record<string, string>).reason
            : 'UNAVAILABLE';
        const parsedReason = agentRuntimeErrorReasonSchema.safeParse(rawReason);
        const reason = parsedReason.success ? parsedReason.data : 'UNAVAILABLE';
        throw new AgentAiClientError(reason, response.status || 503);
      }
      throw new AgentAiClientError('UNAVAILABLE', response.status || 503);
    }

    const contentType = response.headers.get('content-type') ?? '';
    if (!contentType.toLowerCase().includes('application/pdf')) {
      throw new AgentAiClientError('UNAVAILABLE', 503);
    }
    const contentDisposition = response.headers.get('content-disposition') ?? undefined;
    const arrayBuffer = await response.arrayBuffer();
    return {
      buffer: Buffer.from(arrayBuffer),
      contentType: 'application/pdf',
      ...(contentDisposition ? { contentDisposition } : {}),
    };
  }
}

export function createOwnerUserIntent(actorId: string, taskId: string, requestId: string, purpose: string, path: string, body: unknown): VerifiedUserIntent {
  const now = Math.floor(Date.now() / 1000);
  return {
    keyId: 'learning-facade',
    issuer: 'learning-service',
    audience: 'learning-service',
    method: 'POST',
    path,
    body,
    requestId,
    purpose,
    bodyHash: serviceBodyHash(body),
    issuedAt: now,
    expiresAt: now + 60,
    actorId,
    taskId,
  };
}
