import { describe, expect, it } from 'vitest';
import { compactOperatorCheckpoint, normalizeOptionalFields, operatorFunctionDeclarations, parseGeminiFunctionCallEnvelope } from '../../../src/agent-core/tools/operator-provider-protocol.js';
import { getCapabilityDefinitions, parseOperatorProviderCall, projectProviderSchema } from '../../../src/agent-core/tools/capability-definitions.js';

describe('AI-local Operator Gemini protocol', () => {
  it('projects Operator declarations from the executor capability schemas', () => {
    const definitions = getCapabilityDefinitions('OPERATOR');
    expect(operatorFunctionDeclarations.map(({ name }) => name)).toEqual(definitions.map(({ name }) => name));
    const search = operatorFunctionDeclarations.find(({ name }) => name === 'search_skills')!;
    expect(search.parameters).toMatchObject({ type: 'object', additionalProperties: false, required: ['query', 'page', 'limit'], properties: {
      query: { type: 'string', minLength: 2, maxLength: 200 }, page: { type: 'integer', minimum: 1 }, limit: { type: 'integer', minimum: 1, maximum: 8 },
    } });
    const preview = operatorFunctionDeclarations.find(({ name }) => name === 'preview_skills')!;
    expect(preview.parameters).toMatchObject({ additionalProperties: false, required: ['roadmapIds'], properties: {
      roadmapIds: { type: 'array', minItems: 1, maxItems: 3, items: { type: 'string', maxLength: 120 } },
    } });
    // Provider projection omits lookarounds; the executor still validates the complete schema.
    expect((preview.parameters as any).properties.roadmapIds.items).not.toHaveProperty('pattern');
    for (const roadmapId of ['__proto__', 'constructor', 'prototype', 'INVALID ID']) {
      expect(parseOperatorProviderCall('preview_skills', { roadmapIds: [roadmapId] })).toBeUndefined();
    }
    expect(parseOperatorProviderCall('search_skills', { query: 'x', page: 1, limit: 8 })).toBeUndefined();
    expect(parseOperatorProviderCall('search_skills', { query: 'SQL', page: 1, limit: 8 })).toEqual({ kind: 'tool', name: 'search_skills', args: { query: 'SQL', page: 1, limit: 8 } });
    expect(normalizeOptionalFields({ kind: 'tool', name: 'present_candidate', args: { candidateId: 'candidate',
      reasonClaims: [{ text: 'Observed', sourceRefs: ['ref'], locators: null }] } })).toEqual({ kind: 'tool', name: 'present_candidate',
      args: { candidateId: 'candidate', reasonClaims: [{ text: 'Observed', sourceRefs: ['ref'] }] } });
    expect(() => projectProviderSchema({} as any)).toThrow('UNSUPPORTED_PROVIDER_SCHEMA');
  });

  it('preserves observed Skill scope, search facts, messages and proposal context in the prompt checkpoint', () => {
    const compact = compactOperatorCheckpoint({
      observations: [{ name: 'read_skill', observation: { status: 'OK', sourceRefs: ['ref-skill'], nextPage: 2, truncated: true, data: {
        id: 'skill.sql', roadmapId: 'skill.sql', title: 'SQL', scope: { audience: 'Beginner', inScope: ['queries'], outOfScope: ['database admin'] },
        results: [{ id: 'item.select', title: 'SELECT', summary: 'Read rows', kind: 'ITEM' }],
      } } }],
      messages: [{ role: 'user', text: 'Keep this skill' }],
      currentProposal: { title: 'SQL plan', skillRoadmapIds: ['skill.sql'] },
      skills: [{ roadmapId: 'skill.sql', title: 'SQL', scopeRead: true, fingerprint: 'a'.repeat(64),
        sourceRefs: ['ROADMAP:skill.sql'], facts: { id: 'skill.sql', roadmapId: 'skill.sql', title: 'SQL', kind: 'SKILL_BASED', status: 'SUPPORTED',
          summary: 'Relational data', scope: { audience: 'Beginner', inScope: ['queries'], outOfScope: ['database admin'] } } }],
    }) as Record<string, any>;

    expect(compact.observations[0].observation).toMatchObject({ nextPage: 2, truncated: true });
    expect(compact.observations[0].observation.data).toMatchObject({
      id: 'skill.sql', title: 'SQL', scope: { audience: 'Beginner', inScope: ['queries'], outOfScope: ['database admin'] },
      results: [{ id: 'item.select', title: 'SELECT', summary: 'Read rows' }],
    });
    expect(compact).toMatchObject({ messages: [{ text: 'Keep this skill' }], currentProposal: { title: 'SQL plan' }, skills: [{
      roadmapId: 'skill.sql', scopeRead: true, fingerprint: 'a'.repeat(64), sourceRefs: ['ROADMAP:skill.sql'],
      facts: { summary: 'Relational data', scope: { audience: 'Beginner', inScope: ['queries'], outOfScope: ['database admin'] } },
    }] });
  });

  it('keeps bounded tool arguments beside unavailable observations for the next decision', () => {
    const compact = compactOperatorCheckpoint({ observations: [{ name: 'search_skills', args: {
      query: 'SQL transactions', page: 2, limit: 8, ignored: 'drop',
    }, observation: { status: 'unavailable', reason: 'UNAVAILABLE', sourceRefs: [], truncated: false } }] }) as Record<string, any>;

    expect(compact.observations[0]).toMatchObject({
      name: 'search_skills', args: { query: 'SQL transactions', page: 2, limit: 8 },
      observation: { status: 'unavailable', reason: 'UNAVAILABLE' },
    });
    expect(compact.observations[0].args).not.toHaveProperty('ignored');
  });

  it('accepts one STOP candidate with one allowed function call and rejects extra candidates or parts', () => {
    const envelope = { candidates: [{ finishReason: 'STOP', content: { parts: [{ functionCall: { name: 'ask_user', args: { question: 'Which one?' } } }] } }],
      usageMetadata: { promptTokenCount: 10, candidatesTokenCount: 2, totalTokenCount: 12 } };
    expect(parseGeminiFunctionCallEnvelope(envelope, ['ask_user'])).toMatchObject({
      functionCall: { name: 'ask_user', args: { question: 'Which one?' } }, usage: { inputTokens: 10, outputTokens: 2 },
    });
    expect(() => parseGeminiFunctionCallEnvelope({ ...envelope, candidates: [...envelope.candidates, envelope.candidates[0]] }, ['ask_user'])).toThrow();
    expect(() => parseGeminiFunctionCallEnvelope({ ...envelope, candidates: [{ ...envelope.candidates[0], content: { parts: [...envelope.candidates[0].content.parts, { text: 'extra' }] } }] }, ['ask_user'])).toThrow();
    expect(() => parseGeminiFunctionCallEnvelope({ ...envelope, candidates: [{ ...envelope.candidates[0], finishReason: 'MAX_TOKENS' }] }, ['ask_user'])).toThrow();
    expect(() => parseGeminiFunctionCallEnvelope({ ...envelope, usageMetadata: { promptTokenCount: 10, candidatesTokenCount: 2, totalTokenCount: 99 } }, ['ask_user'])).toThrow();
  });

  it('normalizes only the existing optional Gemini null fields', () => {
    expect(normalizeOptionalFields({ kind: 'present', candidateId: 'candidate', reasonClaims: [{ text: 'Fits', sourceRefs: ['ref'], locators: null }] }))
      .toEqual({ kind: 'present', candidateId: 'candidate', reasonClaims: [{ text: 'Fits', sourceRefs: ['ref'] }] });
  });
});
