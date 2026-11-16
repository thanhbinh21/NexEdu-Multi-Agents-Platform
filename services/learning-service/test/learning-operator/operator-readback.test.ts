import { describe, expect, it } from 'vitest';
import { verifyOperatorSnapshot } from '../../src/modules/agent-owner/operator/operator-write-boundary.js';
import { personalFingerprint } from '../../src/modules/roadmap-knowledge/roadmap/personal-roadmap-command.js';

describe('operator readback version planes', () => {
  const document = { placements: ['canonical-item'] };
  const state = { notes: {}, selectedChoices: {} };
  const snapshot = { ownerId: 'learner', planId: 'plan', title: 'Plan', status: 'ACTIVE', planRevision: 1,
    sourceRoadmapId: null, document, learningState: state, progressRevision: 5 };
  const proof = { ownerId: 'learner', planId: 'plan', planRevision: 1, progressRevision: 5, title: 'Plan', status: 'ACTIVE',
    documentHash: personalFingerprint(document), initStateHash: personalFingerprint(state) };
  it('verifies initial local state regardless of unrelated shared canonical completion', () => {
    expect(verifyOperatorSnapshot(proof, snapshot).kind).toBe('COMPLETE');
    expect(verifyOperatorSnapshot(proof, { ...snapshot, progressRevision: 9 }).kind).toBe('COMPLETE');
  });
  it('recognizes a legitimate local note update at a later progress epoch', () => {
    expect(verifyOperatorSnapshot(proof, { ...snapshot, learningState: { notes: { item: 'Learner note' } }, progressRevision: 6 }).kind).toBe('APPLIED_THEN_LEARNING_CHANGED');
  });
  it('reports same-revision corruption, later edits, and missing proof honestly', () => {
    expect(verifyOperatorSnapshot(proof, { ...snapshot, document: {} }).kind).toBe('INTEGRITY_FAILURE');
    expect(verifyOperatorSnapshot(proof, { ...snapshot, learningState: {} }).kind).toBe('INTEGRITY_FAILURE');
    expect(verifyOperatorSnapshot(proof, { ...snapshot, planRevision: 2, title: 'Edited' }).kind).toBe('APPLIED_THEN_CHANGED');
    expect(verifyOperatorSnapshot(null, snapshot).kind).toBe('APPLIED_UNVERIFIED');
    expect(verifyOperatorSnapshot({ ...proof, status: 'ARCHIVED' }, { ...snapshot, status: 'ARCHIVED', document: {} }).kind).toBe('INTEGRITY_FAILURE');
  });
  it('allows a cloned roadmap only when the commit proof binds its exact source', () => {
    const cloned = { ...snapshot, sourceRoadmapId: 'roadmap.public-source' };
    expect(verifyOperatorSnapshot({ ...proof, sourceRoadmapId: cloned.sourceRoadmapId }, cloned).kind).toBe('COMPLETE');
    expect(verifyOperatorSnapshot({ ...proof, sourceRoadmapId: 'roadmap.other-source' }, cloned).kind).toBe('INTEGRITY_FAILURE');
    expect(verifyOperatorSnapshot(proof, cloned).kind).toBe('INTEGRITY_FAILURE');
  });
});
