import { AsyncLocalStorage } from 'node:async_hooks';
import type { AiCapabilityService } from '../capabilities/ai-capability.service.js';
import { GeminiProviderError, type GeminiProviderTransport } from '../infrastructure/llm/gemini-transport.js';

export type QualificationGeminiFaultCase = 'GEMINI_503_SENT_UNKNOWN' | 'GEMINI_429_SENT_UNKNOWN';

export type QualificationGemini503Binding = {
  lane: 'COMPANION' | 'OPERATOR';
  actorId: string;
  resourceId: string;
  admissionRequestId: string;
  providerRequestId: string;
  geminiRoute: { model: string; projectId: string; profileVersion: string };
  caseId?: QualificationGeminiFaultCase;
};

function record(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function replaceMethod<Args extends unknown[], Return>(target: object, key: string, replacement: (...args: Args) => Return): () => void {
  const descriptor = Object.getOwnPropertyDescriptor(target, key);
  Object.defineProperty(target, key, { configurable: true, writable: true, value: replacement });
  return () => descriptor ? Object.defineProperty(target, key, descriptor) : Reflect.deleteProperty(target, key);
}

/** Qualification-runner-only fault: persist the dispatch marker, then stop before Gemini fetch. */
export async function withQualificationGeminiFault<T>(
  capability: AiCapabilityService,
  transport: GeminiProviderTransport,
  binding: QualificationGemini503Binding,
  run: () => Promise<T>,
): Promise<T> {
  const caseId: QualificationGeminiFaultCase = binding.caseId ?? 'GEMINI_503_SENT_UNKNOWN';
  const expectedPurpose = binding.lane === 'OPERATOR' ? 'operator-decision' : 'companion-text';
  const expectedResourceKind = binding.lane === 'OPERATOR' ? 'OPERATOR_TASK' : 'COMPANION_TURN';
  const expectedScope = binding.lane === 'OPERATOR' ? 'ai:operator:use' : 'ai:companion:use';
  if (!/^[0-9a-f-]{36}$/iu.test(binding.admissionRequestId) || !/^[0-9a-f-]{36}$/iu.test(binding.providerRequestId)) {
    throw new TypeError('QUALIFICATION_FAULT_SCOPE_MISMATCH');
  }
  const dispatchContext = new AsyncLocalStorage<{ consumed: boolean }>();
  const qualificationContext = new AsyncLocalStorage<boolean>();
  const state = { consumed: false };
  const originalSubmit = capability.submitCapability.bind(capability);
  const originalGenerate = transport.generate.bind(transport);
  const restoreSubmit = replaceMethod(capability, 'submitCapability', async (callerService: string, rawRequest: unknown,
    scopes: readonly string[], signal?: AbortSignal) => {
    if (!qualificationContext.getStore()) return originalSubmit(callerService, rawRequest as never, scopes, signal);
    const request = record(rawRequest) ? rawRequest : {};
    const resource = record(request.resource) ? request.resource : {};
    const provenance = record(request.provenance) ? request.provenance : {};
    if (callerService !== 'ai-service' || scopes.length !== 1 || scopes[0] !== expectedScope
      || request.requestId !== binding.providerRequestId || request.purpose !== expectedPurpose
      || resource.kind !== expectedResourceKind || resource.id !== binding.resourceId
      || binding.lane === 'OPERATOR' && provenance.actorId !== binding.actorId
      || binding.lane === 'COMPANION' && provenance.actorId !== undefined && provenance.actorId !== binding.actorId) {
      throw new TypeError('QUALIFICATION_FAULT_SCOPE_MISMATCH');
    }
    return dispatchContext.run(state, () => originalSubmit(callerService, rawRequest as never, scopes, signal));
  });
  const restoreGenerate = replaceMethod(transport, 'generate', async (profile: Parameters<GeminiProviderTransport['generate']>[0],
    _body: string, _deadlineAt: number, _signal?: AbortSignal, beforeFetch?: () => void | Promise<void>) => {
    const context = dispatchContext.getStore();
    if (!context) return originalGenerate(profile, _body, _deadlineAt, _signal, beforeFetch);
    if (!context || context.consumed || profile.provider !== 'gemini' || profile.model !== binding.geminiRoute.model
      || profile.projectId !== binding.geminiRoute.projectId || profile.profileVersion !== binding.geminiRoute.profileVersion) {
      throw new TypeError('QUALIFICATION_FAULT_SCOPE_MISMATCH');
    }
    if (!beforeFetch) throw new TypeError('QUALIFICATION_FAULT_JOURNAL_CALLBACK_REQUIRED');
    await beforeFetch();
    context.consumed = true;
    if (caseId === 'GEMINI_429_SENT_UNKNOWN') {
      throw new GeminiProviderError('GENERATE', 429, 30_000, 'RATE_LIMIT_EXCEEDED', 'RESOURCE_EXHAUSTED', [], undefined, undefined, 'UNKNOWN', 'RESOURCE_EXHAUSTED');
    }
    throw new GeminiProviderError('GENERATE', 503, undefined, 'TRANSIENT_SERVER_ERROR', 'INTERNAL', [], undefined, undefined, 'UNKNOWN');
  });
  try {
    const result = await qualificationContext.run(true, run);
    if (!state.consumed) throw new TypeError('QUALIFICATION_FAULT_NOT_CONSUMED');
    return result;
  } finally {
    restoreGenerate();
    restoreSubmit();
  }
}

export async function withQualificationGemini503<T>(
  capability: AiCapabilityService,
  transport: GeminiProviderTransport,
  binding: QualificationGemini503Binding,
  run: () => Promise<T>,
): Promise<T> {
  return withQualificationGeminiFault(capability, transport, { ...binding, caseId: 'GEMINI_503_SENT_UNKNOWN' }, run);
}
