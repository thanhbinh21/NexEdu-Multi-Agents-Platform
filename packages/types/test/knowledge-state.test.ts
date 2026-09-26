import { describe, expect, it } from 'vitest';
import { projectKnowledgeState, type KnowledgeRequirement, type NormalizedKnowledgeEvidence } from '../src/knowledge-state.js';

const requirement: KnowledgeRequirement = {
  claimKey: 'retry-classification',
  description: 'Phân loại failure có thể retry',
  conceptKeys: ['RETRY_REASONING'],
  skillKeys: ['backend.retry'],
  unitKeys: ['RETRY_MENTAL_MODEL'],
  criteria: [
    { key: 'objective-pass', source: 'OBJECTIVE' },
    { key: 'practical-review', source: 'PRACTICAL' },
  ],
  verification: { requiresDelayedRecall: true },
};

function evidence(overrides: Partial<NormalizedKnowledgeEvidence> = {}): NormalizedKnowledgeEvidence {
  return {
    id: 'e-1',
    source: 'OBJECTIVE',
    claimKeys: ['retry-classification'],
    criterionKeys: ['objective-pass'],
    passed: true,
    verified: true,
    observedAt: '2026-09-01T00:00:00.000Z',
    definitionVersion: 'v1',
    ...overrides,
  };
}

describe('projectKnowledgeState', () => {
  it('demonstrates direct criteria before delayed retrieval verification', () => {
    const requirements: KnowledgeRequirement[] = [{
      claimKey: 'retry', description: 'Retry reasoning', conceptKeys: [], skillKeys: [], unitKeys: ['unit-1'],
      criteria: [
        { key: 'objective', source: 'OBJECTIVE', itemKeys: ['q1'], minScore: 70 },
        { key: 'practical', source: 'PRACTICAL', rubricKeys: ['r1'], minScore: 70 },
        { key: 'delayed', source: 'RETRIEVAL', retrievalItemIds: ['item-1'], minScore: 70 },
      ],
      verification: { requiresDelayedRecall: true },
    }];
    const evidence: NormalizedKnowledgeEvidence[] = [
      { id: 'objective-1', source: 'OBJECTIVE', claimKeys: ['retry'], criterionKeys: ['objective'], passed: true, verified: true, observedAt: '2026-09-01T00:00:00.000Z', provenanceComplete: true, score: 100 },
      { id: 'practical-1', source: 'PRACTICAL', claimKeys: ['retry'], criterionKeys: ['practical'], passed: true, verified: false, observedAt: '2026-09-01T00:00:00.000Z', provenanceComplete: true, score: 90 },
    ];
    const [projection] = projectKnowledgeState(requirements, evidence, '2026-09-02T00:00:00.000Z');
    expect(projection.state).toBe('DEMONSTRATED');
    expect(projection.verified).toBe(false);
    expect(projection.reasonCodes).toContain('DELAYED_VERIFICATION_REQUIRED');
    expect(projection.missingCriteria).toEqual([]);
  });

  it('keeps a claim unknown when only self-report exists', () => {
    const result = projectKnowledgeState([requirement], [{ ...evidence(), source: 'SELF_REPORT', passed: true, verified: false }], '2026-09-07T00:00:00.000Z');
    expect(result[0]).toMatchObject({ state: 'UNKNOWN', achievement: 'UNOBSERVED', evidenceSufficiency: 'MISSING' });
  });

  it('requires all criteria for demonstrated and delayed recall for verified', () => {
    const demonstrated = projectKnowledgeState([requirement], [
      evidence(),
      evidence({ id: 'e-2', source: 'PRACTICAL', criterionKeys: ['practical-review'] }),
    ], '2026-09-07T00:00:00.000Z');
    expect(demonstrated[0]).toMatchObject({ state: 'DEMONSTRATED', achievement: 'ATTAINED', evidenceSufficiency: 'SUFFICIENT' });

    const verified = projectKnowledgeState([requirement], [
      evidence(),
      evidence({ id: 'e-2', source: 'PRACTICAL', criterionKeys: ['practical-review'] }),
      evidence({ id: 'e-3', source: 'RETRIEVAL', purpose: 'DELAYED_RECALL', criterionKeys: [], claimKeys: ['retry-classification'], dueAt: '2026-09-04T00:00:00.000Z', observedAt: '2026-09-04T00:00:00.000Z', verificationEligible: true, independence: 'INDEPENDENT' }),
    ], '2026-09-07T00:00:00.000Z');
    expect(verified[0].state).toBe('VERIFIED');
  });

  it('does not verify delayed recall before its due boundary or without independent provenance', () => {
    const base = [
      evidence(),
      evidence({ id: 'e-2', source: 'PRACTICAL', criterionKeys: ['practical-review'] }),
    ];
    const early = projectKnowledgeState([requirement], [...base, evidence({ id: 'delayed-early', source: 'RETRIEVAL', purpose: 'DELAYED_RECALL', dueAt: '2026-09-08T00:00:00.000Z', observedAt: '2026-09-07T00:00:00.000Z', verificationEligible: true, independence: 'INDEPENDENT' })], '2026-09-07T00:00:00.000Z');
    expect(early[0].state).toBe('DEMONSTRATED');

    const contaminated = projectKnowledgeState([requirement], [...base, evidence({ id: 'delayed-contaminated', source: 'RETRIEVAL', purpose: 'DELAYED_RECALL', dueAt: '2026-09-04T00:00:00.000Z', verificationEligible: true, independence: 'TRAINING_CONTAMINATED' })], '2026-09-07T00:00:00.000Z');
    expect(contaminated[0].state).toBe('DEMONSTRATED');
  });

  it('does not keep a superseded delayed recall pass as verification', () => {
    const result = projectKnowledgeState([requirement], [
      evidence(),
      evidence({ id: 'e-2', source: 'PRACTICAL', criterionKeys: ['practical-review'] }),
      evidence({ id: 'recall-pass', source: 'RETRIEVAL', purpose: 'DELAYED_RECALL', criterionKeys: [], claimKeys: ['retry-classification'], dueAt: '2026-09-04T00:00:00.000Z', observedAt: '2026-09-04T00:00:00.000Z', verificationEligible: true, independence: 'INDEPENDENT' }),
      evidence({ id: 'recall-fail', source: 'RETRIEVAL', purpose: 'DELAYED_RECALL', criterionKeys: [], claimKeys: ['retry-classification'], passed: false, replacesEvidenceId: 'recall-pass', dueAt: '2026-09-05T00:00:00.000Z', observedAt: '2026-09-05T00:00:00.000Z', verificationEligible: true, independence: 'INDEPENDENT' }),
    ], '2026-09-07T00:00:00.000Z');
    expect(result[0]).toMatchObject({ state: 'DEMONSTRATED', verified: false });
  });

  it('requires explicit eligibility and due-time evidence for delayed verification', () => {
    const result = projectKnowledgeState([requirement], [
      evidence(),
      evidence({ id: 'e-2', source: 'PRACTICAL', criterionKeys: ['practical-review'] }),
      evidence({ id: 'recall', source: 'RETRIEVAL', purpose: 'DELAYED_RECALL', criterionKeys: [], claimKeys: ['retry-classification'], observedAt: '2026-09-04T00:00:00.000Z', independence: 'INDEPENDENT' }),
    ], '2026-09-07T00:00:00.000Z');
    expect(result[0]).toMatchObject({ state: 'DEMONSTRATED', verified: false });
  });

  it('does not use training, personal or outcome retrieval as mastery proof', () => {
    const result = projectKnowledgeState([requirement], [
      evidence({ source: 'RETRIEVAL', purpose: 'TRAINING', criterionKeys: [], claimKeys: ['retry-classification'] }),
      evidence({ id: 'e-2', source: 'RETRIEVAL', purpose: 'PERSONAL', criterionKeys: [], claimKeys: ['retry-classification'] }),
      evidence({ id: 'e-3', source: 'RETRIEVAL', purpose: 'OUTCOME', criterionKeys: [], claimKeys: ['retry-classification'] }),
    ], '2026-09-07T00:00:00.000Z');
    expect(result[0].state).toBe('UNKNOWN');
  });

  it('surfaces conflict instead of hiding a newer failure behind an older pass', () => {
    const result = projectKnowledgeState([requirement], [
      evidence({ observedAt: '2026-09-01T00:00:00.000Z' }),
      evidence({ id: 'e-2', passed: false, observedAt: '2026-09-06T00:00:00.000Z' }),
    ], '2026-09-07T00:00:00.000Z');
    expect(result[0]).toMatchObject({ state: 'CONFLICT', evidenceSufficiency: 'CONFLICT', achievement: 'BELOW' });
  });

  it('uses an explicitly replacing decision to resolve an earlier conflicting result', () => {
    const result = projectKnowledgeState([requirement], [
      evidence({ id: 'e-1', passed: false, observedAt: '2026-09-01T00:00:00.000Z' }),
      evidence({ id: 'e-2', passed: true, replacesEvidenceId: 'e-1', observedAt: '2026-09-06T00:00:00.000Z' }),
      evidence({ id: 'e-3', source: 'PRACTICAL', criterionKeys: ['practical-review'], replacesEvidenceId: 'practical-old' }),
    ], '2026-09-07T00:00:00.000Z');
    expect(result[0].state).toBe('DEMONSTRATED');
    expect(result[0].evidenceSufficiency).toBe('SUFFICIENT');
    expect(result[0].evidenceRefs).toContain('e-2');
  });

  it('keeps a current decision usable when an older decision is stale', () => {
    const staleRequirement = { ...requirement, freshnessWindowDays: 7 };
    const result = projectKnowledgeState([staleRequirement], [
      evidence({ id: 'old', observedAt: '2026-08-01T00:00:00.000Z' }),
      evidence({ id: 'current', observedAt: '2026-09-06T00:00:00.000Z' }),
      evidence({ id: 'practical-current', source: 'PRACTICAL', criterionKeys: ['practical-review'], observedAt: '2026-09-06T00:00:00.000Z' }),
    ], '2026-09-07T00:00:00.000Z');
    expect(result[0]).toMatchObject({ state: 'DEMONSTRATED', freshness: 'CURRENT' });
  });

  it('marks evidence stale only when the published requirement has a freshness window', () => {
    const staleRequirement = { ...requirement, freshnessWindowDays: 7 };
    const result = projectKnowledgeState([staleRequirement], [
      evidence(),
      evidence({ id: 'e-2', source: 'PRACTICAL', criterionKeys: ['practical-review'], observedAt: '2026-08-01T00:00:00.000Z' }),
    ], '2026-09-07T00:00:00.000Z');
    expect(result[0].freshness).toBe('STALE');
    expect(result[0].state).toBe('STALE');
  });

  it('honors criterion-level minimum scores instead of a global total', () => {
    const scoredRequirement = { ...requirement, criteria: requirement.criteria.map((criterion) => ({ ...criterion, minScore: 80 })) };
    const result = projectKnowledgeState([scoredRequirement], [
      evidence({ score: 75 }),
      evidence({ id: 'e-2', source: 'PRACTICAL', criterionKeys: ['practical-review'], score: 90 }),
    ], '2026-09-07T00:00:00.000Z');
    expect(result[0]).toMatchObject({ achievement: 'BELOW', state: 'INSUFFICIENT' });
  });

  it('marks a definition-version mismatch stale instead of reusing incompatible evidence', () => {
    const versionedRequirement = { ...requirement, definitionVersion: 'v2' };
    const result = projectKnowledgeState([versionedRequirement], [evidence({ definitionVersion: 'v1' })], '2026-09-07T00:00:00.000Z');
    expect(result[0]).toMatchObject({ freshness: 'STALE', state: 'STALE' });
  });

  it('rejects evidence produced by a mismatched producerVersionId', () => {
    const pinnedRequirement: KnowledgeRequirement = {
      ...requirement,
      criteria: [
        { key: 'objective-pass', source: 'OBJECTIVE', producerVersionId: 'assessment-v1' },
      ],
      verification: { requiresDelayedRecall: true },
    };
    const mismatched = projectKnowledgeState(
      [pinnedRequirement],
      [evidence({ producerVersionId: 'assessment-v2' })],
      '2026-09-07T00:00:00.000Z',
    );
    expect(mismatched[0]).toMatchObject({ state: 'UNKNOWN', achievement: 'UNOBSERVED', missingCriteria: ['objective-pass'] });

    const matched = projectKnowledgeState(
      [pinnedRequirement],
      [evidence({ producerVersionId: 'assessment-v1' })],
      '2026-09-07T00:00:00.000Z',
    );
    expect(matched[0]).toMatchObject({ state: 'DEMONSTRATED', achievement: 'ATTAINED', missingCriteria: [] });
  });

  it('rejects evidence that omits a pinned producerVersionId', () => {
    const pinnedRequirement: KnowledgeRequirement = {
      ...requirement,
      criteria: [{ key: 'objective-pass', source: 'OBJECTIVE', producerVersionId: 'assessment-v1' }],
    };
    const result = projectKnowledgeState(
      [pinnedRequirement],
      [evidence({ producerVersionId: undefined })],
      '2026-09-07T00:00:00.000Z',
    );
    expect(result[0]).toMatchObject({ state: 'UNKNOWN', missingCriteria: ['objective-pass'] });
  });

  it('verifies a retrieval-only requirement when delayed recall criterion passes', () => {
    const retrievalOnlyReq: KnowledgeRequirement = {
      claimKey: 'retrieval-only-claim',
      description: 'Delayed recall verification claim',
      conceptKeys: [],
      skillKeys: ['skill-1'],
      unitKeys: ['unit-1'],
      criteria: [
        { key: 'delayed', source: 'RETRIEVAL', retrievalItemIds: ['item-1'], minScore: 70 },
      ],
      verification: { requiresDelayedRecall: true },
    };
    const result = projectKnowledgeState(
      [retrievalOnlyReq],
      [{
        id: 'retrieval-1',
        source: 'RETRIEVAL',
        claimKeys: ['retrieval-only-claim'],
        criterionKeys: ['delayed'],
        purpose: 'DELAYED_RECALL',
        passed: true,
        score: 100,
        dueAt: '2026-09-01T00:00:00.000Z',
        observedAt: '2026-09-02T00:00:00.000Z',
        verificationEligible: true,
        independence: 'INDEPENDENT',
        verified: true,
      }],
      '2026-09-03T00:00:00.000Z',
    );
    expect(result[0]).toMatchObject({ state: 'VERIFIED', achievement: 'ATTAINED', missingCriteria: [] });
  });
});
