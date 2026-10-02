export type GoalPathUnitStatus = 'KEEP' | 'SKIP' | 'BLOCKED';

export interface GoalJourneyUnitInput {
  id: string;
  key: string;
  title: string;
  order: number;
  conceptKey?: string | null;
  prerequisiteKeys: string[];
  estimatedMinutes?: number;
  courseId?: string | null;
  courseVersionId?: string | null;
  entitled: boolean;
  definitionPublished: boolean;
  lifecycleAllowed: boolean;
  freshness: 'CURRENT' | 'STALE' | 'UNKNOWN';
}

export interface GoalJourneyRequirementInput {
  claimKey: string;
  unitKeys: string[];
  conceptKeys?: string[];
  skillKeys?: string[];
  verification?: { requiresDelayedRecall?: boolean };
  criteria?: Array<{
    key: string;
    source: 'OBJECTIVE' | 'PRACTICAL' | 'RETRIEVAL';
    producerVersionId?: string;
    minScore?: number;
  }>;
}

export interface GoalJourneyClaimInput {
  claimKey: string;
  state: 'UNKNOWN' | 'INSUFFICIENT' | 'DEMONSTRATED' | 'VERIFIED' | 'STALE' | 'CONFLICT';
  achievement: 'UNOBSERVED' | 'BELOW' | 'ATTAINED';
  evidenceSufficiency: 'MISSING' | 'SUFFICIENT' | 'CONFLICT';
  freshness: 'CURRENT' | 'STALE' | 'UNKNOWN';
  verified: boolean;
  reasonCodes: string[];
}

export interface GoalPathUnitDecision extends GoalJourneyUnitInput {
  status: GoalPathUnitStatus;
  reasonCodes: string[];
  coveredClaimKeys: string[];
}

export interface GoalPathProjection {
  units: GoalPathUnitDecision[];
  blockedUnitKeys: string[];
  policyVersion: string;
  reasonCodes: string[];
}

const PROVEN_STATES = new Set(['DEMONSTRATED', 'VERIFIED']);

function stableUnitOrder(left: GoalJourneyUnitInput, right: GoalJourneyUnitInput): number {
  return left.order - right.order || left.key.localeCompare(right.key) || left.id.localeCompare(right.id);
}

function topologicalUnits(units: GoalJourneyUnitInput[]): { ordered: GoalJourneyUnitInput[]; cycle: boolean } {
  const byKey = new Map(units.map((unit) => [unit.key, unit]));
  const indegree = new Map(units.map((unit) => [unit.key, 0]));
  const outgoing = new Map(units.map((unit) => [unit.key, [] as string[]]));
  for (const unit of units) {
    for (const prerequisite of unit.prerequisiteKeys) {
      if (!byKey.has(prerequisite)) continue;
      indegree.set(unit.key, (indegree.get(unit.key) ?? 0) + 1);
      outgoing.get(prerequisite)?.push(unit.key);
    }
  }
  const ready = units.filter((unit) => indegree.get(unit.key) === 0).sort(stableUnitOrder);
  const ordered: GoalJourneyUnitInput[] = [];
  while (ready.length > 0) {
    const current = ready.shift()!;
    ordered.push(current);
    for (const dependent of outgoing.get(current.key) ?? []) {
      const next = (indegree.get(dependent) ?? 0) - 1;
      indegree.set(dependent, next);
      if (next === 0) ready.push(byKey.get(dependent)!);
    }
    ready.sort(stableUnitOrder);
  }
  return { ordered, cycle: ordered.length !== units.length };
}

/**
 * Deterministic minimal path for one published pack. It only removes instruction
 * whose claim coverage is already demonstrated/current; it never infers proof
 * from course progress or from an empty mapping.
 */
export function projectGoalPath(input: {
  units: GoalJourneyUnitInput[];
  requirements: GoalJourneyRequirementInput[];
  claims: GoalJourneyClaimInput[];
  policyVersion: string;
  pathMode?: 'GAP_PRUNED' | 'FIXED_CURATED';
}): GoalPathProjection {
  const claimByKey = new Map(input.claims.map((claim) => [claim.claimKey, claim]));
  const requirementsByUnit = new Map<string, GoalJourneyRequirementInput[]>();
  for (const requirement of input.requirements) {
    for (const unitKey of requirement.unitKeys) requirementsByUnit.set(unitKey, [...(requirementsByUnit.get(unitKey) ?? []), requirement]);
    if (requirement.conceptKeys?.length) {
      for (const unit of input.units) {
        if (unit.conceptKey && requirement.conceptKeys.includes(unit.conceptKey)) requirementsByUnit.set(unit.key, [...(requirementsByUnit.get(unit.key) ?? []), requirement]);
      }
    }
  }

  const { ordered, cycle } = topologicalUnits(input.units);
  const decisions = new Map<string, GoalPathUnitDecision>();
  const globalReasons = cycle ? ['UNIT_PREREQUISITE_CYCLE'] : [];
  for (const unit of ordered) {
    const requirements = [...new Map((requirementsByUnit.get(unit.key) ?? []).map((item) => [item.claimKey, item])).values()];
    const coveredClaimKeys = requirements.map((item) => item.claimKey).sort();
    const reasonCodes: string[] = [];
    let status: GoalPathUnitStatus = 'KEEP';
    if (cycle) {
      status = 'BLOCKED';
    } else if (!unit.entitled) {
      status = 'BLOCKED'; reasonCodes.push('NOT_ENTITLED');
    } else if (!unit.definitionPublished) {
      status = 'BLOCKED'; reasonCodes.push('DEFINITION_UNPUBLISHED');
    } else if (!unit.lifecycleAllowed) {
      status = 'BLOCKED'; reasonCodes.push('LIFECYCLE_BLOCKED');
    } else if (unit.freshness === 'STALE') {
      status = 'BLOCKED'; reasonCodes.push('FRESHNESS_BLOCKED');
    } else if (requirements.length === 0) {
      reasonCodes.push('NO_CLAIM_MAPPING');
    } else if (
      input.pathMode !== 'FIXED_CURATED' &&
      requirements.every((requirement) => {
        const claim = claimByKey.get(requirement.claimKey);
        return Boolean(claim && PROVEN_STATES.has(claim.state) && claim.evidenceSufficiency === 'SUFFICIENT' && claim.freshness === 'CURRENT');
      })
    ) {
      status = 'SKIP'; reasonCodes.push('CLAIMS_ALREADY_DEMONSTRATED');
    }

    for (const prerequisiteKey of unit.prerequisiteKeys) {
      const prerequisite = decisions.get(prerequisiteKey);
      if (!prerequisite) {
        status = 'BLOCKED'; reasonCodes.push('PREREQUISITE_NOT_IN_PACK');
      } else if (prerequisite.status === 'BLOCKED') {
        status = 'BLOCKED'; reasonCodes.push(`PREREQUISITE_BLOCKED:${prerequisiteKey}`);
      }
    }
    decisions.set(unit.key, { ...unit, status, reasonCodes: [...new Set(reasonCodes)], coveredClaimKeys });
  }

  if (cycle) {
    for (const unit of input.units) {
      const current = decisions.get(unit.key);
      if (current) decisions.set(unit.key, { ...current, status: 'BLOCKED', reasonCodes: [...new Set([...current.reasonCodes, 'UNIT_PREREQUISITE_CYCLE'])] });
      else decisions.set(unit.key, { ...unit, status: 'BLOCKED', reasonCodes: ['UNIT_PREREQUISITE_CYCLE'], coveredClaimKeys: [] });
    }
  }
  // Keep the dependency order produced by Kahn's algorithm. Sorting the final
  // result by the author's display order can place a dependent unit before its
  // prerequisite and make a valid path look executable when it is not.
  const finalUnits = (cycle ? input.units : ordered).map((unit) => decisions.get(unit.key)!);
  return {
    units: finalUnits,
    blockedUnitKeys: finalUnits.filter((unit) => unit.status === 'BLOCKED').map((unit) => unit.key),
    policyVersion: input.policyVersion,
    reasonCodes: globalReasons,
  };
}

export type GoalJourneyAction = 'REVISE_PRACTICE' | 'VERIFY_CLAIM' | 'RETRIEVAL_DUE' | 'TAKE_KNOWLEDGE_CHECK' | 'START_PRACTICE' | 'LEARN_UNIT' | 'WAIT_UNTIL' | 'RESELECT_PACK' | 'GOAL_ACHIEVED' | 'BLOCKED' | 'NO_ACTION';

export interface GoalJourneyActionDto {
  action: GoalJourneyAction;
  targetType: string;
  targetId: string | null;
  reasonCode: string;
  estimatedMinutes: number;
  blockingClaimKeys: string[];
  generatedAt: string;
}

export type JourneyAvailability = 'AVAILABLE' | 'ACCESS_REQUIRED' | 'WITHDRAWN' | 'MISSING' | 'DEPENDENCY_UNAVAILABLE';

/** Content-free owner lifecycle metadata. Replacement never implies evidence equivalence. */
export interface GoalPackLifecycleDto {
  id: string;
  packKey: string;
  title: string;
  version: number;
  status: 'DRAFT' | 'PUBLISHED' | 'RETIRED' | 'WITHDRAWN';
  contentAvailable: boolean;
  reason: string | null;
  replacement: {
    id: string; version: number; title: string; packKey: string;
    status: 'DRAFT' | 'PUBLISHED' | 'RETIRED' | 'WITHDRAWN';
    contentAvailable: boolean;
  } | null;
}
/** Product Owner accepted baseline; publication alone never promotes coverage. */
export function getFoundationCoverage(packKey: string, version: number, foundationOwned: boolean) {
  return { support: foundationOwned && packKey === 'GOAL_PUBLIC_WEB_API_FOUNDATION' && version === 6 ? 'SUPPORTED_LIVE' as const : 'EXPLORATION' as const, baseline: 'O1–O4 v6', free: true, masteryFromSelfCheck: false };
}
export interface FoundationProgression {
  revision: string;
  units: Array<{ unitId: string; unitKey: string; status: 'NOT_STARTED' | 'NEEDS_REVISIT' | 'SELF_CHECK_RECORDED'; attemptIds: string[] }>;
  recorded: number;
  total: number;
  completedSelfPractice: boolean;
}

/** Exact selection plus transitive prerequisites; titles never grant scope. */
export function selectJourneyScope<T extends { key: string; conceptKey?: string | null; prerequisiteKeys: string[] }>(units: T[], requestedKey?: string | null): T[] {
  if (!requestedKey) return units;
  const selected = units.filter(unit => unit.key === requestedKey || unit.conceptKey === requestedKey);
  const keys = new Set(selected.map(unit => unit.key));
  const visit = (key: string) => {
    const unit = units.find(candidate => candidate.key === key);
    for (const prerequisite of unit?.prerequisiteKeys ?? []) {
      if (keys.has(prerequisite)) continue;
      keys.add(prerequisite);
      visit(prerequisite);
    }
  };
  selected.forEach(unit => visit(unit.key));
  return units.filter(unit => keys.has(unit.key));
}

/** Self-check changes instruction only; it never writes a formal claim. */
export function resolveFoundationNextAction(input: {
  path: GoalPathProjection;
  progression: FoundationProgression;
  entryMode: GoalPlacementEntryMode;
  generatedAt?: string;
}): GoalJourneyActionDto {
  const generatedAt = input.generatedAt ?? new Date().toISOString();
  const unit = input.path.units.find(candidate => candidate.status !== 'SKIP'
    && (candidate.status === 'BLOCKED' || input.progression.units.find(progress => progress.unitId === candidate.id)?.status !== 'SELF_CHECK_RECORDED'));
  if (!unit) return { action: 'NO_ACTION', targetType: 'FOUNDATION_SUMMARY', targetId: null, reasonCode: 'SELF_PRACTICE_RECORDED_NOT_MASTERY', estimatedMinutes: 0, blockingClaimKeys: [], generatedAt };
  if (unit.status === 'BLOCKED') return { action: 'BLOCKED', targetType: 'LEARNING_UNIT', targetId: unit.id, reasonCode: unit.reasonCodes[0] ?? 'PATH_BLOCKED', estimatedMinutes: 0, blockingClaimKeys: unit.coveredClaimKeys, generatedAt };
  const revisit = input.progression.units.find(progress => progress.unitId === unit.id)?.status === 'NEEDS_REVISIT';
  return { action: 'LEARN_UNIT', targetType: 'LEARNING_UNIT', targetId: unit.id, reasonCode: revisit ? 'SELF_CHECK_NEEDS_REVISIT' : input.entryMode === 'EVIDENCE_FIRST' ? 'SELF_CHECK_TRY_FIRST' : 'FOUNDATION_READ_FIRST', estimatedMinutes: unit.estimatedMinutes ?? 15, blockingClaimKeys: [], generatedAt };
}

export type GoalPlacementEntryMode = 'FOUNDATION_FIRST' | 'EVIDENCE_FIRST';

export interface GoalPlacementProjection {
  focus: {
    status: 'PACK_SCOPE' | 'SUPPORTED' | 'OUTSIDE_COVERAGE';
    requestedKey: string | null;
    matchedUnitKey: string | null;
    supportedUnitKeys: string[];
    currentPackTitle: string;
  };
  entryMode: GoalPlacementEntryMode;
  schedule: {
    remainingUnitMinutes: number;
    weeklyBudgetMinutes: number;
    estimatedWeeksAtBudget: number;
    timeframeWeeks: number | null;
    requiredWeeklyBudgetMinutes: number | null;
    meetsTimeframe: boolean | null;
  };
}

/** Exact pack keys express topic coverage; free-text labels never grant mastery or match by keyword. */
export function projectGoalPlacement(input: {
  topicKey?: string | null;
  packTitle: string;
  experience: string;
  timeframe: string;
  weeklyBudgetMinutes?: number | null;
  path: GoalPathProjection;
}): GoalPlacementProjection {
  const requestedKey = input.topicKey?.trim() || null;
  const supportedUnits = input.path.units;
  const matchedUnit = requestedKey
    ? supportedUnits.find((unit) => unit.key === requestedKey || unit.conceptKey === requestedKey)
    : undefined;
  const remainingUnitMinutes = supportedUnits
    .filter((unit) => unit.status === 'KEEP')
    .reduce((total, unit) => total + (unit.estimatedMinutes ?? 15), 0);
  const weeklyBudgetMinutes = Math.max(15, input.weeklyBudgetMinutes ?? 120);
  const timeframeWeeks = input.timeframe === 'ONE_MONTH' ? 4 : input.timeframe === 'THREE_MONTHS' ? 12 : null;
  const requiredWeeklyBudgetMinutes = timeframeWeeks === null
    ? null
    : Math.ceil(remainingUnitMinutes / timeframeWeeks);

  return {
    focus: {
      status: !requestedKey ? 'PACK_SCOPE' : matchedUnit ? 'SUPPORTED' : 'OUTSIDE_COVERAGE',
      requestedKey,
      matchedUnitKey: matchedUnit?.key ?? null,
      supportedUnitKeys: supportedUnits.map((unit) => unit.key),
      currentPackTitle: input.packTitle,
    },
    entryMode: input.experience === 'BEGINNER' ? 'FOUNDATION_FIRST' : 'EVIDENCE_FIRST',
    schedule: {
      remainingUnitMinutes,
      weeklyBudgetMinutes,
      estimatedWeeksAtBudget: remainingUnitMinutes === 0 ? 0 : Math.ceil(remainingUnitMinutes / weeklyBudgetMinutes),
      timeframeWeeks,
      requiredWeeklyBudgetMinutes,
      meetsTimeframe: timeframeWeeks === null ? null : weeklyBudgetMinutes >= requiredWeeklyBudgetMinutes!,
    },
  };
}

/** Resolve the next executable action from the same path and knowledge context. */
export function resolveGoalNextAction(input: {
  path: GoalPathProjection;
  claims: GoalJourneyClaimInput[];
  requirements: GoalJourneyRequirementInput[];
  dueVerification?: { id: string; estimatedMinutes?: number };
  dueRetrieval?: { id: string; estimatedMinutes?: number };
  revisionSubmission?: { id: string; estimatedMinutes?: number };
  nextKnowledgeCheck?: { id: string; estimatedMinutes?: number };
  nextPractice?: { id: string; estimatedMinutes?: number };
  entryMode?: GoalPlacementEntryMode;
  packReady: boolean;
  generatedAt?: string;
}): GoalJourneyActionDto {
  const generatedAt = input.generatedAt ?? new Date().toISOString();
  if (!input.packReady) return { action: 'RESELECT_PACK', targetType: 'GOAL_PACK', targetId: null, reasonCode: 'PACK_REQUIRED', estimatedMinutes: 0, blockingClaimKeys: [], generatedAt };
  if (input.requirements.length === 0) return { action: 'RESELECT_PACK', targetType: 'GOAL_PACK', targetId: null, reasonCode: 'REQUIREMENTS_REQUIRED', estimatedMinutes: 0, blockingClaimKeys: [], generatedAt };
  const claimByKey = new Map(input.claims.map((claim) => [claim.claimKey, claim]));
  const missing = input.requirements.filter((requirement) => {
    const claim = claimByKey.get(requirement.claimKey);
    return !claim || !['DEMONSTRATED', 'VERIFIED'].includes(claim.state);
  }).map((requirement) => requirement.claimKey);
  const achievementReady = input.requirements.every((requirement) => {
    const claim = claimByKey.get(requirement.claimKey);
    return Boolean(
      claim
      && claim.achievement === 'ATTAINED'
      && claim.evidenceSufficiency === 'SUFFICIENT'
      && claim.freshness === 'CURRENT'
      && (claim.state === 'VERIFIED' || (claim.state === 'DEMONSTRATED' && !requirement.verification?.requiresDelayedRecall)),
    );
  });
  if (achievementReady) return { action: 'GOAL_ACHIEVED', targetType: 'GOAL', targetId: null, reasonCode: 'ALL_REQUIREMENTS_VERIFIED', estimatedMinutes: 0, blockingClaimKeys: [], generatedAt };
  if (input.revisionSubmission) return { action: 'REVISE_PRACTICE', targetType: 'PRACTICAL_SUBMISSION', targetId: input.revisionSubmission.id, reasonCode: 'REVISION_REQUIRED', estimatedMinutes: input.revisionSubmission.estimatedMinutes ?? 15, blockingClaimKeys: missing, generatedAt };
  if (input.dueVerification) return { action: 'VERIFY_CLAIM', targetType: 'RETRIEVAL_ITEM', targetId: input.dueVerification.id, reasonCode: 'DELAYED_VERIFICATION_DUE', estimatedMinutes: input.dueVerification.estimatedMinutes ?? 5, blockingClaimKeys: missing, generatedAt };
  if (input.dueRetrieval) return { action: 'RETRIEVAL_DUE', targetType: 'RETRIEVAL_ITEM', targetId: input.dueRetrieval.id, reasonCode: 'RETRIEVAL_DUE', estimatedMinutes: input.dueRetrieval.estimatedMinutes ?? 5, blockingClaimKeys: missing, generatedAt };
  if (input.entryMode === 'FOUNDATION_FIRST') {
    const firstUnit = input.path.units.find((unit) => unit.status === 'KEEP');
    const firstUnitRequirements = firstUnit
      ? input.requirements.filter((requirement) => firstUnit.coveredClaimKeys.includes(requirement.claimKey))
      : [];
    const firstUnitUnassessed = firstUnitRequirements.length > 0 && firstUnitRequirements.every((requirement) => {
      const claim = claimByKey.get(requirement.claimKey);
      return !claim || claim.state === 'UNKNOWN';
    });
    if (firstUnit && firstUnitUnassessed) {
      return { action: 'LEARN_UNIT', targetType: 'LEARNING_UNIT', targetId: firstUnit.id, reasonCode: 'BEGINNER_STARTS_WITH_FOUNDATION', estimatedMinutes: firstUnit.estimatedMinutes ?? 15, blockingClaimKeys: missing, generatedAt };
    }
  }
  if (input.nextKnowledgeCheck) return { action: 'TAKE_KNOWLEDGE_CHECK', targetType: 'KNOWLEDGE_CHECK', targetId: input.nextKnowledgeCheck.id, reasonCode: 'KNOWLEDGE_CHECK_REQUIRED', estimatedMinutes: input.nextKnowledgeCheck.estimatedMinutes ?? 10, blockingClaimKeys: missing, generatedAt };
  if (input.nextPractice) return { action: 'START_PRACTICE', targetType: 'PRACTICAL_TASK', targetId: input.nextPractice.id, reasonCode: 'PRACTICE_REQUIRED', estimatedMinutes: input.nextPractice.estimatedMinutes ?? 20, blockingClaimKeys: missing, generatedAt };
  const nextUnit = input.path.units.find((unit) => unit.status === 'KEEP');
  if (nextUnit) return { action: 'LEARN_UNIT', targetType: 'LEARNING_UNIT', targetId: nextUnit.id, reasonCode: nextUnit.reasonCodes.includes('NO_CLAIM_MAPPING') ? 'UNIT_SUPPORTS_PACK' : 'MISSING_CLAIM_KNOWLEDGE', estimatedMinutes: nextUnit.estimatedMinutes ?? 15, blockingClaimKeys: missing, generatedAt };
  const waitingClaims = input.requirements.filter((requirement) => {
    const claim = claimByKey.get(requirement.claimKey);
    return claim?.state === 'DEMONSTRATED' && requirement.verification?.requiresDelayedRecall;
  }).map((requirement) => requirement.claimKey);
  if (waitingClaims.length > 0) return { action: 'WAIT_UNTIL', targetType: 'CLAIM', targetId: waitingClaims[0] ?? null, reasonCode: 'DELAYED_VERIFICATION_NOT_DUE', estimatedMinutes: 0, blockingClaimKeys: waitingClaims, generatedAt };
  return { action: 'BLOCKED', targetType: 'GOAL', targetId: null, reasonCode: input.path.blockedUnitKeys.length > 0 ? 'PATH_BLOCKED' : 'NO_ELIGIBLE_ACTION', estimatedMinutes: 0, blockingClaimKeys: missing, generatedAt };
}
