export type KnowledgeEvidenceSource = 'OBJECTIVE' | 'PRACTICAL' | 'RETRIEVAL' | 'SELF_REPORT';
export type RetrievalEvidencePurpose = 'PERSONAL' | 'TRAINING' | 'DELAYED_RECALL' | 'OUTCOME';

export interface KnowledgeCriterionRequirement {
  key: string;
  source: Exclude<KnowledgeEvidenceSource, 'SELF_REPORT'>;
  producerVersionId?: string;
  minScore?: number;
  /** Explicit producer references are required for canonical evidence. */
  itemKeys?: string[];
  rubricKeys?: string[];
  retrievalItemIds?: string[];
}

export interface KnowledgeRequirement {
  claimKey: string;
  description: string;
  conceptKeys: string[];
  skillKeys: string[];
  unitKeys: string[];
  criteria: KnowledgeCriterionRequirement[];
  verification?: { requiresDelayedRecall?: boolean };
  freshnessWindowDays?: number | null;
  definitionVersion?: string;
}

export interface NormalizedKnowledgeEvidence {
  id: string;
  source: KnowledgeEvidenceSource;
  claimKeys: string[];
  criterionKeys: string[];
  passed: boolean;
  verified: boolean;
  observedAt: string;
  producerVersionId?: string | null;
  definitionVersion?: string | null;
  purpose?: RetrievalEvidencePurpose;
  /** Whether the producer supplied the pinned definition/item lineage required by the claim. */
  provenanceComplete?: boolean;
  /** Retrieval verification is only eligible after the producer proves its delay/independence rules. */
  verificationEligible?: boolean;
  /** Snapshot of the due boundary used for delayed verification. */
  dueAt?: string | null;
  independence?: 'INDEPENDENT' | 'TRAINING_CONTAMINATED' | 'UNKNOWN';
  score?: number | null;
  excludedReason?: string;
  /** Explicit lineage for a newer decision that replaces an earlier one. */
  replacesEvidenceId?: string | null;
}

export type KnowledgeAchievement = 'UNOBSERVED' | 'BELOW' | 'ATTAINED';
export type KnowledgeEvidenceSufficiency = 'MISSING' | 'SUFFICIENT' | 'CONFLICT';
export type KnowledgeFreshness = 'CURRENT' | 'STALE' | 'UNKNOWN';
export type KnowledgeClaimState = 'UNKNOWN' | 'INSUFFICIENT' | 'DEMONSTRATED' | 'VERIFIED' | 'STALE' | 'CONFLICT';

export interface KnowledgeStateProjection {
  claimKey: string;
  description: string;
  achievement: KnowledgeAchievement;
  evidenceSufficiency: KnowledgeEvidenceSufficiency;
  freshness: KnowledgeFreshness;
  state: KnowledgeClaimState;
  confidence: 'LOW' | 'MEDIUM' | 'HIGH';
  evidenceRefs: string[];
  excludedEvidence: Array<{ id: string; reason: string }>;
  reasonCodes: string[];
  missingCriteria: string[];
  verified: boolean;
}

const formalSources = new Set<KnowledgeEvidenceSource>(['OBJECTIVE', 'PRACTICAL', 'RETRIEVAL']);

function isUsableEvidence(evidence: NormalizedKnowledgeEvidence): boolean {
  if (!formalSources.has(evidence.source)) return false;
  if (evidence.source === 'RETRIEVAL' && evidence.purpose !== 'DELAYED_RECALL') return false;
  if (evidence.provenanceComplete === false) return false;
  if (evidence.independence === 'TRAINING_CONTAMINATED') return false;
  return !evidence.excludedReason;
}

function isCriterionEvidence(evidence: NormalizedKnowledgeEvidence, requirement: KnowledgeRequirement, criterion: KnowledgeCriterionRequirement): boolean {
  if (!isUsableEvidence(evidence) || evidence.source !== criterion.source) return false;
  if (!evidence.claimKeys.includes(requirement.claimKey)) return false;
  if (criterion.producerVersionId && evidence.producerVersionId !== criterion.producerVersionId) return false;
  return evidence.criterionKeys.includes(criterion.key);
}

function isStale(evidence: NormalizedKnowledgeEvidence, requirement: KnowledgeRequirement, evaluatedAt: number): boolean {
  if (requirement.definitionVersion && evidence.definitionVersion && requirement.definitionVersion !== evidence.definitionVersion) return true;
  if (!requirement.freshnessWindowDays || requirement.freshnessWindowDays <= 0) return false;
  const observedAt = Date.parse(evidence.observedAt);
  if (!Number.isFinite(observedAt)) return true;
  return evaluatedAt - observedAt > requirement.freshnessWindowDays * 86_400_000;
}

function effectiveEvidence(evidence: NormalizedKnowledgeEvidence[]): NormalizedKnowledgeEvidence[] {
  const replaced = new Set(
    evidence
      .map((item) => item.replacesEvidenceId)
      .filter((id): id is string => typeof id === 'string' && id.length > 0),
  );
  return evidence.filter((item) => !replaced.has(item.id));
}

/**
 * Deterministic claim-level policy used by gap and mastery consumers.
 * It deliberately ignores learner self-report and training retrieval as proof.
 */
export function projectKnowledgeState(
  requirements: KnowledgeRequirement[],
  evidence: NormalizedKnowledgeEvidence[],
  evaluatedAtIso: string,
): KnowledgeStateProjection[] {
  const evaluatedAt = Date.parse(evaluatedAtIso);
  const at = Number.isFinite(evaluatedAt) ? evaluatedAt : Date.now();

  return requirements.map((requirement) => {
    const excludedEvidence = evidence
      .filter((item) => item.claimKeys.includes(requirement.claimKey) && !isUsableEvidence(item))
      .map((item) => ({ id: item.id, reason: item.excludedReason ?? (item.source === 'SELF_REPORT' ? 'SELF_REPORT_PLACEMENT_ONLY' : item.purpose === 'OUTCOME' ? 'OUTCOME_HELD_OUT' : 'TRAINING_PRACTICE_ONLY') }));
    const criterionResults = requirement.criteria.map((criterion) => {
      const matching = evidence.filter((item) => isCriterionEvidence(item, requirement, criterion));
      const current = matching.filter((item) => !isStale(item, requirement, at));
      const effective = effectiveEvidence(current);
      const passed = effective.filter((item) => item.passed && (criterion.minScore === undefined || (typeof item.score === 'number' && item.score >= criterion.minScore)));
      const failed = effective.filter((item) => !item.passed || (criterion.minScore !== undefined && (typeof item.score !== 'number' || item.score < criterion.minScore)));
      return { criterion, matching: effective, allMatching: matching, passed, failed };
    });

    const allMatchingEvidence = criterionResults.flatMap((item) => item.allMatching);
    const evidenceRefs = [...new Set(allMatchingEvidence.map((item) => item.id))];
    // Retrieval is a delayed verification gate, not a prerequisite for the
    // learner to demonstrate the knowledge in the first place. This keeps the
    // two product states meaningful: objective/practical criteria can produce
    // DEMONSTRATED, while a due independent recall can promote it to VERIFIED.
    const demonstrationResults = criterionResults.filter((item) => item.criterion.source !== 'RETRIEVAL');
    const evaluationTargets = demonstrationResults.length > 0 ? demonstrationResults : criterionResults;
    const missingCriteria = evaluationTargets.filter((item) => item.matching.length === 0).map((item) => item.criterion.key);
    const hasConflict = evaluationTargets.some((item) => item.passed.length > 0 && item.failed.length > 0);
    const hasFailure = evaluationTargets.some((item) => item.failed.length > 0);
    const allPassed = evaluationTargets.length > 0 && evaluationTargets.every((item) => item.passed.length > 0 && item.failed.length === 0);
    const achievement: KnowledgeAchievement = allPassed ? 'ATTAINED' : hasFailure ? 'BELOW' : 'UNOBSERVED';
    const evidenceSufficiency: KnowledgeEvidenceSufficiency = hasConflict ? 'CONFLICT' : missingCriteria.length > 0 ? 'MISSING' : 'SUFFICIENT';
    // A stale result matters only when it is the only usable result for its
    // criterion. A current decision keeps that criterion current, while a
    // criterion with no current result remains stale and blocks readiness.
    const stale = allMatchingEvidence.length > 0 && criterionResults.some((item) => item.matching.length === 0 && item.allMatching.some((evidenceItem) => isStale(evidenceItem, requirement, at)));
    const freshness: KnowledgeFreshness = stale ? 'STALE' : allMatchingEvidence.length === 0 ? 'UNKNOWN' : 'CURRENT';
    const delayedRecallPassed = effectiveEvidence(evidence).some((item) => {
      if (!item.claimKeys.includes(requirement.claimKey) || item.source !== 'RETRIEVAL' || item.purpose !== 'DELAYED_RECALL') return false;
      if (!isUsableEvidence(item) || !item.passed || isStale(item, requirement, at)) return false;
      if (item.verificationEligible !== true || item.independence !== 'INDEPENDENT') return false;
      if (!item.dueAt) return false;
      const dueAt = Date.parse(item.dueAt);
      const observedAt = Date.parse(item.observedAt);
      if (!Number.isFinite(dueAt) || !Number.isFinite(observedAt) || observedAt < dueAt) return false;
      const retrievalCriteria = requirement.criteria.filter((criterion) => criterion.source === 'RETRIEVAL');
      return retrievalCriteria.length === 0 || retrievalCriteria.some((criterion) =>
        isCriterionEvidence(item, requirement, criterion)
        && (criterion.minScore === undefined || (typeof item.score === 'number' && item.score >= criterion.minScore)),
      );
    });
    const verified = allPassed && !hasConflict && !stale && (!requirement.verification?.requiresDelayedRecall || delayedRecallPassed);

    const reasonCodes: string[] = [];
    if (missingCriteria.length > 0) reasonCodes.push('MISSING_CRITERIA');
    if (hasFailure) reasonCodes.push('FAILED_CRITERION');
    if (hasConflict) reasonCodes.push('CONFLICTING_DECISIONS');
    if (stale) reasonCodes.push('STALE_EVIDENCE');
    if (requirement.verification?.requiresDelayedRecall && !delayedRecallPassed) reasonCodes.push('DELAYED_VERIFICATION_REQUIRED');
    if (excludedEvidence.length > 0) reasonCodes.push('EXCLUDED_NON_PROOF_EVIDENCE');

    let state: KnowledgeClaimState = 'UNKNOWN';
    if (freshness === 'STALE') state = 'STALE';
    else if (hasConflict) state = 'CONFLICT';
    else if (verified) state = 'VERIFIED';
    else if (allPassed && evaluationTargets.length > 0) state = 'DEMONSTRATED';
    else if (allMatchingEvidence.length === 0) state = 'UNKNOWN';
    else if (hasFailure || missingCriteria.length > 0) state = 'INSUFFICIENT';

    return {
      claimKey: requirement.claimKey,
      description: requirement.description,
      achievement,
      evidenceSufficiency,
      freshness,
      state,
      confidence: state === 'VERIFIED' ? 'HIGH' : state === 'DEMONSTRATED' ? 'MEDIUM' : 'LOW',
      evidenceRefs,
      excludedEvidence,
      reasonCodes,
      missingCriteria,
      verified,
    };
  });
}
