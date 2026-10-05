import { describe, expect, it } from 'vitest';
import { getReviewedContributionGoalNeeds, groupRankedGoalResources, rankGoalResourceCandidates, type ContributionGoalContext, type ContributionGoalSnapshot, type GoalResourceCandidate } from '../src/goal-resource-discovery.js';

function candidate(input: Partial<GoalResourceCandidate> & Pick<GoalResourceCandidate, 'id' | 'title'>): GoalResourceCandidate {
  return {
    id: input.id,
    kind: input.kind ?? 'LEARNING_UNIT',
    title: input.title,
    href: input.href ?? `/learn/${input.id}`,
    reason: input.reason ?? 'Mapped to a current knowledge need.',
    needKey: input.needKey,
    foundationRelationUnitKeys: input.foundationRelationUnitKeys,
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

  it('keeps an accepted Foundation relation optional and claimless while ranking it for the exact unresolved Unit', () => {
    const recommendations = rankGoalResourceCandidates([
      candidate({
        id: 'contribution-unit',
        title: 'Optional recovery explanation',
        role: 'ADDITIONAL',
        claimKeys: [],
        unitKeys: ['CONTRIBUTION_UNIT'],
        foundationRelationUnitKeys: ['REQUEST_RECOVERY'],
      }),
    ], {
      unresolvedClaimKeys: [],
      unresolvedUnitKeys: ['REQUEST_RECOVERY'],
      weeklyBudgetMinutes: 60,
    });

    expect(recommendations.map((resource) => resource.id)).toEqual(['contribution-unit']);
    expect(recommendations[0]).toMatchObject({ role: 'ADDITIONAL', claimKeys: [], relevance: 'KNOWLEDGE_GAP' });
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

function reviewedContribution(overrides: Partial<ContributionGoalSnapshot> = {}): ContributionGoalSnapshot {
  return {
    versionId: 'contribution-v1',
    key: 'OPTIONAL_RECOVERY_EXPLANATION',
    title: 'Recovery explanation',
    version: 1,
    status: 'PUBLISHED',
    targetClaims: [],
    units: [{ id: 'contribution-u1', key: 'CONTRIBUTION_RECOVERY', title: 'Recovery explanation', estimatedMinutes: 15, courseId: null, courseVersionId: null, lessonVersionId: null }],
    metadata: {
      schemaVersion: 1,
      author: { kind: 'CREATOR', id: 'creator-1', displayName: 'Creator One' },
      scopeSummary: 'An optional comment recovery explanation.',
      rights: {
        basis: 'ORIGINAL_CREATOR_CONTENT', evidenceReference: 'Creator attestation', hostingGranted: true,
        retainPublishedVersions: true, maintenanceAllowed: false, terms: 'Host this exact published revision.',
      },
      relations: [{ kind: 'ALTERNATIVE_EXPLANATION', foundationPackVersionId: 'foundation-v6', foundationUnitId: 'foundation-o4', rationale: 'Explains the same bounded recovery need.' }],
    },
    // Course exposes this owner-validated proof only after matching the exact snapshot hash.
    review: { authority: 'NEXEDU_EDITORIAL', reviewedAt: '2026-10-04T00:00:00.000Z', contentHash: 'a'.repeat(64), relationDecisions: [{ relationIndex: 0, status: 'ACCEPTED' }] },
    ...overrides,
  };
}

function contributionContext(overrides: Partial<ContributionGoalContext> = {}): ContributionGoalContext {
  return {
    selectedFoundation: {
      versionId: 'foundation-v6',
      key: 'GOAL_PUBLIC_WEB_API_FOUNDATION',
      version: 6,
      status: 'PUBLISHED',
      support: 'SUPPORTED_LIVE',
      units: [{ id: 'foundation-o4', key: 'REQUEST_RECOVERY', title: 'Bounded recovery', conceptKey: 'REQUEST_RECOVERY', estimatedMinutes: 20 }],
    },
    neededUnits: [{ id: 'foundation-o4', key: 'REQUEST_RECOVERY', title: 'Bounded recovery', conceptKey: 'REQUEST_RECOVERY', coveredClaimKeys: ['claim.request-recovery'], lifecycleAllowed: true, freshness: 'CURRENT' }],
    ...overrides,
  };
}

describe('getReviewedContributionGoalNeeds', () => {
  it('uses exact accepted Foundation relations even when contribution concepts differ, without changing the selected need', () => {
    const context = contributionContext();
    const before = structuredClone(context);
    const needs = getReviewedContributionGoalNeeds(reviewedContribution(), context);

    expect(needs.map((need) => need.id)).toEqual(['foundation-o4']);
    expect(needs[0]?.coveredClaimKeys).toEqual(['claim.request-recovery']);
    expect(context).toEqual(before);
  });

  it.each(['PENDING', 'DISPUTED', 'REJECTED'] as const)('excludes %s relations despite matching concept or prerequisite labels', (status) => {
    const contribution = reviewedContribution();
    contribution.review!.relationDecisions[0]!.status = status;
    expect(getReviewedContributionGoalNeeds(contribution, contributionContext())).toEqual([]);
  });

  it('requires both the exact selected revision and its explicit needed Unit, never a pack-wide or same-key relation', () => {
    const wrongVersion = reviewedContribution();
    wrongVersion.metadata!.relations[0]!.foundationPackVersionId = 'foundation-v5';
    const wrongUnit = reviewedContribution();
    wrongUnit.metadata!.relations[0]!.foundationUnitId = 'other-pack-o4';
    const packOnly = reviewedContribution();
    delete packOnly.metadata!.relations[0]!.foundationUnitId;
    const matchingKeyOnly = reviewedContribution();
    matchingKeyOnly.metadata!.relations[0]!.foundationUnitId = 'another-id-with-same-key';
    for (const contribution of [wrongVersion, wrongUnit, packOnly]) {
      expect(getReviewedContributionGoalNeeds(contribution, contributionContext())).toEqual([]);
    }
    expect(getReviewedContributionGoalNeeds(matchingKeyOnly, contributionContext())).toEqual([]);
  });

  it.each(['OUTSIDE_SUPPORTED_SCOPE', 'CORRECTION_PROPOSAL'] as const)('keeps %s relations outside Goal recommendations even after editorial acceptance', (kind) => {
    const contribution = reviewedContribution();
    contribution.metadata!.relations[0]!.kind = kind;
    expect(getReviewedContributionGoalNeeds(contribution, contributionContext())).toEqual([]);
  });

  it('fails closed for missing, malformed or incomplete owner review proof', () => {
    const missing = reviewedContribution({ review: null });
    const badHash = reviewedContribution();
    badHash.review!.contentHash = 'stale-or-invalid';
    const badTimestamp = reviewedContribution();
    badTimestamp.review!.reviewedAt = 'not-a-time';
    const missingDecision = reviewedContribution();
    missingDecision.review!.relationDecisions = [];
    const duplicateDecision = reviewedContribution();
    duplicateDecision.metadata!.relations.push({ ...duplicateDecision.metadata!.relations[0]! });
    duplicateDecision.review!.relationDecisions.push({ relationIndex: 0, status: 'ACCEPTED' });
    const missingSecondIndex = reviewedContribution();
    missingSecondIndex.metadata!.relations.push({ ...missingSecondIndex.metadata!.relations[0]! });
    missingSecondIndex.review!.relationDecisions.push({ relationIndex: 2, status: 'ACCEPTED' });
    for (const contribution of [missing, badHash, badTimestamp, missingDecision, duplicateDecision, missingSecondIndex]) {
      expect(getReviewedContributionGoalNeeds(contribution, contributionContext())).toEqual([]);
    }
  });

  it('excludes retired or withdrawn contribution, stale or unavailable needs, and unsupported or noncurrent Foundation', () => {
    for (const status of ['DRAFT', 'RETIRED', 'WITHDRAWN'] as const) {
      expect(getReviewedContributionGoalNeeds(reviewedContribution({ status }), contributionContext())).toEqual([]);
    }
    const stale = contributionContext();
    stale.neededUnits = stale.neededUnits.map((need) => ({ ...need, freshness: 'STALE' }));
    const unavailable = contributionContext();
    unavailable.neededUnits = unavailable.neededUnits.map((need) => ({ ...need, lifecycleAllowed: false }));
    const oldFoundation = contributionContext();
    oldFoundation.selectedFoundation!.version = 5;
    const unsupportedFoundation = contributionContext();
    unsupportedFoundation.selectedFoundation!.support = 'EXPLORATION';
    const differentSelectedVersion = contributionContext();
    differentSelectedVersion.selectedFoundation!.versionId = 'another-foundation-v6';
    for (const context of [stale, unavailable, oldFoundation, unsupportedFoundation, differentSelectedVersion, contributionContext({ selectedFoundation: null })]) {
      expect(getReviewedContributionGoalNeeds(reviewedContribution(), context)).toEqual([]);
    }
  });

  it('requires the exact selected Foundation Unit ID and current supported v6 pack identity', () => {
    const sameKeyDifferentUnit = contributionContext();
    sameKeyDifferentUnit.selectedFoundation!.units[0]!.id = 'different-unit-id';
    const mismatchedNeedKey = contributionContext();
    mismatchedNeedKey.neededUnits[0]!.key = 'DIFFERENT_KEY';
    for (const context of [sameKeyDifferentUnit, mismatchedNeedKey]) {
      expect(getReviewedContributionGoalNeeds(reviewedContribution(), context)).toEqual([]);
    }
  });

  it('rejects Course-backed, claim-producing and unhostable contributions', () => {
    const noRights = reviewedContribution();
    noRights.metadata!.rights.hostingGranted = false;
    for (const contribution of [
      reviewedContribution({ units: [{ courseId: 'course-1' }] }),
      reviewedContribution({ units: [{ courseId: null, courseVersionId: 'course-version-1' }] }),
      reviewedContribution({ targetClaims: ['creator.mastery'] }),
      noRights,
    ]) {
      expect(getReviewedContributionGoalNeeds(contribution, contributionContext())).toEqual([]);
    }
  });
});
