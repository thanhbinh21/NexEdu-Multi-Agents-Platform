import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import {
  aiCapabilityRequestSchema,
  aiCapabilitySchema,
  aiRequestReasonSchema,
  aiRequestViewSchema,
  backupConsentProfileSchema,
  type AiCapability,
  type AiCapabilityRequest,
  type AiRequestReason,
  type AiRequestView,
} from '@lms/types';
import { childDeadlineAt, createServiceAuthHeaders, fetchBounded, selectServiceAuthKey, serviceBodyHash } from './service-auth';
import { getDependencyRequestContext } from '../lifecycle/drain';

const MAX_RESPONSE_BYTES = 512 * 1024;
const PROFILE_TIMEOUT_MS = 5_000;
const LOOKUP_TIMEOUT_MS = 2_000;
const profileSchema = z.object({
  capability: aiCapabilitySchema,
  configured: z.boolean(),
  enabled: z.boolean(),
  featureEnabled: z.boolean().optional(),
  health: z.enum(['HEALTHY', 'DEGRADED', 'UNAVAILABLE']).optional(),
  availabilityReason: z.string().max(120).optional(),
  provider: z.string().min(1).max(80).nullable(),
  logicalModelId: z.string().min(1).max(160).optional(),
  gatewayId: z.string().min(1).max(100).optional(),
  model: z.string().min(1).max(120).nullable(),
  backupModel: z.string().min(1).max(120).optional(),
  routeVersion: z.string().min(1).max(160).nullable(),
  profileVersion: z.string().min(1).max(120),
  termsVersion: z.string().min(1).max(160).nullable(),
  disclosure: z.string().max(1_000),
  maxOutputTokens: z.number().int().min(0).max(12_000),
  agentRoutingEnabled: z.boolean().optional(),
  backupConsentProfile: backupConsentProfileSchema.optional(),
}).strict().superRefine((profile, context) => {
  if (profile.enabled && profile.maxOutputTokens < 1) {
    context.addIssue({ code: z.ZodIssueCode.custom, path: ['maxOutputTokens'], message: 'Enabled profiles require a positive output budget' });
  }
});

export type AiCapabilityProfile = z.infer<typeof profileSchema>;
export type AiProviderClientErrorCode = 'AI_AUTH_UNAVAILABLE' | 'AI_REQUEST_INVALID' | 'AI_SERVICE_UNAVAILABLE' | 'AI_RESPONSE_INVALID' | 'AI_REQUEST_REJECTED' | 'AI_TRANSPORT_UNCERTAIN';

export class AiProviderClientError extends Error {
  constructor(readonly code: AiProviderClientErrorCode, readonly httpStatus?: number, readonly reason?: AiRequestReason) {
    super(code);
    this.name = 'AiProviderClientError';
  }
}

const capabilityScopes: Record<AiCapability, string> = {
  'creator-metadata': 'ai:metadata:generate',
  'creator-metadata-titles': 'ai:metadata:generate',
  'career-intelligence': 'ai:career:generate',
  'draft-assistance': 'ai:draft-assistance:generate',
  'companion-text': 'ai:companion:use',
  'operator-decision': 'ai:operator:use',
  'research-text': 'ai:research:use',
};

function baseUrl(): string {
  const value = process.env.AI_SERVICE_URL?.trim() || 'http://localhost:3007';
  try {
    const url = new URL(value);
    if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password || url.search || url.hash) throw new Error();
    return url.toString().replace(/\/+$/u, '');
  } catch {
    throw new AiProviderClientError('AI_SERVICE_UNAVAILABLE');
  }
}

function safeTraceId(traceId?: string): Record<string, string> {
  return traceId && traceId.length <= 128 ? { 'x-trace-id': traceId } : {};
}

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function callerDeadlineAt(deadlineAt: number): number {
  const parent = getDependencyRequestContext();
  return parent ? childDeadlineAt(parent.deadlineAt, deadlineAt) : deadlineAt;
}

export class AiProviderClient {
  constructor(private readonly callerService: 'course-service' | 'learning-service', private readonly audience = 'ai-service') {}

  async getCapabilityProfile(capability: AiCapability, traceId?: string,
    operation?: AiCapabilityRequest['operation']): Promise<AiCapabilityProfile> {
    const parsedCapability = aiCapabilitySchema.safeParse(capability);
    if (!parsedCapability.success) throw new AiProviderClientError('AI_REQUEST_INVALID');
    const requestId = randomUUID();
    const query = operation ? `?operation=${encodeURIComponent(operation)}` : '';
    const path = `/internal/ai/capability-profiles/${capability}${query}`;
    const data = await this.fetchData({
      method: 'GET', path, body: null, requestId, purpose: 'ai:capability:profile', capabilityScope: capabilityScopes[capability],
      sharedScope: 'ai:capability:read', traceId, deadlineAt: callerDeadlineAt(Date.now() + PROFILE_TIMEOUT_MS),
    });
    const profile = profileSchema.safeParse(data);
    if (!profile.success || profile.data.capability !== capability) throw new AiProviderClientError('AI_RESPONSE_INVALID');
    return profile.data;
  }

  async generateCapability(request: AiCapabilityRequest, traceId?: string): Promise<AiRequestView> {
    const parsed = aiCapabilityRequestSchema.safeParse(request);
    if (!parsed.success || parsed.data.inputHash !== this.hashInput(parsed.data.input)) throw new AiProviderClientError('AI_REQUEST_INVALID');
    const capability = parsed.data.purpose;
    const path = `/internal/ai/capabilities/${capability}/requests`;
    const deadlineAt = callerDeadlineAt(Date.parse(parsed.data.deadlineAt));
    const submitted = { ...parsed.data, deadlineAt: new Date(deadlineAt).toISOString() };
    let view: AiRequestView;
    try {
      view = await this.readRequest(await this.fetchData({
        method: 'POST', path, body: submitted, requestId: parsed.data.requestId, purpose: 'ai:capability:submit',
        capabilityScope: capabilityScopes[capability], sharedScope: 'ai:capability:submit', traceId,
        deadlineAt,
      }), parsed.data.requestId);
    } catch (error) {
      if (!(error instanceof AiProviderClientError) || error.code !== 'AI_TRANSPORT_UNCERTAIN') throw error;
      if (getDependencyRequestContext()?.signal.aborted) throw new AiProviderClientError('AI_SERVICE_UNAVAILABLE');
      view = await this.getRequest(capability, parsed.data.requestId, traceId);
    }

    while (view.status === 'PENDING' || view.status === 'RUNNING') {
      const remainingMs = deadlineAt - Date.now();
      if (remainingMs <= 0) break;
      await delay(Math.min(50, remainingMs));
      view = await this.getRequest(capability, parsed.data.requestId, traceId);
    }
    return view;
  }

  async getCapabilityRequest(capability: AiCapability, requestId: string, traceId?: string): Promise<AiRequestView> {
    if (!aiCapabilitySchema.safeParse(capability).success || !z.string().uuid().safeParse(requestId).success) {
      throw new AiProviderClientError('AI_REQUEST_INVALID');
    }
    return this.getRequest(capability, requestId, traceId);
  }

  private hashInput(input: AiCapabilityRequest['input']): string {
    // Importing the shared helper here keeps request hashing identical to the server's canonical hash.
    return serviceBodyHash(input);
  }

  private async getRequest(capability: AiCapability, requestId: string, traceId?: string): Promise<AiRequestView> {
    const path = `/internal/ai/capabilities/${capability}/requests/${encodeURIComponent(requestId)}`;
    const data = await this.fetchData({
      method: 'GET', path, body: null, requestId, purpose: 'ai:capability:get', capabilityScope: capabilityScopes[capability],
      sharedScope: 'ai:capability:read', traceId, deadlineAt: callerDeadlineAt(Date.now() + LOOKUP_TIMEOUT_MS),
    });
    return this.readRequest(data, requestId);
  }

  private readRequest(data: unknown, requestId: string): AiRequestView {
    const view = aiRequestViewSchema.safeParse(data);
    if (!view.success || view.data.requestId !== requestId) throw new AiProviderClientError('AI_RESPONSE_INVALID');
    return view.data;
  }

  private async fetchData(input: {
    method: 'GET' | 'POST'; path: string; body: unknown | null; requestId: string; purpose: string;
    capabilityScope: string; sharedScope: 'ai:capability:read' | 'ai:capability:submit'; traceId?: string; deadlineAt: number;
  }): Promise<unknown> {
    const key = selectServiceAuthKey(process.env.SERVICE_CLIENT_AUTH_KEYS, this.callerService, this.audience, input.capabilityScope, input.purpose);
    if (!key || !key.scopes?.includes(input.sharedScope)) throw new AiProviderClientError('AI_AUTH_UNAVAILABLE');
    const headers = {
      ...createServiceAuthHeaders(key, { method: input.method, path: input.path, body: input.body, requestId: input.requestId,
        purpose: input.purpose, deadlineAtMs: input.deadlineAt }),
      ...safeTraceId(input.traceId),
      ...(input.body === null ? {} : { 'content-type': 'application/json' }),
    };
    let response: Response;
    try {
      response = await fetchBounded(`${baseUrl()}${input.path}`, {
        method: input.method, headers, body: input.body === null ? null : JSON.stringify(input.body),
        signal: getDependencyRequestContext()?.signal,
      }, { deadlineAt: input.deadlineAt, maxResponseBytes: MAX_RESPONSE_BYTES });
    } catch {
      throw new AiProviderClientError(input.method === 'POST' ? 'AI_TRANSPORT_UNCERTAIN' : 'AI_SERVICE_UNAVAILABLE');
    }
    let envelope: unknown;
    try { envelope = await response.json(); } catch {
      throw new AiProviderClientError(!response.ok && response.status >= 500 && input.method === 'POST'
        ? 'AI_TRANSPORT_UNCERTAIN' : 'AI_RESPONSE_INVALID', response.status);
    }
    if (!envelope || typeof envelope !== 'object' || Array.isArray(envelope)) {
      throw new AiProviderClientError(!response.ok && response.status >= 500 && input.method === 'POST'
        ? 'AI_TRANSPORT_UNCERTAIN' : 'AI_RESPONSE_INVALID', response.status);
    }
    const record = envelope as Record<string, unknown>;
    const httpCodeMatches = typeof record.code === 'number' && Number.isInteger(record.code) && record.code === response.status;
    if (!response.ok) {
      const reason = record.success === false && httpCodeMatches && record.data && typeof record.data === 'object' && !Array.isArray(record.data)
        ? aiRequestReasonSchema.safeParse((record.data as Record<string, unknown>).reason).data
        : undefined;
      throw new AiProviderClientError(response.status >= 500 && input.method === 'POST'
        ? 'AI_TRANSPORT_UNCERTAIN' : httpCodeMatches ? 'AI_REQUEST_REJECTED' : 'AI_RESPONSE_INVALID', response.status, reason);
    }
    if (!httpCodeMatches || record.success !== true || !('data' in record)) {
      throw new AiProviderClientError('AI_RESPONSE_INVALID', response.status);
    }
    return record.data;
  }
}
