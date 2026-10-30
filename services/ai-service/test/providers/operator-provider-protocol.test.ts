import { describe, expect, it } from 'vitest';
import { compactOperatorCheckpoint, normalizeOptionalFields, parseGeminiFunctionCallEnvelope } from '../../src/providers/operator-provider-protocol.js';

describe('AI-local Operator Gemini protocol', () => {
  it('preserves observed Skill scope, search facts, messages and proposal context in the prompt checkpoint', () => {
    const compact = compactOperatorCheckpoint({
      observations: [{ name: 'read_skill', observation: { status: 'OK', sourceRefs: ['ref-skill'], nextPage: 2, truncated: true, data: {
        id: 'skill.sql', roadmapId: 'skill.sql', title: 'SQL', scope: { audience: 'Beginner', inScope: ['queries'], outOfScope: ['database admin'] },
        results: [{ id: 'item.select', title: 'SELECT', summary: 'Read rows', kind: 'ITEM' }],
      } } }],
      messages: [{ role: 'user', text: 'Keep this skill' }],
      currentProposal: { title: 'SQL plan', skillRoadmapIds: ['skill.sql'] },
      skills: [{ roadmapId: 'skill.sql', title: 'SQL', scopeRead: true }],
    }) as Record<string, any>;

    expect(compact.observations[0].observation).toMatchObject({ nextPage: 2, truncated: true });
    expect(compact.observations[0].observation.data).toMatchObject({
      id: 'skill.sql', title: 'SQL', scope: { audience: 'Beginner', inScope: ['queries'], outOfScope: ['database admin'] },
      results: [{ id: 'item.select', title: 'SELECT', summary: 'Read rows' }],
    });
    expect(compact).toMatchObject({ messages: [{ text: 'Keep this skill' }], currentProposal: { title: 'SQL plan' }, skills: [{ roadmapId: 'skill.sql' }] });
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
