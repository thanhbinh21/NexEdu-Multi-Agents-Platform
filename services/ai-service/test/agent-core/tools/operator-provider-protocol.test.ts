import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { compactOperatorCheckpoint, normalizeOptionalFields, OPERATOR_SYSTEM_PROMPT, operatorFunctionDeclarations, operatorSystemPromptForArm, parseGeminiFunctionCallEnvelope, PRE_Q_OPERATOR_SYSTEM_PROMPT } from '../../../src/agent-core/tools/operator-provider-protocol.js';
import { getCapabilityDefinitions, parseOperatorProviderCall, projectOperatorProviderDeclarations, projectProviderSchema } from '../../../src/agent-core/tools/capability-definitions.js';

const legacySchemaKeywords = new Set(['type', 'format', 'title', 'description', 'nullable', 'enum', 'items', 'maxItems', 'minItems',
  'properties', 'required', 'minProperties', 'maxProperties', 'minimum', 'maximum', 'minLength', 'maxLength', 'pattern', 'example',
  'anyOf', 'propertyOrdering', 'default']);

function expectLegacySchema(value: unknown) {
  expect(value).toBeTruthy();
  expect(typeof value).toBe('object');
  const schema = value as Record<string, unknown>;
  expect(Object.keys(schema).every((key) => legacySchemaKeywords.has(key))).toBe(true);
  if (schema.properties && typeof schema.properties === 'object' && !Array.isArray(schema.properties)) {
    Object.values(schema.properties).forEach(expectLegacySchema);
  }
  if (schema.items && typeof schema.items === 'object' && !Array.isArray(schema.items)) expectLegacySchema(schema.items);
  if (Array.isArray(schema.anyOf)) schema.anyOf.forEach(expectLegacySchema);
}

describe('AI-local Operator Gemini protocol', () => {
  it('preserves bounded Item choices per observed Skill after recent observations change', () => {
    const skills = ['roadmap.sql', 'roadmap.python'].map((roadmapId, index) => ({
      roadmapId, title: index === 0 ? 'SQL' : 'Python', scopeRead: true,
      facts: { items: [{ id: `item.optional-${index}`, title: 'Optional exercise', privateNote: 'learner notes' }] },
    }));
    const compacted = compactOperatorCheckpoint({ skills, observations: [{ name: 'preview_skills', observation: { status: 'data' } }] });
    expect(compacted).toMatchObject({ skills: skills.map(({ roadmapId }, index) => ({
      roadmapId, facts: { items: [{ id: `item.optional-${index}`, title: 'Optional exercise' }] },
    })) });
    expect(JSON.stringify(compacted)).not.toContain('learner notes');
  });
  it('guides targeted clarification (prompt contract only; model improvement not evaluated)', () => {
    expect(OPERATOR_SYSTEM_PROMPT).toContain('Ask one concise question only for an unresolved, action-relevant learner preference: name observed candidate titles/refs and ask which fits; use catalog read tools only when offered, never ask the learner to supply missing catalog facts or invent facts; honor explicit or delegated choices, reuse answered preferences, and keep exact write confirmation separate.');
  });

  it('moves Operator decoding bounds to guidance while enforcing them on every returned call', () => {
    const structuralKeys = new Set(['type', 'description', 'enum', 'properties', 'required', 'items', 'anyOf']);
    const check = (schema: Record<string, any>) => {
      expect(Object.keys(schema).every(key => structuralKeys.has(key))).toBe(true);
      Object.values(schema.properties ?? {}).forEach(value => check(value as Record<string, any>));
      if (schema.items) check(schema.items);
      schema.anyOf?.forEach(check);
    };
    operatorFunctionDeclarations.forEach(declaration => check(declaration.parameters));
    const present = operatorFunctionDeclarations.find(({ name }) => name === 'present_candidate')!.parameters as any;
    expect(present.properties.reasonClaims.description).toContain('maxItems=20');
    expect(present.properties.reasonClaims.items.properties.text.description).toContain('maxLength=500');
    for (const [name, args] of [
      ['search_skills', { query: 'SQL', page: 0, limit: 8 }],
      ['search_skills', { query: 'SQL', page: 1, limit: 9 }],
      ['preview_skills', { roadmapIds: [] }],
      ['preview_skills', { roadmapIds: ['a', 'b', 'c', 'd'] }],
      ['ask_user', { question: 'x'.repeat(501) }],
      ['present_candidate', { candidateId: 'candidate', reasonClaims: Array.from({ length: 21 }, () => ({ text: 'Fits', sourceRefs: ['ref'] })) }],
      ['present_candidate', { candidateId: 'candidate', reasonClaims: [{ text: 'Fits', sourceRefs: [] }] }],
      ['present_candidate', { candidateId: 'candidate', reasonClaims: [{ text: 'x'.repeat(501), sourceRefs: ['ref'] }] }],
    ] as const) expect(parseOperatorProviderCall(name, args)).toBeUndefined();
    expect(parseOperatorProviderCall('ask_user', { question: 'Bạn muốn học SQL cho công việc nào?' }))
      .toEqual({ kind: 'ask', question: 'Bạn muốn học SQL cho công việc nào?' });
    expect(parseOperatorProviderCall('present_candidate', { candidateId: 'candidate', reasonClaims: [{ text: 'Fits', sourceRefs: ['ref'] }] }))
      .toEqual({ kind: 'present', candidateId: 'candidate', reasonClaims: [{ text: 'Fits', sourceRefs: ['ref'] }] });
  });

  it('projects Operator declarations from the executor capability schemas', () => {
    const definitions = getCapabilityDefinitions('OPERATOR');
    expect(operatorFunctionDeclarations.map(({ name }) => name)).toEqual(definitions.map(({ name }) => name));
    const search = operatorFunctionDeclarations.find(({ name }) => name === 'search_skills')!;
    expect(search).toHaveProperty('parameters');
    expect(search).not.toHaveProperty('parametersJsonSchema');
    expectLegacySchema(search.parameters);
    expect(search.parameters).toMatchObject({ type: 'object', required: ['query', 'page', 'limit'], properties: {
      query: { type: 'string', description: 'Constraints: minLength=2; maxLength=200.' },
      page: { type: 'integer', description: 'Constraints: minimum=1.' },
      limit: { type: 'integer', description: 'Constraints: minimum=1; maximum=8.' },
    } });
    const preview = operatorFunctionDeclarations.find(({ name }) => name === 'preview_skills')!;
    expect(preview.parameters).toMatchObject({ required: ['roadmapIds'], properties: {
      roadmapIds: { type: 'array', description: 'Constraints: minItems=1; maxItems=3.',
        items: { type: 'string', description: 'Constraints: maxLength=120.' } },
    } });
    // Provider projection omits lookarounds; the executor still validates the complete schema.
    expect((preview.parameters as any).properties.roadmapIds.items).not.toHaveProperty('pattern');
    for (const roadmapId of ['__proto__', 'constructor', 'prototype', 'INVALID ID']) {
      expect(parseOperatorProviderCall('preview_skills', { roadmapIds: [roadmapId] })).toBeUndefined();
    }
    expect(parseOperatorProviderCall('search_skills', { query: 'x', page: 1, limit: 8 })).toBeUndefined();
    expect(parseOperatorProviderCall('search_skills', { query: 'SQL', page: 1, limit: 8 })).toEqual({ kind: 'tool', name: 'search_skills', args: { query: 'SQL', page: 1, limit: 8 } });
    expect(parseOperatorProviderCall('search_skills', { query: 'SQL', page: 1, limit: 8, extra: true })).toBeUndefined();
    expect(parseOperatorProviderCall('present_candidate', { candidateId: 'candidate', reasonClaims: [
      { text: 'Fits', sourceRefs: ['ref'], extra: true },
    ] })).toBeUndefined();
    expect(normalizeOptionalFields({ kind: 'tool', name: 'present_candidate', args: { candidateId: 'candidate',
      reasonClaims: [{ text: 'Observed', sourceRefs: ['ref'], locators: null }] } })).toEqual({ kind: 'tool', name: 'present_candidate',
      args: { candidateId: 'candidate', reasonClaims: [{ text: 'Observed', sourceRefs: ['ref'] }] } });
    expect(() => projectProviderSchema({} as any)).toThrow('UNSUPPORTED_PROVIDER_SCHEMA');
  });

  it('keeps safe response controls in the exact filtered edit toolset', () => {
    const allowed = ['prepare_remove_placements', 'present_candidate', 'ask_user', 'reply_to_user', 'stop_operator'];
    const declarations = projectOperatorProviderDeclarations(allowed);
    expect(declarations.map(({ name }) => name)).toEqual(allowed);
    for (const declaration of declarations) {
      expect(declaration).toHaveProperty('parameters');
      expect(declaration).not.toHaveProperty('parametersJsonSchema');
      expectLegacySchema(declaration.parameters);
    }
    const remove = declarations.find(({ name }) => name === 'prepare_remove_placements')!;
    expect(remove.parameters).toMatchObject({ required: ['planId', 'expectedRevision', 'placementIds'] });
    const present = declarations.find(({ name }) => name === 'present_candidate')!;
    const reasonClaimSchema = (present.parameters as any).properties.reasonClaims.items;
    expect(reasonClaimSchema).not.toHaveProperty('additionalProperties');
    expect(reasonClaimSchema).toMatchObject({ type: 'object', required: ['text', 'sourceRefs'], properties: {
      text: { type: 'string', description: 'Constraints: minLength=1; maxLength=500.' },
      sourceRefs: { type: 'array', description: 'Constraints: minItems=1; maxItems=20.' },
    } });
    expect(() => parseGeminiFunctionCallEnvelope({ candidates: [{ finishReason: 'STOP', content: { parts: [
      { functionCall: { name: 'preview_skills', args: { roadmapIds: ['roadmap.sql'] } } },
    ] } }], usageMetadata: { promptTokenCount: 1, candidatesTokenCount: 1, totalTokenCount: 2 } }, declarations.map(({ name }) => name))
    ).toThrow();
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

  it('keeps the exact owner target and explicit projection completeness beside bounded placement refs', () => {
    const planId = '11111111-1111-4111-8111-111111111111';
    const rows = Array.from({ length: 41 }, (_, index) => ({ placementId: `placement-${index}`, itemId: `item-${index}`,
      itemTitle: `Item ${index}`, groupId: 'group-1', groupTitle: 'Basics', order: index }));
    const compact = compactOperatorCheckpoint({ observations: [{ name: 'read_owned_roadmap',
      args: { planId, expectedRevision: 7 }, observation: { status: 'data', sourceRefs: [`MY_ROADMAP:${planId}`],
        truncated: true, data: { kind: 'OWNED_ROADMAP_EDIT_TARGET', planId, revision: 7, complete: false, omissions: 1,
          placements: rows } } }] }) as Record<string, any>;

    expect(compact.observations[0].args).toEqual({ planId, expectedRevision: 7 });
    expect(compact.observations[0].observation).toMatchObject({ truncated: true, data: {
      kind: 'OWNED_ROADMAP_EDIT_TARGET', planId, revision: 7, complete: false, omissions: 1,
    } });
    expect(compact.observations[0].observation.data.placements).toHaveLength(40);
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

  it('retains bounded relevant history and Item exclusions inside a fixed serving context budget', () => {
    const checkpoint = compactOperatorCheckpoint({
      observations: [
        { name: 'search_skills', observation: { status: 'data', sourceRefs: ['ROADMAP:skill.sql'], truncated: false,
          data: { results: [{ roadmapId: 'skill.sql', title: 'SQL', kind: 'SKILL_BASED' }] } } },
        { name: 'read_skill', observation: { status: 'data', sourceRefs: ['ROADMAP:skill.sql'], truncated: false,
          data: { roadmapId: 'skill.sql', title: 'SQL', scope: { audience: 'Beginner', inScope: ['queries'] } } } },
        ...Array.from({ length: 12 }, (_, index) => ({ name: 'read_item', args: { itemId: `item-${index}` },
          observation: { status: 'data', sourceRefs: [`ITEM:item-${index}`], truncated: false,
            data: { itemId: `item-${index}`, itemTitle: `Item ${index}`, summary: 'x'.repeat(5000) } } })),
      ],
      messages: Array.from({ length: 16 }, (_, index) => ({ role: 'user', text: `message ${index} ${'x'.repeat(3500)}` })),
      currentProposal: { title: 'SQL plan', skillRoadmapIds: ['skill.sql'] },
    }) as Record<string, any>;
    const bytes = Buffer.byteLength(JSON.stringify(checkpoint), 'utf8');

    expect(bytes).toBeLessThanOrEqual(24 * 1024);
    expect(checkpoint.currentProposal.skillRoadmapIds).toEqual(['skill.sql']);
    expect(checkpoint.observations.at(-1).args).toEqual({ itemId: 'item-11' });
    expect(checkpoint.observations.some((row: any) => row.name === 'search_skills')).toBe(true);
  });

  it('projects canonical Item exclusions for preview_skills and drops unknown tool arguments', () => {
    const compact = compactOperatorCheckpoint({ observations: [{ name: 'preview_skills', args: {
      roadmapIds: ['skill.sql'], excludedCanonicalItemIds: ['sql-query-plans', 'sql-safe-queries'], ignored: 'drop',
    }, observation: { status: 'data', sourceRefs: ['ROADMAP:skill.sql'], truncated: false, data: { title: 'SQL plan', skillRoadmapIds: ['skill.sql'] } } }] }) as Record<string, any>;

    expect(compact.observations[0].args).toEqual({ roadmapIds: ['skill.sql'], excludedCanonicalItemIds: ['sql-query-plans', 'sql-safe-queries'] });
  });

  it('accepts one allowed function call with thought metadata and rejects extra actionable calls', () => {
    const callPart = { functionCall: { name: 'ask_user', args: { question: 'Which one?' } }, thoughtSignature: 'opaque-signature' };
    const envelope = { candidates: [{ finishReason: 'STOP', content: { parts: [
      { thought: true, text: 'provider thought summary' }, callPart,
    ] } }],
      usageMetadata: { promptTokenCount: 10, candidatesTokenCount: 2, totalTokenCount: 12 } };
    expect(parseGeminiFunctionCallEnvelope(envelope, ['ask_user'])).toMatchObject({
      functionCall: { name: 'ask_user', args: { question: 'Which one?' } }, usage: { inputTokens: 10, outputTokens: 2 },
    });
    expect(() => parseGeminiFunctionCallEnvelope({ ...envelope, candidates: [...envelope.candidates, envelope.candidates[0]] }, ['ask_user'])).toThrow();
    expect(() => parseGeminiFunctionCallEnvelope({ ...envelope, candidates: [{ ...envelope.candidates[0], content: { parts: [
      callPart, { functionCall: { name: 'stop_operator', args: { reason: 'DONE' } } },
    ] } }] }, ['ask_user', 'stop_operator'])).toThrow();
    expect(() => parseGeminiFunctionCallEnvelope({ ...envelope, candidates: [{ ...envelope.candidates[0], content: { parts: [
      callPart, { text: 'unmarked non-actionable text' },
    ] } }] }, ['ask_user'])).toThrow();
    expect(() => parseGeminiFunctionCallEnvelope({ ...envelope, candidates: [{ ...envelope.candidates[0], content: { parts: [
      callPart, { functionCall: { name: 'unknown_action', args: {} } },
    ] } }] }, ['ask_user'])).toThrow();
    expect(() => parseGeminiFunctionCallEnvelope({ ...envelope, candidates: [{ ...envelope.candidates[0], content: { parts: [
      callPart, { thought: true, text: 'thought metadata cannot hide another call', functionCall: { name: 'stop_operator', args: { reason: 'DONE' } } },
    ] } }] }, ['ask_user', 'stop_operator'])).toThrow();
    expect(() => parseGeminiFunctionCallEnvelope({ ...envelope, candidates: [{ ...envelope.candidates[0], finishReason: 'MAX_TOKENS' }] }, ['ask_user'])).toThrow();
    expect(() => parseGeminiFunctionCallEnvelope({ ...envelope, usageMetadata: { promptTokenCount: 10, candidatesTokenCount: 2, totalTokenCount: 99 } }, ['ask_user'])).toThrow();
  });

  it('normalizes only the existing optional Gemini null fields', () => {
    expect(normalizeOptionalFields({ kind: 'present', candidateId: 'candidate', reasonClaims: [{ text: 'Fits', sourceRefs: ['ref'], locators: null }] }))
      .toEqual({ kind: 'present', candidateId: 'candidate', reasonClaims: [{ text: 'Fits', sourceRefs: ['ref'] }] });
  });

  it('preserves exact pre-Q and current Q OPERATOR_SYSTEM_PROMPT byte identities and arm selection', () => {
    const sha256 = (value: string) => createHash('sha256').update(value, 'utf8').digest('hex');

    expect(Buffer.byteLength(PRE_Q_OPERATOR_SYSTEM_PROMPT, 'utf8')).toBe(1637);
    expect(sha256(PRE_Q_OPERATOR_SYSTEM_PROMPT)).toBe('16ff5ce7c41807a55720bdf0bcbaecb5842560c00130b909a561f0d3aaa107bb');
    expect(Buffer.byteLength(OPERATOR_SYSTEM_PROMPT, 'utf8')).toBe(1967);
    expect(sha256(OPERATOR_SYSTEM_PROMPT)).toBe('669a8c799049f728ef731aad9d3e79841bb8ebbff18a9b16eb7ba03614870e25');

    expect(operatorSystemPromptForArm(undefined)).toBe(PRE_Q_OPERATOR_SYSTEM_PROMPT);
    expect(operatorSystemPromptForArm('B0')).toBe(PRE_Q_OPERATOR_SYSTEM_PROMPT);
    expect(operatorSystemPromptForArm('P')).toBe(PRE_Q_OPERATOR_SYSTEM_PROMPT);
    expect(operatorSystemPromptForArm('Q')).toBe(OPERATOR_SYSTEM_PROMPT);
    expect(operatorSystemPromptForArm('PQ')).toBe(OPERATOR_SYSTEM_PROMPT);
  });
});
