import { describe, expect, it, vi } from 'vitest';
import type { AiCapabilityRequest } from '@lms/types';
import { AiCapabilityError } from '../../src/ai/ai-capability.service.js';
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
      publicSkills: [{ skillRoadmapId: 'skill.docker', title: 'Docker', status: 'PREVIEW' }],
      publicRoadmaps: [{ roadmapId: 'roadmap.backend', title: 'Backend Developer', status: 'SUPPORTED' }] } },
  options: { maxOutputTokens: 1000 },
  deadlineAt: '2026-10-31T00:00:00.000Z',
};

describe('Companion Gemini tool routing', () => {
  it('uses the central capability admission for Companion and Operator work', async () => {
    const capabilities = { assertCapabilityAvailable: vi.fn(async () => {}) };
    const provider = new AiCompanionProvider(capabilities as any);

    await provider.assertAvailableForNewWork('companion-text');
    await provider.assertAvailableForNewWork('operator-decision');

    expect(capabilities.assertCapabilityAvailable.mock.calls).toEqual([
      ['companion-text', ['ai:companion:use']], ['operator-decision', ['ai:operator:use']],
    ]);
  });

  it.each([
    ['QUOTA_EXCEEDED', 'LOCAL_QUOTA_DENIED', 429],
    ['UNAVAILABLE', 'UNAVAILABLE', 503],
  ])('maps central %s admission to a safe not-dispatched provider error', async (sourceCode, providerCode, statusCode) => {
    const capabilities = { assertCapabilityAvailable: vi.fn(async () => { throw Object.assign(new Error(sourceCode), { code: sourceCode }); }) };

    await expect(new AiCompanionProvider(capabilities as any).assertAvailableForNewWork('companion-text'))
      .rejects.toMatchObject({ code: providerCode, httpStatus: statusCode, notDispatched: true });
  });

  it('marks a central pre-dispatch capacity denial as definitely not sent', async () => {
    const capabilities = {
      getCapabilityProfile: vi.fn(async () => ({ enabled: true, profileVersion: 'profile-v1', termsVersion: 'terms-v1',
        maxOutputTokens: 1000, model: 'gemini-3.5-flash-lite' })),
      submitCapability: vi.fn(async () => { throw new AiCapabilityError('QUOTA_EXCEEDED'); }),
    };
    const turnId = '80ca9a0c-3f03-4e08-aea8-ece79f82ab10';

    await expect(new AiCompanionProvider(capabilities as any).generateCompanionAnswer(request.input as any,
      new AbortController().signal, undefined, { actorId: 'learner-1', conversationId: 'f395a798-da34-4623-801c-6eca4166183c',
        turnId, requestId: deriveCompanionCapabilityRequestId('learner-1', turnId), turnRevision: 1 }))
      .rejects.toMatchObject({ code: 'LOCAL_QUOTA_DENIED', httpStatus: 429, notDispatched: true });
    expect(capabilities.submitCapability).toHaveBeenCalledOnce();
  });

  it('replays an existing central request before rejecting a disabled capacity profile', async () => {
    const capabilities = {
      getCapabilityProfile: vi.fn(async () => ({ enabled: false, profileVersion: 'profile-v1', termsVersion: 'terms-v1',
        maxOutputTokens: 1000, model: 'gemini-3.5-flash-lite' })),
      getCapabilityRequest: vi.fn(async () => ({ requestId: 'existing' })),
      assertCapabilityAvailable: vi.fn(async () => { throw new AiCapabilityError('QUOTA_EXCEEDED'); }),
      submitCapability: vi.fn(async () => ({ status: 'SETTLED', usage: { inputTokens: 42, outputTokens: 6 }, result: {
        functionCall: { name: 'read_my_roadmaps', args: {} }, model: 'gemini-3.5-flash-lite',
      } })),
    };
    const turnId = '80ca9a0c-3f03-4e08-aea8-ece79f82ab10';

    const result = await new AiCompanionProvider(capabilities as any).generateCompanionAnswer(request.input as any,
      new AbortController().signal, undefined, { actorId: 'learner-1', conversationId: 'f395a798-da34-4623-801c-6eca4166183c',
        turnId, requestId: deriveCompanionCapabilityRequestId('learner-1', turnId), turnRevision: 1 });

    expect(result.actionDecision).toEqual({ kind: 'READ_MY_ROADMAPS' });
    expect(capabilities.getCapabilityRequest).toHaveBeenCalledOnce();
    expect(capabilities.assertCapabilityAvailable).not.toHaveBeenCalled();
    expect(capabilities.submitCapability).toHaveBeenCalledOnce();
  });

  it('offers distinct answer, personal-read, and roadmap-prepare decisions for natural turns', () => {
    const prepared = new AiProviderRegistry().prepare(request, {
      model: 'gemini-3.5-flash-lite', maxOutputTokens: 1000, maxPromptBytes: 24_000, maxInputTokens: 12_000,
    } as any);
    const body = JSON.parse(prepared.generationBody);

    expect(body.toolConfig.functionCallingConfig).toEqual({ mode: 'ANY',
      allowedFunctionNames: ['answer_learning', 'read_my_roadmaps', 'prepare_roadmap', 'clarify_intent', 'report_unsupported'] });
    expect(body.tools[0].functionDeclarations.map((declaration: { name: string }) => declaration.name))
      .toEqual(['answer_learning', 'read_my_roadmaps', 'prepare_roadmap', 'clarify_intent', 'report_unsupported']);
    expect(body.tools[0].functionDeclarations.find((declaration: { name: string }) => declaration.name === 'prepare_roadmap')
      .parameters.properties.destination.properties.sourceRoadmapId)
      .toEqual({ type: 'string', enum: ['roadmap.backend'] });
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

  it('keeps a failed Companion request uncertain unless the central GENERATE journal proves NOT_SENT', async () => {
    const turnId = '80ca9a0c-3f03-4e08-aea8-ece79f82ab10';
    const capabilities = {
      getCapabilityProfile: async () => ({ enabled: true, profileVersion: 'profile-v1', termsVersion: 'terms-v1', maxOutputTokens: 1000 }),
      submitCapability: async () => ({ status: 'FAILED', reason: 'INVALID_INPUT' }),
      getUsageProjection: async () => ({ attemptIds: ['attempt-1'], reservedUsdMicros: '0', actualUsdMicros: '0', generateDispatchState: 'UNKNOWN' }),
    };

    await expect(new AiCompanionProvider(capabilities as any).generateCompanionAnswer(request.input as any, new AbortController().signal, undefined, {
      actorId: 'learner-1', conversationId: 'f395a798-da34-4623-801c-6eca4166183c', turnId,
      requestId: deriveCompanionCapabilityRequestId('learner-1', turnId), turnRevision: 1,
    })).rejects.toMatchObject({ code: 'UNAVAILABLE', notDispatched: false });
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

  it('WP1: parses public CLONE proposal tool choice matching available public roadmaps', async () => {
    const turnId = '80ca9a0c-3f03-4e08-aea8-ece79f82ab10';
    const input = {
      approvedProfile: { id: 'companion', version: 'profile-v1' },
      query: 'Lưu lộ trình Backend này vào My Roadmap',
      messages: [],
      passages: [],
      retrievalReason: 'NO_MATCH' as const,
      actionOptions: {
        ownedRoadmaps: [],
        publicSkills: [],
        publicRoadmaps: [{ roadmapId: 'roadmap.backend', title: 'Backend Developer', status: 'SUPPORTED' as const }],
      },
    };
    const capabilities = {
      getCapabilityProfile: async () => ({ enabled: true, profileVersion: 'profile-v1', termsVersion: 'terms-v1', maxOutputTokens: 1000, model: 'gemini-3.5-flash-lite' }),
      submitCapability: vi.fn(async () => ({ status: 'SETTLED', usage: { inputTokens: 50, outputTokens: 8 }, result: {
        functionCall: { name: 'prepare_roadmap', args: { destination: { kind: 'CLONE', sourceRoadmapId: 'roadmap.backend' } } },
        model: 'gemini-3.5-flash-lite', projectId: 'fixture-project',
      } })),
    };
    const provider = new AiCompanionProvider(capabilities as any);

    const result = await provider.generateCompanionAnswer(input, new AbortController().signal, undefined, {
      actorId: 'learner-1', conversationId: 'f395a798-da34-4623-801c-6eca4166183c', turnId,
      requestId: deriveCompanionCapabilityRequestId('learner-1', turnId), turnRevision: 1,
    });

    expect(result.actionDecision).toEqual({ kind: 'PREPARE_ROADMAP', destination: { kind: 'CLONE', sourceRoadmapId: 'roadmap.backend' } });
    expect(result.answer.blocks[0]?.text).toContain('sao chép lộ trình này');
  });

  it('WP1: parses clarify_intent tool call as typed CLARIFY decision without performing write', async () => {
    const turnId = '80ca9a0c-3f03-4e08-aea8-ece79f82ab10';
    const capabilities = {
      getCapabilityProfile: async () => ({ enabled: true, profileVersion: 'profile-v1', termsVersion: 'terms-v1', maxOutputTokens: 1000, model: 'gemini-3.5-flash-lite' }),
      submitCapability: vi.fn(async () => ({ status: 'SETTLED', usage: { inputTokens: 40, outputTokens: 15 }, result: {
        functionCall: { name: 'clarify_intent', args: { operation: 'APPEND', message: 'Bạn muốn thêm vào lộ trình Backend hay Data?' } },
        model: 'gemini-3.5-flash-lite', projectId: 'fixture-project',
      } })),
    };
    const provider = new AiCompanionProvider(capabilities as any);

    const result = await provider.generateCompanionAnswer(request.input as any, new AbortController().signal, undefined, {
      actorId: 'learner-1', conversationId: 'f395a798-da34-4623-801c-6eca4166183c', turnId,
      requestId: deriveCompanionCapabilityRequestId('learner-1', turnId), turnRevision: 1,
    });

    expect(result.actionDecision).toEqual({
      kind: 'CLARIFY',
      operation: 'APPEND',
      unresolvedFields: ['target'],
      message: 'Bạn muốn thêm vào lộ trình Backend hay Data?',
    });
    expect(result.answer.blocks[0]?.text).toBe('Bạn muốn thêm vào lộ trình Backend hay Data?');
  });

  it('WP1: parses report_unsupported tool call as typed UNSUPPORTED decision for update/remove requests', async () => {
    const turnId = '80ca9a0c-3f03-4e08-aea8-ece79f82ab10';
    const capabilities = {
      getCapabilityProfile: async () => ({ enabled: true, profileVersion: 'profile-v1', termsVersion: 'terms-v1', maxOutputTokens: 1000, model: 'gemini-3.5-flash-lite' }),
      submitCapability: vi.fn(async () => ({ status: 'SETTLED', usage: { inputTokens: 40, outputTokens: 15 }, result: {
        functionCall: { name: 'report_unsupported', args: { attemptedOperation: 'UPDATE', message: 'Trợ lý AI chưa hỗ trợ đổi tên lộ trình.' } },
        model: 'gemini-3.5-flash-lite', projectId: 'fixture-project',
      } })),
    };
    const provider = new AiCompanionProvider(capabilities as any);

    const result = await provider.generateCompanionAnswer(request.input as any, new AbortController().signal, undefined, {
      actorId: 'learner-1', conversationId: 'f395a798-da34-4623-801c-6eca4166183c', turnId,
      requestId: deriveCompanionCapabilityRequestId('learner-1', turnId), turnRevision: 1,
    });

    expect(result.actionDecision).toEqual({
      kind: 'UNSUPPORTED',
      attemptedOperation: 'UPDATE',
      message: 'Trợ lý AI chưa hỗ trợ đổi tên lộ trình.',
    });
    expect(result.answer.blocks[0]?.text).toBe('Trợ lý AI chưa hỗ trợ đổi tên lộ trình.');
  });
});
