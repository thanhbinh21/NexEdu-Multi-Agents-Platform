import { describe, expect, it } from 'vitest';
import type { CompanionContextRef, CompanionContextResolution, CompanionTurnView } from '@lms/types';
import { companionItemEditDecisionForTurn, companionRoadmapDecisionForTurn, contextResolutionMatchesRefs, latestAcceptedContextRefForRestore } from './companion-workspace-helpers';

const turn = (overrides: Record<string, unknown> = {}) => ({
  turnId: '108f448a-ea65-4952-8904-5fc21b29393c', status: 'COMPLETED', revision: 1, createdAt: '2026-10-31T00:00:00Z',
  inputText: 'Thêm Docker vào My Roadmap', actionDecision: { kind: 'CHAT' }, ...overrides,
}) as CompanionTurnView;

describe('companion roadmap action handoff', () => {
  it('keeps the exact Unified APPEND target revision and source turn for the confirmation dialog', () => {
    const actionDecision = { kind: 'PREPARE_APPEND', roadmapId: '528253b1-4717-4ff3-b460-bf21c3f58a22',
      expectedRevision: 7, skillRoadmapId: 'roadmap.postgresql' };
    expect(companionRoadmapDecisionForTurn(turn({ actionDecision }))).toEqual({ kind: 'PREPARE_ROADMAP',
      destination: { kind: 'APPEND', roadmapId: actionDecision.roadmapId, skillRoadmapId: actionDecision.skillRoadmapId },
      unifiedTurnId: '108f448a-ea65-4952-8904-5fc21b29393c', expectedRevision: 7 });
    expect(companionRoadmapDecisionForTurn(turn({ actionDecision: { ...actionDecision, expectedRevision: undefined } }))).toBeNull();
    expect(companionRoadmapDecisionForTurn(turn({ actionDecision, status: 'RUNNING' }))).toBeNull();
  });
  it('uses the typed backend decision instead of classifying the user text', () => {
    expect(companionRoadmapDecisionForTurn(turn({ actionDecision: { kind: 'CHAT' } }))).toBeNull();
    expect(companionRoadmapDecisionForTurn(turn({
      inputText: 'Tìm hiểu xem My Roadmap là gì',
      actionDecision: { kind: 'PREPARE_ROADMAP', goal: 'Java', destination: { kind: 'CREATE' } },
    }))).toEqual({ kind: 'PREPARE_ROADMAP', goal: 'Java', destination: { kind: 'CREATE' } });
  });

  it('routes a Unified PREPARE_CREATE decision into the existing Operator preview flow', () => {
    const decision = { kind: 'PREPARE_CREATE', goal: 'Learn Postgres safely' } as const;
    expect(companionRoadmapDecisionForTurn(turn({ actionDecision: decision }))).toEqual({
      kind: 'PREPARE_ROADMAP', goal: decision.goal, destination: { kind: 'CREATE' },
      unifiedTurnId: '108f448a-ea65-4952-8904-5fc21b29393c',
    });
    expect(companionRoadmapDecisionForTurn(turn({ actionDecision: decision, imageRefs: [{ attachmentId: 'image' }] }))).toBeNull();
    expect(companionRoadmapDecisionForTurn(turn({ status: 'RUNNING', actionDecision: decision }))).toBeNull();
  });

  it('routes only a completed owner-bound item intent and keeps the exact server revision', () => {
    const decision = { kind: 'PREPARE_ITEM_EDIT', operation: 'ITEM_UPDATE', summary: 'Update this placement',
      target: { kind: 'MY_ROADMAP', planId: '208f448a-ea65-4952-8904-5fc21b29393c', expectedRevision: 9 } } as const;
    expect(companionItemEditDecisionForTurn(turn({ actionDecision: decision }))).toEqual(decision);
    expect(companionItemEditDecisionForTurn(turn({ status: 'RUNNING', actionDecision: decision }))).toBeNull();
    expect(companionItemEditDecisionForTurn(turn({ actionDecision: decision, imageRefs: [{ attachmentId: 'image' }] }))).toBeNull();
    expect(companionItemEditDecisionForTurn(turn({ actionDecision: { ...decision, target: { ...decision.target,
      expectedRevision: 0 } } }))).toBeNull();
  });

  it('returns an append target only from a typed decision and excludes tainted turns', () => {
    const decision = { kind: 'PREPARE_ROADMAP', destination: {
      kind: 'APPEND', roadmapId: '528253b1-4717-4ff3-b460-bf21c3f58a22', skillRoadmapId: 'roadmap.docker',
    } } as const;
    expect(companionRoadmapDecisionForTurn(turn({ actionDecision: decision }))).toEqual(decision);
    expect(companionRoadmapDecisionForTurn(turn({ actionDecision: decision, imageRefs: [{ attachmentId: 'image' }] }))).toBeNull();
    expect(companionRoadmapDecisionForTurn(turn({ actionDecision: decision, contextSummary: [{ providerDisposition: 'LOCAL_ONLY' }] }))).toBeNull();
  });

  it('WP3: returns a clone target from a typed CLONE decision and excludes tainted turns', () => {
    const cloneDecision = { kind: 'PREPARE_ROADMAP', destination: {
      kind: 'CLONE', sourceRoadmapId: 'roadmap.backend',
    } } as const;
    expect(companionRoadmapDecisionForTurn(turn({ actionDecision: cloneDecision }))).toEqual(cloneDecision);
    expect(companionRoadmapDecisionForTurn(turn({ actionDecision: cloneDecision, imageRefs: [{ attachmentId: 'image' }] }))).toBeNull();
    expect(companionRoadmapDecisionForTurn(turn({ actionDecision: cloneDecision, contextSummary: [{ providerDisposition: 'LOCAL_ONLY' }] }))).toBeNull();
  });
});

describe('companion context recovery', () => {
  it('accepts only an ordered resolver response that matches every requested source', () => {
    const refs: CompanionContextRef[] = [
      { kind: 'PUBLIC_ROADMAP', id: 'roadmap.backend' },
      { kind: 'ITEM', id: 'item.sql' },
    ];
    const resolution = (resolvedRefs: CompanionContextRef[], rejected: unknown[] = []) => ({
      contexts: resolvedRefs.map((ref) => ({ ref })), rejected,
    } as unknown as CompanionContextResolution);

    expect(contextResolutionMatchesRefs(resolution(refs), refs)).toBe(true);
    expect(contextResolutionMatchesRefs(resolution([refs[0]!, { kind: 'ITEM', id: 'item.other' }]), refs)).toBe(false);
    expect(contextResolutionMatchesRefs(resolution([...refs].reverse()), refs)).toBe(false);
    expect(contextResolutionMatchesRefs(resolution(refs, [{}]), refs)).toBe(false);
  });

  it('restores every accepted context reference from history', () => {
    const backend = { kind: 'PUBLIC_ROADMAP', id: 'roadmap.backend' } as const;
    const summary = { ref: backend, title: 'Backend', providerDisposition: 'ELIGIBLE' } as const;
    const prior = turn({ contextSummary: [summary] });
    expect(latestAcceptedContextRefForRestore([prior])).toEqual([backend]);
    expect(latestAcceptedContextRefForRestore([prior, turn({ contextSummary: [] })])).toEqual([]);
    expect(latestAcceptedContextRefForRestore([prior, turn({ turnId: '208f448a-ea65-4952-8904-5fc21b29393c', contextSummary: undefined })])).toEqual([backend]);
    expect(latestAcceptedContextRefForRestore([turn({ status: 'RUNNING', contextSummary: [summary] })])).toBeNull();
    expect(latestAcceptedContextRefForRestore([turn({ contextSummary: [summary, summary] })])).toBeNull();
    expect(latestAcceptedContextRefForRestore([turn({ contextSummary: [summary,
      { ref: { kind: 'SKILL_ROADMAP', id: 'roadmap.sql' }, title: 'SQL', providerDisposition: 'ELIGIBLE' }] })]))
      .toEqual([backend, { kind: 'SKILL_ROADMAP', id: 'roadmap.sql' }]);
  });
});
