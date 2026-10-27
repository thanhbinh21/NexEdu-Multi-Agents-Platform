import { describe, expect, it } from 'vitest';
import type { GoalJourneyDto } from '@/app/actions/learning';
import {
  buildLearningUnitHref,
  getGoalJourneyContextKey,
  getSafeJourneyReturnPath,
  hasPinnedGoalPack,
  isSafeJourneyReturnPath,
} from '@/lib/learning/goal-journey';

describe('phase 21 goal journey navigation contract', () => {
  it('rejects unsafe return intents before building a unit link', () => {
    expect(isSafeJourneyReturnPath('/dashboard?goal=FOUNDATION')).toBe(true);
    expect(isSafeJourneyReturnPath('/dashboard/../admin')).toBe(false);
    expect(isSafeJourneyReturnPath('https://example.com')).toBe(false);
    expect(getSafeJourneyReturnPath('https://example.com')).toBe('/dashboard');
    expect(buildLearningUnitHref('unit/one', 'https://example.com')).toBe('/learn/unit/unit%2Fone?returnTo=%2Fdashboard');
  });

  it('keeps the pinned journey identity stable across presentation updates', () => {
    const journey: GoalJourneyDto = {
      status: 'READY',
      goalPlanId: 'plan-1',
      goalId: 'FOUNDATION',
      packVersionId: 'pack-v5',
      knowledgeStateRevision: 'knowledge-2',
      pathRevision: 'path-3',
      nextAction: {
        action: 'NO_ACTION',
        targetType: 'NONE',
        targetId: null,
        reasonCode: 'NO_ACTION',
        estimatedMinutes: 0,
        blockingClaimKeys: [],
        generatedAt: '2026-10-01T00:00:00.000Z',
      },
    };

    expect(getGoalJourneyContextKey(journey)).toBe('plan-1:FOUNDATION:pack-v5:knowledge-2:path-3');
    expect(getGoalJourneyContextKey({ ...journey, pathRevision: 'path-4' })).not.toBe(getGoalJourneyContextKey(journey));
    expect(getGoalJourneyContextKey(null)).toBe('journey:none');
  });

  it('keeps a saved goal editable until a learning pack is pinned', () => {
    expect(hasPinnedGoalPack({ packVersionId: null })).toBe(false);
    expect(hasPinnedGoalPack({ packVersionId: '' })).toBe(false);
    expect(hasPinnedGoalPack({ packVersionId: 'pack-v5' })).toBe(true);
    expect(hasPinnedGoalPack(null)).toBe(false);
  });
});
