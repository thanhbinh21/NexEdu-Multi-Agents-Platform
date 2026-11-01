import { describe, expect, it, vi } from 'vitest';
import type { AiCapabilityRequest } from '@lms/types';
import { AiProviderRegistry } from '../../src/ai/provider-registry.js';
import { AiCompanionProvider, deriveCompanionCapabilityRequestId } from '../../src/learning-companion/ai-companion.provider.js';

const request: AiCapabilityRequest = {
  requestId: '80ca9a0c-3f03-4e08-aea8-ece79f82ab10',
  purpose: 'companion-text',
  provenance: { source: 'SYSTEM', requestId: '80ca9a0c-3f03-4e08-aea8-ece79f82ab10' },
  inputHash: 'a'.repeat(64),
  inputSchema: 'companion.generation.v1',
  dataPolicy: 'GENERAL',
  consent: { termsVersion: 'terms-v1', profileVersion: 'profile-v1', accepted: true },
  input: { approvedProfile: { id: 'companion', version: 'profile-v1' }, query: 'Thêm Docker vào My Roadmap', messages: [], passages: [], retrievalReason: 'NO_MATCH',
    actionOptions: { ownedRoadmaps: [{ roadmapId: '5748d044-4b56-41c4-b057-63e92dde44ac', title: 'Backend Developer', status: 'ACTIVE', revision: 4 }],
      publicSkills: [{ skillRoadmapId: 'skill.docker', title: 'Docker', status: 'PREVIEW' }] } },
  options: { maxOutputTokens: 1000 },
  deadlineAt: '2026-10-31T00:00:00.000Z',
};

describe('Companion Gemini tool routing', () => {
  it('offers distinct answer, personal-read, and roadmap-prepare decisions for natural turns', () => {
    const prepared = new AiProviderRegistry().prepare(request, {
      model: 'gemini-3.5-flash-lite', maxOutputTokens: 1000, maxPromptBytes: 24_000, maxInputTokens: 12_000,
    } as any);
    const body = JSON.parse(prepared.generationBody);

    expect(body.toolConfig.functionCallingConfig).toEqual({ mode: 'ANY',
      allowedFunctionNames: ['answer_learning', 'read_my_roadmaps', 'prepare_roadmap'] });
    expect(body.tools[0].functionDeclarations.map((declaration: { name: string }) => declaration.name))
      .toEqual(['answer_learning', 'read_my_roadmaps', 'prepare_roadmap']);
    expect(JSON.parse(body.contents[0].parts[0].text).actionOptions).toEqual(request.input.actionOptions);
  });

  it('returns the model-selected personal-read tool as a typed server handoff', async () => {
    const turnId = '80ca9a0c-3f03-4e08-aea8-ece79f82ab10';
    const capabilities = {
      getCapabilityProfile: async () => ({ enabled: true, profileVersion: 'profile-v1', termsVersion: 'terms-v1', maxOutputTokens: 1000, model: 'gemini-3.5-flash-lite' }),
      submitCapability: vi.fn(async () => ({ status: 'SETTLED', usage: { inputTokens: 42, outputTokens: 6 }, result: {
        functionCall: { name: 'read_my_roadmaps', args: {} }, model: 'gemini-3.5-flash-lite', projectId: 'fixture-project',
      } })),
    };

    const result = await new AiCompanionProvider(capabilities as any).generateCompanionAnswer(request.input as any, new AbortController().signal, undefined, {
      actorId: 'learner-1', conversationId: 'f395a798-da34-4623-801c-6eca4166183c', turnId,
      requestId: deriveCompanionCapabilityRequestId('learner-1', turnId), turnRevision: 1,
    });

    expect(result.actionDecision).toEqual({ kind: 'READ_MY_ROADMAPS' });
    expect(result.dispatch).toMatchObject({ provider: 'gemini', state: 'SENT' });
    expect(capabilities.submitCapability).toHaveBeenCalledOnce();
  });

  it('turns the model’s exact Docker append choice into a typed proposal without invoking an owner write', async () => {
    const ownedRoadmapId = '5748d044-4b56-41c4-b057-63e92dde44ac';
    const conversationId = 'f395a798-da34-4623-801c-6eca4166183c';
    const turnId = '80ca9a0c-3f03-4e08-aea8-ece79f82ab10';
    const input = { approvedProfile: { id: 'companion', version: 'profile-v1' }, query: 'Thêm Docker vào My Roadmap', messages: [], passages: [],
      retrievalReason: 'NO_MATCH' as const, actionOptions: {
        ownedRoadmaps: [{ roadmapId: ownedRoadmapId, title: 'Backend Developer', status: 'ACTIVE', revision: 4 }],
        publicSkills: [{ skillRoadmapId: 'skill.docker', title: 'Docker', status: 'PREVIEW' as const }],
      } };
    const capabilities = {
      getCapabilityProfile: async () => ({ enabled: true, profileVersion: 'profile-v1', termsVersion: 'terms-v1', maxOutputTokens: 1000, model: 'gemini-3.5-flash-lite' }),
      submitCapability: vi.fn(async () => ({ status: 'SETTLED', usage: { inputTokens: 42, outputTokens: 6 }, result: {
        functionCall: { name: 'prepare_roadmap', args: { goal: 'Docker', destination: { kind: 'APPEND', roadmapId: ownedRoadmapId, skillRoadmapId: 'skill.docker' } } },
        model: 'gemini-3.5-flash-lite', projectId: 'fixture-project',
      } })),
    };
    const provider = new AiCompanionProvider(capabilities as any);

    const result = await provider.generateCompanionAnswer(input, new AbortController().signal, undefined, {
      actorId: 'learner-1', conversationId, turnId, requestId: deriveCompanionCapabilityRequestId('learner-1', turnId), turnRevision: 1,
    });

    expect(result.actionDecision).toEqual({ kind: 'PREPARE_ROADMAP', destination: { kind: 'APPEND', roadmapId: ownedRoadmapId, skillRoadmapId: 'skill.docker' } });
    expect(result.dispatch).toMatchObject({ provider: 'gemini', model: 'gemini-3.5-flash-lite', state: 'SENT' });
    expect(capabilities.submitCapability).toHaveBeenCalledTimes(1);
    expect(capabilities.submitCapability.mock.calls[0]?.[1]).toMatchObject({ input: { actionOptions: input.actionOptions } });
  });

  it('rejects an append tool result with a roadmap or Skill id absent from server-supplied options', async () => {
    const turnId = '80ca9a0c-3f03-4e08-aea8-ece79f82ab10';
    const capabilities = {
      getCapabilityProfile: async () => ({ enabled: true, profileVersion: 'profile-v1', termsVersion: 'terms-v1', maxOutputTokens: 1000, model: 'gemini-3.5-flash-lite' }),
      submitCapability: async () => ({ status: 'SETTLED', usage: { inputTokens: 42, outputTokens: 6 }, result: {
        functionCall: { name: 'prepare_roadmap', args: { destination: { kind: 'APPEND', roadmapId: '140cae56-67e5-4d50-a550-d3f4b3754549', skillRoadmapId: 'skill.unobserved' } } },
        model: 'gemini-3.5-flash-lite', projectId: 'fixture-project',
      } }),
    };

    await expect(new AiCompanionProvider(capabilities as any).generateCompanionAnswer({
      ...(request.input as any), actionOptions: (request.input as any).actionOptions,
    }, new AbortController().signal, undefined, {
      actorId: 'learner-1', conversationId: 'f395a798-da34-4623-801c-6eca4166183c', turnId,
      requestId: deriveCompanionCapabilityRequestId('learner-1', turnId), turnRevision: 1,
    })).rejects.toMatchObject({ code: 'PROVIDER_RESPONSE_INVALID' });
  });

  it('rejects a model text response when forced function routing returns no tool decision', async () => {
    const turnId = '80ca9a0c-3f03-4e08-aea8-ece79f82ab10';
    const capabilities = {
      getCapabilityProfile: async () => ({ enabled: true, profileVersion: 'profile-v1', termsVersion: 'terms-v1', maxOutputTokens: 1000, model: 'gemini-3.5-flash-lite' }),
      submitCapability: async () => ({ status: 'SETTLED', usage: { inputTokens: 42, outputTokens: 6 }, result: {
        text: 'I can add Docker for you.', model: 'gemini-3.5-flash-lite', projectId: 'fixture-project',
      } }),
    };

    await expect(new AiCompanionProvider(capabilities as any).generateCompanionAnswer(request.input as any, new AbortController().signal, undefined, {
      actorId: 'learner-1', conversationId: 'f395a798-da34-4623-801c-6eca4166183c', turnId,
      requestId: deriveCompanionCapabilityRequestId('learner-1', turnId), turnRevision: 1,
    })).rejects.toMatchObject({ code: 'PROVIDER_RESPONSE_INVALID' });
  });
});
