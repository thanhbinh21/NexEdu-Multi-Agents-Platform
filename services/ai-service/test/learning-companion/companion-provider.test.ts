import { afterEach, describe, expect, it, vi } from 'vitest';
import { COMPANION_BOUNDS, companionGenerationResultSchema, companionReadDecisionInputV1Schema, type AiCapabilityRequest } from '@lms/types';
import { AiCapabilityError } from '../../src/capabilities/ai-capability.service.js';
import { AiProviderRegistry } from '../../src/infrastructure/llm/provider-registry.js';
import { deriveFallbackCapabilityRequestId } from '../../src/infrastructure/llm/inference-fallback.js';
import { AiCompanionProvider, companionAdvancedRequestArgsSchema, deriveCompanionCapabilityRequestId, deriveCompanionReadRequestId } from '../../src/learning-companion/providers/ai-companion.provider.js';
import { deriveAgentRoutingRequirements, resolveAgentRouting } from '../../src/agent-core/policies/ai-policy.js';
import { normalizeCompanionReadProviderAnswer } from '../../src/agent-core/tools/capability-definitions.js';

afterEach(() => vi.unstubAllEnvs());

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
  it('returns the current governance profile for Companion runtime checks', async () => {
    const profile = { provider: 'deepseek', enabled: true, profileVersion: 'profile-v1', termsVersion: 'terms-v1' };
    const getCapabilityProfile = vi.fn(async () => profile);
    const provider = new AiCompanionProvider({ getCapabilityProfile } as any);

    await expect(provider.getCurrentProfile()).resolves.toBe(profile);
    expect(getCapabilityProfile).toHaveBeenCalledWith('companion-text', ['ai:companion:use']);
  });

  it('does not offer read loops or roadmap actions in ordinary Companion generation', () => {
    const prepared = new AiProviderRegistry().prepare(request, {
      model: 'gemini-3.5-flash-lite', maxOutputTokens: 1000, maxPromptBytes: 24_000, maxInputTokens: 12_000,
    } as any);
    const names = JSON.parse(prepared.generationBody).toolConfig.functionCallingConfig.allowedFunctionNames;

    expect(names).toEqual(['answer_learning', 'clarify_intent', 'report_unsupported']);
    expect(names).not.toContain('read_roadmaps');
    expect(names).not.toContain('prepare_roadmap');
    expect(names).not.toContain('read_my_roadmaps');
    expect(JSON.stringify(prepared.generationBody)).not.toContain('actionOptions');
  });

  it('builds the production actorless GENERAL request for qualification without submitting it', async () => {
    const submitCapability = vi.fn();
    const provider = new AiCompanionProvider({ getCapabilityProfile: async () => ({ enabled: true,
      provider: 'gemini', termsVersion: 'terms-v1', profileVersion: 'profile-v1', maxOutputTokens: 1000 }), submitCapability } as any);
    const turnId = '528253b1-4717-4ff3-b460-bf21c3f58a22';
    const context = { actorId: 'learner-1', conversationId: turnId, turnId,
      requestId: deriveCompanionCapabilityRequestId('learner-1', turnId), turnRevision: 1 };
    const built = await provider.buildCapabilityRequest(request.input as any, new AbortController().signal, undefined, context);
    expect(built.request).toMatchObject({ purpose: 'companion-text', dataPolicy: 'GENERAL',
      resource: { id: turnId }, provenance: { source: 'SYSTEM', turnId, conversationId: turnId } });
    expect(built.request.provenance.actorId).toBeUndefined();
    expect(submitCapability).not.toHaveBeenCalled();
  });

  it('binds an Groq Companion request to the exact persisted backup grant and independent branch ID', async () => {
    const backupConsentProfile = { profileVersion: `groq-free-v2@${'c'.repeat(32)}`,
      termsVersion: 'groq-zdr-general-v1', disclosure: 'Câu hỏi được gửi đến dịch vụ dự phòng bên ngoài.' };
    const provider = new AiCompanionProvider({
      getCapabilityProfile: async () => ({ enabled: true, provider: 'gemini', termsVersion: 'terms-v1', profileVersion: 'profile-v1', maxOutputTokens: 1000 }),
      getBackupConsentProfile: async () => backupConsentProfile,
    } as any);
    const turnId = '528253b1-4717-4ff3-b460-bf21c3f58a22';
    const requestId = deriveFallbackCapabilityRequestId('COMPANION', turnId, 'INITIAL', 1);
    const context = { actorId: 'learner-1', conversationId: turnId, turnId, requestId, turnRevision: 2,
      provider: 'groq' as const, backupConsent: { accepted: true as const,
        profileVersion: backupConsentProfile.profileVersion, termsVersion: backupConsentProfile.termsVersion } };

    const built = await provider.buildCapabilityRequest(request.input as any, new AbortController().signal, undefined, context);

    expect(built.request).toMatchObject({ requestId, dataPolicy: 'GENERAL',
      consent: { profileVersion: backupConsentProfile.profileVersion, termsVersion: backupConsentProfile.termsVersion, accepted: true },
      backupConsent: context.backupConsent, resource: { id: turnId, revision: 2 } });
  });

  it('keeps the manifest-canonical ID for explicitly marked qualification-only Groq requests', async () => {
    const backupConsentProfile = { profileVersion: `groq-free-v2@${'e'.repeat(32)}`,
      termsVersion: 'groq-zdr-general-v1', disclosure: 'Câu hỏi được gửi đến dịch vụ dự phòng bên ngoài.' };
    const provider = new AiCompanionProvider({
      getCapabilityProfile: async () => ({ enabled: true, provider: 'gemini', termsVersion: 'terms-v1', profileVersion: 'profile-v1', maxOutputTokens: 1000 }),
      getBackupConsentProfile: async () => backupConsentProfile,
    } as any);
    const turnId = '528253b1-4717-4ff3-b460-bf21c3f58a22';
    const context = { actorId: 'learner-1', conversationId: turnId, turnId,
      requestId: deriveCompanionCapabilityRequestId('learner-1', turnId), turnRevision: 2,
      provider: 'groq' as const, qualificationOnly: true as const,
      backupConsent: { accepted: true as const, profileVersion: backupConsentProfile.profileVersion,
        termsVersion: backupConsentProfile.termsVersion } };

    const built = await provider.buildCapabilityRequest(request.input as any, new AbortController().signal, undefined, context);

    expect(built.request.requestId).toBe(context.requestId);
    expect(built.request.backupConsent).toEqual(context.backupConsent);
  });
  it('attaches traceId and deadlineAt while failing closed on disabled profile without legacy Gemini qualification metadata', async () => {
    const profile = { enabled: true, profileVersion: 'profile-v1', termsVersion: 'terms-v1', maxOutputTokens: 1000, agentRoutingEnabled: true };
    const captured: unknown[] = [];
    const assertCapabilityAvailable = vi.fn();
    const provider = new AiCompanionProvider({
      getCapabilityProfile: async () => profile,
      getCapabilityRequest: async () => { throw new AiCapabilityError('NOT_FOUND'); },
      assertCapabilityAvailable,
      submitCapability: async (_caller: string, value: unknown) => {
        captured.push(value);
        throw new AiCapabilityError('UNAVAILABLE');
      },
    } as any);
    const turnId = '528253b1-4717-4ff3-b460-bf21c3f58a22';
    const deadlineAt = new Date(Date.now() + 12_000).toISOString();
    const context = { actorId: 'learner-1', conversationId: turnId, turnId,
      requestId: deriveCompanionCapabilityRequestId('learner-1', turnId), turnRevision: 1,
      traceId: 'trace-companion-1', deadlineAt };

    await expect(provider.generateCompanionAnswer(request.input as any, new AbortController().signal, undefined, context))
      .rejects.toMatchObject({ code: 'UNAVAILABLE' });
    expect(assertCapabilityAvailable).not.toHaveBeenCalled();
    expect((captured[0] as any).routingQualificationV1).toBeUndefined();
    expect((captured[0] as AiCapabilityRequest).provenance.traceId).toBe('trace-companion-1');
    expect((captured[0] as AiCapabilityRequest).deadlineAt).toBe(deadlineAt);
  });

  it('keeps Companion generation to one answer call with clarify_intent and report_unsupported across routes', () => {
    const registry = new AiProviderRegistry();
    const lightweightRequirements = deriveAgentRoutingRequirements('COMPANION_INITIAL', 'companion.generation.v1', request.input);
    const lightweight = registry.prepare({ ...request, routingRequirements: lightweightRequirements }, {
      model: 'openai/gpt-oss-120b', maxOutputTokens: 1000, maxPromptBytes: 24_000, maxInputTokens: 12_000,
    } as any);
    const body = JSON.parse(lightweight.generationBody);
    expect(body.toolConfig.functionCallingConfig.allowedFunctionNames).toEqual(['answer_learning', 'clarify_intent', 'report_unsupported']);

    const advancedRequirements = deriveAgentRoutingRequirements('COMPANION_INITIAL', 'companion.generation.v1', request.input, true);
    const advanced = registry.prepare({ ...request, routingRequirements: advancedRequirements }, {
      model: 'openai/gpt-oss-120b', maxOutputTokens: 1000, maxPromptBytes: 24_000, maxInputTokens: 12_000,
    } as any);
    expect(JSON.parse(advanced.generationBody).toolConfig.functionCallingConfig.allowedFunctionNames).toEqual(['answer_learning', 'clarify_intent', 'report_unsupported']);
  });

  it('prepares bounded read guidance with only the server-approved read tools', () => {
    const input = {
      version: 1 as const, phase: 'DECIDE' as const,
      generation: { approvedProfile: { id: 'companion', version: 'profile-v1' }, query: 'backend', messages: [], passages: [], retrievalReason: 'NO_MATCH' as const },
      displayedRefs: [], observations: [], allowedTools: ['search_public_roadmaps' as const],
    };
    const readRequest: AiCapabilityRequest = { ...request, inputSchema: 'companion.read.v1', dataPolicy: 'GENERAL', input };
    const prepared = new AiProviderRegistry().prepare(readRequest, {
      model: 'gemini-3.5-flash-lite', maxOutputTokens: 1000, maxPromptBytes: 24_000, maxInputTokens: 12_000,
    } as any);
    const body = JSON.parse(prepared.generationBody);

    expect(prepared.kind).toBe('COMPANION_READ');
    expect(body.toolConfig.functionCallingConfig.allowedFunctionNames).toEqual(['read_roadmaps', 'answer_read', 'clarify_read', 'stop_read']);
    const readDescription = body.tools[0].functionDeclarations.find((declaration: { name: string }) => declaration.name === 'read_roadmaps').description;
    expect(readDescription).toMatch(/at most one distinct search query across the entire read turn/i);
    expect(readDescription).toMatch(/cursor continuation of that exact query/i);
    expect(readDescription).toMatch(/broad keyword search.*omit kind unless the learner explicitly restricts/i);
    expect(readDescription).toMatch(/request for all or matching roadmaps.*omit kind/i);
    expect(readDescription).toMatch(/detail read.*exact .*ID.*already displayed or observed/i);
    expect(readDescription).toMatch(/comparison.*search once.*exact candidate IDs in later calls/i);
    const prompt = JSON.parse(body.contents[0].parts[0].text);
    expect(prompt.allowedTools).toEqual(['search_public_roadmaps']);
    const refineInput = { ...input, phase: 'REFINE' as const,
      displayedRefs: [{ kind: 'SKILL_ROADMAP' as const, id: 'roadmap.python' },
        { kind: 'PUBLIC_ROADMAP' as const, id: 'roadmap.data-engineer' }],
      allowedTools: ['read_public_roadmap' as const] };
    const refineRequest: AiCapabilityRequest = { ...request, inputSchema: 'companion.read.v1', dataPolicy: 'GENERAL', input: refineInput };
    const refineBody = JSON.parse(new AiProviderRegistry().prepare(refineRequest, {
      model: 'gemini-3.5-flash-lite', maxOutputTokens: 1000, maxPromptBytes: 24_000, maxInputTokens: 12_000,
    } as any).generationBody);
    const refineRead = refineBody.tools[0].functionDeclarations.find((declaration: { name: string }) => declaration.name === 'read_roadmaps');
    expect(refineBody.toolConfig.functionCallingConfig.allowedFunctionNames)
      .toEqual(['read_roadmaps', 'answer_read', 'clarify_read', 'stop_read']);
    expect(refineRead.parameters.properties.calls).toMatchObject({ minItems: 1, maxItems: 2 });
    expect(refineRead.parameters.properties.calls.items.properties).toHaveProperty('read_public_roadmap');
    expect(refineRead.parameters.properties.calls.items.properties).not.toHaveProperty('search_public_roadmaps');
    const answerRead = body.tools[0].functionDeclarations.find((declaration: { name: string }) => declaration.name === 'answer_read').parameters;
    expect(answerRead.properties).toHaveProperty('text');
    expect(answerRead.properties).toHaveProperty('citationRefs');
    expect(answerRead.properties).not.toHaveProperty('blocks');
    expect(answerRead.properties).not.toHaveProperty('answer');
    const clarifyRead = body.tools[0].functionDeclarations.find((declaration: { name: string }) => declaration.name === 'clarify_read').parameters;
    expect(clarifyRead.properties.candidateRefs.items.properties.kind.enum)
      .toEqual(['MY_ROADMAP', 'PUBLIC_ROADMAP', 'SKILL_ROADMAP', 'ITEM']);
    expect(JSON.stringify(clarifyRead)).not.toContain('anyOf');
    const stopRead = body.tools[0].functionDeclarations.find((declaration: { name: string }) => declaration.name === 'stop_read').parameters;
    expect(stopRead.properties.reason.enum).toEqual(['UNAVAILABLE', 'INSUFFICIENT_EVIDENCE', 'POLICY_DENIED']);
    expect(stopRead).not.toHaveProperty('additionalProperties');
    const publicCalls = body.tools[0].functionDeclarations[0].parameters.properties.calls;
    expect(publicCalls).toMatchObject({ minItems: 1, maxItems: 2, items: { properties: {
      search_public_roadmaps: { type: 'object', properties: { query: { type: 'string', maxLength: 200 },
        kind: { enum: ['ROLE_BASED', 'SKILL_BASED'] }, limit: { maximum: 20 } } },
    } } });
    expect(publicCalls.items).not.toHaveProperty('anyOf');
    const ownedSearch = new AiProviderRegistry().prepare({ ...readRequest, input: { ...input,
      allowedTools: ['search_owned_roadmaps'] } }, { model: 'gemini-3.5-flash-lite', maxOutputTokens: 1000,
      maxPromptBytes: 24_000, maxInputTokens: 12_000 } as any);
    const ownedCalls = JSON.parse(ownedSearch.generationBody).tools[0].functionDeclarations[0].parameters.properties.calls;
    expect(ownedCalls.items.properties.search_owned_roadmaps).toMatchObject({ type: 'object', properties: {
      status: { enum: ['ACTIVE', 'ARCHIVED', 'ALL'] }, itemQuery: { maxLength: 200 },
    } });
    expect(ownedCalls.items.properties.search_owned_roadmaps.properties).not.toHaveProperty('kind');
    expect(ownedCalls.items.properties).not.toHaveProperty('name');
    expect(ownedCalls).toMatchObject({ minItems: 1, maxItems: 2 });

    const detailRequest = { ...readRequest, input: { ...input, allowedTools: ['read_public_roadmap'] } };
    const detailPrepared = new AiProviderRegistry().prepare(detailRequest, { model: 'gemini-3.5-flash-lite', maxOutputTokens: 1000,
      maxPromptBytes: 24_000, maxInputTokens: 12_000 } as any);
    const detailCall = JSON.parse(detailPrepared.generationBody).tools[0].functionDeclarations[0].parameters.properties.calls.items.properties.read_public_roadmap;
    expect(detailCall).toMatchObject({ required: ['roadmapId'],
      properties: { roadmapId: { maxLength: 120 }, cursor: { maxLength: 512 }, limit: { maximum: 20 } } });
    expect(detailCall.properties.roadmapId).not.toHaveProperty('pattern');
    expect(detailCall.properties).not.toHaveProperty('itemQuery');

    const synthesis = new AiProviderRegistry().prepare({ ...readRequest, input: { ...input, phase: 'SYNTHESIZE', allowedTools: [] } }, {
      model: 'gemini-3.5-flash-lite', maxOutputTokens: 1000, maxPromptBytes: 24_000, maxInputTokens: 12_000,
    } as any);
    expect(JSON.parse(synthesis.generationBody).toolConfig.functionCallingConfig.allowedFunctionNames)
      .toEqual(['answer_read', 'clarify_read', 'stop_read']);
  });

  it('omits detail rows from the bounded synthesis wire prompt while retaining local observations and refs', () => {
    const displayedRefs = [
      { kind: 'PUBLIC_ROADMAP' as const, id: 'python-roadmap' },
      { kind: 'PUBLIC_ROADMAP' as const, id: 'data-engineering-roadmap' },
    ];
    const details = displayedRefs.map((ref, roadmapIndex) => ({
      callId: `00000000-0000-4000-8000-00000000000${roadmapIndex + 1}`,
      capability: 'read_public_roadmap' as const,
      version: 1 as const,
      argsHash: String(roadmapIndex + 1).repeat(64),
      page: {
        version: 1 as const,
        status: 'OK' as const,
        data: Array.from({ length: 3 }, (_, rowIndex) => ({
          placementId: `placement-${roadmapIndex}-${rowIndex}`,
          group: { id: `group-${roadmapIndex}`, title: 'Foundations', order: 0 },
          itemRef: { kind: 'ITEM' as const, id: `item-${roadmapIndex}-${rowIndex}` },
          itemTitle: `Topic ${rowIndex + 1}`,
          itemSummary: `${String.fromCharCode(65 + roadmapIndex)}${rowIndex}`.repeat(2_000),
          order: rowIndex,
          importance: 'REQUIRED' as const,
          relations: [],
        })),
        provenance: {
          owner: 'COURSE' as const,
          entityRefs: [ref],
          revisionOrFingerprint: String(roadmapIndex + 3).repeat(64),
          fetchedAt: '2026-11-05T00:00:00.000Z',
          exportDisposition: 'GENERAL' as const,
        },
        omissions: [],
        complete: true,
      },
    }));
    const generation = {
      approvedProfile: { id: 'companion', version: 'profile-v1' },
      query: 'Compare Python and Data Engineering roadmaps',
      messages: [],
      passages: [{
        refId: '00000000-0000-4000-8000-000000000099',
        target: { kind: 'ITEM' as const, itemId: 'python.overview' },
        locator: 'Python roadmap overview',
        text: 'Python emphasizes language and application foundations.',
        contentHash: 'f'.repeat(64),
        retrievedAt: '2026-11-05T00:00:00.000Z',
        sourceIds: ['python.overview'],
        access: 'PUBLIC' as const,
        providerUseEligible: true as const,
      }],
      retrievalReason: 'MATCH' as const,
      readView: {
        version: 1 as const,
        searchCapability: 'search_public_roadmaps' as const,
        queryFingerprint: 'e'.repeat(64),
        candidates: displayedRefs.map((ref, index) => ({
          id: ref.id,
          type: 'PUBLIC_ROADMAP' as const,
          scope: 'PUBLIC' as const,
          kind: 'ROLE_BASED' as const,
          title: index === 0 ? 'Python' : 'Data Engineering',
          status: 'SUPPORTED' as const,
          revisionOrFingerprint: index + 1,
          matchedItems: [],
        })),
        complete: true,
      },
    };
    const input = {
      version: 1 as const,
      phase: 'SYNTHESIZE' as const,
      generation,
      displayedRefs,
      observations: details,
      allowedTools: [],
    };
    const parsedInput = companionReadDecisionInputV1Schema.safeParse(input);
    expect(parsedInput.success).toBe(true);
    expect(Buffer.byteLength(JSON.stringify(input), 'utf8')).toBeGreaterThan(COMPANION_BOUNDS.requestBytes);

    const readRequest: AiCapabilityRequest = { ...request, inputSchema: 'companion.read.v1', dataPolicy: 'GENERAL', input };
    const prepared = new AiProviderRegistry().prepare(readRequest, {
      model: 'gemini-3.5-flash-lite', maxOutputTokens: 1000,
      maxPromptBytes: COMPANION_BOUNDS.requestBytes, maxInputTokens: COMPANION_BOUNDS.inputTokens,
    } as any);
    const body = JSON.parse(prepared.generationBody);
    const prompt = JSON.parse(body.contents[0].parts[0].text);

    expect(prepared.kind).toBe('COMPANION_READ');
    expect(Math.max(Buffer.byteLength(prepared.countTokensBody), Buffer.byteLength(prepared.generationBody)))
      .toBeLessThanOrEqual(COMPANION_BOUNDS.requestBytes);
    expect(prompt.observations).toHaveLength(2);
    for (const [index, observation] of prompt.observations.entries()) {
      expect(observation).toMatchObject({
        callId: details[index]?.callId,
        capability: 'read_public_roadmap',
        version: 1,
        argsHash: details[index]?.argsHash,
        page: {
          version: 1,
          status: 'OK',
          provenance: details[index]?.page.provenance,
          omissions: [],
          complete: true,
          dataOmitted: true,
        },
      });
      expect(observation.page).not.toHaveProperty('data');
    }
    expect(prompt.generation.passages).toEqual(generation.passages);
    expect(prompt.generation.readView).toEqual(generation.readView);
    expect(prompt.displayedRefs).toEqual(displayedRefs);
    expect((readRequest.input as typeof input).observations[0]?.page.data[0]?.itemSummary).toHaveLength(4_000);
    expect(companionReadDecisionInputV1Schema.safeParse(readRequest.input).success).toBe(true);
  });

  it('parses a read envelope through the shared decision schema', () => {
    const input = {
      version: 1 as const, phase: 'DECIDE' as const,
      generation: { approvedProfile: { id: 'companion', version: 'profile-v1' }, query: 'backend', messages: [], passages: [], retrievalReason: 'NO_MATCH' as const },
      displayedRefs: [], observations: [], allowedTools: ['search_public_roadmaps' as const],
    };
    const readRequest: AiCapabilityRequest = { ...request, inputSchema: 'companion.read.v1', dataPolicy: 'GENERAL', input };
    const profile = { model: 'gemini-3.5-flash-lite', projectId: 'fixture-project' } as any;
    const prepared = new AiProviderRegistry().prepare(readRequest, { ...profile, maxOutputTokens: 1000, maxPromptBytes: 24_000, maxInputTokens: 12_000 });
    const extracted = new AiProviderRegistry().extract(readRequest, profile, prepared, {
      responseId: 'response-1', usageMetadata: { promptTokenCount: 10, candidatesTokenCount: 3, totalTokenCount: 13 },
      candidates: [{ finishReason: 'STOP', content: { parts: [{ functionCall: { name: 'read_roadmaps', args: {
        calls: [{ search_public_roadmaps: { query: 'backend', limit: 5 } }],
      } } }] } }],
    });

    expect(extracted.result.decision).toEqual({ kind: 'READ', calls: [{ name: 'search_public_roadmaps', args: { query: 'backend', limit: 5 } }] });
    expect(() => new AiProviderRegistry().extract(readRequest, profile, prepared, {
      responseId: 'response-2', usageMetadata: { promptTokenCount: 10, candidatesTokenCount: 3, totalTokenCount: 13 },
      candidates: [{ finishReason: 'STOP', content: { parts: [{ functionCall: { name: 'read_roadmaps', args: {
        calls: [{ search_owned_roadmaps: { query: 'backend', limit: 5 } }],
      } } }] } }],
    })).toThrow();
    expect(() => new AiProviderRegistry().extract(readRequest, profile, prepared, {
      responseId: 'response-3', usageMetadata: { promptTokenCount: 10, candidatesTokenCount: 3, totalTokenCount: 13 },
      candidates: [{ finishReason: 'STOP', content: { parts: [{ functionCall: { name: 'read_roadmaps', args: {
        calls: [{ search_public_roadmaps: { query: 'backend', unexpected: 'must not be dispatched' } }],
      } } }] } }],
    })).toThrow();
  });

  it('uses the central capability admission for Companion and Operator work', async () => {
    const capabilities = { assertCapabilityAvailable: vi.fn(async () => {}) };
    const provider = new AiCompanionProvider(capabilities as any);

    await provider.assertAvailableForNewWork('companion-text');
    await provider.assertAvailableForNewWork('operator-decision');

    expect(capabilities.assertCapabilityAvailable.mock.calls).toEqual([
      ['companion-text', ['ai:companion:use'], undefined], ['operator-decision', ['ai:operator:use'], undefined],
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
      getCapabilityProfile: vi.fn(async () => ({ enabled: true, provider: 'gemini', profileVersion: 'profile-v1', termsVersion: 'terms-v1',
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
      getCapabilityProfile: vi.fn(async () => ({ enabled: false, provider: 'gemini', profileVersion: 'profile-v1', termsVersion: 'terms-v1',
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

  it('offers only the read-only answer tool for natural Companion turns', () => {
    const prepared = new AiProviderRegistry().prepare(request, {
      model: 'gemini-3.5-flash-lite', maxOutputTokens: 1000, maxPromptBytes: 24_000, maxInputTokens: 12_000,
    } as any);
    const body = JSON.parse(prepared.generationBody);

    expect(body.toolConfig.functionCallingConfig).toEqual({ mode: 'ANY', allowedFunctionNames: ['answer_learning', 'clarify_intent', 'report_unsupported'] });
    expect(body.tools[0].functionDeclarations.map((declaration: { name: string }) => declaration.name))
      .toEqual(['answer_learning', 'clarify_intent', 'report_unsupported']);
    expect(JSON.stringify(body)).not.toContain('actionOptions');
    expect(JSON.stringify(body)).not.toContain('read_my_roadmaps');
    expect(JSON.stringify(body)).not.toContain('prepare_roadmap');
  });

  it('parses model-selected ResearchUse only when an authorized researchContext was supplied', async () => {
    const childTaskId = '44444444-4444-4444-8444-444444444444';
    const resultHash = 'c'.repeat(64);
    const selection = { childTaskId, resultHash, usedFindingIds: ['f1'], decisionEffect: 'DECISION' };
    const input = {
      ...(request.input as any),
      researchContext: [{ childTaskId, resultHash, workflowEpoch: 1, disposition: 'ANSWER',
        summary: 'Use WAL logical replication for the selected capability.',
        findings: [{ findingId: 'f1', claim: 'PostgreSQL logical replication requires wal_level=logical.',
          status: 'SUPPORTED', scopeOrVersion: 'PostgreSQL 16' }] }],
    };
    const capabilities = {
      getCapabilityProfile: async () => ({ enabled: true, provider: 'gemini', profileVersion: 'profile-v1', termsVersion: 'terms-v1',
        maxOutputTokens: 1000, model: 'gemini-3.5-flash-lite' }),
      submitCapability: vi.fn(async () => ({ status: 'SETTLED', usage: { inputTokens: 42, outputTokens: 6 }, result: {
        functionCall: { name: 'answer_learning', args: { groundingStatus: 'GENERAL',
          blocks: [{ text: 'Set wal_level=logical for PostgreSQL 16 replication.', evidence: 'GENERAL', citationRefs: [] }],
          researchUseSelection: selection } },
        model: 'gemini-3.5-flash-lite',
      } })),
    };
    const turnId = '80ca9a0c-3f03-4e08-aea8-ece79f82ab10';
    const context = { actorId: 'learner-1', conversationId: 'f395a798-da34-4623-801c-6eca4166183c', turnId,
      requestId: deriveCompanionCapabilityRequestId('learner-1', turnId), turnRevision: 1 };
    const provider = new AiCompanionProvider(capabilities as any);
    const selected = await provider.generateCompanionAnswer(input, new AbortController().signal, undefined, context);
    expect(selected.researchUseSelection).toEqual(selection);

    const withoutContext = await provider.generateCompanionAnswer(request.input as any,
      new AbortController().signal, undefined, { ...context, requestId: deriveCompanionCapabilityRequestId('learner-1', turnId) });
    expect(withoutContext).not.toHaveProperty('researchUseSelection');
  });

  it('instructs not to leak researchContext findingIds into citationRefs and safely normalizes leaked findingIds when passages are empty', async () => {
    const childTaskId = '44444444-4444-4444-8444-444444444444';
    const resultHash = 'c'.repeat(64);
    const input = {
      ...(request.input as any),
      passages: [],
      retrievalReason: 'NO_MATCH',
      researchContext: [{
        childTaskId, resultHash, workflowEpoch: 1, disposition: 'ANSWER',
        summary: 'Dental MVP blueprint.',
        findings: [
          { findingId: 'f1', claim: 'PostgreSQL 16 EXCLUDE prevents double booking.', status: 'SUPPORTED', scopeOrVersion: 'PostgreSQL 16' },
          { findingId: 'f3', claim: 'Node.js modular monolith keeps ops at 0 VND.', status: 'SUPPORTED', scopeOrVersion: 'Node.js v22' },
        ],
      }],
    };
    const prep = new AiProviderRegistry().prepare({
      ...request,
      input,
    } as any, {
      model: 'gemini-3.5-flash-lite', maxOutputTokens: 1000, maxPromptBytes: 24_000, maxInputTokens: 12_000,
    } as any);
    const parsedGenBody = JSON.parse(prep.generationBody);
    const promptText = parsedGenBody.systemInstruction.parts[0].text as string;
    expect(promptText).toMatch(/findingIds.*citationRefs|never.*citationRefs/i);
    expect(JSON.stringify(parsedGenBody.tools)).not.toContain('additionalProperties');

    const turnId = '80ca9a0c-3f03-4e08-aea8-ece79f82ab10';
    const context = {
      actorId: 'learner-1', conversationId: 'f395a798-da34-4623-801c-6eca4166183c', turnId,
      requestId: deriveCompanionCapabilityRequestId('learner-1', turnId), turnRevision: 1,
    };
    const leakedCapabilities = {
      getCapabilityProfile: async () => ({
        enabled: true, provider: 'gemini', profileVersion: 'profile-v1', termsVersion: 'terms-v1',
        maxOutputTokens: 1000, model: 'gemini-3.1-flash-lite',
      }),
      submitCapability: vi.fn(async () => ({
        status: 'SETTLED',
        usage: { inputTokens: 50, outputTokens: 20 },
        result: {
          functionCall: {
            name: 'answer_learning',
            args: {
              groundingStatus: 'GROUNDED',
              blocks: [{ text: 'Giữ lại PostgreSQL 16 EXCLUDE.', evidence: 'GROUNDED', citationRefs: ['f1', 'f3'] }],
              researchUseSelection: { childTaskId, resultHash, usedFindingIds: ['f1', 'f3'], decisionEffect: 'REPLY' },
            },
          },
          model: 'gemini-3.1-flash-lite',
        },
      })),
    };
    const normalized = await new AiCompanionProvider(leakedCapabilities as any)
      .generateCompanionAnswer(input, new AbortController().signal, undefined, context);
    expect(normalized.answer.groundingStatus).toBe('GENERAL');
    expect(normalized.answer.blocks[0]).toEqual({
      text: 'Giữ lại PostgreSQL 16 EXCLUDE.', evidence: 'GENERAL', citationRefs: [],
    });
    expect(normalized.researchUseSelection?.usedFindingIds).toEqual(['f1', 'f3']);

    // Model keeps groundingStatus/evidence='GROUNDED' with citationRefs=[] when relying on researchUseSelection
    const emptyRefsResearchCapabilities = {
      ...leakedCapabilities,
      submitCapability: vi.fn(async () => ({
        status: 'SETTLED',
        usage: { inputTokens: 50, outputTokens: 20 },
        result: {
          functionCall: {
            name: 'answer_learning',
            args: {
              groundingStatus: 'GROUNDED',
              blocks: [{ text: 'Thu hẹp MVP còn 1 người 2 tuần.', evidence: 'GROUNDED', citationRefs: [] }],
              researchUseSelection: { childTaskId, resultHash, usedFindingIds: ['f1'], decisionEffect: 'REPLY' },
            },
          },
          model: 'gemini-3.5-flash-lite',
        },
      })),
    };
    const emptyRefsNormalized = await new AiCompanionProvider(emptyRefsResearchCapabilities as any)
      .generateCompanionAnswer(input, new AbortController().signal, undefined, context);
    expect(emptyRefsNormalized.answer.groundingStatus).toBe('GENERAL');
    expect(emptyRefsNormalized.answer.blocks[0]).toEqual({
      text: 'Thu hẹp MVP còn 1 người 2 tuần.', evidence: 'GENERAL', citationRefs: [],
    });
    expect(emptyRefsNormalized.researchUseSelection?.usedFindingIds).toEqual(['f1']);

    // Fabricated non-findingId ref must still fail closed with PROVIDER_RESPONSE_INVALID
    const fakeRefCapabilities = {
      ...leakedCapabilities,
      submitCapability: vi.fn(async () => ({
        status: 'SETTLED',
        usage: { inputTokens: 50, outputTokens: 20 },
        result: {
          functionCall: {
            name: 'answer_learning',
            args: {
              groundingStatus: 'GROUNDED',
              blocks: [{ text: 'Fake ref.', evidence: 'GROUNDED', citationRefs: ['fake-passage-id'] }],
            },
          },
          model: 'gemini-3.1-flash-lite',
        },
      })),
    };
    await expect(new AiCompanionProvider(fakeRefCapabilities as any)
      .generateCompanionAnswer(input, new AbortController().signal, undefined, context))
      .rejects.toMatchObject({ code: 'PROVIDER_RESPONSE_INVALID' });
  });

  it('normalizes only the shallow grounded answer fields and rejects extra provider fields', () => {
    const providerAnswer = { text: 'A grounded statement.', citationRefs: ['31111111-1111-4111-8111-111111111111'] };
    expect(normalizeCompanionReadProviderAnswer(providerAnswer)).toEqual({
      blocks: [{ text: providerAnswer.text, evidence: 'GROUNDED', citationRefs: providerAnswer.citationRefs }],
      groundingStatus: 'GROUNDED',
    });
    expect(normalizeCompanionReadProviderAnswer({ ...providerAnswer, sourceTitle: 'untrusted' })).toBeUndefined();
  });

  it.each([
    { passageAvailable: true, groundingStatus: 'GROUNDED' },
    { passageAvailable: false, groundingStatus: 'GROUNDED' },
    { passageAvailable: false, groundingStatus: 'GENERAL' },
  ] as const)('does not downgrade unsupported grounding to GENERAL (%o)', async ({ passageAvailable, groundingStatus }) => {
    const turnId = '80ca9a0c-3f03-4e08-aea8-ece79f82ab10';
    const validRef = '31111111-1111-4111-8111-111111111111';
    const input = { ...(request.input as any), passages: passageAvailable ? [{ refId: validRef,
      target: { kind: 'ITEM', itemId: 'skill.http' }, locator: 'item.summary', text: 'HTTP content', sourceIds: ['roadmap.http'],
      contentHash: 'b'.repeat(64), retrievedAt: '2026-10-31T00:00:00.000Z', access: 'PUBLIC', providerUseEligible: true }] : [],
      retrievalReason: passageAvailable ? 'MATCH' : 'NO_MATCH' };
    const capabilities = {
      getCapabilityProfile: async () => ({ enabled: true, provider: 'gemini', profileVersion: 'profile-v1', termsVersion: 'terms-v1', maxOutputTokens: 1000, model: 'gemini-3.5-flash-lite' }),
      submitCapability: async () => ({ status: 'SETTLED', usage: { inputTokens: 42, outputTokens: 6 }, result: {
        functionCall: { name: 'answer_learning', args: { groundingStatus, blocks: [{ text: 'HTTP has this property.',
          evidence: 'GROUNDED', citationRefs: ['31111111-1111-4111-8111-111111111112'] }] } },
        model: 'gemini-3.5-flash-lite', projectId: 'fixture-project',
      } }),
    };

    await expect(new AiCompanionProvider(capabilities as any).generateCompanionAnswer(input,
      new AbortController().signal, undefined, { actorId: 'learner-1', conversationId: 'f395a798-da34-4623-801c-6eca4166183c',
        turnId, requestId: deriveCompanionCapabilityRequestId('learner-1', turnId), turnRevision: 1 }))
      .rejects.toMatchObject({ code: 'PROVIDER_RESPONSE_INVALID' });
  });

  it('cleans a model answer that ends with leaked tool-argument structure', async () => {
    const turnId = '80ca9a0c-3f03-4e08-aea8-ece79f82ab10';
    const capabilities = {
      getCapabilityProfile: async () => ({ enabled: true, provider: 'gemini', profileVersion: 'profile-v1', termsVersion: 'terms-v1',
        maxOutputTokens: 1000, model: 'gemini-3.5-flash-lite' }),
      submitCapability: async () => ({ status: 'SETTLED', usage: { inputTokens: 42, outputTokens: 6 }, result: {
        functionCall: { name: 'answer_learning', args: { groundingStatus: 'GENERAL',
          blocks: [{ text: 'Here is the answer. "}],groundingStatus:', evidence: 'GENERAL', citationRefs: [] }] } },
      } }),
    };
    await expect(new AiCompanionProvider(capabilities as any).generateCompanionAnswer(request.input as any,
      new AbortController().signal, undefined, { actorId: 'learner-1', conversationId: 'f395a798-da34-4623-801c-6eca4166183c',
        turnId, requestId: deriveCompanionCapabilityRequestId('learner-1', turnId), turnRevision: 1 }))
      .resolves.toMatchObject({ answer: { blocks: [{ text: 'Here is the answer.' }] } });
  });

  it('cleans malformed terminal serialization on both answer paths without rewriting code examples', async () => {
    const turnId = '80ca9a0c-3f03-4e08-aea8-ece79f82ab10';
    const conversationId = 'f395a798-da34-4623-801c-6eca4166183c';
    const passageRef = '31111111-1111-4111-8111-111111111111';
    const malformedText = 'Here is the answer. "}],groundingStatus:';
    const codeText = 'const payload = { items: [1, 2], status: "ok" };\nconsole.log(payload.status);';
    const passage = { refId: passageRef, target: { kind: 'CONTEXT' as const,
      ref: { kind: 'SKILL_ROADMAP' as const, id: 'skill.javascript' }, fingerprint: 'a'.repeat(64) },
      locator: 'skill.summary', text: 'JavaScript fundamentals', contentHash: 'b'.repeat(64),
      retrievedAt: '2026-11-14T00:00:00.000Z', access: 'PUBLIC' as const, providerUseEligible: true as const };
    const readInput = { version: 1 as const, phase: 'SYNTHESIZE' as const,
      generation: { approvedProfile: { id: 'companion.default', version: 'profile-v1' }, query: 'Explain this JavaScript Skill',
        messages: [], passages: [passage], retrievalReason: 'MATCH' as const },
      displayedRefs: [{ kind: 'SKILL_ROADMAP' as const, id: 'skill.javascript' }], observations: [], allowedTools: [] };
    const initialAnswer = (text: string) => ({ groundingStatus: 'GENERAL',
      blocks: [{ text, evidence: 'GENERAL', citationRefs: [] }] });
    const readAnswer = (text: string) => ({ kind: 'ANSWER', answer: { groundingStatus: 'GROUNDED',
      blocks: [{ text, evidence: 'GROUNDED', citationRefs: [passageRef] }] } });
    const settled = (result: unknown) => ({ status: 'SETTLED', usage: { inputTokens: 42, outputTokens: 6 }, result: {
      ...result as object, model: 'gemini-3.5-flash-lite', projectId: 'fixture-project' } });
    const capabilities = {
      getCapabilityProfile: async () => ({ enabled: true, provider: 'gemini', profileVersion: 'profile-v1', termsVersion: 'terms-v1',
        maxOutputTokens: 1000, model: 'gemini-3.5-flash-lite' }),
      submitCapability: vi.fn()
        .mockResolvedValueOnce(settled({ functionCall: { name: 'answer_learning', args: initialAnswer(malformedText) } }))
        .mockResolvedValueOnce(settled({ decision: readAnswer(malformedText) }))
        .mockResolvedValueOnce(settled({ functionCall: { name: 'answer_learning', args: initialAnswer(codeText) } }))
        .mockResolvedValueOnce(settled({ decision: readAnswer(codeText) })),
    };
    const provider = new AiCompanionProvider(capabilities as any);
    const signal = new AbortController().signal;

    const initial = await provider.generateCompanionAnswer(request.input as any, signal, undefined, {
      actorId: 'learner-1', conversationId, turnId, requestId: deriveCompanionCapabilityRequestId('learner-1', turnId), turnRevision: 1,
    });
    expect(initial.answer.blocks[0]?.text).toBe('Here is the answer.');
    const read = await provider.generateReadDecision(readInput, signal, { actorId: 'learner-1', conversationId, turnId,
      requestId: deriveCompanionReadRequestId('learner-1', turnId, 'SYNTHESIZE'), turnRevision: 1,
      generation: 3, dataPolicy: 'GENERAL' });
    expect(read.decision.kind === 'ANSWER' && read.decision.answer.blocks[0]?.text).toBe('Here is the answer.');

    const initialCode = await provider.generateCompanionAnswer(request.input as any, signal, undefined, {
      actorId: 'learner-1', conversationId, turnId, requestId: deriveCompanionCapabilityRequestId('learner-1', turnId), turnRevision: 1,
    });
    expect(initialCode.answer.blocks[0]?.text).toBe(codeText);
    const readCode = await provider.generateReadDecision(readInput, signal, { actorId: 'learner-1', conversationId, turnId,
      requestId: deriveCompanionReadRequestId('learner-1', turnId, 'SYNTHESIZE'), turnRevision: 1,
      generation: 3, dataPolicy: 'GENERAL' });
    expect(readCode.decision).toEqual(readAnswer(codeText));
    expect(capabilities.submitCapability).toHaveBeenCalledTimes(4);
  });

  it('returns the model-selected personal-read tool as a typed server handoff', async () => {
    const turnId = '80ca9a0c-3f03-4e08-aea8-ece79f82ab10';
    const capabilities = {
      getCapabilityProfile: async () => ({ enabled: true, provider: 'gemini', profileVersion: 'profile-v1', termsVersion: 'terms-v1', maxOutputTokens: 1000, model: 'gemini-3.5-flash-lite' }),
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

  it('returns initial structured roadmap calls as the first-generation READ decision', async () => {
    const turnId = '80ca9a0c-3f03-4e08-aea8-ece79f82ab10';
    const calls = [{ name: 'search_owned_roadmaps', args: { query: 'Backend', itemQuery: 'Docker', status: 'ARCHIVED', limit: 10 } }];
    const providerCalls = [{ search_owned_roadmaps: calls[0].args }];
    const capabilities = {
      getCapabilityProfile: async () => ({ enabled: true, provider: 'gemini', profileVersion: 'profile-v1', termsVersion: 'terms-v1', maxOutputTokens: 1000, model: 'gemini-3.5-flash-lite' }),
      submitCapability: vi.fn(async () => ({ status: 'SETTLED', usage: { inputTokens: 42, outputTokens: 6 }, result: {
        functionCall: { name: 'read_roadmaps', args: { calls: providerCalls } }, model: 'gemini-3.5-flash-lite', projectId: 'fixture-project',
      } })),
    };

    const result = await new AiCompanionProvider(capabilities as any).generateCompanionAnswer(request.input as any, new AbortController().signal, undefined, {
      actorId: 'learner-1', conversationId: 'f395a798-da34-4623-801c-6eca4166183c', turnId,
      requestId: deriveCompanionCapabilityRequestId('learner-1', turnId), turnRevision: 1,
    });

    expect(result.actionDecision).toEqual({ kind: 'READ', calls });
    expect(companionGenerationResultSchema.safeParse(result).success).toBe(true);
    expect(capabilities.submitCapability).toHaveBeenCalledOnce();
  });

  it('reads a settled backup read decision by its original request ID', async () => {
    const requestId = '11111111-1111-4111-8111-111111111111';
    const decision = { kind: 'STOP', reason: 'INSUFFICIENT_EVIDENCE' };
    const capabilities = { getCapabilityRequest: vi.fn(async () => ({ status: 'SETTLED',
      usage: { inputTokens: 12, outputTokens: 6 }, result: { decision, model: 'fixture-openrouter' } })) };

    const result = await new AiCompanionProvider(capabilities as any).lookupBackupReadRequest(requestId);

    expect(capabilities.getCapabilityRequest).toHaveBeenCalledWith('ai-service', 'companion-text', requestId, ['ai:companion:use']);
    expect(result).toEqual({ state: 'SETTLED', result: { decision, usage: { inputTokens: 12, outputTokens: 6 },
      dispatch: { provider: 'groq', model: 'fixture-openrouter', state: 'SENT' } } });
  });

  it('records bounded routing requirements and returns REQUEST_ADVANCED as a strict control result', async () => {
    const turnId = '80ca9a0c-3f03-4e08-aea8-ece79f82ab10';
    const capabilities = {
      getCapabilityProfile: vi.fn(async () => ({ enabled: true, provider: 'gemini', agentRoutingEnabled: true, profileVersion: 'profile-v1',
        termsVersion: 'terms-v1', maxOutputTokens: 1000, model: 'gemini-3.5-flash-lite' })),
      submitCapability: vi.fn(async (_caller: string, _routedRequest: unknown) => ({
        status: 'SETTLED', usage: { inputTokens: 42, outputTokens: 6 }, result: {
          functionCall: { name: 'request_advanced', args: { reason: 'MULTI_CONSTRAINT_REASONING' } },
          model: 'gemini-3.5-flash-lite', projectId: 'fixture-project',
        },
      })),
    };
    const provider = new AiCompanionProvider(capabilities as any);
    expect(companionAdvancedRequestArgsSchema.safeParse({ reason: 'MULTI_CONSTRAINT_REASONING' }).success).toBe(true);
    expect(resolveAgentRouting(deriveAgentRoutingRequirements('COMPANION_INITIAL', 'companion.generation.v1', request.input)))
      .toMatchObject({ group: 'LIGHTWEIGHT' });
    const result = await provider.generateCompanionAnswer(request.input as any, new AbortController().signal, undefined, {
      actorId: 'learner-1', conversationId: 'f395a798-da34-4623-801c-6eca4166183c', turnId,
      requestId: deriveCompanionCapabilityRequestId('learner-1', turnId), turnRevision: 1,
    });

    expect(result).toMatchObject({ kind: 'REQUEST_ADVANCED', reason: 'MULTI_CONSTRAINT_REASONING',
      usage: { inputTokens: 42, outputTokens: 6 }, dispatch: { provider: 'gemini', state: 'SENT' } });
    const submitted = capabilities.submitCapability.mock.calls[0]?.[1] as AiCapabilityRequest;
    expect(submitted.routingRequirements).toEqual(deriveAgentRoutingRequirements('COMPANION_INITIAL', 'companion.generation.v1', submitted.input));
  });

  it('rejects extra fields in the REQUEST_ADVANCED tool arguments', async () => {
    const turnId = '80ca9a0c-3f03-4e08-aea8-ece79f82ab10';
    const capabilities = {
      getCapabilityProfile: async () => ({ enabled: true, provider: 'gemini', agentRoutingEnabled: true, profileVersion: 'profile-v1',
        termsVersion: 'terms-v1', maxOutputTokens: 1000, model: 'gemini-3.5-flash-lite' }),
      submitCapability: async () => ({ status: 'SETTLED', usage: { inputTokens: 42, outputTokens: 6 }, result: {
        functionCall: { name: 'request_advanced', args: { reason: 'MULTI_CONSTRAINT_REASONING', note: 'ignored fields are rejected' } },
        model: 'gemini-3.5-flash-lite', projectId: 'fixture-project',
      } }),
    };

    await expect(new AiCompanionProvider(capabilities as any).generateCompanionAnswer(request.input as any,
      new AbortController().signal, undefined, { actorId: 'learner-1', conversationId: 'f395a798-da34-4623-801c-6eca4166183c',
        turnId, requestId: deriveCompanionCapabilityRequestId('learner-1', turnId), turnRevision: 1 }))
      .rejects.toMatchObject({ code: 'PROVIDER_RESPONSE_INVALID' });
  });

  it('continues to decode a stored flattened read call', async () => {
    const turnId = '80ca9a0c-3f03-4e08-aea8-ece79f82ab10';
    const capabilities = {
      getCapabilityProfile: async () => ({ enabled: true, provider: 'gemini', profileVersion: 'profile-v1', termsVersion: 'terms-v1', maxOutputTokens: 1000, model: 'gemini-3.5-flash-lite' }),
      submitCapability: vi.fn(async () => ({ status: 'SETTLED', usage: { inputTokens: 42, outputTokens: 6 }, result: {
        functionCall: { name: 'read_roadmaps', args: { calls: [{ name: 'search_owned_roadmaps', query: 'Backend' }] } },
        model: 'gemini-3.5-flash-lite', projectId: 'fixture-project',
      } })),
    };

    const result = await new AiCompanionProvider(capabilities as any).generateCompanionAnswer(request.input as any,
      new AbortController().signal, undefined, { actorId: 'learner-1', conversationId: 'f395a798-da34-4623-801c-6eca4166183c',
        turnId, requestId: deriveCompanionCapabilityRequestId('learner-1', turnId), turnRevision: 1 } );

    expect(result.actionDecision).toEqual({ kind: 'READ', calls: [{ name: 'search_owned_roadmaps', args: {
      query: 'Backend', status: 'ACTIVE', limit: 10,
    } }] });
  });

  it('continues to reject a legacy owned read call with a public-only kind field', async () => {
    const turnId = '80ca9a0c-3f03-4e08-aea8-ece79f82ab10';
    const capabilities = {
      getCapabilityProfile: async () => ({ enabled: true, provider: 'gemini', profileVersion: 'profile-v1', termsVersion: 'terms-v1', maxOutputTokens: 1000, model: 'gemini-3.5-flash-lite' }),
      submitCapability: vi.fn(async () => ({ status: 'SETTLED', usage: { inputTokens: 42, outputTokens: 6 }, result: {
        functionCall: { name: 'read_roadmaps', args: { calls: [{ name: 'search_owned_roadmaps', kind: 'SKILL_BASED', query: 'Docker' }] } },
        model: 'gemini-3.5-flash-lite', projectId: 'fixture-project',
      } })),
    };

    await expect(new AiCompanionProvider(capabilities as any).generateCompanionAnswer(request.input as any,
      new AbortController().signal, undefined, { actorId: 'learner-1', conversationId: 'f395a798-da34-4623-801c-6eca4166183c',
        turnId, requestId: deriveCompanionCapabilityRequestId('learner-1', turnId), turnRevision: 1 }))
      .rejects.toMatchObject({ code: 'PROVIDER_RESPONSE_INVALID' });
    expect(capabilities.submitCapability).toHaveBeenCalledOnce();
  });

  it('consumes the validated decision stored by the capability registry', async () => {
    const turnId = '80ca9a0c-3f03-4e08-aea8-ece79f82ab10';
    const input = {
      version: 1 as const, phase: 'DECIDE' as const,
      generation: { approvedProfile: { id: 'companion.default', version: 'profile-v1' }, query: 'Java',
        messages: [], passages: [], retrievalReason: 'NO_MATCH' as const },
      displayedRefs: [], observations: [], allowedTools: ['search_public_roadmaps' as const],
    };
    const decision = { kind: 'READ' as const, calls: [{ name: 'search_public_roadmaps' as const, args: { query: 'Java', limit: 8 } }] };
    const capabilities = {
      getCapabilityProfile: async () => ({ enabled: true, provider: 'deepseek', agentRoutingEnabled: true, profileVersion: 'profile-v1', termsVersion: 'terms-v1', maxOutputTokens: 1000, model: 'deepseek-v4-flash' }),
      submitCapability: vi.fn(async (_caller: string, _routedRequest: unknown) => ({ status: 'SETTLED', usage: { inputTokens: 42, outputTokens: 6 }, result: {
        decision, model: 'deepseek-v4-flash', projectId: 'fixture-project',
      } })),
    };

    const result = await new AiCompanionProvider(capabilities as any).generateReadDecision(input, new AbortController().signal, {
      actorId: 'learner-1', conversationId: 'f395a798-da34-4623-801c-6eca4166183c', turnId,
      requestId: deriveCompanionReadRequestId('learner-1', turnId, 'DECIDE'), turnRevision: 1, generation: 1, dataPolicy: 'GENERAL',
    });

    expect(result.decision).toEqual(decision);
    expect(result.dispatch).toMatchObject({ provider: 'deepseek', model: 'deepseek-v4-flash', state: 'SENT' });
    expect(capabilities.submitCapability).toHaveBeenCalledOnce();
    const submitted = capabilities.submitCapability.mock.calls[0]?.[1] as AiCapabilityRequest;
    expect(submitted.routingRequirements).toEqual(deriveAgentRoutingRequirements('COMPANION_READ', 'companion.read.v1', submitted.input));
  });

  it.each([
    [{ search_public_roadmaps: { itemQuery: 'Docker', limit: 10 } }],
    [
      { search_public_roadmaps: { query: 'Java', limit: 10 } },
      { search_owned_roadmaps: { query: 'Backend', limit: 10 } },
      { read_public_roadmap: { roadmapId: 'roadmap.backend', limit: 10 } },
    ],
  ])('rejects invalid or over-budget initial read calls before a server handoff', async (calls) => {
    const turnId = '80ca9a0c-3f03-4e08-aea8-ece79f82ab10';
    const capabilities = {
      getCapabilityProfile: async () => ({ enabled: true, provider: 'gemini', profileVersion: 'profile-v1', termsVersion: 'terms-v1', maxOutputTokens: 1000, model: 'gemini-3.5-flash-lite' }),
      submitCapability: vi.fn(async () => ({ status: 'SETTLED', usage: { inputTokens: 42, outputTokens: 6 }, result: {
        functionCall: { name: 'read_roadmaps', args: { calls } }, model: 'gemini-3.5-flash-lite', projectId: 'fixture-project',
      } })),
    };

    await expect(new AiCompanionProvider(capabilities as any).generateCompanionAnswer(request.input as any,
      new AbortController().signal, undefined, { actorId: 'learner-1', conversationId: 'f395a798-da34-4623-801c-6eca4166183c',
        turnId, requestId: deriveCompanionCapabilityRequestId('learner-1', turnId), turnRevision: 1 }))
      .rejects.toMatchObject({ code: 'PROVIDER_RESPONSE_INVALID' });
    expect(capabilities.submitCapability).toHaveBeenCalledOnce();
  });

  it('keeps a failed Companion request uncertain unless the central GENERATE journal proves NOT_SENT', async () => {
    const turnId = '80ca9a0c-3f03-4e08-aea8-ece79f82ab10';
    const capabilities = {
      getCapabilityProfile: async () => ({ enabled: true, provider: 'gemini', profileVersion: 'profile-v1', termsVersion: 'terms-v1', maxOutputTokens: 1000 }),
      submitCapability: async () => ({ status: 'FAILED', reason: 'INVALID_INPUT' }),
      getUsageProjection: async () => ({ attemptIds: ['attempt-1'], reservedUsdMicros: '0', actualUsdMicros: '0', generateDispatchState: 'UNKNOWN' }),
    };

    await expect(new AiCompanionProvider(capabilities as any).generateCompanionAnswer(request.input as any, new AbortController().signal, undefined, {
      actorId: 'learner-1', conversationId: 'f395a798-da34-4623-801c-6eca4166183c', turnId,
      requestId: deriveCompanionCapabilityRequestId('learner-1', turnId), turnRevision: 1,
    })).rejects.toMatchObject({ code: 'UNAVAILABLE', notDispatched: false });
  });

  it('uses the shared run certainty before falling back to the legacy usage lookup', async () => {
    const turnId = '80ca9a0c-3f03-4e08-aea8-ece79f82ab10';
    const capabilities = {
      getCapabilityProfile: async () => ({ enabled: true, provider: 'gemini', profileVersion: 'profile-v1', termsVersion: 'terms-v1', maxOutputTokens: 1000 }),
      submitCapability: async () => ({ status: 'FAILED', reason: 'INVALID_INPUT', harness: {
        version: 1, runId: '80ca9a0c-3f03-4e08-aea8-ece79f82ab10', requestId: '80ca9a0c-3f03-4e08-aea8-ece79f82ab10',
        phase: 'PROVIDER', state: 'FAILED', availability: 'UNAVAILABLE', dispatchCertainty: 'NOT_SENT', resultStatus: 'FAILED',
      } }),
      getUsageProjection: vi.fn(async () => ({ attemptIds: [], reservedUsdMicros: '0', actualUsdMicros: '0', generateDispatchState: 'UNKNOWN' })),
    };

    await expect(new AiCompanionProvider(capabilities as any).generateCompanionAnswer(request.input as any,
      new AbortController().signal, undefined, { actorId: 'learner-1', conversationId: 'f395a798-da34-4623-801c-6eca4166183c',
        turnId, requestId: deriveCompanionCapabilityRequestId('learner-1', turnId), turnRevision: 1 }))
      .rejects.toMatchObject({ code: 'UNAVAILABLE', notDispatched: true });
    expect(capabilities.getUsageProjection).not.toHaveBeenCalled();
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
      getCapabilityProfile: async () => ({ enabled: true, provider: 'gemini', profileVersion: 'profile-v1', termsVersion: 'terms-v1', maxOutputTokens: 1000, model: 'gemini-3.5-flash-lite' }),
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
      getCapabilityProfile: async () => ({ enabled: true, provider: 'gemini', profileVersion: 'profile-v1', termsVersion: 'terms-v1', maxOutputTokens: 1000, model: 'gemini-3.5-flash-lite' }),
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
      getCapabilityProfile: async () => ({ enabled: true, provider: 'gemini', profileVersion: 'profile-v1', termsVersion: 'terms-v1', maxOutputTokens: 1000, model: 'gemini-3.5-flash-lite' }),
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
      getCapabilityProfile: async () => ({ enabled: true, provider: 'gemini', profileVersion: 'profile-v1', termsVersion: 'terms-v1', maxOutputTokens: 1000, model: 'gemini-3.5-flash-lite' }),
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
      getCapabilityProfile: async () => ({ enabled: true, provider: 'gemini', profileVersion: 'profile-v1', termsVersion: 'terms-v1', maxOutputTokens: 1000, model: 'gemini-3.5-flash-lite' }),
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
      getCapabilityProfile: async () => ({ enabled: true, provider: 'gemini', profileVersion: 'profile-v1', termsVersion: 'terms-v1', maxOutputTokens: 1000, model: 'gemini-3.5-flash-lite' }),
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

  it('instructs general Q&A follow-ups with empty passages to answer directly as GENERAL instead of INSUFFICIENT_EVIDENCE', () => {
    const followUpRequest: AiCapabilityRequest = {
      ...request,
      input: {
        approvedProfile: { id: 'companion.default', version: 'profile-v1' },
        query: 'Nếu đặt điều kiện lọc trong WHERE so với ON của LEFT JOIN thì khác nhau thế nào?',
        messages: [
          { role: 'user', text: 'Giải thích INNER JOIN và LEFT JOIN với bảng customers và orders.' },
          { role: 'assistant', text: 'INNER JOIN lấy phần khớp; LEFT JOIN giữ toàn bộ customers.' },
        ],
        passages: [],
        retrievalReason: 'NO_MATCH',
      },
    };
    const prepared = new AiProviderRegistry().prepare(followUpRequest, {
      model: 'gemini-3.5-flash-lite', maxOutputTokens: 3000, maxPromptBytes: 36_000, maxInputTokens: 12_000,
    } as any);
    const body = JSON.parse(prepared.generationBody);
    const sysText = String(body.systemInstruction?.parts?.[0]?.text ?? '');

    expect(sysText).toContain('When passages are empty');
    expect(sysText).toContain('follow-up');
    expect(sysText).toContain('ordinal or demonstrative follow-ups');
    expect(sysText).toContain('groundingStatus "GENERAL"');
    expect(sysText).not.toContain('Companion supports Q&A and public Catalog lookup only');
  });

  it('compacts companion.read.v1 prompts with 10 scope-rich candidates and 2 passages to stay within 16KiB maxPromptBytes', () => {
    const fingerprint = 'a'.repeat(64);
    const heavyCandidates = Array.from({ length: 10 }, (_, idx) => ({
      id: `roadmap.skill-${idx}`,
      type: 'PUBLIC_ROADMAP' as const,
      scope: 'PUBLIC' as const,
      kind: 'SKILL_BASED' as const,
      title: `Skill Roadmap ${idx}`,
      status: 'PREVIEW' as const,
      revisionOrFingerprint: fingerprint,
      matchedItems: Array.from({ length: 6 }, (_, itemIdx) => ({
        itemRef: { kind: 'ITEM' as const, id: `item-${idx}-${itemIdx}` },
        title: `Matched Item Title ${idx}-${itemIdx}`,
        matchBasis: 'TITLE' as const,
      })),
      roadmapScope: {
        audience: 'Người học lập trình cần nền tảng thực hành chuẩn hóa trong hệ thống NexEdu.',
        inScope: Array.from({ length: 5 }, (_, k) => `Phạm vi nội dung chính số ${k} cho lộ trình ${idx}`),
        outOfScope: Array.from({ length: 4 }, (_, k) => `Ngoài phạm vi số ${k} cho lộ trình ${idx}`),
        entryAssumptions: ['Biết sử dụng máy tính cơ bản và đọc tài liệu kỹ thuật.'],
        outcomes: Array.from({ length: 10 }, (_, k) => `Mục tiêu đầu ra chi tiết số ${k} cho lộ trình ${idx}`),
      },
      links: [{ type: 'FURTHER_LEARNING' as const, targetRoadmapId: 'roadmap.postgresql', label: 'Học sâu hơn về PostgreSQL' }],
    }));

    const refineReq: AiCapabilityRequest = {
      ...request,
      inputSchema: 'companion.read.v1',
      input: companionReadDecisionInputV1Schema.parse({
        version: 1,
        phase: 'REFINE',
        generation: {
          approvedProfile: { id: 'companion.default', version: 'profile-v1' },
          query: 'So sánh lộ trình SQL và PostgreSQL',
          messages: [],
          passages: [],
          retrievalReason: 'NO_MATCH',
          readView: {
            version: 1,
            searchCapability: 'search_public_roadmaps',
            queryFingerprint: fingerprint,
            candidates: heavyCandidates,
            complete: true,
          },
        },
        displayedRefs: heavyCandidates.map(c => ({ kind: 'SKILL_ROADMAP' as const, id: c.id })),
        observations: [],
        allowedTools: ['read_public_roadmap'],
      }),
    };

    const preparedRefine = new AiProviderRegistry().prepare(refineReq, {
      model: 'gemini-3.5-flash-lite', maxOutputTokens: 3000, maxPromptBytes: COMPANION_BOUNDS.requestBytes, maxInputTokens: 12_000,
    } as any);
    expect(Buffer.byteLength(preparedRefine.generationBody, 'utf8')).toBeLessThanOrEqual(COMPANION_BOUNDS.requestBytes);

    const requestedRefs = heavyCandidates.slice(0, 2).map(({ id }) => ({ kind: 'SKILL_ROADMAP' as const, id }));
    const synthReq: AiCapabilityRequest = {
      ...refineReq,
      input: companionReadDecisionInputV1Schema.parse({
        ...(refineReq.input as any),
        phase: 'SYNTHESIZE',
        requestedRefs,
        allowedTools: [],
        generation: {
          ...(refineReq.input as any).generation,
          retrievalReason: 'MATCH',
          passages: [
            {
              refId: '11111111-1111-4111-8111-111111111111',
              target: { kind: 'CONTEXT', ref: { kind: 'SKILL_ROADMAP', id: 'roadmap.skill-0' }, fingerprint },
              locator: 'roadmap.read',
              text: 'Nội dung lộ trình 1. '.repeat(180),
              contentHash: fingerprint,
              retrievedAt: '2026-11-21T00:00:00.000Z',
              access: 'PUBLIC',
              providerUseEligible: true,
            },
            {
              refId: '22222222-2222-4222-8222-222222222222',
              target: { kind: 'CONTEXT', ref: { kind: 'SKILL_ROADMAP', id: 'roadmap.skill-1' }, fingerprint },
              locator: 'roadmap.read',
              text: 'Nội dung lộ trình 2. '.repeat(180),
              contentHash: fingerprint,
              retrievedAt: '2026-11-21T00:00:00.000Z',
              access: 'PUBLIC',
              providerUseEligible: true,
            },
          ],
        },
      }),
    };
    const preparedSynth = new AiProviderRegistry().prepare(synthReq, {
      model: 'gemini-3.5-flash-lite', maxOutputTokens: 3000, maxPromptBytes: COMPANION_BOUNDS.requestBytes, maxInputTokens: 12_000,
    } as any);
    expect(Buffer.byteLength(preparedSynth.generationBody, 'utf8')).toBeLessThanOrEqual(COMPANION_BOUNDS.requestBytes);
    expect(Buffer.byteLength(preparedSynth.countTokensBody, 'utf8')).toBeLessThanOrEqual(COMPANION_BOUNDS.requestBytes);
    expect(Buffer.byteLength(JSON.stringify(synthReq.input), 'utf8')).toBeGreaterThan(COMPANION_BOUNDS.requestBytes);
    const prompt = JSON.parse(JSON.parse(preparedSynth.generationBody).contents[0].parts[0].text);
    expect(prompt.requestedRefs).toEqual(requestedRefs);
    expect(prompt.generation.passages).toMatchObject([
      { refId: '11111111-1111-4111-8111-111111111111', target: { kind: 'CONTEXT', ref: requestedRefs[0] }, text: expect.any(String) },
      { refId: '22222222-2222-4222-8222-222222222222', target: { kind: 'CONTEXT', ref: requestedRefs[1] }, text: expect.any(String) },
    ]);
  });

  it('submits a capability request without a caller-selected Gemini model', async () => {
    const turnId = '80ca9a0c-3f03-4e08-aea8-ece79f82ab10';
    const requestId = deriveCompanionCapabilityRequestId('learner-1', turnId);
    const capabilities = {
      getCapabilityProfile: async () => ({
        enabled: true, provider: 'gemini', profileVersion: 'profile-v1', termsVersion: 'terms-v1', maxOutputTokens: 1000, model: 'gemini-3.5-flash-lite',
      }),
      submitCapability: vi.fn(async () => ({
        status: 'SETTLED',
        usage: { inputTokens: 20, outputTokens: 10 },
        result: {
          functionCall: { name: 'answer_learning', args: { blocks: [{ text: 'Hydrogen answer', evidence: 'GENERAL', citationRefs: [] }] } },
          model: 'gemini-4-hydrogen',
          projectId: 'fixture-project',
        },
      })),
    };

    const result = await new AiCompanionProvider(capabilities as any).generateCompanionAnswer(
      request.input as any,
      new AbortController().signal,
      undefined,
      {
        actorId: 'learner-1',
        conversationId: 'f395a798-da34-4623-801c-6eca4166183c',
        turnId,
        requestId,
        turnRevision: 1,
      },
    );

    expect(result.dispatch).toMatchObject({ provider: 'gemini', model: 'gemini-4-hydrogen', state: 'SENT' });
    expect(capabilities.submitCapability).toHaveBeenCalledOnce();
    const submitted = capabilities.submitCapability.mock.calls[0]?.[1] as AiCapabilityRequest;
    expect(submitted.requestId).toBe(requestId);
    expect(submitted.options).not.toHaveProperty('preferredModel');
  });

  it('preserves DeepSeek as the selected capability provider in dispatch evidence', async () => {
    const turnId = '80ca9a0c-3f03-4e08-aea8-ece79f82ab10';
    const capabilities = {
      getCapabilityProfile: async () => ({ enabled: true,provider: 'gemini',  provider: 'deepseek', profileVersion: 'profile-v1',
        termsVersion: 'terms-v1', maxOutputTokens: 1000, model: 'deepseek-v4-flash' }),
      submitCapability: async () => ({ status: 'SETTLED', usage: { inputTokens: 20, outputTokens: 10 }, result: {
        functionCall: { name: 'answer_learning', args: { blocks: [{ text: 'A grounded answer.', evidence: 'GENERAL', citationRefs: [] }] } },
        model: 'deepseek-v4-flash',
      } }),
    };
    const result = await new AiCompanionProvider(capabilities as any).generateCompanionAnswer(
      request.input as any, new AbortController().signal, undefined, {
        actorId: 'learner-1', conversationId: turnId, turnId,
        requestId: deriveCompanionCapabilityRequestId('learner-1', turnId), turnRevision: 1,
      },
    );

    expect(result.dispatch).toMatchObject({ provider: 'deepseek', model: 'deepseek-v4-flash', state: 'SENT' });
  });

  it('rejects a settled response when the capability provider identity is unknown', async () => {
    const turnId = '80ca9a0c-3f03-4e08-aea8-ece79f82ab10';
    const provider = new AiCompanionProvider({
      getCapabilityProfile: async () => ({ enabled: true,provider: 'gemini',  provider: 'future-provider', profileVersion: 'profile-v1',
        termsVersion: 'terms-v1', maxOutputTokens: 1000, model: 'future-model' }),
      submitCapability: async () => ({ status: 'SETTLED', usage: { inputTokens: 20, outputTokens: 10 }, result: {
        functionCall: { name: 'answer_learning', args: { blocks: [{ text: 'A grounded answer.', evidence: 'GENERAL', citationRefs: [] }] } },
        model: 'future-model',
      } }),
    } as any);

    await expect(provider.generateCompanionAnswer(request.input as any, new AbortController().signal, undefined, {
      actorId: 'learner-1', conversationId: turnId, turnId,
      requestId: deriveCompanionCapabilityRequestId('learner-1', turnId), turnRevision: 1,
    })).rejects.toMatchObject({ code: 'PROVIDER_RESPONSE_INVALID' });
  });

  it('rejects a backup identity that differs from its current consent profile', async () => {
    const turnId = 'f395a798-da34-4623-801c-6eca4166183c';
    const profileVersion = `deepseek-backup-v1@${'b'.repeat(32)}`;
    const provider = new AiCompanionProvider({
      getCapabilityProfile: async () => ({ enabled: false,provider: 'gemini',  provider: 'gemini', profileVersion: 'profile-v1',
        termsVersion: 'terms-v1', maxOutputTokens: 1000 }),
      getBackupConsentProfile: async () => ({ provider: 'groq', profileVersion,
        termsVersion: 'groq-zdr-general-v1', disclosure: 'Backup' }),
      submitBackupCapability: async () => ({ status: 'SETTLED', usage: { inputTokens: 20, outputTokens: 10 }, result: {
        functionCall: { name: 'answer_learning', args: { blocks: [{ text: 'A grounded answer.', evidence: 'GENERAL', citationRefs: [] }] } },
        model: 'deepseek-v4-flash',
      } }),
    } as any);

    await expect(provider.generateCompanionAnswer(request.input as any, new AbortController().signal, undefined, {
      actorId: 'learner-1', conversationId: turnId, turnId,
      requestId: deriveFallbackCapabilityRequestId('COMPANION', turnId, 'INITIAL', 1), turnRevision: 2,
      provider: 'deepseek', backupConsent: { accepted: true, profileVersion, termsVersion: 'groq-zdr-general-v1' },
    } as any)).rejects.toMatchObject({ code: 'POLICY_MISMATCH' });
  });

  it('uses the shared backup route for Groq-bound Companion work', async () => {
    vi.stubEnv('NODE_ENV', 'development');
    vi.stubEnv('NEXEDU_AI_HYDROGEN_ROUTING', 'true');
    const turnId = 'f395a798-da34-4623-801c-6eca4166183c';
    const profileVersion = `groq-backup-v2@${'a'.repeat(32)}`;
    const submitBackupCapability = vi.fn(async () => ({ status: 'SETTLED', usage: { inputTokens: 20, outputTokens: 10 },
      result: { functionCall: { name: 'answer_learning', args: { blocks: [{ text: 'A grounded answer.', evidence: 'GENERAL', citationRefs: [] }] } },
        model: 'openai/gpt-oss-120b' } }));
    const provider = new AiCompanionProvider({
      getCapabilityProfile: async () => ({ enabled: false, provider: 'gemini', profileVersion: 'profile-v1', termsVersion: 'terms-v1', maxOutputTokens: 1000 }),
      getBackupConsentProfile: async () => ({ profileVersion, termsVersion: 'groq-terms-v2', disclosure: 'Backup' }),
      submitBackupCapability,
    } as any);
    const result = await provider.generateCompanionAnswer(request.input as any, new AbortController().signal, undefined, {
      actorId: 'learner-1', conversationId: turnId, turnId,
      requestId: deriveFallbackCapabilityRequestId('COMPANION', turnId, 'INITIAL', 1), turnRevision: 2,
      provider: 'groq', backupConsent: { accepted: true, profileVersion, termsVersion: 'groq-terms-v2' },
    });

    expect(submitBackupCapability).toHaveBeenCalledOnce();
    expect(result.dispatch).toMatchObject({ provider: 'groq', model: 'openai/gpt-oss-120b', state: 'SENT' });
  });

  it('projects delegate_research from capability registry only when delegationOptions is enabled', () => {
    const registry = new AiProviderRegistry();
    const withDelegation: AiCapabilityRequest = {
      ...request,
      input: {
        ...(request.input as Record<string, unknown>),
        delegationOptions: {
          enabled: true,
          availableCapabilities: ['research.advisor'],
          observedContextRefs: [{ id: 'ctx-roadmap-1', type: 'PUBLIC_ROADMAP', title: 'Backend Developer' }],
        },
      },
    };
    const prepared = registry.prepare(withDelegation, {
      model: 'gemini-3.5-flash-lite', maxOutputTokens: 1000, maxPromptBytes: 24_000, maxInputTokens: 12_000,
    } as any);
    const body = JSON.parse(prepared.generationBody);
    const names = body.toolConfig.functionCallingConfig.allowedFunctionNames;
    expect(names).toEqual(['answer_learning', 'delegate_research', 'clarify_intent', 'report_unsupported']);
    const system = body.systemInstruction.parts.map((part: { text: string }) => part.text).join('\n');
    expect(system).not.toContain('Companion supports Q&A and public Catalog lookup only');
    expect(system).toContain('exact same language as the learner');
    expect(system).toContain('delegate_research takes precedence');
    expect(system).toContain('explicit request to check official documentation');
    expect(system).toContain('Follow-up priority applies to the current message');
    expect(system).toContain('clarify_intent');
    const decisionOrder = [
      system.indexOf('1) report_unsupported'),
      system.indexOf('2) clarify_intent'),
      system.indexOf('3) delegate_research'),
      system.indexOf('4) answer_learning'),
    ];
    expect(decisionOrder.every((position) => position >= 0)).toBe(true);
    expect(decisionOrder).toEqual([...decisionOrder].sort((a, b) => a - b));
    expect(prepared.allowedCompanionFunctionNames).toEqual(['answer_learning', 'delegate_research', 'clarify_intent', 'report_unsupported']);
    const decl = body.tools[0].functionDeclarations.find((d: { name: string }) => d.name === 'delegate_research');
    expect(decl).toBeDefined();
    expect(decl.parameters.properties.contextRefIds.items.enum).toEqual(['ctx-roadmap-1']);
    expect(decl.parameters.properties.actorId).toBeUndefined();
    expect(decl.parameters.properties.consent).toBeUndefined();
  });

  it('normalizes valid delegate_research tool calls into DELEGATE_RESEARCH and rejects forged contextRefIds or authority fields', async () => {
    const turnId = 'f395a798-da34-4623-801c-6eca4166183c';
    const baseInput = {
      ...(request.input as Record<string, unknown>),
      delegationOptions: {
        enabled: true as const,
        availableCapabilities: ['research.advisor' as const],
        observedContextRefs: [{ id: 'ctx-roadmap-1', type: 'PUBLIC_ROADMAP' as const, title: 'Backend Developer' }],
      },
    };
    const makeProvider = (args: Record<string, unknown>) => new AiCompanionProvider({
      getCapabilityProfile: async () => ({
        enabled: true, provider: 'gemini', model: 'gemini-3.5-flash-lite',
        profileVersion: 'profile-v1', termsVersion: 'terms-v1', maxOutputTokens: 1000,
      }),
      submitCapability: async () => ({
        status: 'SETTLED',
        usage: { inputTokens: 45, outputTokens: 30 },
        result: { functionCall: { name: 'delegate_research', args }, model: 'gemini-3.5-flash-lite' },
      }),
    } as any);

    const ctx = {
      actorId: 'learner-1', conversationId: turnId, turnId,
      requestId: deriveCompanionCapabilityRequestId('learner-1', turnId), turnRevision: 1,
    };

    const valid = await makeProvider({
      goal: 'Nghiên cứu kiến trúc backend cho nền tảng học TOEIC và so sánh NestJS với Go.',
      deliverable: 'TECH_RESEARCH_REPORT',
      language: 'vi',
      focusQuestions: ['So sánh hiệu năng và độ dễ bảo trì?'],
      contextRefIds: ['ctx-roadmap-1'],
    }).generateCompanionAnswer(baseInput as any, new AbortController().signal, undefined, ctx);

    expect(valid.kind).toBeUndefined();
    if ('actionDecision' in valid) {
      expect(valid.actionDecision).toEqual({
        kind: 'DELEGATE_RESEARCH',
        capability: 'research.advisor',
        capabilityVersion: 1,
        goal: 'Nghiên cứu kiến trúc backend cho nền tảng học TOEIC và so sánh NestJS với Go.',
        deliverable: 'TECH_RESEARCH_REPORT',
        language: 'vi',
        focusQuestions: ['So sánh hiệu năng và độ dễ bảo trì?'],
        contextRefIds: ['ctx-roadmap-1'],
      });
    }

    // Forged unobserved contextRefId must fail
    await expect(makeProvider({
      goal: 'Nghiên cứu kiến trúc backend TOEIC.',
      contextRefIds: ['forged-ref-999'],
    }).generateCompanionAnswer(baseInput as any, new AbortController().signal, undefined, ctx))
      .rejects.toMatchObject({ code: 'PROVIDER_RESPONSE_INVALID' });

    // Model-supplied actorId/consent must fail
    await expect(makeProvider({
      goal: 'Nghiên cứu kiến trúc backend TOEIC.',
      actorId: 'learner-2',
    }).generateCompanionAnswer(baseInput as any, new AbortController().signal, undefined, ctx))
      .rejects.toMatchObject({ code: 'PROVIDER_RESPONSE_INVALID' });

    // Disallowed when delegationOptions is absent
    await expect(makeProvider({
      goal: 'Nghiên cứu kiến trúc backend TOEIC.',
    }).generateCompanionAnswer(request.input as any, new AbortController().signal, undefined, ctx))
      .rejects.toMatchObject({ code: 'PROVIDER_RESPONSE_INVALID' });
  });
});
