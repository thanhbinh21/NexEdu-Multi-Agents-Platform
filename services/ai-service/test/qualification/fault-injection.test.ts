import { describe, expect, it, vi } from 'vitest';
import { OpenAiCompatibleProviderTransport } from '../../src/infrastructure/llm/openai-compatible-provider.js';
import { withQualificationGemini503, withQualificationGeminiFault } from '../../src/qualification/fault-injection.js';

const binding = {
  lane: 'OPERATOR' as const,
  actorId: 'learner-1',
  resourceId: '11111111-1111-4111-8111-111111111111',
  admissionRequestId: '33333333-3333-4333-8333-333333333333',
  providerRequestId: '22222222-2222-4222-8222-222222222222',
  geminiRoute: { model: 'gemini-3.5-flash-lite', projectId: 'dev-project', profileVersion: 'gemini-profile-v1' },
};
const request = { requestId: binding.providerRequestId, purpose: 'operator-decision',
  resource: { kind: 'OPERATOR_TASK', id: binding.resourceId }, provenance: { actorId: binding.actorId } };

describe('qualification Gemini fault injection', () => {
  it('injects one typed 503 after the real dispatch callback without making a provider request', async () => {
    expect(binding.admissionRequestId).not.toBe(binding.providerRequestId);
    const order: string[] = [];
    const fetcher = vi.fn(async () => { order.push('provider-fetch'); return Response.json({}); });
    const transport = new OpenAiCompatibleProviderTransport(fetcher as any);
    const capability = { submitCapability: async () => {
      try {
        await transport.generate({ provider: 'groq', model: binding.geminiRoute.model, projectId: binding.geminiRoute.projectId,
          profileVersion: binding.geminiRoute.profileVersion, apiKey: 'test-only' } as any, '{}', Date.now() + 2_000, undefined,
        async () => { order.push('journal-before-fetch'); });
      } catch (error) { return error; }
      return undefined;
    } } as any;

    const failure = await withQualificationGemini503(capability, transport, binding,
      () => capability.submitCapability('ai-service', request as any, ['ai:operator:use']));

    expect(failure).toMatchObject({ name: 'OpenAiCompatibleProviderError', phase: 'GENERATE', providerStatus: 503,
      category: 'TRANSIENT_SERVER_ERROR', dispatchCertainty: 'UNKNOWN' });
    expect(order).toEqual(['journal-before-fetch']);
    expect(fetcher).not.toHaveBeenCalled();
  });

  it('fails closed when the stage request ID differs from the manifest binding', async () => {
    const fetcher = vi.fn(async () => Response.json({}));
    const transport = new OpenAiCompatibleProviderTransport(fetcher as any);
    const original = vi.fn(async () => undefined);
    const capability = { submitCapability: original } as any;

    await expect(withQualificationGemini503(capability, transport, binding,
      () => capability.submitCapability('ai-service', { ...request, requestId: '33333333-3333-4333-8333-333333333333' } as any,
        ['ai:operator:use']))).rejects.toThrow('QUALIFICATION_FAULT_SCOPE_MISMATCH');
    expect(original).not.toHaveBeenCalled();
    expect(fetcher).not.toHaveBeenCalled();
  });

  it('does not confuse the admitted request alias with the resource-derived provider request ID', async () => {
    const transport = new OpenAiCompatibleProviderTransport(vi.fn(async () => Response.json({})) as any);
    const original = vi.fn(async () => undefined);
    const capability = { submitCapability: original } as any;
    await expect(withQualificationGemini503(capability, transport, binding,
      () => capability.submitCapability('ai-service', { ...request, requestId: binding.admissionRequestId } as any,
        ['ai:operator:use']))).rejects.toThrow('QUALIFICATION_FAULT_SCOPE_MISMATCH');
    expect(original).not.toHaveBeenCalled();
  });

  it('injects one typed 429 RATE_LIMIT_EXCEEDED after the dispatch callback without calling Gemini', async () => {
    const order: string[] = [];
    const fetcher = vi.fn(async () => { order.push('provider-fetch'); return Response.json({}); });
    const transport = new OpenAiCompatibleProviderTransport(fetcher as any);
    const companionBinding = { ...binding, lane: 'COMPANION' as const, caseId: 'GEMINI_429_SENT_UNKNOWN' as const };
    const companionRequest = {
      requestId: companionBinding.providerRequestId,
      purpose: 'companion-text',
      resource: { kind: 'COMPANION_TURN', id: companionBinding.resourceId },
      provenance: { actorId: companionBinding.actorId },
    };
    const capability = { submitCapability: async () => {
      try {
        await transport.generate({ provider: 'groq', model: companionBinding.geminiRoute.model, projectId: companionBinding.geminiRoute.projectId,
          profileVersion: companionBinding.geminiRoute.profileVersion, apiKey: 'test-only' } as any, '{}', Date.now() + 2_000, undefined,
        async () => { order.push('journal-before-fetch'); });
      } catch (error) { return error; }
      return undefined;
    } } as any;

    const failure = await withQualificationGeminiFault(capability, transport, companionBinding,
      () => capability.submitCapability('ai-service', companionRequest as any, ['ai:companion:use']));

    expect(failure).toMatchObject({ name: 'OpenAiCompatibleProviderError', phase: 'GENERATE', providerStatus: 429,
      category: 'RATE_LIMIT_EXCEEDED', dispatchCertainty: 'UNKNOWN' });
    expect(order).toEqual(['journal-before-fetch']);
    expect(fetcher).not.toHaveBeenCalled();
  });

});
