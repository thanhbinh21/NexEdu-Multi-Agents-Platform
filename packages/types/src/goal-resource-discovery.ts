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

    const mapsToFocus = intersects(candidate.unitKeys, focusKeys) || intersects(candidate.conceptKeys, focusKeys);
    const matchesUnresolvedClaim = intersects(candidate.claimKeys, unresolvedClaims);
    const isPrerequisite = intersects(candidate.unitKeys, prerequisites);
    if (!mapsToFocus && !matchesUnresolvedClaim && !isPrerequisite) return [];

    // A mapped resource for a fully demonstrated need is no longer a gap
    // recommendation, even if its concept happens to be the learner's focus.
    if (candidate.claimKeys.length > 0 && !matchesUnresolvedClaim && !isPrerequisite) return [];
    if (unresolvedClaims.size === 0 && !isPrerequisite) return [];

    seenCandidates.add(candidateKey);

    const relevance: GoalResourceRelevance = mapsToFocus
      ? 'FOCUS'
      : matchesUnresolvedClaim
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
