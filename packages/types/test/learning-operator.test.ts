import { describe, expect, it } from 'vitest';
import { operatorCapabilitiesSchema, operatorDecisionSchema, recoverOperatorTaskInputSchema, roadmapActionIntentV2Schema, sendOperatorMessageInputSchema, startOperatorTaskInputSchema } from '../src/learning-operator.js';

describe('learning operator contracts', () => {
  it('keeps old tasks Gemini-only and accepts only a bounded backup destination consent snapshot', () => {
    const base = { requestId: '528253b1-4717-4ff3-b460-bf21c3f58a22', kind: 'GOAL_TO_SKILLS', goal: 'Learn backend',
      consent: { accepted: true, profileVersion: 'gemini-v1', termsVersion: 'gemini-terms-v1' } } as const;
    expect(startOperatorTaskInputSchema.safeParse(base).success).toBe(true);
    expect(startOperatorTaskInputSchema.safeParse({ ...base, backupConsent: {
      accepted: true, profileVersion: 'or-profile-v1', termsVersion: 'or-terms-v1',
    } }).success).toBe(true);
    expect(startOperatorTaskInputSchema.safeParse({ ...base, backupConsent: {
      accepted: true, profileVersion: 'or-profile-v1', termsVersion: 'or-terms-v1', provider: 'openrouter',
    } }).success).toBe(false);
    expect(startOperatorTaskInputSchema.safeParse({ ...base, backupConsent: {
      accepted: false, profileVersion: 'or-profile-v1', termsVersion: 'or-terms-v1',
    } }).success).toBe(false);
  });
  it('accepts exact ordered public Skill preferences on GOAL_TO_SKILLS requests', () => {
    const base = { requestId: '528253b1-4717-4ff3-b460-bf21c3f58a22', kind: 'GOAL_TO_SKILLS', goal: 'Learn backend',
      consent: { accepted: true, profileVersion: 'gemini-v1', termsVersion: 'gemini-terms-v1' } } as const;
    expect(startOperatorTaskInputSchema.safeParse({ ...base, selectedSkillRoadmapIds: ['skill.sql', 'skill.python'] }).success).toBe(true);
    expect(startOperatorTaskInputSchema.safeParse({ ...base, selectedSkillRoadmapIds: ['skill.sql', 'skill.sql'] }).success).toBe(false);
    expect(startOperatorTaskInputSchema.safeParse({ ...base, selectedSkillRoadmapIds: ['__proto__'] }).success).toBe(false);
  });
  it('accepts exactly one bounded decision and rejects unknown fields', () => {
    expect(operatorDecisionSchema.safeParse({ kind: 'tool', name: 'search_skills', args: { query: 'backend', page: 1, limit: 8 } }).success).toBe(true);
    expect(operatorDecisionSchema.safeParse({ kind: 'tool', name: 'create_plan', args: {} }).success).toBe(false);
    expect(operatorDecisionSchema.safeParse({ kind: 'tool', name: 'prepare_remove_placements', args: {
      planId: '528253b1-4717-4ff3-b460-bf21c3f58a22', expectedRevision: 4, placementIds: ['canonical.docker'],
    } }).success).toBe(true);
    expect(operatorDecisionSchema.safeParse({ kind: 'tool', name: 'prepare_reorder_placements', args: {
      planId: '528253b1-4717-4ff3-b460-bf21c3f58a22', expectedRevision: 4, groupId: 'group.backend',
      placementIdsInOrder: ['canonical.java', 'canonical.docker'], extra: true,
    } }).success).toBe(false);
    expect(operatorDecisionSchema.safeParse({ kind: 'tool', name: 'read_skill', args: { roadmapId: '__proto__' } }).success).toBe(false);
    expect(operatorDecisionSchema.safeParse({ kind: 'present', candidateId: 'candidate-1', reasonClaims: [{ text: 'Source fit', sourceRefs: ['roadmap.backend'] }] }).success).toBe(true);
    expect(operatorDecisionSchema.safeParse({ kind: 'ask', question: 'What is your target?' }).success).toBe(true);
    expect(operatorDecisionSchema.safeParse({ kind: 'reply', text: 'I can help you plan technology learning.' }).success).toBe(true);
    expect(operatorDecisionSchema.safeParse({ kind: 'stop', reason: 'OUTSIDE_SCOPE' }).success).toBe(true);
    expect(operatorDecisionSchema.safeParse({ kind: 'ask', question: 'Goal?', extra: 'raw prompt' }).success).toBe(false);
    expect(operatorDecisionSchema.safeParse({ kind: 'present', candidateId: 'candidate-1', reasonClaims: [{ text: 'x'.repeat(501), sourceRefs: [] }] }).success).toBe(false);
    expect(operatorDecisionSchema.safeParse({ kind: 'present', candidateId: 'candidate-1', reasonClaims: [{ text: 'No citations', sourceRefs: [] }] }).success).toBe(false);
  });

  it('shares bounded exact-target Personal Roadmap Item intents for the owner adapter', () => {
    const common = { schemaVersion: 2, planId: '528253b1-4717-4ff3-b460-bf21c3f58a22', expectedRevision: 4 };
    const intents = [
      { ...common, mode: 'ITEM_ADD', itemId: 'item.docker', sourceRoadmapId: 'roadmap.backend',
        sourcePlacementId: 'placement.docker', groupId: 'group.backend', importance: 'RECOMMENDED', context: 'Container practice' },
      { ...common, mode: 'ITEM_REMOVE', placementIds: ['canonical.docker'] },
      { ...common, mode: 'ITEM_UPDATE', placementId: 'canonical.docker', importance: 'OPTIONAL', context: 'Review later' },
      { ...common, mode: 'ITEM_REORDER', groupId: 'group.backend', placementIdsInOrder: ['canonical.java', 'canonical.docker'] },
    ] as const;
    for (const intent of intents) expect(roadmapActionIntentV2Schema.safeParse(intent).success).toBe(true);
    expect(roadmapActionIntentV2Schema.safeParse({ ...intents[2], canonicalTitle: 'forged' }).success).toBe(false);
    expect(roadmapActionIntentV2Schema.safeParse({ ...intents[1], placementIds: Array.from({ length: 21 }, (_, index) => `placement.${index}`) }).success).toBe(false);
  });

  it('accepts only bounded canonical Item exclusions on skill previews', () => {
    const base = { kind: 'tool', name: 'preview_skills', args: { roadmapIds: ['skill.sql'] } } as const;
    expect(operatorDecisionSchema.safeParse({ ...base, args: { ...base.args, excludedCanonicalItemIds: ['sql-query-plans'] } }).success).toBe(true);
    expect(operatorDecisionSchema.safeParse({ ...base, args: { ...base.args, excludedCanonicalItemIds: ['__proto__'] } }).success).toBe(false);
    expect(operatorDecisionSchema.safeParse({ ...base, args: { ...base.args, excludedCanonicalItemIds: Array.from({ length: 501 }, (_, index) => `item-${index}`) } }).success).toBe(false);
  });

  it('accepts bounded, idempotent chat messages without client-owned identity fields', () => {
    const valid = { requestId: 'f159aa8a-56e8-4493-844c-ce4736133e56', expectedTaskRevision: 2, text: 'Start with Java.' };
    expect(sendOperatorMessageInputSchema.safeParse(valid).success).toBe(true);
    expect(sendOperatorMessageInputSchema.safeParse({ ...valid, actorId: 'learner-1' }).success).toBe(false);
    expect(sendOperatorMessageInputSchema.safeParse({ ...valid, text: '  ' }).success).toBe(false);
    expect(sendOperatorMessageInputSchema.safeParse({ ...valid, text: 'x'.repeat(4001) }).success).toBe(false);
  });

  it('requires a current task revision for explicit recovery', () => {
    const valid = { requestId: 'f159aa8a-56e8-4493-844c-ce4736133e56', expectedTaskRevision: 2 };
    expect(recoverOperatorTaskInputSchema.safeParse(valid).success).toBe(true);
    expect(recoverOperatorTaskInputSchema.safeParse({ ...valid, force: true }).success).toBe(false);
  });

  it('validates start requests strictly without accepting server-owned identity fields', () => {
    const valid = { requestId: 'f159aa8a-56e8-4493-844c-ce4736133e56', kind: 'GOAL_TO_SKILLS', goal: 'Build backend skills', consent: { termsVersion: 'v1', profileVersion: 'p1', accepted: true } };
    expect(startOperatorTaskInputSchema.safeParse(valid).success).toBe(true);
    expect(startOperatorTaskInputSchema.safeParse({ ...valid, append: {
      planId: '528253b1-4717-4ff3-b460-bf21c3f58a22', expectedRevision: 4, skillRoadmapId: 'roadmap.docker',
    } }).success).toBe(true);
    expect(startOperatorTaskInputSchema.safeParse({ ...valid, append: {
      planId: '528253b1-4717-4ff3-b460-bf21c3f58a22', expectedRevision: 0, skillRoadmapId: 'roadmap.docker',
    } }).success).toBe(false);
    expect(startOperatorTaskInputSchema.safeParse({ ...valid, actorId: 'learner-1' }).success).toBe(false);
    expect(startOperatorTaskInputSchema.safeParse({ requestId: valid.requestId, kind: 'ARCHIVE_CREATED_PLAN', planId: 'plan-1' }).success).toBe(false);
    const edit = { requestId: valid.requestId, kind: 'EDIT_OWNED_ROADMAP', operations: ['REMOVE_PLACEMENTS'],
      recipe: { mode: 'REMOVE_PLACEMENTS', planId: '528253b1-4717-4ff3-b460-bf21c3f58a22', expectedRevision: 4,
        placementIds: ['canonical.docker'] }, consent: valid.consent };
    expect(startOperatorTaskInputSchema.safeParse(edit).success).toBe(true);
    expect(startOperatorTaskInputSchema.safeParse({ ...edit, recipe: { ...edit.recipe, mode: 'RENAME_TITLE', title: 'New title' } }).success).toBe(false);
    expect(startOperatorTaskInputSchema.safeParse({ ...edit, recipe: { ...edit.recipe, commandId: valid.requestId } }).success).toBe(false);
    const intent = { requestId: valid.requestId, kind: 'EDIT_OWNED_ROADMAP', operations: ['REMOVE_PLACEMENTS'],
      goal: 'Remove the Docker placement from this roadmap', target: { planId: edit.recipe.planId, expectedRevision: 4 }, consent: valid.consent };
    expect(startOperatorTaskInputSchema.safeParse(intent).success).toBe(true);
    expect(startOperatorTaskInputSchema.safeParse({ ...intent, recipe: edit.recipe }).success).toBe(false);
    expect(startOperatorTaskInputSchema.safeParse({ ...intent, goal: '  ' }).success).toBe(false);
    expect(startOperatorTaskInputSchema.safeParse({ ...intent, target: { ...intent.target, expectedRevision: 0 } }).success).toBe(false);
  });

  it('accepts exact bounded V2 item actions on an owner roadmap task', () => {
    const request = {
      requestId: 'f159aa8a-56e8-4493-844c-ce4736133e56',
      kind: 'EDIT_OWNED_ROADMAP',
      operations: ['ITEM_ADD'],
      recipe: {
        schemaVersion: 2,
        mode: 'ITEM_ADD',
        planId: '528253b1-4717-4ff3-b460-bf21c3f58a22',
        expectedRevision: 4,
        itemId: 'item.docker',
        sourceRoadmapId: 'roadmap.backend',
        sourcePlacementId: 'placement.docker',
        groupId: 'group.backend',
        importance: 'RECOMMENDED',
      },
      consent: { termsVersion: 'v1', profileVersion: 'p1', accepted: true },
    } as const;
    expect(startOperatorTaskInputSchema.safeParse(request).success).toBe(true);
    expect(startOperatorTaskInputSchema.safeParse({ ...request, operations: ['ITEM_REMOVE'] }).success).toBe(false);
    expect(startOperatorTaskInputSchema.safeParse({ ...request, recipe: { ...request.recipe, commandId: request.requestId } }).success).toBe(false);
    expect(startOperatorTaskInputSchema.safeParse({ ...request, recipe: { ...request.recipe, actorId: 'learner-1' } }).success).toBe(false);

    for (const [mode, recipe] of [
      ['ITEM_REMOVE', { schemaVersion: 2, mode: 'ITEM_REMOVE', planId: request.recipe.planId, expectedRevision: 4, placementIds: ['placement.docker'] }],
      ['ITEM_UPDATE', { schemaVersion: 2, mode: 'ITEM_UPDATE', planId: request.recipe.planId, expectedRevision: 4, placementId: 'placement.docker', importance: 'OPTIONAL' }],
      ['ITEM_REORDER', { schemaVersion: 2, mode: 'ITEM_REORDER', planId: request.recipe.planId, expectedRevision: 4, groupId: 'group.backend', placementIdsInOrder: ['placement.docker'] }],
    ] as const) {
      expect(startOperatorTaskInputSchema.safeParse({ ...request, operations: [mode], recipe }).success).toBe(true);
    }
  });

  it('projects availabilityState and createAuthorized strictly on operatorCapabilitiesSchema', () => {
    const base = {
      enabled: true,
      allowApply: false,
      providerEnabled: true,
      provider: 'gemini',
      model: 'gemini-3.5-flash-lite',
      profileVersion: 'p1',
      policyVersion: 'v1',
      manifestVersion: 'm1',
      termsVersion: 't1',
      disclosure: 'Public goal only',
      executionMode: 'OPERATOR',
      bounds: { skills: 3, calls: 8, tools: 12, activeMs: 120_000 },
    };
    expect(operatorCapabilitiesSchema.safeParse({
      ...base,
      availabilityState: 'INFERENCE_READY',
      availabilityReason: 'ALLOW_APPLY_DISABLED',
      createAuthorized: false,
    }).success).toBe(true);
    expect(operatorCapabilitiesSchema.safeParse({
      ...base,
      availabilityState: 'MAGIC_READY',
    }).success).toBe(false);
    expect(operatorCapabilitiesSchema.safeParse({
      ...base,
      apiKey: 'secret',
    }).success).toBe(false);
  });
});
