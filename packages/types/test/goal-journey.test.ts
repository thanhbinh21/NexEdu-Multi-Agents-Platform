import { describe, expect, it } from 'vitest';
import { projectGoalPath, resolveGoalNextAction, resolveFoundationNextAction, selectJourneyScope } from '../src/goal-journey.js';

const base = {
  entitled: true,
  definitionPublished: true,
  lifecycleAllowed: true,
  freshness: 'CURRENT' as const,
};

describe('goal journey policy', () => {
  it('focus selects only the target and transitive prerequisites, never a title match', () => {
    const units = ['one', 'two', 'three', 'other'].map((key, index) => ({ ...base, id: key, key, title: key, order: index, prerequisiteKeys: key === 'three' ? ['two'] : key === 'two' ? ['one'] : [] }));
    expect(selectJourneyScope(units, 'three').map(unit => unit.key)).toEqual(['one', 'two', 'three']);
    expect(selectJourneyScope(units, 'unknown')).toEqual([]);
  });

  it('self-check moves instruction forward without awarding formal achievement', () => {
    const units = ['one', 'two'].map((key, order) => ({ ...base, id: key, key, title: key, order, prerequisiteKeys: [] }));
    const path = projectGoalPath({ units, requirements: [], claims: [], policyVersion: 'm3' });
    const progression = { revision: 'one', units: [{ unitId: 'one', unitKey: 'one', status: 'SELF_CHECK_RECORDED' as const, attemptIds: ['a'] }, { unitId: 'two', unitKey: 'two', status: 'NOT_STARTED' as const, attemptIds: [] }], recorded: 1, total: 2, completedSelfPractice: false };
    expect(resolveFoundationNextAction({ path, progression, entryMode: 'EVIDENCE_FIRST' })).toMatchObject({ action: 'LEARN_UNIT', targetId: 'two', reasonCode: 'SELF_CHECK_TRY_FIRST' });
    expect(resolveFoundationNextAction({ path, progression: { ...progression, units: progression.units.map(unit => ({ ...unit, status: 'SELF_CHECK_RECORDED' as const })), completedSelfPractice: true }, entryMode: 'FOUNDATION_FIRST' })).toMatchObject({ action: 'NO_ACTION', reasonCode: 'SELF_PRACTICE_RECORDED_NOT_MASTERY' });
    expect(resolveFoundationNextAction({ path: { ...path, units: path.units.map(unit => ({ ...unit, status: 'BLOCKED' as const, reasonCodes: ['UNIT_WITHDRAWN'] })) }, progression: { ...progression, units: progression.units.map(unit => ({ ...unit, status: 'SELF_CHECK_RECORDED' as const })), completedSelfPractice: true }, entryMode: 'FOUNDATION_FIRST' })).toMatchObject({ action: 'BLOCKED', reasonCode: 'UNIT_WITHDRAWN' });
  });
  it('keeps prerequisite order even when display order is different', () => {
    const projection = projectGoalPath({
      policyVersion: 'goal-path-v1',
      requirements: [
        { claimKey: 'advanced', unitKeys: ['advanced'] },
        { claimKey: 'foundation', unitKeys: ['foundation'] },
      ],
      claims: [],
      units: [
        { ...base, id: 'advanced-id', key: 'advanced', title: 'Advanced', order: 1, prerequisiteKeys: ['foundation'] },
        { ...base, id: 'foundation-id', key: 'foundation', title: 'Foundation', order: 99, prerequisiteKeys: [] },
      ],
    });

    expect(projection.units.map((unit) => unit.key)).toEqual(['foundation', 'advanced']);
  });

  it('skips only mapped units whose claims are currently demonstrated', () => {
    const projection = projectGoalPath({
      policyVersion: 'goal-path-v1',
      requirements: [{ claimKey: 'retry', unitKeys: ['retry'], verification: { requiresDelayedRecall: true } }, { claimKey: 'idempotency', unitKeys: ['idempotency'] }],
      claims: [
        { claimKey: 'retry', state: 'DEMONSTRATED', achievement: 'ATTAINED', evidenceSufficiency: 'SUFFICIENT', freshness: 'CURRENT', verified: false, reasonCodes: [] },
        { claimKey: 'idempotency', state: 'UNKNOWN', achievement: 'UNOBSERVED', evidenceSufficiency: 'MISSING', freshness: 'UNKNOWN', verified: false, reasonCodes: [] },
      ],
      units: [
        { ...base, id: 'u2', key: 'idempotency', title: 'Idempotency', order: 2, conceptKey: 'idempotency', prerequisiteKeys: ['retry'], estimatedMinutes: 20 },
        { ...base, id: 'u1', key: 'retry', title: 'Retry', order: 1, conceptKey: 'retry', prerequisiteKeys: [], estimatedMinutes: 15 },
      ],
    });
    expect(projection.units.map((unit) => [unit.key, unit.status])).toEqual([['retry', 'SKIP'], ['idempotency', 'KEEP']]);
  });

  it('fails closed on a prerequisite cycle and keeps unmapped units visible', () => {
    const projection = projectGoalPath({
      policyVersion: 'goal-path-v1', requirements: [], claims: [],
      units: [
        { ...base, id: 'a', key: 'a', title: 'A', order: 1, prerequisiteKeys: ['b'] },
        { ...base, id: 'b', key: 'b', title: 'B', order: 2, prerequisiteKeys: ['a'] },
      ],
    });
    expect(projection.blockedUnitKeys).toEqual(['a', 'b']);
    expect(projection.units[0]?.reasonCodes).toContain('UNIT_PREREQUISITE_CYCLE');
  });

  it('returns waiting instead of claiming achievement when delayed verification is not due', () => {
    const requirements = [{ claimKey: 'retry', unitKeys: ['retry'], verification: { requiresDelayedRecall: true } }];
    const path = projectGoalPath({ policyVersion: 'goal-path-v1', requirements, claims: [{ claimKey: 'retry', state: 'DEMONSTRATED', achievement: 'ATTAINED', evidenceSufficiency: 'SUFFICIENT', freshness: 'CURRENT', verified: false, reasonCodes: ['DELAYED_VERIFICATION_REQUIRED'] }], units: [{ ...base, id: 'u1', key: 'retry', title: 'Retry', order: 1, prerequisiteKeys: [] }] });
    const action = resolveGoalNextAction({ path, claims: [{ claimKey: 'retry', state: 'DEMONSTRATED', achievement: 'ATTAINED', evidenceSufficiency: 'SUFFICIENT', freshness: 'CURRENT', verified: false, reasonCodes: ['DELAYED_VERIFICATION_REQUIRED'] }], requirements, packReady: true });
    expect(action.action).toBe('WAIT_UNTIL');
  });

  it('does not claim achievement from an attained but stale or insufficient claim', () => {
    const requirements = [{ claimKey: 'retry', unitKeys: ['retry'] }];
    const path = projectGoalPath({ policyVersion: 'goal-path-v1', requirements, claims: [], units: [{ ...base, id: 'u1', key: 'retry', title: 'Retry', order: 1, prerequisiteKeys: [] }] });
    const action = resolveGoalNextAction({
      path,
      claims: [{ claimKey: 'retry', state: 'DEMONSTRATED', achievement: 'ATTAINED', evidenceSufficiency: 'INSUFFICIENT', freshness: 'STALE', verified: false, reasonCodes: ['STALE_EVIDENCE'] }],
      requirements,
      packReady: true,
    });
    expect(action.action).toBe('LEARN_UNIT');
  });

  it('fails closed when a pack has no structured requirements', () => {
    const action = resolveGoalNextAction({
      path: { policyVersion: 'goal-path-v1', units: [], blockedUnitKeys: [], reasonCodes: [] },
      claims: [],
      requirements: [],
      packReady: true,
    });
    expect(action).toMatchObject({ action: 'RESELECT_PACK', reasonCode: 'REQUIREMENTS_REQUIRED' });
  });

  it('blocks an inaccessible prerequisite and propagates the block to its dependent', () => {
    const projection = projectGoalPath({
      policyVersion: 'goal-path-v1',
      requirements: [{ claimKey: 'retry', unitKeys: ['retry'] }, { claimKey: 'idempotency', unitKeys: ['idempotency'] }],
      claims: [],
      units: [
        { ...base, id: 'retry-id', key: 'retry', title: 'Retry', order: 1, prerequisiteKeys: [], entitled: false },
        { ...base, id: 'idempotency-id', key: 'idempotency', title: 'Idempotency', order: 2, prerequisiteKeys: ['retry'] },
      ],
    });
    expect(projection.units.map((unit) => [unit.key, unit.status, unit.reasonCodes])).toEqual([
      ['retry', 'BLOCKED', ['NOT_ENTITLED']],
      ['idempotency', 'BLOCKED', ['PREREQUISITE_BLOCKED:retry']],
    ]);
  });

  it('keeps a unit with no claim mapping visible instead of treating it as complete', () => {
    const projection = projectGoalPath({
      policyVersion: 'goal-path-v1',
      requirements: [],
      claims: [],
      units: [{ ...base, id: 'unmapped', key: 'unmapped', title: 'Unmapped', order: 1, prerequisiteKeys: [] }],
    });
    expect(projection.units[0]).toMatchObject({ status: 'KEEP', reasonCodes: ['NO_CLAIM_MAPPING'] });
  });

  it('uses the action priority and preserves claim-level blockers', () => {
    const requirements = [{ claimKey: 'retry', unitKeys: ['retry'], verification: { requiresDelayedRecall: true } }];
    const path = projectGoalPath({ policyVersion: 'goal-path-v1', requirements, claims: [], units: [{ ...base, id: 'retry', key: 'retry', title: 'Retry', order: 1, prerequisiteKeys: [] }] });
    const revision = resolveGoalNextAction({
      path,
      claims: [{ claimKey: 'retry', state: 'INSUFFICIENT', achievement: 'BELOW', evidenceSufficiency: 'MISSING', freshness: 'CURRENT', verified: false, reasonCodes: ['MISSING_CRITERIA'] }],
      requirements,
      revisionSubmission: { id: 'submission-1' },
      dueVerification: { id: 'retrieval-1' },
      packReady: true,
    });
    expect(revision).toMatchObject({ action: 'REVISE_PRACTICE', targetId: 'submission-1', blockingClaimKeys: ['retry'] });

    const due = resolveGoalNextAction({ path, claims: [], requirements, dueRetrieval: { id: 'retrieval-2' }, packReady: true });
    expect(due).toMatchObject({ action: 'RETRIEVAL_DUE', targetId: 'retrieval-2', blockingClaimKeys: ['retry'] });
  });

  it('resolves an exact practice target before selecting a learning unit', () => {
    const requirements = [{ claimKey: 'retry', unitKeys: ['retry'] }];
    const path = projectGoalPath({
      policyVersion: 'goal-path-v1',
      requirements,
      claims: [],
      units: [{ ...base, id: 'retry-id', key: 'retry', title: 'Retry', order: 1, prerequisiteKeys: [] }],
    });

    expect(resolveGoalNextAction({
      path,
      claims: [],
      requirements,
      nextPractice: { id: 'practice-1', estimatedMinutes: 20 },
      packReady: true,
    })).toMatchObject({ action: 'START_PRACTICE', targetType: 'PRACTICAL_TASK', targetId: 'practice-1' });
  });

  it('only closes a goal when every published requirement is current and sufficient', () => {
    const requirements = [{ claimKey: 'retry', unitKeys: ['retry'] }, { claimKey: 'idempotency', unitKeys: ['idempotency'] }];
    const path = projectGoalPath({ policyVersion: 'goal-path-v1', requirements, claims: [], units: [] });
    const action = resolveGoalNextAction({
      path,
      claims: requirements.map((requirement) => ({ claimKey: requirement.claimKey, state: 'VERIFIED' as const, achievement: 'ATTAINED' as const, evidenceSufficiency: 'SUFFICIENT' as const, freshness: 'CURRENT' as const, verified: true, reasonCodes: [] })),
      requirements,
      packReady: true,
    });
    expect(action).toMatchObject({ action: 'GOAL_ACHIEVED', reasonCode: 'ALL_REQUIREMENTS_VERIFIED', blockingClaimKeys: [] });
  });
});
