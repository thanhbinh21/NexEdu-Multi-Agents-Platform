import { getEncoding } from 'js-tiktoken';
import {
  RESEARCH_QUALITY_BOUNDS_V1,
  validateResearchReportDocument,
  type ResearchAnalyzeClaimV2,
  type ResearchBriefV1,
  type ResearchEvidenceV1,
  type ResearchGoalContextPacketV1,
  type ResearchGoalCoverageV1,
  type ResearchReportDocumentV1,
  type ResearchStepArtifactV2,
} from '@lms/types';
import { isResearchEvidenceProviderExportable } from './publisher-manifest.js';
import { tokenizeResearchTerms } from './research-source-reader.js';

const tokenizer = getEncoding('o200k_base');
const MAX_CONTEXT_EXCERPT_CHARS = 4_000;
const MAX_CONTEXT_ASSERTIONS_PER_GOAL = 8;

function criterionId(goalId: string, index: number): string {
  return `${goalId}:criterion-${index + 1}`;
}

function canExportEvidence(evidence: ResearchEvidenceV1): boolean {
  return !evidence.stale && Boolean(evidence.excerpt) && isResearchEvidenceProviderExportable(evidence);
}

function goalArtifacts(goalId: string, artifacts: readonly ResearchStepArtifactV2[]): ResearchStepArtifactV2[] {
  return artifacts.filter((artifact) => artifact.questionIds.includes(goalId))
    .sort((left, right) => left.stepId < right.stepId ? -1 : left.stepId > right.stepId ? 1 : 0);
}

function canonicalJson(value: unknown): string {
  const canonicalize = (item: unknown): unknown => {
    if (Array.isArray(item)) return item.map(canonicalize);
    if (item && typeof item === 'object') {
      return Object.fromEntries(Object.entries(item).sort(([left], [right]) => left < right ? -1 : left > right ? 1 : 0)
        .map(([key, nested]) => [key, canonicalize(nested)]));
    }
    return item;
  };
  return JSON.stringify(canonicalize(value)) ?? 'null';
}

function answerStateFromReport(
  goal: ResearchBriefV1['goals'][number],
  report: ResearchReportDocumentV1 | undefined,
): ResearchGoalCoverageV1['answerState'] {
  if (!report) return 'MISSING';
  const goalCoverage = report.goalCoverage?.find((item) => item.goalId === goal.goalId);
  if (!goalCoverage) return 'MISSING';
  const assertionsById = new Map(report.assertions.map((assertion) => [assertion.assertionId, assertion]));
  let answeredCount = 0;
  for (const [index] of goal.answerCriteria.entries()) {
    const criterion = goalCoverage.criteria.find((item) => item.criterionId === criterionId(goal.goalId, index));
    const supported = criterion?.state === 'ANSWERED' && criterion.assertionIds.some((assertionId) =>
      assertionsById.get(assertionId)?.goalIds.includes(goal.goalId),
    );
    if (supported) answeredCount++;
  }
  if (answeredCount === goal.answerCriteria.length) return 'ANSWERED';
  return answeredCount > 0 ? 'PARTIAL' : 'MISSING';
}

function getValidGoalClaims(
  goalId: string,
  artifacts: readonly ResearchStepArtifactV2[],
  evidenceById: ReadonlyMap<string, ResearchEvidenceV1>,
): ResearchAnalyzeClaimV2[] {
  const seen = new Set<string>();
  return goalArtifacts(goalId, artifacts).flatMap((artifact) => artifact.claims)
    .filter((claim) => {
      if (claim.questionId !== goalId || seen.has(claim.claimId) || claim.evidenceIds.length === 0
        || (claim.status !== 'SUPPORTED' && claim.status !== 'CONFLICTING')) return false;
      if (!claim.evidenceIds.every((id) => {
        const source = evidenceById.get(id);
        return source && canExportEvidence(source);
      })) return false;
      seen.add(claim.claimId);
      return true;
    });
}

function getConflictEvidenceIds(
  goalId: string,
  artifacts: readonly ResearchStepArtifactV2[],
  validClaims: readonly ResearchAnalyzeClaimV2[],
  evidenceById: ReadonlyMap<string, ResearchEvidenceV1>,
): Set<string> {
  const ids = new Set(validClaims.filter((claim) => claim.status === 'CONFLICTING' && claim.evidenceIds.length > 1)
    .flatMap((claim) => claim.evidenceIds));
  for (const artifact of goalArtifacts(goalId, artifacts)) {
    for (const assessment of artifact.goalAssessments ?? []) {
      if (assessment.goalId !== goalId) continue;
      for (const contradiction of assessment.contradictions) {
        if (contradiction.evidenceIds.length > 1 && contradiction.evidenceIds.every((id) => {
          const source = evidenceById.get(id);
          return source && canExportEvidence(source);
        })) contradiction.evidenceIds.forEach((id) => ids.add(id));
      }
    }
  }
  return ids;
}

export function assessResearchGoalCoverage(
  brief: ResearchBriefV1,
  artifacts: readonly ResearchStepArtifactV2[],
  evidence: readonly ResearchEvidenceV1[],
  report?: ResearchReportDocumentV1,
): ResearchGoalCoverageV1[] {
  const evidenceById = new Map(evidence.map((source) => [source.evidenceId, source]));
  return brief.goals.map((goal) => {
    const relevantArtifacts = goalArtifacts(goal.goalId, artifacts);
    const claims = getValidGoalClaims(goal.goalId, artifacts, evidenceById);
    const claimById = new Map(claims.map((claim) => [claim.claimId, claim]));
    const conflictingEvidenceIds = getConflictEvidenceIds(goal.goalId, relevantArtifacts, claims, evidenceById);
    const validEvidenceIds = new Set(claims.flatMap((claim) => claim.evidenceIds));
    const assessments = relevantArtifacts.flatMap((artifact) => artifact.goalAssessments ?? [])
      .filter((assessment) => assessment.goalId === goal.goalId);
    const missingCriteria = goal.answerCriteria.flatMap((_, index) => {
      const id = criterionId(goal.goalId, index);
      const answered = assessments.some((assessment) => assessment.criteria.some((item) => {
        if (item.criterionId !== id || item.state !== 'ANSWERED') return false;
        const linkedClaims = item.claimIds.map((claimId) => claimById.get(claimId))
          .filter((claim): claim is ResearchAnalyzeClaimV2 => Boolean(claim && claim.status === 'SUPPORTED'));
        return item.evidenceIds.some((evidenceId) => validEvidenceIds.has(evidenceId)
          && linkedClaims.some((claim) => claim.evidenceIds.includes(evidenceId)));
      }));
      return answered ? [] : [id];
    });
    const goalQueryIds = new Set(brief.queryPlan.filter(query => query.goalIds.includes(goal.goalId)).map(query => query.queryId));
    const searchedQueryIds = [...new Set(relevantArtifacts.flatMap((artifact) => artifact.searchedQueryIds ?? []))].filter(id => goalQueryIds.has(id))
      .slice(0, RESEARCH_QUALITY_BOUNDS_V1.maxQueries);
    const evidenceState: ResearchGoalCoverageV1['evidenceState'] = conflictingEvidenceIds.size > 0
      ? 'CONFLICTING'
      : missingCriteria.length === 0
        ? 'SUFFICIENT'
        : searchedQueryIds.length > 0 || validEvidenceIds.size > 0
          ? 'PARTIAL'
          : 'UNRESEARCHED';

    return {
      goalId: goal.goalId,
      evidenceState,
      answerState: answerStateFromReport(goal, report),
      missingCriteria,
      evidenceIds: [...validEvidenceIds].slice(0, RESEARCH_QUALITY_BOUNDS_V1.maxSources),
      searchedQueryIds,
    };
  });
}

export function isNarrowDirectQuoteEligible(args: {
  brief: ResearchBriefV1;
  document: unknown;
  artifacts: readonly ResearchStepArtifactV2[];
  evidence: readonly ResearchEvidenceV1[];
}): boolean {
  if (args.brief.goals.length !== 1 || args.brief.deliverables.length !== 1 || args.brief.assumptions.length !== 0
    || args.evidence.length !== 1) return false;
  const [goal] = args.brief.goals;
  if (!goal || goal.answerCriteria.length !== 1 || goal.deliverableIds.length !== 1
    || goal.deliverableIds[0] !== args.brief.deliverables[0]?.deliverableId) return false;
  const structuralTitle = args.brief.language === 'vi' ? 'Câu trả lời nghiên cứu' : 'Research answer';
  const structuralSectionTitle = args.brief.language === 'vi' ? 'Trả lời' : 'Answer';

  const validation = validateResearchReportDocument(args.document, args.evidence, args.brief);
  const document = validation.document;
  if (!document || validation.hardErrors.length || validation.qualityIssues.length
    || document.disposition !== 'QUICK_SUMMARY' || document.assumptions.length || document.materialLimitations.length
    || document.title !== structuralTitle || document.assertions.length !== 1) return false;

  const [assertion] = document.assertions;
  if (!assertion || assertion.kind !== 'VERIFIED_FACT' || assertion.goalIds.length !== 1 || assertion.goalIds[0] !== goal.goalId
    || assertion.evidenceAnchors.length !== 1 || document.summary !== assertion.text
    || document.summaryAssertionIds.length !== 1 || document.summaryAssertionIds[0] !== assertion.assertionId) return false;

  const visibleTexts: Array<{ text: string; assertionIds: string[] }> = [];
  for (const section of document.sections) {
    if (section.title !== structuralSectionTitle || section.goalIds.length !== 1 || section.goalIds[0] !== goal.goalId) return false;
    for (const block of section.blocks) {
      if (block.kind === 'PARAGRAPH') visibleTexts.push(block);
      else if (block.kind === 'LIST') visibleTexts.push(...block.items);
      else visibleTexts.push(...block.headers, ...block.rows.flat());
    }
  }
  if (visibleTexts.length === 0 || visibleTexts.some(item => item.text !== assertion.text
    || item.assertionIds.length !== 1 || item.assertionIds[0] !== assertion.assertionId)) return false;

  const [coverage] = assessResearchGoalCoverage(args.brief, args.artifacts, args.evidence, document);
  if (coverage?.answerState !== 'ANSWERED' || coverage.evidenceState !== 'SUFFICIENT' || coverage.missingCriteria.length !== 0) return false;
  const relevantArtifacts = goalArtifacts(goal.goalId, args.artifacts);
  if (relevantArtifacts.some(artifact => artifact.claims.some(claim => claim.questionId === goal.goalId && claim.status === 'CONFLICTING')
    || artifact.goalAssessments?.some(assessment => assessment.goalId === goal.goalId && assessment.contradictions.length > 0))) return false;

  const anchor = assertion.evidenceAnchors[0]!;
  const source = args.evidence.find(item => item.evidenceId === anchor.evidenceId);
  return Boolean(source && !source.stale && source.excerpt === anchor.quote && anchor.quote === assertion.text
    && isResearchEvidenceProviderExportable(source));
}

type ContextAnchor = ResearchGoalContextPacketV1['goalPackets'][number]['anchors'][number];
type ContextAssertion = ResearchGoalContextPacketV1['goalPackets'][number]['analyzedAssertions'][number];
type ContextContradiction = ResearchGoalContextPacketV1['goalPackets'][number]['contradictions'][number];
type ContextUnit = {
  priority: 0 | 1 | 2;
  publisherKey: string;
  score: number;
  anchors: ContextAnchor[];
  assertions: ContextAssertion[];
  contradictions: ContextContradiction[];
};

function unique<T>(items: readonly T[]): T[] {
  return [...new Set(items)];
}

function overlapScore(tokens: ReadonlySet<string>, evidence: ResearchEvidenceV1): number {
  const text = `${evidence.title} ${evidence.locator} ${evidence.publishedAtOrVersion ?? ''} ${evidence.excerpt ?? ''}`;
  return tokenizeResearchTerms(text).reduce((score, token) => score + Number(tokens.has(token)), 0);
}

function hasDistinctiveOverlap(
  tokens: ReadonlySet<string>,
  evidence: ResearchEvidenceV1,
  allEvidence: readonly ResearchEvidenceV1[],
): boolean {
  const sourceTokens = tokenizeResearchTerms(`${evidence.title} ${evidence.locator} ${evidence.publishedAtOrVersion ?? ''} ${evidence.excerpt ?? ''}`);
  const matchingTokens = sourceTokens.filter((token) => tokens.has(token));
  if (matchingTokens.length === 0 || allEvidence.length <= 1) return matchingTokens.length > 0;
  return matchingTokens.some((token) => allEvidence.every((source) => source.evidenceId === evidence.evidenceId
    || !tokenizeResearchTerms(`${source.title} ${source.locator} ${source.publishedAtOrVersion ?? ''} ${source.excerpt ?? ''}`).includes(token)));
}

function interleavePublishers(units: ContextUnit[]): ContextUnit[] {
  const priorities = [...new Set(units.map((unit) => unit.priority))].sort();
  const output: ContextUnit[] = [];
  for (const priority of priorities) {
    const buckets = new Map<string, ContextUnit[]>();
    for (const unit of units.filter((item) => item.priority === priority).sort((a, b) => b.score - a.score)) {
      const bucket = buckets.get(unit.publisherKey) ?? [];
      bucket.push(unit);
      buckets.set(unit.publisherKey, bucket);
    }
    while ([...buckets.values()].some((bucket) => bucket.length > 0)) {
      for (const bucket of buckets.values()) {
        const unit = bucket.shift();
        if (unit) output.push(unit);
      }
    }
  }
  return output;
}

function makeGoalUnits(
  goal: ResearchBriefV1['goals'][number],
  artifacts: readonly ResearchStepArtifactV2[],
  evidence: readonly ResearchEvidenceV1[],
  evidenceById: ReadonlyMap<string, ResearchEvidenceV1>,
  missingCriteria: ReadonlySet<string>,
): { units: ContextUnit[]; invalidClaimIds: string[]; conflictingEvidenceIds: Set<string> } {
  const relevantArtifacts = goalArtifacts(goal.goalId, artifacts);
  const queryTokens = new Set(tokenizeResearchTerms(`${goal.question} ${goal.answerCriteria.join(' ')}`));
  const claims = relevantArtifacts.flatMap((artifact) => artifact.claims).filter((claim) => claim.questionId === goal.goalId);
  const validClaims = getValidGoalClaims(goal.goalId, artifacts, evidenceById);
  const validClaimIds = new Set(validClaims.map((claim) => claim.claimId));
  const invalidClaimIds = unique(claims.filter((claim) => (claim.status === 'SUPPORTED' || claim.status === 'CONFLICTING')
    && !validClaimIds.has(claim.claimId)).map((claim) => claim.claimId));
  const conflictGroups = new Map<string, { evidenceIds: string[]; summary: string }>();
  const addConflict = (ids: readonly string[], summary: string) => {
    const validIds = unique(ids.filter((id) => {
      const source = evidenceById.get(id);
      return source && canExportEvidence(source);
    })).sort();
    if (validIds.length < 2) return;
    const key = validIds.join('|');
    const current = conflictGroups.get(key);
    conflictGroups.set(key, {
      evidenceIds: validIds,
      summary: current ? `${current.summary} ${summary}`.trim() : summary,
    });
  };
  for (const claim of validClaims) {
    if (claim.status === 'CONFLICTING' && claim.evidenceIds.length > 1) {
      addConflict(claim.evidenceIds, claim.contradictions.join(' '));
    }
  }
  for (const artifact of relevantArtifacts) {
    for (const assessment of artifact.goalAssessments ?? []) {
      if (assessment.goalId !== goal.goalId) continue;
      for (const contradiction of assessment.contradictions) addConflict(contradiction.evidenceIds, contradiction.summary);
    }
  }

  const units: ContextUnit[] = [];
  const conflictedEvidenceIds = new Set<string>();
  const conflictedClaimIds = new Set<string>();
  for (const group of conflictGroups.values()) {
    group.evidenceIds.forEach((id) => conflictedEvidenceIds.add(id));
    const groupClaims = validClaims.filter((claim) => claim.status === 'CONFLICTING'
      && claim.evidenceIds.every((id) => group.evidenceIds.includes(id)));
    groupClaims.forEach((claim) => conflictedClaimIds.add(claim.claimId));
    const anchors = group.evidenceIds.map((id) => evidenceById.get(id)!).map(toContextAnchor);
    units.push({
      priority: 0,
      publisherKey: anchors.map((anchor) => anchor.publisherKey).sort()[0]!,
      score: anchors.reduce((sum, anchor) => sum + overlapScore(queryTokens, evidenceById.get(anchor.evidenceId)!), 0),
      anchors,
      assertions: groupClaims,
      contradictions: [{ evidenceIds: group.evidenceIds, summary: group.summary || 'Conflicting source anchors require reconciliation.' }],
    });
  }

  const assessmentRefs = new Set<string>();
  const supportedClaimsById = new Map(validClaims.filter((claim) => claim.status === 'SUPPORTED').map((claim) => [claim.claimId, claim]));
  for (const artifact of relevantArtifacts) {
    for (const assessment of artifact.goalAssessments ?? []) {
      if (assessment.goalId !== goal.goalId) continue;
      assessment.anchors.forEach((anchor) => assessmentRefs.add(anchor.evidenceId));
      assessment.criteria.forEach((criterion) => criterion.evidenceIds.forEach((id) => assessmentRefs.add(id)));
    }
  }
  const unitsClaimedEvidence = new Set(conflictedEvidenceIds);
  for (const assessment of relevantArtifacts.flatMap((artifact) => artifact.goalAssessments ?? [])) {
    if (assessment.goalId !== goal.goalId) continue;
    for (const criterion of assessment.criteria) {
      if (!missingCriteria.has(criterion.criterionId)) {
        for (const id of criterion.evidenceIds) unitsClaimedEvidence.add(id);
      }
    }
  }
  for (const claim of validClaims) {
    if (claim.status !== 'SUPPORTED' || conflictedClaimIds.has(claim.claimId)) continue;
    if (claim.evidenceIds.some((id) => conflictedEvidenceIds.has(id))) continue;
    const anchors = unique(claim.evidenceIds).map((id) => evidenceById.get(id)!).map(toContextAnchor);
    units.push({
      priority: 1,
      publisherKey: anchors[0]?.publisherKey ?? '',
      score: anchors.reduce((sum, anchor) => sum + overlapScore(queryTokens, evidenceById.get(anchor.evidenceId)!), 0),
      anchors,
      assertions: [claim],
      contradictions: [],
    });
    claim.evidenceIds.forEach((id) => unitsClaimedEvidence.add(id));
  }

  const candidates = evidence.filter((source) => canExportEvidence(source)
    && (assessmentRefs.has(source.evidenceId) || hasDistinctiveOverlap(queryTokens, source, evidence)));
  for (const source of candidates) {
    if (unitsClaimedEvidence.has(source.evidenceId)) continue;
    const anchor = toContextAnchor(source);
    units.push({
      priority: 2,
      publisherKey: source.publisherKey,
      score: overlapScore(queryTokens, source),
      anchors: [anchor],
      assertions: [],
      contradictions: [],
    });
  }

  return { units: interleavePublishers(units), invalidClaimIds, conflictingEvidenceIds: conflictedEvidenceIds };
}

function toContextAnchor(evidence: ResearchEvidenceV1): ContextAnchor {
  return {
    evidenceId: evidence.evidenceId,
    sourceKind: evidence.sourceKind,
    publisherKey: evidence.publisherKey,
    title: evidence.title,
    locator: evidence.locator,
    ...(evidence.publishedAtOrVersion ? { publishedAtOrVersion: evidence.publishedAtOrVersion } : {}),
    // The reader already selects relevant text; retain its exact bytes for provenance checks.
    excerpt: evidence.excerpt!.slice(0, MAX_CONTEXT_EXCERPT_CHARS),
  };
}

function contextTokens(packet: Pick<ResearchGoalContextPacketV1, 'brief' | 'goalPackets' | 'omissions'>): number {
  return tokenizer.encode(canonicalJson(packet)).length;
}

export function selectResearchContextForGoals(args: {
  brief: ResearchBriefV1;
  coverage: readonly ResearchGoalCoverageV1[];
  artifacts: readonly ResearchStepArtifactV2[];
  evidence: readonly ResearchEvidenceV1[];
  maxInputTokens: number;
}): ResearchGoalContextPacketV1 {
  if (!Number.isSafeInteger(args.maxInputTokens) || args.maxInputTokens < 1) {
    throw new RangeError('maxInputTokens must be a positive integer');
  }
  const maxInputTokens = Math.min(args.maxInputTokens, RESEARCH_QUALITY_BOUNDS_V1.maxPackedInputTokens);
  const evidenceById = new Map(args.evidence.map((source) => [source.evidenceId, source]));
  const coverageByGoal = new Map(args.coverage.map((item) => [item.goalId, item]));
  const unitsByGoal = new Map<string, ContextUnit[]>();
  const omissionsByGoal = new Map<string, { evidenceIds: Set<string>; claimIds: Set<string> }>();
  const invalidClaimsByGoal = new Map<string, string[]>();
  const invalidEvidenceByGoal = new Map<string, string[]>();
  const goalPackets: ResearchGoalContextPacketV1['goalPackets'] = args.brief.goals.map((goal) => {
    const coverage = coverageByGoal.get(goal.goalId);
    const missingCriteria = new Set(coverage?.missingCriteria ?? goal.answerCriteria.map((_, index) => criterionId(goal.goalId, index)));
    const built = makeGoalUnits(goal, args.artifacts, args.evidence, evidenceById, missingCriteria);
    unitsByGoal.set(goal.goalId, built.units);
    invalidClaimsByGoal.set(goal.goalId, built.invalidClaimIds);
    omissionsByGoal.set(goal.goalId, { evidenceIds: new Set(), claimIds: new Set() });
    const referencedEvidenceIds = goalArtifacts(goal.goalId, args.artifacts).flatMap((artifact) => [
      ...artifact.claims.filter((claim) => claim.questionId === goal.goalId).flatMap((claim) => claim.evidenceIds),
      ...(artifact.goalAssessments ?? []).filter((assessment) => assessment.goalId === goal.goalId).flatMap((assessment) => [
        ...assessment.criteria.flatMap((criterion) => criterion.evidenceIds),
        ...assessment.anchors.map((anchor) => anchor.evidenceId),
        ...assessment.contradictions.flatMap((item) => item.evidenceIds),
      ]),
    ]);
    invalidEvidenceByGoal.set(goal.goalId, unique(referencedEvidenceIds.filter((id) => {
      const source = evidenceById.get(id);
      return !source || !canExportEvidence(source);
    })).slice(0, RESEARCH_QUALITY_BOUNDS_V1.maxSources));
    const assessments = goalArtifacts(goal.goalId, args.artifacts).flatMap((artifact) => artifact.goalAssessments ?? [])
      .filter((assessment) => assessment.goalId === goal.goalId);
    const recommendationSeeds = new Map<string, ResearchGoalContextPacketV1['goalPackets'][number]['recommendationSeeds'][number]>();
    for (const seed of goalArtifacts(goal.goalId, args.artifacts).flatMap((artifact) => artifact.recommendationSeeds ?? [])) {
      if (seed.goalId === goal.goalId && !recommendationSeeds.has(seed.statement) && recommendationSeeds.size < 12) {
        recommendationSeeds.set(seed.statement, seed);
      }
    }
    return {
      goalId: goal.goalId,
      question: goal.question,
      priority: goal.priority,
      criteria: goal.answerCriteria.map((criterion, index) => {
        const id = criterionId(goal.goalId, index);
        const criterionEvidenceIds = assessments.flatMap((assessment) => assessment.criteria)
          .filter((assessment) => assessment.criterionId === id).flatMap((assessment) => assessment.evidenceIds);
        const conflicted = criterionEvidenceIds.some((evidenceId) => built.conflictingEvidenceIds.has(evidenceId));
        return {
          criterionId: id,
          criterion,
          evidenceState: conflicted ? 'CONFLICTING' : missingCriteria.has(id) ? 'MISSING' : 'SUPPORTED',
        };
      }),
      anchors: [],
      analyzedAssertions: [],
      recommendationSeeds: [...recommendationSeeds.values()],
      contradictions: [],
    };
  });

  const packetOmissions = () => {
    const output: ResearchGoalContextPacketV1['omissions'] = [];
    for (const goal of args.brief.goals) {
      const invalidClaimIds = invalidClaimsByGoal.get(goal.goalId) ?? [];
      const invalidEvidenceIds = invalidEvidenceByGoal.get(goal.goalId) ?? [];
      if (invalidClaimIds.length || invalidEvidenceIds.length) output.push({
        goalId: goal.goalId,
        evidenceIds: invalidEvidenceIds,
        claimIds: invalidClaimIds.slice(0, 16),
        reason: 'INVALID_REFERENCE',
      });
      const dropped = omissionsByGoal.get(goal.goalId)!;
      if (dropped.evidenceIds.size || dropped.claimIds.size) output.push({
        goalId: goal.goalId,
        evidenceIds: [...dropped.evidenceIds].slice(0, RESEARCH_QUALITY_BOUNDS_V1.maxSources),
        claimIds: [...dropped.claimIds].slice(0, 16),
        reason: 'TOKEN_BUDGET',
      });
      const goalPacket = goalPackets.find((item) => item.goalId === goal.goalId)!;
      if (goalPacket.anchors.length === 0 && !invalidClaimIds.length && !invalidEvidenceIds.length
        && !dropped.evidenceIds.size && !dropped.claimIds.size) {
        output.push({ goalId: goal.goalId, evidenceIds: [], claimIds: [], reason: 'NO_RELEVANT_EVIDENCE' });
      }
    }
    return output;
  };

  for (const goal of args.brief.goals) {
    const units = unitsByGoal.get(goal.goalId) ?? [];
    const candidateIds = { evidenceIds: new Set<string>(), claimIds: new Set<string>() };
    for (const unit of units) {
      unit.anchors.forEach((anchor) => candidateIds.evidenceIds.add(anchor.evidenceId));
      unit.assertions.forEach((claim) => candidateIds.claimIds.add(claim.claimId));
    }
    omissionsByGoal.get(goal.goalId)!.evidenceIds = new Set(candidateIds.evidenceIds);
    omissionsByGoal.get(goal.goalId)!.claimIds = new Set(candidateIds.claimIds);
  }

  let omissions = packetOmissions();
  let estimatedInputTokens = contextTokens({ brief: args.brief, goalPackets, omissions });
  if (estimatedInputTokens > maxInputTokens) {
    throw new RangeError('maxInputTokens is too small for the required brief, goal criteria, and explicit omissions');
  }

  const selectedEvidenceIds = new Set<string>();
  const goalOrder = [...args.brief.goals].sort((a, b) => Number(b.priority === 'CORE') - Number(a.priority === 'CORE'));
  const maxRounds = Math.max(0, ...[...unitsByGoal.values()].map((units) => units.length));
  for (let round = 0; round < maxRounds; round++) {
    for (const goal of goalOrder) {
      const unit = unitsByGoal.get(goal.goalId)?.[round];
      if (!unit) continue;
      const goalPacket = goalPackets.find((item) => item.goalId === goal.goalId)!;
      const newAnchors = unit.anchors.filter((anchor) => !goalPacket.anchors.some((item) => item.evidenceId === anchor.evidenceId));
      const newAssertions = unit.assertions.filter((claim) => !goalPacket.analyzedAssertions.some((item) => item.claimId === claim.claimId));
      const totalAnchors = goalPackets.reduce((count, item) => count + item.anchors.length, 0);
      if (selectedEvidenceIds.size + newAnchors.filter((anchor) => !selectedEvidenceIds.has(anchor.evidenceId)).length > RESEARCH_QUALITY_BOUNDS_V1.maxSources
        || totalAnchors + newAnchors.length > RESEARCH_QUALITY_BOUNDS_V1.maxSources
        || goalPacket.analyzedAssertions.length + newAssertions.length > MAX_CONTEXT_ASSERTIONS_PER_GOAL) continue;

      goalPacket.anchors.push(...newAnchors);
      goalPacket.analyzedAssertions.push(...newAssertions);
      for (const contradiction of unit.contradictions) {
        if (!goalPacket.contradictions.some((item) => item.evidenceIds.join('|') === contradiction.evidenceIds.join('|'))) {
          goalPacket.contradictions.push(contradiction);
        }
      }
      const dropped = omissionsByGoal.get(goal.goalId)!;
      unit.anchors.forEach((anchor) => dropped.evidenceIds.delete(anchor.evidenceId));
      unit.assertions.forEach((claim) => dropped.claimIds.delete(claim.claimId));
      omissions = packetOmissions();
      const nextTokens = contextTokens({ brief: args.brief, goalPackets, omissions });
      if (nextTokens > maxInputTokens) {
        goalPacket.anchors.splice(goalPacket.anchors.length - newAnchors.length, newAnchors.length);
        goalPacket.analyzedAssertions.splice(goalPacket.analyzedAssertions.length - newAssertions.length, newAssertions.length);
        for (const contradiction of unit.contradictions) {
          goalPacket.contradictions = goalPacket.contradictions.filter((item) => item.evidenceIds.join('|') !== contradiction.evidenceIds.join('|'));
        }
        unit.anchors.forEach((anchor) => dropped.evidenceIds.add(anchor.evidenceId));
        unit.assertions.forEach((claim) => dropped.claimIds.add(claim.claimId));
        omissions = packetOmissions();
        continue;
      }
      for (const anchor of newAnchors) selectedEvidenceIds.add(anchor.evidenceId);
      estimatedInputTokens = nextTokens;
    }
  }

  omissions = packetOmissions();
  const canonicalPacket = JSON.parse(canonicalJson({ brief: args.brief, goalPackets, omissions })) as
    Pick<ResearchGoalContextPacketV1, 'brief' | 'goalPackets' | 'omissions'>;
  estimatedInputTokens = contextTokens(canonicalPacket);
  return JSON.parse(canonicalJson({ ...canonicalPacket, estimatedInputTokens })) as ResearchGoalContextPacketV1;
}
