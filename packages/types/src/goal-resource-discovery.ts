import type {
  ContributionFoundationRelation,
  CreatorContributionMetadata,
  PublicContributionEditorialReview,
} from './creator-contribution.js';

export type GoalResourceKind = 'LEARNING_UNIT' | 'GOAL_PACK' | 'COURSE' | 'TECHNOLOGY' | 'DISCUSSION';
export type GoalResourceAccess = 'AVAILABLE' | 'DETAIL_PAGE' | 'UNAVAILABLE';
export type GoalResourceRelevance = 'FOCUS' | 'KNOWLEDGE_GAP' | 'PREREQUISITE';
export type GoalResourceRole = 'SAME_SCOPE' | 'VERSION_CHANGE' | 'ADDITIONAL' | 'EXPLORATION';

/** Candidate metadata stays tied to explicit knowledge mappings; no text score or price participates. */
export interface GoalResourceCandidate {
  id: string;
  kind: GoalResourceKind;
  title: string;
  href: string;
  reason: string;
  /** Exact owner-defined need key; derived from mapping keys when omitted. */
  needKey?: string;
  /** Selected Foundation Unit keys resolved from an owner-accepted exact relation. */
  foundationRelationUnitKeys?: string[];
  /** Exact version identity. Missing versions remain separate resources. */
  versionKey?: string;
  versionLabel?: string;
  accessReason?: string;
  role?: GoalResourceRole;
  claimKeys: string[];
  unitKeys: string[];
  conceptKeys: string[];
  estimatedMinutes: number | null;
  access: GoalResourceAccess;
  freshness?: 'CURRENT' | 'STALE' | 'UNKNOWN';
}

export interface GoalResourceRankingContext {
  focusUnitKey?: string | null;
  focusConceptKey?: string | null;
  unresolvedClaimKeys: string[];
  unresolvedUnitKeys?: string[];
  prerequisiteUnitKeys?: string[];
  weeklyBudgetMinutes: number;
}

export interface RankedGoalResource extends GoalResourceCandidate {
  relevance: GoalResourceRelevance;
  estimatedWeeksAtBudget: number | null;
}

export interface RankedGoalResourceGroup<T extends RankedGoalResource = RankedGoalResource> {
  key: string;
  needKey: string;
  versionKey: string;
  versionLabel?: string;
  resources: T[];
}

function intersects(left: readonly string[], right: ReadonlySet<string>): boolean {
  return left.some((key) => right.has(key));
}

/**
 * Keep only candidates connected to the active focus, an unresolved claim, or
 * an explicit prerequisite. Evidence controls eligibility; weekly effort only
 * breaks close relevance ties. Price is intentionally absent from the model.
 */
export function rankGoalResourceCandidates(
  candidates: readonly GoalResourceCandidate[],
  context: GoalResourceRankingContext,
): RankedGoalResource[] {
  const unresolvedClaims = new Set(context.unresolvedClaimKeys);
  const unresolvedUnits = new Set(context.unresolvedUnitKeys ?? []);
  const prerequisites = new Set(context.prerequisiteUnitKeys ?? []);
  const focusKeys = new Set([context.focusUnitKey, context.focusConceptKey].filter((key): key is string => Boolean(key)));
  const weeklyBudgetMinutes = Math.max(1, context.weeklyBudgetMinutes);

  const seenCandidates = new Set<string>();
  return candidates.flatMap((candidate) => {
    // External feeds/discussions are optional discovery surfaces. A mapping
    // never turns them into reviewed knowledge for a Goal.
    if (candidate.kind === 'TECHNOLOGY' || candidate.kind === 'DISCUSSION') return [];
    const candidateKey = `${candidate.kind}\u0000${candidate.id}\u0000${candidate.versionKey ?? ''}`;
    if (seenCandidates.has(candidateKey)) return [];
    if (candidate.access === 'UNAVAILABLE' || candidate.freshness === 'STALE') return [];

    const relationUnitKeys = candidate.foundationRelationUnitKeys ?? [];
    const mapsToFocus = intersects(candidate.unitKeys, focusKeys)
      || intersects(candidate.conceptKeys, focusKeys)
      || intersects(relationUnitKeys, focusKeys);
    const matchesUnresolvedClaim = intersects(candidate.claimKeys, unresolvedClaims);
    const matchesUnresolvedUnit = intersects(relationUnitKeys, unresolvedUnits);
    const isPrerequisite = intersects(candidate.unitKeys, prerequisites);
    if (!mapsToFocus && !matchesUnresolvedClaim && !matchesUnresolvedUnit && !isPrerequisite) return [];

    // A mapped resource for a fully demonstrated need is no longer a gap
    // recommendation, even if its concept happens to be the learner's focus.
    if (candidate.claimKeys.length > 0 && !matchesUnresolvedClaim && !matchesUnresolvedUnit && !isPrerequisite) return [];
    if (unresolvedClaims.size === 0 && unresolvedUnits.size === 0 && !isPrerequisite) return [];

    seenCandidates.add(candidateKey);

    const relevance: GoalResourceRelevance = mapsToFocus
      ? 'FOCUS'
      : matchesUnresolvedClaim || matchesUnresolvedUnit
        ? 'KNOWLEDGE_GAP'
        : 'PREREQUISITE';
    const relevanceScore = relevance === 'FOCUS' ? 1.1 : relevance === 'KNOWLEDGE_GAP' ? 1 : 0.9;
    const effortFit = candidate.estimatedMinutes && candidate.estimatedMinutes > 0
      ? Math.min(1, weeklyBudgetMinutes / candidate.estimatedMinutes)
      : 0.5;
    const score = relevanceScore;

    return [{
      ...candidate,
      relevance,
      estimatedWeeksAtBudget: candidate.estimatedMinutes && candidate.estimatedMinutes > 0
        ? Math.ceil(candidate.estimatedMinutes / weeklyBudgetMinutes)
        : null,
      score,
      effortFit,
    }];
  }).sort((left, right) => right.score - left.score || right.effortFit - left.effortFit || left.title.localeCompare(right.title) || left.id.localeCompare(right.id))
    .map(({ score: _score, effortFit: _effort, ...candidate }) => candidate);
}

/** Group grounded alternatives by exact need and content version, de-duplicating repeated resource IDs. */
export function groupRankedGoalResources<T extends RankedGoalResource>(resources: readonly T[]): RankedGoalResourceGroup<T>[] {
  const groups = new Map<string, RankedGoalResourceGroup<T>>();

  for (const resource of resources) {
    const claimNeed = [...new Set(resource.claimKeys)].sort();
    const mappedNeed = claimNeed.length > 0
      ? `claims:${claimNeed.join(',')}`
      : [...new Set(resource.unitKeys)].sort().join(',')
        ? `units:${[...new Set(resource.unitKeys)].sort().join(',')}`
        : [...new Set(resource.conceptKeys)].sort().join(',')
          ? `concepts:${[...new Set(resource.conceptKeys)].sort().join(',')}`
          : `resource:${resource.kind}:${resource.id}`;
    const needKey = resource.needKey ?? mappedNeed;
    const versionKey = resource.versionKey ?? `resource:${resource.kind}:${resource.id}`;
    const key = `${needKey}\u0000${versionKey}`;
    const existing = groups.get(key);

    if (existing) {
      if (!existing.resources.some((item) => item.kind === resource.kind && item.id === resource.id)) existing.resources.push(resource);
      continue;
    }

    groups.set(key, {
      key,
      needKey,
      versionKey,
      ...(resource.versionLabel ? { versionLabel: resource.versionLabel } : {}),
      resources: [resource],
    });
  }

  return [...groups.values()];
}

export interface ContributionGoalUnit {
  id: string;
  key: string;
  title: string;
  conceptKey?: string | null;
  estimatedMinutes: number;
  courseId: string | null;
  courseVersionId?: string | null;
  lessonVersionId?: string | null;
}

export interface ContributionSelectedFoundation {
  versionId: string;
  key: string;
  version: number;
  status: 'PUBLISHED' | 'RETIRED' | 'WITHDRAWN';
  support: 'SUPPORTED_LIVE' | 'EXPLORATION';
  units: Array<Pick<ContributionGoalUnit, 'id' | 'key' | 'title' | 'conceptKey' | 'estimatedMinutes'>>;
}

export interface ContributionGoalNeed extends Pick<ContributionGoalUnit, 'id' | 'key' | 'title' | 'conceptKey' | 'estimatedMinutes'> {
  coveredClaimKeys: string[];
  lifecycleAllowed: boolean;
  freshness: 'CURRENT' | 'STALE' | 'UNKNOWN';
}

/** Public Course DTO snapshot. Course emits review proof only after exact content-hash validation. */
export interface ContributionGoalSnapshot {
  versionId: string;
  key: string;
  title: string;
  version: number;
  status: 'DRAFT' | 'PUBLISHED' | 'RETIRED' | 'WITHDRAWN';
  targetClaims: string[];
  requirements?: unknown[];
  units: ContributionGoalUnit[];
  metadata: CreatorContributionMetadata | null;
  review: PublicContributionEditorialReview | null;
}

export interface ContributionGoalContext {
  selectedFoundation: ContributionSelectedFoundation | null;
  neededUnits: ContributionGoalNeed[];
}

function nonemptyString(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0;
}

/**
 * Resolve current selected Foundation Unit IDs only through an ACCEPTED,
 * complete public review envelope for this published contribution revision.
 * The relation enables optional discovery only; it creates no claim, evidence,
 * Goal pin, or mastery decision.
 */
export function getReviewedContributionGoalNeeds(
  contribution: ContributionGoalSnapshot,
  context: ContributionGoalContext,
): Array<ContributionGoalNeed & { relation: ContributionFoundationRelation }> {
  const selectedFoundation = context.selectedFoundation;
  const metadata = contribution.metadata;
  const review = contribution.review;

  if (contribution.status !== 'PUBLISHED' || !nonemptyString(contribution.versionId) || !nonemptyString(contribution.key)
    || !nonemptyString(contribution.title) || !Number.isInteger(contribution.version) || contribution.version < 1
    || !Array.isArray(contribution.targetClaims) || contribution.targetClaims.length > 0
    || (contribution.requirements?.length ?? 0) > 0) return [];
  if (!Array.isArray(contribution.units) || contribution.units.length === 0
    || contribution.units.some((unit) => !unit || !nonemptyString(unit.id) || !nonemptyString(unit.key) || !nonemptyString(unit.title)
      || unit.courseId !== null || unit.courseVersionId != null || unit.lessonVersionId != null)) return [];
  if (!metadata || metadata.schemaVersion !== 1 || !Array.isArray(metadata.relations) || metadata.relations.length === 0
    || !metadata.author || !['CREATOR', 'PLATFORM'].includes(metadata.author.kind)
    || !nonemptyString(metadata.author.id) || !nonemptyString(metadata.author.displayName) || !nonemptyString(metadata.scopeSummary)
    || !metadata.rights || !['ORIGINAL_CREATOR_CONTENT', 'ORIGINAL_PLATFORM_CONTENT', 'LICENSED_REUSE', 'WRITTEN_PERMISSION'].includes(metadata.rights.basis)
    || metadata.rights.hostingGranted !== true || metadata.rights.retainPublishedVersions !== true
    || !nonemptyString(metadata.rights.evidenceReference) || !nonemptyString(metadata.rights.terms)) return [];
  if (!review || review.authority !== 'NEXEDU_EDITORIAL' || !nonemptyString(review.reviewedAt)
    || !Number.isFinite(Date.parse(review.reviewedAt)) || !nonemptyString(review.contentHash) || !/^[a-f0-9]{64}$/.test(review.contentHash)
    || !Array.isArray(review.relationDecisions) || review.relationDecisions.length !== metadata.relations.length) return [];

  const relationStatuses = new Map<number, PublicContributionEditorialReview['relationDecisions'][number]['status']>();
  for (const decision of review.relationDecisions) {
    if (!decision || !Number.isInteger(decision.relationIndex) || decision.relationIndex < 0 || decision.relationIndex >= metadata.relations.length
      || !['ACCEPTED', 'PENDING', 'DISPUTED', 'REJECTED'].includes(decision.status)
      || relationStatuses.has(decision.relationIndex)) return [];
    relationStatuses.set(decision.relationIndex, decision.status);
  }
  if (relationStatuses.size !== metadata.relations.length) return [];

  if (!selectedFoundation || selectedFoundation.status !== 'PUBLISHED'
    || selectedFoundation.key !== 'GOAL_PUBLIC_WEB_API_FOUNDATION' || selectedFoundation.version !== 6
    || selectedFoundation.support !== 'SUPPORTED_LIVE' || !nonemptyString(selectedFoundation.versionId)
    || !Array.isArray(selectedFoundation.units) || !Array.isArray(context.neededUnits)) return [];

  if (selectedFoundation.units.some((unit) => !unit || !nonemptyString(unit.id) || !nonemptyString(unit.key))) return [];
  const selectedUnitsById = new Map(selectedFoundation.units.map((unit) => [unit.id, unit]));
  const matches = new Map<string, ContributionGoalNeed & { relation: ContributionFoundationRelation }>();
  for (const [relationIndex, relation] of metadata.relations.entries()) {
    if (!relation || !['ALTERNATIVE_EXPLANATION', 'ADDITIONAL_PRACTICE', 'DEEPER_SCOPE'].includes(relation.kind)
      || relation.foundationPackVersionId !== selectedFoundation.versionId
      || !nonemptyString(relation.foundationUnitId) || !nonemptyString(relation.rationale)
      || relationStatuses.get(relationIndex) !== 'ACCEPTED') continue;

    for (const need of context.neededUnits) {
      if (!need || !nonemptyString(need.id) || !nonemptyString(need.key)
        || need.id !== relation.foundationUnitId || !need.lifecycleAllowed || need.freshness !== 'CURRENT') continue;
      const selectedUnit = selectedUnitsById.get(need.id);
      if (!selectedUnit || selectedUnit.key !== need.key) continue;
      if (!matches.has(need.id)) matches.set(need.id, { ...need, relation });
    }
  }
  return [...matches.values()];
}
