import { describe, expect, it } from 'vitest';
import { groupRankedGoalResources, rankGoalResourceCandidates, type GoalResourceCandidate } from '../src/goal-resource-discovery.js';

function candidate(input: Partial<GoalResourceCandidate> & Pick<GoalResourceCandidate, 'id' | 'title'>): GoalResourceCandidate {
  return {
    id: input.id,
    kind: input.kind ?? 'LEARNING_UNIT',
    title: input.title,
    href: input.href ?? `/learn/${input.id}`,
    reason: input.reason ?? 'Mapped to a current knowledge need.',
    needKey: input.needKey,
    versionKey: input.versionKey,
    versionLabel: input.versionLabel,
    accessReason: input.accessReason,
    role: input.role,
    claimKeys: input.claimKeys ?? ['claim.request-race'],
    unitKeys: input.unitKeys ?? [],
    conceptKeys: input.conceptKeys ?? [],
    estimatedMinutes: input.estimatedMinutes ?? null,
    access: input.access ?? 'AVAILABLE',
    freshness: input.freshness,
  };
}

describe('rankGoalResourceCandidates', () => {
  it('keeps external News and discussions outside grounded Goal resources despite matching mappings', () => {
    const resources = rankGoalResourceCandidates([
      candidate({ id: 'news', title: 'Request race release', kind: 'TECHNOLOGY', unitKeys: ['REQUEST_RACE'], conceptKeys: ['REQUEST_RACE'] }),
      candidate({ id: 'news-discussion', title: 'News discussion', kind: 'DISCUSSION', unitKeys: ['REQUEST_RACE'], conceptKeys: ['REQUEST_RACE'] }),
      candidate({ id: 'knowledge', title: 'Foundation Unit', unitKeys: ['REQUEST_RACE'] }),
    ], { focusUnitKey: 'REQUEST_RACE', unresolvedClaimKeys: ['claim.request-race'], weeklyBudgetMinutes: 60 });
    expect(resources.map((resource) => resource.id)).toEqual(['knowledge']);
  });
  it('lets evidence remove resources for claims already demonstrated', () => {
    const recommendations = rankGoalResourceCandidates(
      [candidate({ id: 'request-race', title: 'Request race' })],
      { unresolvedClaimKeys: [], weeklyBudgetMinutes: 60 },
    );

    expect(recommendations).toEqual([]);
  });

  it('keeps focus ahead of effort even when the weekly budget decreases', () => {
    const options = [
      candidate({ id: 'focus', title: 'Focused Unit', unitKeys: ['REQUEST_RACE'], conceptKeys: ['REQUEST_RACE'], estimatedMinutes: 25 }),
      candidate({ id: 'shorter', title: 'Shorter Unit', claimKeys: ['claim.request-race'], estimatedMinutes: 20 }),
    ];

    const generous = rankGoalResourceCandidates(options, {
      focusUnitKey: 'REQUEST_RACE',
      focusConceptKey: 'REQUEST_RACE',
      unresolvedClaimKeys: ['claim.request-race'],
      weeklyBudgetMinutes: 90,
    });
    const limited = rankGoalResourceCandidates(options, {
      focusUnitKey: 'REQUEST_RACE',
      focusConceptKey: 'REQUEST_RACE',
      unresolvedClaimKeys: ['claim.request-race'],
      weeklyBudgetMinutes: 15,
    });

    expect(generous[0]?.id).toBe('focus');
    expect(limited[0]?.id).toBe('focus');
  });

  it('keeps a public Course detail candidate while excluding a gated Unit target', () => {
    const recommendations = rankGoalResourceCandidates([
      candidate({ id: 'gated-unit', title: 'Paid Unit', unitKeys: ['REQUEST_RACE'], access: 'UNAVAILABLE' }),
      candidate({ id: 'course-detail', title: 'Course details', kind: 'COURSE', unitKeys: ['REQUEST_RACE'], access: 'DETAIL_PAGE' }),
    ], {
      focusUnitKey: 'REQUEST_RACE',
      unresolvedClaimKeys: ['claim.request-race'],
      weeklyBudgetMinutes: 60,
    });

    expect(recommendations.map((item) => item.id)).toEqual(['course-detail']);
  });

  it('uses exact concept and prerequisite keys and drops unrelated candidates', () => {
    const recommendations = rankGoalResourceCandidates([
      candidate({ id: 'prerequisite', title: 'Prerequisite', claimKeys: [], unitKeys: ['HTTP_REQUESTS'] }),
      candidate({ id: 'keyword-only', title: 'HTTP request guide', claimKeys: [], unitKeys: [], conceptKeys: ['HTTP'] }),
    ], {
      focusUnitKey: 'REQUEST_RACE',
      unresolvedClaimKeys: ['claim.request-race'],
      prerequisiteUnitKeys: ['HTTP_REQUESTS'],
      weeklyBudgetMinutes: 60,
    });

    expect(recommendations.map((item) => item.id)).toEqual(['prerequisite']);
    expect(recommendations[0]?.relevance).toBe('PREREQUISITE');
  });

  it('returns an empty result when no candidate has an exact knowledge mapping', () => {
    const recommendations = rankGoalResourceCandidates([
      candidate({ id: 'keyword-only', title: 'HTTP request guide', claimKeys: [], unitKeys: [], conceptKeys: ['HTTP'] }),
    ], {
      focusUnitKey: 'REQUEST_RACE',
      focusConceptKey: 'REQUEST_RACE',
      unresolvedClaimKeys: ['claim.request-race'],
      weeklyBudgetMinutes: 60,
    });

    expect(recommendations).toEqual([]);
  });

  it('excludes stale resources while allowing resources with unknown freshness', () => {
    const recommendations = rankGoalResourceCandidates([
      candidate({ id: 'stale', title: 'Old guide', freshness: 'STALE' }),
      candidate({ id: 'unknown', title: 'Unreviewed freshness', freshness: 'UNKNOWN' }),
    ], {
      unresolvedClaimKeys: ['claim.request-race'],
      weeklyBudgetMinutes: 60,
    });

    expect(recommendations.map((item) => item.id)).toEqual(['unknown']);
  });

  it('groups alternatives by exact need and version while keeping different versions separate', () => {
    const recommendations = rankGoalResourceCandidates([
      candidate({ id: 'unit-v5', title: 'Self-check', versionKey: 'pack-v5', versionLabel: 'v5', claimKeys: ['claim.request-race'] }),
      candidate({ id: 'pack-v5', title: 'Pack', kind: 'GOAL_PACK', versionKey: 'pack-v5', versionLabel: 'v5', claimKeys: ['claim.request-race'] }),
      candidate({ id: 'unit-v6', title: 'Self-check', versionKey: 'pack-v6', versionLabel: 'v6', claimKeys: ['claim.request-race'] }),
    ], {
      unresolvedClaimKeys: ['claim.request-race'],
      weeklyBudgetMinutes: 60,
    });

    const groups = groupRankedGoalResources(recommendations);
    expect(groups).toHaveLength(2);
    expect(groups.map((group) => group.versionLabel)).toEqual(['v5', 'v6']);
    expect(groups[0]?.resources.map((resource) => resource.id)).toEqual(['pack-v5', 'unit-v5']);
  });

  it('deduplicates the same mapped resource identity before grouping', () => {
    const duplicate = candidate({ id: 'request-race', title: 'Request race', versionKey: 'pack-v6' });
    const recommendations = rankGoalResourceCandidates([duplicate, duplicate], {
      unresolvedClaimKeys: ['claim.request-race'],
      weeklyBudgetMinutes: 60,
    });

    expect(recommendations.map((item) => item.id)).toEqual(['request-race']);
    expect(groupRankedGoalResources(recommendations)).toHaveLength(1);
  });
});
