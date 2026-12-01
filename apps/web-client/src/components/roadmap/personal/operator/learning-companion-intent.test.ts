import { describe, expect, it } from 'vitest';
import type { CompanionTurnView } from '@lms/types';
import { companionRoadmapDecisionForTurn, latestAcceptedContextRefForRestore } from './companion-workspace-helpers';

const turn = (overrides: Record<string, unknown> = {}) => ({
  turnId: '108f448a-ea65-4952-8904-5fc21b29393c', status: 'COMPLETED', revision: 1, createdAt: '2026-10-31T00:00:00Z',
  inputText: 'Thêm Docker vào My Roadmap', actionDecision: { kind: 'CHAT' }, ...overrides,
}) as CompanionTurnView;

describe('companion roadmap action handoff', () => {
  it('uses the typed backend decision instead of classifying the user text', () => {
    expect(companionRoadmapDecisionForTurn(turn({ actionDecision: { kind: 'CHAT' } }))).toBeNull();
    expect(companionRoadmapDecisionForTurn(turn({
      inputText: 'Tìm hiểu xem My Roadmap là gì',
      actionDecision: { kind: 'PREPARE_ROADMAP', goal: 'Java', destination: { kind: 'CREATE' } },
    }))).toEqual({ kind: 'PREPARE_ROADMAP', goal: 'Java', destination: { kind: 'CREATE' } });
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
  it('restores every accepted context reference from history', () => {
    const backend = { kind: 'PUBLIC_ROADMAP', id: 'roadmap.backend' } as const;
    const summary = { ref: backend, title: 'Backend', providerDisposition: 'ELIGIBLE' } as const;
    const prior = turn({ contextSummary: [summary] });
    expect(latestAcceptedContextRefForRestore([prior])).toEqual([backend]);
    expect(latestAcceptedContextRefForRestore([prior, turn({ turnId: '208f448a-ea65-4952-8904-5fc21b29393c', contextSummary: undefined })])).toEqual([backend]);
    expect(latestAcceptedContextRefForRestore([turn({ status: 'RUNNING', contextSummary: [summary] })])).toBeNull();
    expect(latestAcceptedContextRefForRestore([turn({ contextSummary: [summary, summary] })])).toBeNull();
    expect(latestAcceptedContextRefForRestore([turn({ contextSummary: [summary,
      { ref: { kind: 'SKILL_ROADMAP', id: 'roadmap.sql' }, title: 'SQL', providerDisposition: 'ELIGIBLE' }] })]))
      .toEqual([backend, { kind: 'SKILL_ROADMAP', id: 'roadmap.sql' }]);
  });
});
