export type LearningGoalId = 'FOUNDATION' | 'INTERVIEW' | 'TECHNOLOGY_UPDATE';
export type LearningTimeframe = 'FLEXIBLE' | 'ONE_MONTH' | 'THREE_MONTHS';
export type LearningExperience = 'BEGINNER' | 'SOME_EXPERIENCE' | 'WORKING_DEVELOPER';
export type ProficiencyLevel = 0 | 1 | 2 | 3 | 4;
export type EvidenceConfidence = 'LOW' | 'MEDIUM' | 'HIGH';
export type SkillGapStatus = 'UNKNOWN' | 'GAP' | 'READY' | 'EXCEEDS';
export type SkillAssociationType = 'REQUIRES' | 'IS_PART_OF' | 'RELATED_TO' | 'EQUIVALENT_TO';

export interface SkillAssociationInput {
  fromSkillKey: string;
  toSkillKey: string;
  relationType: SkillAssociationType;
}

export interface SkillEvidenceInput {
  sourceType: 'SELF_REPORT' | 'FORMATIVE_DIAGNOSTIC' | 'ASSESSMENT' | 'PRACTICAL_REVIEW';
  sourceId: string;
  observedLevel: ProficiencyLevel;
  reviewed?: boolean;
  graded?: boolean;
}

export interface SkillGapProjection {
  skillKey: string;
  requiredLevel: ProficiencyLevel;
  observedLevel: ProficiencyLevel | null;
  confidence: EvidenceConfidence;
  gapStatus: SkillGapStatus;
  evidenceRefs: string[];
  policyVersion: string;
  computedAt: string;
}

export interface SkillGapInput {
  skillKey: string;
  requiredLevel: ProficiencyLevel;
  evidence: SkillEvidenceInput[];
}

export interface RequiresDagResult {
  valid: boolean;
  cycle?: string[];
}

const EVIDENCE_RANK: Record<SkillEvidenceInput['sourceType'], number> = {
  SELF_REPORT: 1,
  FORMATIVE_DIAGNOSTIC: 2,
  ASSESSMENT: 3,
  PRACTICAL_REVIEW: 4,
};

const EVIDENCE_CONFIDENCE: Record<SkillEvidenceInput['sourceType'], EvidenceConfidence> = {
  SELF_REPORT: 'LOW',
  FORMATIVE_DIAGNOSTIC: 'MEDIUM',
  ASSESSMENT: 'MEDIUM',
  PRACTICAL_REVIEW: 'HIGH',
};

function isValidEvidence(evidence: SkillEvidenceInput): boolean {
  if (evidence.sourceType === 'PRACTICAL_REVIEW') return evidence.reviewed === true;
  if (evidence.sourceType === 'ASSESSMENT' || evidence.sourceType === 'FORMATIVE_DIAGNOSTIC') return evidence.graded !== false;
  return true;
}

export function projectSkillGap(input: SkillGapInput, policyVersion: string, computedAt = new Date().toISOString()): SkillGapProjection {
  const validEvidence = input.evidence
    .filter(isValidEvidence)
    .sort((left, right) => EVIDENCE_RANK[right.sourceType] - EVIDENCE_RANK[left.sourceType] || right.observedLevel - left.observedLevel || left.sourceId.localeCompare(right.sourceId));
  const strongest = validEvidence[0];
  const observedLevel = strongest?.observedLevel ?? null;
  const confidence = strongest ? EVIDENCE_CONFIDENCE[strongest.sourceType] : 'LOW';
  const strongestRefs = strongest
    ? validEvidence
      .filter((evidence) => EVIDENCE_RANK[evidence.sourceType] === EVIDENCE_RANK[strongest.sourceType] && evidence.observedLevel === strongest.observedLevel)
      .map((evidence) => evidence.sourceId)
      .sort()
    : [];

  let gapStatus: SkillGapStatus = 'UNKNOWN';
  if (observedLevel !== null) {
    gapStatus = observedLevel < input.requiredLevel ? 'GAP' : observedLevel === input.requiredLevel ? 'READY' : 'EXCEEDS';
  }

  return {
    skillKey: input.skillKey,
    requiredLevel: input.requiredLevel,
    observedLevel,
    confidence,
    gapStatus,
    evidenceRefs: strongestRefs,
    policyVersion,
    computedAt,
  };
}

export function projectSkillGaps(inputs: SkillGapInput[], policyVersion: string, computedAt = new Date().toISOString()): SkillGapProjection[] {
  return [...inputs]
    .sort((left, right) => left.skillKey.localeCompare(right.skillKey))
    .map((input) => projectSkillGap(input, policyVersion, computedAt));
}

export function validateRequiresDag(associations: SkillAssociationInput[]): RequiresDagResult {
  const graph = new Map<string, string[]>();
  for (const association of associations) {
    if (association.relationType !== 'REQUIRES') continue;
    const targets = graph.get(association.fromSkillKey) ?? [];
    if (!targets.includes(association.toSkillKey)) targets.push(association.toSkillKey);
    graph.set(association.fromSkillKey, targets.sort());
  }

  const visiting = new Set<string>();
  const visited = new Set<string>();
  const path: string[] = [];
  const visit = (key: string): string[] | undefined => {
    if (visiting.has(key)) return [...path.slice(path.indexOf(key)), key];
    if (visited.has(key)) return undefined;
    visiting.add(key);
    path.push(key);
    for (const dependency of graph.get(key) ?? []) {
      const cycle = visit(dependency);
      if (cycle) return cycle;
    }
    path.pop();
    visiting.delete(key);
    visited.add(key);
    return undefined;
  };

  for (const key of [...graph.keys()].sort()) {
    const cycle = visit(key);
    if (cycle) return { valid: false, cycle };
  }
  return { valid: true };
}

export interface CuratedPathItemInput {
  id: string;
  version: string;
  skillKeys: string[];
  prerequisiteKeys: string[];
  estimatedMinutes?: number;
  inProgress?: boolean;
  curatorOrder?: number;
  authorized?: boolean;
  entitled?: boolean;
  definitionPublished?: boolean;
  freshnessStatus?: 'FRESH' | 'UNKNOWN' | 'STALE' | 'NEEDS_REVIEW';
  lifecycleAllowed?: boolean;
}

export interface CuratedPathProjectionItem extends CuratedPathItemInput {
  eligibility: 'ELIGIBLE' | 'BLOCKED';
  blockedReason?: 'UNAUTHORIZED' | 'NOT_ENTITLED' | 'DEFINITION_UNPUBLISHED' | 'PREREQUISITE_NOT_SATISFIED' | 'FRESHNESS_BLOCKED' | 'LIFECYCLE_BLOCKED';
}

export interface CuratedPathProjection {
  items: CuratedPathProjectionItem[];
  blockedItemIds: string[];
}

function prerequisiteSatisfied(skillKey: string, gaps: Map<string, SkillGapProjection>): boolean {
  const gap = gaps.get(skillKey);
  return gap?.confidence === 'HIGH' && (gap.gapStatus === 'READY' || gap.gapStatus === 'EXCEEDS');
}

function pathItemComparator(left: CuratedPathProjectionItem, right: CuratedPathProjectionItem, gaps: Map<string, SkillGapProjection>): number {
  if (left.inProgress !== right.inProgress) return left.inProgress ? -1 : 1;
  const leftBlocking = left.skillKeys.filter((skill) => ['UNKNOWN', 'GAP'].includes(gaps.get(skill)?.gapStatus ?? 'UNKNOWN')).length;
  const rightBlocking = right.skillKeys.filter((skill) => ['UNKNOWN', 'GAP'].includes(gaps.get(skill)?.gapStatus ?? 'UNKNOWN')).length;
  return rightBlocking - leftBlocking
    || (left.estimatedMinutes ?? 0) - (right.estimatedMinutes ?? 0)
    || (left.curatorOrder ?? Number.MAX_SAFE_INTEGER) - (right.curatorOrder ?? Number.MAX_SAFE_INTEGER)
    || left.id.localeCompare(right.id);
}

export function buildCuratedPathProjection(input: { items: CuratedPathItemInput[]; gaps: SkillGapProjection[] }): CuratedPathProjection {
  const gaps = new Map(input.gaps.map((gap) => [gap.skillKey, gap]));
  const source = input.items.map((item) => {
    let blockedReason: CuratedPathProjectionItem['blockedReason'];
    if (item.authorized === false) blockedReason = 'UNAUTHORIZED';
    else if (item.entitled === false) blockedReason = 'NOT_ENTITLED';
    else if (item.definitionPublished === false) blockedReason = 'DEFINITION_UNPUBLISHED';
    else if (item.lifecycleAllowed === false) blockedReason = 'LIFECYCLE_BLOCKED';
    else if (item.freshnessStatus === 'STALE' || item.freshnessStatus === 'NEEDS_REVIEW') blockedReason = 'FRESHNESS_BLOCKED';
    else if (item.prerequisiteKeys.some((skill) => !prerequisiteSatisfied(skill, gaps))) blockedReason = 'PREREQUISITE_NOT_SATISFIED';
    return { ...item, eligibility: blockedReason ? ('BLOCKED' as const) : ('ELIGIBLE' as const), ...(blockedReason ? { blockedReason } : {}) };
  });

  const bySkill = new Map<string, CuratedPathProjectionItem[]>();
  for (const item of source) {
    for (const skill of item.skillKeys) bySkill.set(skill, [...(bySkill.get(skill) ?? []), item]);
  }
  const dependencies = new Map<string, Set<string>>();
  for (const item of source) {
    const itemDependencies = new Set<string>();
    for (const prerequisite of item.prerequisiteKeys) {
      for (const provider of bySkill.get(prerequisite) ?? []) {
        if (provider.id !== item.id) itemDependencies.add(provider.id);
      }
    }
    dependencies.set(item.id, itemDependencies);
  }

  const remaining = new Map(source.map((item) => [item.id, item]));
  const ordered: CuratedPathProjectionItem[] = [];
  while (remaining.size > 0) {
    const ready = [...remaining.values()]
      .filter((item) => [...(dependencies.get(item.id) ?? [])].every((dependency) => !remaining.has(dependency)))
      .sort((left, right) => pathItemComparator(left, right, gaps));
    const batch = ready.length > 0 ? ready : [...remaining.values()].sort((left, right) => pathItemComparator(left, right, gaps)).slice(0, 1);
    for (const item of batch) {
      ordered.push(item);
      remaining.delete(item.id);
    }
  }
  return { items: ordered, blockedItemIds: ordered.filter((item) => item.eligibility === 'BLOCKED').map((item) => item.id) };
}

export type MasteryState = 'UNKNOWN' | 'INTRODUCED' | 'PRACTICING' | 'DEMONSTRATED' | 'VERIFIED' | 'STALE';

export interface MasteryEvidenceInput {
  sourceType: 'LESSON' | 'ASSESSMENT' | 'PRACTICAL_REVIEW' | 'DELAYED_RECALL' | 'SELF_REPORT';
  evidenceRef: string;
  evidenceLevel: ProficiencyLevel;
  verified: boolean;
}

export interface MasteryProjection {
  skillKey: string;
  state: MasteryState;
  observedLevel: ProficiencyLevel | null;
  confidence: EvidenceConfidence;
  evidenceRefs: string[];
  policyVersion: string;
}

export function projectMastery(input: { skillKey: string; requiredLevel: ProficiencyLevel; evidence: MasteryEvidenceInput[]; delayedRecallPassed: boolean }, policyVersion: string): MasteryProjection {
  const usable = input.evidence.filter((evidence) => evidence.sourceType !== 'SELF_REPORT' && evidence.verified);
  const observedLevel = usable.length > 0 ? Math.max(...usable.map((evidence) => evidence.evidenceLevel)) as ProficiencyLevel : null;
  const hasPractical = usable.some((evidence) => evidence.sourceType === 'PRACTICAL_REVIEW');
  const hasObjective = usable.some((evidence) => evidence.sourceType === 'ASSESSMENT' || evidence.sourceType === 'DELAYED_RECALL');
  let state: MasteryState = 'UNKNOWN';
  if (usable.some((evidence) => evidence.sourceType === 'LESSON')) state = 'INTRODUCED';
  if (observedLevel !== null) state = observedLevel >= input.requiredLevel ? 'DEMONSTRATED' : 'PRACTICING';
  if (hasPractical && hasObjective && input.delayedRecallPassed && observedLevel !== null && observedLevel >= input.requiredLevel) state = 'VERIFIED';
  return {
    skillKey: input.skillKey,
    state,
    observedLevel,
    confidence: state === 'VERIFIED' ? 'HIGH' : hasPractical ? 'MEDIUM' : observedLevel === null ? 'LOW' : 'MEDIUM',
    evidenceRefs: usable.map((evidence) => evidence.evidenceRef).sort(),
    policyVersion,
  };
}

export type NextLearningAction = 'NEEDS_REVISION' | 'RETRIEVAL_DUE' | 'RESUME_UNIT' | 'PRACTICAL_TASK' | 'BLOCKING_GAP' | 'NEXT_CURATED_UNIT' | 'SELECT_PATH' | 'SET_GOAL' | 'NO_ACTION';
export type RecommendationReasonCode = 'REVISION_REQUIRED' | 'RETRIEVAL_DUE' | 'RESUME_IN_PROGRESS' | 'PRACTICE_ELIGIBLE' | 'BLOCKING_SKILL_GAP' | 'NEXT_CURATED_UNIT' | 'PATH_REQUIRED' | 'GOAL_REQUIRED' | 'NO_ELIGIBLE_ACTION';

export interface RecommendationCandidate {
  action: Exclude<NextLearningAction, 'NO_ACTION'>;
  targetType: string;
  targetId: string;
  estimatedMinutes?: number;
  blockingSkillIds?: string[];
  authorized: boolean;
  entitled: boolean;
  definitionPublished: boolean;
  prerequisitesSatisfied: boolean;
  freshnessOk: boolean;
  lifecycleAllowed: boolean;
  reasonCode?: RecommendationReasonCode;
  definitionVersions?: string[];
}

export interface NextLearningActionDto {
  action: NextLearningAction;
  targetType: string;
  targetId: string | null;
  reasonCode: RecommendationReasonCode;
  blockingSkillIds: string[];
  estimatedMinutes: number;
  alternatives: Array<Pick<NextLearningActionDto, 'action' | 'targetType' | 'targetId' | 'reasonCode'>>;
  policyVersion: string;
  definitionVersions: string[];
  generatedAt: string;
}

const ACTION_ORDER: Exclude<NextLearningAction, 'NO_ACTION'>[] = [
  'NEEDS_REVISION',
  'RETRIEVAL_DUE',
  'RESUME_UNIT',
  'PRACTICAL_TASK',
  'BLOCKING_GAP',
  'NEXT_CURATED_UNIT',
  'SELECT_PATH',
  'SET_GOAL',
];

const DEFAULT_REASON: Record<Exclude<NextLearningAction, 'NO_ACTION'>, RecommendationReasonCode> = {
  NEEDS_REVISION: 'REVISION_REQUIRED',
  RETRIEVAL_DUE: 'RETRIEVAL_DUE',
  RESUME_UNIT: 'RESUME_IN_PROGRESS',
  PRACTICAL_TASK: 'PRACTICE_ELIGIBLE',
  BLOCKING_GAP: 'BLOCKING_SKILL_GAP',
  NEXT_CURATED_UNIT: 'NEXT_CURATED_UNIT',
  SELECT_PATH: 'PATH_REQUIRED',
  SET_GOAL: 'GOAL_REQUIRED',
};

export function recommendNextAction(input: { candidates: RecommendationCandidate[]; policyVersion: string; generatedAt?: string }): NextLearningActionDto {
  const eligible = input.candidates
    .filter((candidate) => candidate.authorized && candidate.entitled && candidate.definitionPublished && candidate.prerequisitesSatisfied && candidate.freshnessOk && candidate.lifecycleAllowed)
    .sort((left, right) => ACTION_ORDER.indexOf(left.action) - ACTION_ORDER.indexOf(right.action) || (left.estimatedMinutes ?? 0) - (right.estimatedMinutes ?? 0) || left.targetId.localeCompare(right.targetId));
  const selected = eligible[0];
  const generatedAt = input.generatedAt ?? new Date().toISOString();
  if (!selected) {
    return {
      action: 'NO_ACTION',
      targetType: 'NONE',
      targetId: null,
      reasonCode: 'NO_ELIGIBLE_ACTION',
      blockingSkillIds: [],
      estimatedMinutes: 0,
      alternatives: [],
      policyVersion: input.policyVersion,
      definitionVersions: [],
      generatedAt,
    };
  }
  return {
    action: selected.action,
    targetType: selected.targetType,
    targetId: selected.targetId,
    reasonCode: selected.reasonCode ?? DEFAULT_REASON[selected.action],
    blockingSkillIds: [...(selected.blockingSkillIds ?? [])].sort(),
    estimatedMinutes: selected.estimatedMinutes ?? 0,
    alternatives: eligible.slice(1, 3).map((candidate) => ({
      action: candidate.action,
      targetType: candidate.targetType,
      targetId: candidate.targetId,
      reasonCode: candidate.reasonCode ?? DEFAULT_REASON[candidate.action],
    })),
    policyVersion: input.policyVersion,
    definitionVersions: [...(selected.definitionVersions ?? [])].sort(),
    generatedAt,
  };
}
