import { describe, expect, it } from 'vitest';
import {
  buildCuratedPathProjection,
  projectSkillGap,
  projectMastery,
  recommendNextAction,
  validateRequiresDag,
} from '../src/learning-foundation.js';

describe('learning-foundation policies', () => {
  it('keeps missing evidence UNKNOWN instead of treating it as a failed skill', () => {
    expect(projectSkillGap({ skillKey: 'API_DESIGN', requiredLevel: 3, evidence: [] }, 'gap-v1')).toMatchObject({
      observedLevel: null,
      confidence: 'LOW',
      gapStatus: 'UNKNOWN',
      policyVersion: 'gap-v1',
    });
  });

  it('uses the strongest valid evidence and keeps trace references', () => {
    expect(projectSkillGap({
      skillKey: 'API_DESIGN',
      requiredLevel: 3,
      evidence: [
        { sourceType: 'SELF_REPORT', sourceId: 'self-1', observedLevel: 4 },
        { sourceType: 'PRACTICAL_REVIEW', sourceId: 'review-1', observedLevel: 2, reviewed: true },
        { sourceType: 'PRACTICAL_REVIEW', sourceId: 'review-2', observedLevel: 3, reviewed: true },
      ],
    }, 'gap-v1')).toMatchObject({
      observedLevel: 3,
      confidence: 'HIGH',
      gapStatus: 'READY',
      evidenceRefs: ['review-2'],
    });
  });

  it('rejects cycles in REQUIRES while allowing non-prerequisite relations', () => {
    expect(validateRequiresDag([
      { fromSkillKey: 'A', toSkillKey: 'B', relationType: 'REQUIRES' },
      { fromSkillKey: 'B', toSkillKey: 'A', relationType: 'REQUIRES' },
      { fromSkillKey: 'A', toSkillKey: 'B', relationType: 'RELATED_TO' },
    ])).toMatchObject({ valid: false, cycle: ['A', 'B', 'A'] });
  });

  it('does not prune an unknown prerequisite from a curated projection', () => {
    const projection = buildCuratedPathProjection({
      items: [
        { id: 'advanced', version: 'course-v2', skillKeys: ['REACT_UI'], prerequisiteKeys: ['JAVASCRIPT_CORE'], curatorOrder: 2 },
        { id: 'base', version: 'course-v1', skillKeys: ['JAVASCRIPT_CORE'], prerequisiteKeys: [], curatorOrder: 1 },
      ],
      gaps: [{ skillKey: 'JAVASCRIPT_CORE', requiredLevel: 3, observedLevel: null, confidence: 'LOW', gapStatus: 'UNKNOWN', evidenceRefs: [], policyVersion: 'gap-v1', computedAt: '2026-09-04T00:00:00.000Z' }],
    });

    expect(projection.items.map((item) => [item.id, item.eligibility])).toEqual([
      ['base', 'ELIGIBLE'],
      ['advanced', 'BLOCKED'],
    ]);
  });

  it('chooses the first eligible action by deterministic policy and exposes two alternatives', () => {
    const result = recommendNextAction({
      policyVersion: 'recommendation-v1',
      candidates: [
        { action: 'NEXT_CURATED_UNIT', targetType: 'LEARNING_UNIT', targetId: 'unit-2', estimatedMinutes: 20, authorized: true, entitled: true, definitionPublished: true, prerequisitesSatisfied: true, freshnessOk: true, lifecycleAllowed: true },
        { action: 'RETRIEVAL_DUE', targetType: 'RETRIEVAL_ITEM', targetId: 'review-1', estimatedMinutes: 5, authorized: true, entitled: true, definitionPublished: true, prerequisitesSatisfied: true, freshnessOk: true, lifecycleAllowed: true },
        { action: 'PRACTICAL_TASK', targetType: 'PRACTICAL_TASK', targetId: 'task-1', estimatedMinutes: 30, authorized: true, entitled: true, definitionPublished: true, prerequisitesSatisfied: true, freshnessOk: true, lifecycleAllowed: true },
      ],
    });

    expect(result).toMatchObject({
      action: 'RETRIEVAL_DUE',
      targetId: 'review-1',
      reasonCode: 'RETRIEVAL_DUE',
      policyVersion: 'recommendation-v1',
    });
    expect(result.alternatives).toHaveLength(2);
  });

  it('does not promote a single aggregate or self-report into VERIFIED mastery', () => {
    expect(projectMastery({
      skillKey: 'API_DESIGN',
      requiredLevel: 3,
      evidence: [{ sourceType: 'PRACTICAL_REVIEW', evidenceRef: 'review-1', evidenceLevel: 3, verified: true }],
      delayedRecallPassed: false,
    }, 'mastery-v1')).toMatchObject({ state: 'DEMONSTRATED', evidenceRefs: ['review-1'] });
  });
});
