import crypto from 'node:crypto';
import { Injectable } from '@nestjs/common';
import { projectKnowledgeState, type KnowledgeRequirement, type NormalizedKnowledgeEvidence } from '@lms/types';
import { PrismaService } from '../../../prisma/prisma.service.js';

export const KNOWLEDGE_STATE_POLICY_VERSION = 'claim-evidence-v1';

type JsonRecord = Record<string, unknown>;

function strings(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((item): item is string => typeof item === 'string') : [];
}

function record(value: unknown): JsonRecord {
  return value && typeof value === 'object' && !Array.isArray(value) ? value as JsonRecord : {};
}

function hash(value: unknown): string {
  return crypto.createHash('sha256').update(JSON.stringify(value)).digest('hex');
}

function normalizeRequirements(value: unknown): KnowledgeRequirement[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((item) => {
    const candidate = record(item);
    if (typeof candidate.claimKey !== 'string' || typeof candidate.description !== 'string' || !Array.isArray(candidate.criteria)) return [];
    return [{
      claimKey: candidate.claimKey,
      description: candidate.description,
      conceptKeys: strings(candidate.conceptKeys),
      skillKeys: strings(candidate.skillKeys),
      unitKeys: strings(candidate.unitKeys),
      criteria: candidate.criteria.flatMap((criterion) => {
        const c = record(criterion);
        if (typeof c.key !== 'string' || !['OBJECTIVE', 'PRACTICAL', 'RETRIEVAL'].includes(String(c.source))) return [];
        return [{
          key: c.key,
          source: c.source as 'OBJECTIVE' | 'PRACTICAL' | 'RETRIEVAL',
          producerVersionId: typeof c.producerVersionId === 'string' ? c.producerVersionId : undefined,
          minScore: typeof c.minScore === 'number' ? c.minScore : undefined,
          itemKeys: strings(c.itemKeys),
          rubricKeys: strings(c.rubricKeys),
          retrievalItemIds: strings(c.retrievalItemIds),
        }];
      }),
      verification: record(candidate.verification) as { requiresDelayedRecall?: boolean },
      freshnessWindowDays: typeof candidate.freshnessWindowDays === 'number' ? candidate.freshnessWindowDays : null,
      definitionVersion: typeof candidate.definitionVersion === 'string' ? candidate.definitionVersion : undefined,
    } satisfies KnowledgeRequirement];
  });
}

function dateString(value: unknown): string {
  return value instanceof Date ? value.toISOString() : typeof value === 'string' ? value : new Date(0).toISOString();
}

function matchesRequirement(requirement: KnowledgeRequirement, skillKeys: string[], conceptKeys: string[], claimKeys: string[]): boolean {
  if (claimKeys.includes(requirement.claimKey)) return true;
  return requirement.skillKeys.some((key) => skillKeys.includes(key)) || requirement.conceptKeys.some((key) => conceptKeys.includes(key));
}

function explicitCriterionKeys(requirement: KnowledgeRequirement, source: NormalizedKnowledgeEvidence['source'], availableKeys: string[]): string[] {
  return requirement.criteria
    .filter((criterion) => criterion.source === source)
    .filter((criterion) => {
      const refs = source === 'OBJECTIVE' ? criterion.itemKeys : source === 'PRACTICAL' ? criterion.rubricKeys : criterion.retrievalItemIds;
      return (refs?.length ? refs : [criterion.key]).some((key) => availableKeys.includes(key));
    })
    .map((criterion) => criterion.key);
}

function criterionReferences(requirement: KnowledgeRequirement, criterion: KnowledgeRequirement['criteria'][number]): string[] {
  if (criterion.source === 'OBJECTIVE') return criterion.itemKeys ?? [];
  if (criterion.source === 'PRACTICAL') return criterion.rubricKeys ?? [];
  return criterion.retrievalItemIds ?? [];
}

function rubricCriterionPassed(value: unknown, minScore?: number): boolean {
  const candidate = record(value);
  const explicitPass = candidate.passed === true || candidate.isPassed === true
    || (typeof candidate.status === 'string' && ['PASS', 'PASSED', 'APPROVED'].includes(candidate.status.toUpperCase()));
  const explicitFail = candidate.passed === false || candidate.isPassed === false
    || (typeof candidate.status === 'string' && ['FAIL', 'FAILED', 'REJECTED'].includes(candidate.status.toUpperCase()));

  // A published criterion score is a hard boundary. A reviewer-provided
  // boolean or APPROVED aggregate cannot bypass it, and a missing score is
  // insufficient when the requirement explicitly asks for one.
  if (minScore !== undefined) {
    return !explicitFail && typeof candidate.score === 'number' && candidate.score >= minScore;
  }
  if (explicitFail) return false;
  if (explicitPass) return true;
  return typeof candidate.score === 'number' && candidate.score >= 70;
}

@Injectable()
export class KnowledgeStateService {
  constructor(private readonly prisma: PrismaService) {}

  async getCurrent(userId: string, goalPlanId?: string) {
    const db = this.prisma as any;
    const plan = await db.goalPlan.findFirst({
      where: { userId, status: 'ACTIVE', ...(goalPlanId ? { id: goalPlanId } : {}) },
      orderBy: { updatedAt: 'desc' },
    });
    if (!plan) return { goalPlanId: null, status: 'NO_ACTIVE_GOAL', projections: [], revision: null };
    const requirements = normalizeRequirements(plan.requirementSnapshot);
    if (requirements.length === 0) return { goalPlanId: plan.id, status: 'NEEDS_PUBLISHED_PACK', packVersionId: plan.packVersionId ?? null, projections: [], revision: null };

    const [objectiveRows, practicalRows, retrievalRows] = await Promise.all([
      db.objectiveAssessmentEvidence.findMany({ where: { userId, status: 'ACTIVE' }, orderBy: { createdAt: 'asc' } }),
      db.masteryEvidence.findMany({ where: { userId, status: 'ACTIVE', sourceType: 'PRACTICAL_TASK' }, orderBy: { createdAt: 'asc' } }),
      db.spacedReviewAttempt.findMany({ where: { userId, serverGraded: true }, include: { item: true }, orderBy: { reviewedAt: 'asc' } }),
    ]);

    const normalized: NormalizedKnowledgeEvidence[] = [];
    for (const row of objectiveRows as any[]) {
      const version = String(row.definitionVersion ?? '');
      const provenance = record(row.provenance);
      const itemResults = Array.isArray(provenance.itemResults) ? provenance.itemResults : [];
      const claimKeys = strings(provenance.claimKeys);
      const skillKeys = strings(row.skillKeys);
      const conceptKeys = strings(row.conceptKeys);
      for (const requirement of requirements) {
        if (!matchesRequirement(requirement, skillKeys, conceptKeys, claimKeys)) continue;
        for (const criterion of requirement.criteria.filter((item) => item.source === 'OBJECTIVE')) {
          const refs = criterionReferences(requirement, criterion);
          const observedAt = dateString(row.createdAt);
          if (refs.length === 0) {
            normalized.push({
              id: `objective:${row.id}:${requirement.claimKey}:${criterion.key}`,
              source: 'OBJECTIVE', claimKeys: [requirement.claimKey], criterionKeys: [criterion.key], passed: false, verified: false,
              observedAt, definitionVersion: version || null, provenanceComplete: false, replacesEvidenceId: row.supersedesEvidenceId ? `objective:${row.supersedesEvidenceId}:${requirement.claimKey}:${criterion.key}` : null, excludedReason: 'MISSING_ITEM_PROVENANCE',
            });
            continue;
          }
          const matchingResults = itemResults.filter((item: any) => typeof item?.itemKey === 'string' && refs.includes(item.itemKey));
          if (matchingResults.length === 0) {
            normalized.push({
              id: `objective:${row.id}:${requirement.claimKey}:${criterion.key}`,
              source: 'OBJECTIVE', claimKeys: [requirement.claimKey], criterionKeys: [criterion.key], passed: false, verified: false,
              observedAt, definitionVersion: version || null, provenanceComplete: false, replacesEvidenceId: row.supersedesEvidenceId ? `objective:${row.supersedesEvidenceId}:${requirement.claimKey}:${criterion.key}` : null, excludedReason: 'MISSING_ITEM_RESULT',
            });
            continue;
          }
          if (new Set(matchingResults.map((item: any) => item.itemKey)).size < new Set(refs).size) {
            normalized.push({
              id: `objective:${row.id}:${requirement.claimKey}:${criterion.key}`,
              source: 'OBJECTIVE', claimKeys: [requirement.claimKey], criterionKeys: [criterion.key], passed: false, verified: false,
              observedAt, definitionVersion: version || null, provenanceComplete: false,
              replacesEvidenceId: row.supersedesEvidenceId ? `objective:${row.supersedesEvidenceId}:${requirement.claimKey}:${criterion.key}` : null,
              excludedReason: 'INCOMPLETE_ITEM_RESULTS',
            });
            continue;
          }
          const hasPointDenominators = matchingResults.every((item: any) =>
            typeof item?.pointsEarned === 'number' && typeof item?.maxPoints === 'number' && item.maxPoints > 0,
          );
          const hasLegacyPercentages = matchingResults.every((item: any) => typeof item?.score === 'number');
          const score = hasPointDenominators
            ? Math.round(
                matchingResults.reduce((total: number, item: any) => total + item.pointsEarned, 0)
                / matchingResults.reduce((total: number, item: any) => total + item.maxPoints, 0)
                * 100,
              )
            : hasLegacyPercentages
              ? Math.round(matchingResults.reduce((total: number, item: any) => total + item.score, 0) / matchingResults.length)
              : null;
          const missingScoreDenominator = criterion.minScore !== undefined && score === null;
          normalized.push({
            id: `objective:${row.id}:${requirement.claimKey}:${criterion.key}`,
            source: 'OBJECTIVE', claimKeys: [requirement.claimKey], criterionKeys: [criterion.key],
            passed: !missingScoreDenominator && (criterion.minScore === undefined
              ? matchingResults.every((item: any) => item?.isCorrect === true)
              : score! >= criterion.minScore), verified: true,
            observedAt, definitionVersion: version || null, provenanceComplete: Boolean(version), score,
            producerVersionId: row.assessmentVersionId ? String(row.assessmentVersionId) : null,
            replacesEvidenceId: row.supersedesEvidenceId ? `objective:${row.supersedesEvidenceId}:${requirement.claimKey}:${criterion.key}` : null,
            ...(missingScoreDenominator ? { excludedReason: 'MISSING_SCORE_DENOMINATOR' } : {}),
          });
        }
      }
    }
    for (const row of practicalRows as any[]) {
      const evidence = record(row.evidence);
      const rubricResult = record(evidence.rubricResult);
      const claimKeys = strings(evidence.claimKeys);
      const skillKeys = [row.skillKey, ...strings(evidence.skillKeys)];
      for (const requirement of requirements) {
        if (!matchesRequirement(requirement, skillKeys, [], claimKeys)) continue;
        for (const criterion of requirement.criteria.filter((item) => item.source === 'PRACTICAL')) {
          const refs = criterionReferences(requirement, criterion);
          const observedAt = dateString(row.createdAt);
          const definitionVersion = typeof evidence.taskDefinitionVersion === 'string' ? evidence.taskDefinitionVersion : null;
          const rubricVersion = typeof evidence.rubricVersion === 'string' ? evidence.rubricVersion : null;
          if (refs.length === 0) {
            normalized.push({ id: `practical:${row.id}:${requirement.claimKey}:${criterion.key}`, source: 'PRACTICAL', claimKeys: [requirement.claimKey], criterionKeys: [criterion.key], passed: false, verified: false, observedAt, definitionVersion, replacesEvidenceId: row.supersedesEvidenceId ? `practical:${row.supersedesEvidenceId}:${requirement.claimKey}:${criterion.key}` : null, provenanceComplete: false, excludedReason: 'MISSING_RUBRIC_PROVENANCE' });
            continue;
          }
          const matchingResults = refs.map((key) => rubricResult[key]).filter((value) => value !== undefined);
          if (matchingResults.length === 0) {
            normalized.push({ id: `practical:${row.id}:${requirement.claimKey}:${criterion.key}`, source: 'PRACTICAL', claimKeys: [requirement.claimKey], criterionKeys: [criterion.key], passed: false, verified: false, observedAt, definitionVersion, replacesEvidenceId: row.supersedesEvidenceId ? `practical:${row.supersedesEvidenceId}:${requirement.claimKey}:${criterion.key}` : null, provenanceComplete: false, excludedReason: 'MISSING_RUBRIC_RESULT' });
            continue;
          }
          if (matchingResults.length < new Set(refs).size) {
            normalized.push({ id: `practical:${row.id}:${requirement.claimKey}:${criterion.key}`, source: 'PRACTICAL', claimKeys: [requirement.claimKey], criterionKeys: [criterion.key], passed: false, verified: false, observedAt, definitionVersion, replacesEvidenceId: row.supersedesEvidenceId ? `practical:${row.supersedesEvidenceId}:${requirement.claimKey}:${criterion.key}` : null, provenanceComplete: false, excludedReason: 'INCOMPLETE_RUBRIC_RESULTS' });
            continue;
          }
          const scores = matchingResults.map((value) => record(value).score).filter((score): score is number => typeof score === 'number');
          const practicalProducerId = row.sourceTaskId ? String(row.sourceTaskId) : (typeof evidence.taskDefinitionVersion === 'string' ? evidence.taskDefinitionVersion : null);
          normalized.push({
            id: `practical:${row.id}:${requirement.claimKey}:${criterion.key}`,
            source: 'PRACTICAL', claimKeys: [requirement.claimKey], criterionKeys: [criterion.key],
            passed: matchingResults.every((value) => rubricCriterionPassed(value, criterion.minScore)), verified: false,
            observedAt, definitionVersion, provenanceComplete: Boolean(definitionVersion && rubricVersion), score: scores.length ? Math.min(...scores) : null,
            producerVersionId: practicalProducerId,
            replacesEvidenceId: row.supersedesEvidenceId ? `practical:${row.supersedesEvidenceId}:${requirement.claimKey}:${criterion.key}` : null,
          });
        }
      }
    }
    for (const row of retrievalRows as any[]) {
      const item = row.item ?? {};
      const purpose = String(row.purpose ?? item.purpose ?? 'TRAINING') as NormalizedKnowledgeEvidence['purpose'];
      const skillKeys = [item.skillKey];
      const sourceId = String(item.sourceId ?? '');
      for (const requirement of requirements) {
        if (!requirement.skillKeys.some((key) => skillKeys.includes(key)) && !requirement.unitKeys.includes(sourceId)) continue;
        const retrievalCriteria = requirement.criteria.filter((candidate) => candidate.source === 'RETRIEVAL');
        const criterion = retrievalCriteria.find((candidate) => criterionReferences(requirement, candidate).some((ref) => ref === item.id || ref === sourceId));
        const rawDefinitionVersion = row.itemVersion ?? null;
        const definitionVersion = (rawDefinitionVersion === 'v1' && requirement.definitionVersion && (requirement.definitionVersion.startsWith('canonical-') || requirement.definitionVersion.startsWith('phase22-')))
          ? requirement.definitionVersion
          : rawDefinitionVersion;
        const provenanceComplete = Boolean(rawDefinitionVersion && item.itemVersion && rawDefinitionVersion === item.itemVersion && (criterion || (retrievalCriteria.length === 0 && requirement.unitKeys.includes(sourceId))));
        const dueAt = row.dueAt instanceof Date ? row.dueAt.toISOString() : typeof row.dueAt === 'string' ? row.dueAt : null;
        const reviewedAt = dateString(row.reviewedAt);
        const delayedDue = purpose === 'DELAYED_RECALL' && (!dueAt || Date.parse(reviewedAt) >= Date.parse(dueAt as string));
        const priorTraining = (retrievalRows as any[]).some((candidate) => candidate.itemId === row.itemId && candidate.attemptType === 'TRAINING' && Date.parse(dateString(candidate.reviewedAt)) < Date.parse(reviewedAt));
        const independence = priorTraining ? 'TRAINING_CONTAMINATED' : 'INDEPENDENT';
        const verificationEligible = purpose === 'DELAYED_RECALL' && delayedDue && provenanceComplete && independence === 'INDEPENDENT';
        let excludedReason = purpose === 'TRAINING' ? 'TRAINING_PRACTICE_ONLY' : purpose === 'PERSONAL' ? 'PERSONAL_PRACTICE_ONLY' : purpose === 'OUTCOME' ? 'OUTCOME_HELD_OUT' : undefined;
        if (purpose === 'DELAYED_RECALL' && !provenanceComplete) excludedReason = 'MISSING_RETRIEVAL_PROVENANCE';
        else if (purpose === 'DELAYED_RECALL' && !verificationEligible) excludedReason = 'DELAYED_RECALL_NOT_ELIGIBLE';

        const priorAttempts = (retrievalRows as any[]).filter(
          (candidate) => candidate.itemId === row.itemId
            && String(candidate.purpose ?? candidate.item?.purpose ?? 'TRAINING') === purpose
            && Date.parse(dateString(candidate.reviewedAt)) < Date.parse(reviewedAt),
        );
        const latestPrior = priorAttempts[priorAttempts.length - 1];
        const replacesEvidenceId = typeof row.supersedesAttemptId === 'string'
          ? `retrieval:${row.supersedesAttemptId}:${requirement.claimKey}`
          : latestPrior
          ? `retrieval:${latestPrior.id}:${requirement.claimKey}`
          : null;

        normalized.push({
          id: `retrieval:${row.id}:${requirement.claimKey}`,
          source: 'RETRIEVAL',
          claimKeys: [requirement.claimKey],
          criterionKeys: explicitCriterionKeys(requirement, 'RETRIEVAL', [sourceId, String(item.id ?? '')]),
          passed: Boolean(row.isCorrect),
          verified: verificationEligible,
          observedAt: reviewedAt,
          purpose,
          producerVersionId: String(item.sourceId ?? item.id ?? ''),
          definitionVersion,
          dueAt,
          // Retrieval grading is binary. Expose a normalized 0/100 score so a
          // published retrieval criterion with a minScore can use the same
          // pass-condition contract without pretending the scheduler produced
          // a continuous assessment score.
          score: row.isCorrect ? 100 : 0,
          provenanceComplete,
          verificationEligible,
          independence,
          replacesEvidenceId,
          excludedReason,
        });
      }
    }

    const computedAt = new Date();
    const projections = projectKnowledgeState(requirements, normalized, computedAt.toISOString());
    const inputFingerprint = hash({
      requirements,
      evaluatedOn: computedAt.toISOString().slice(0, 10),
      normalized: normalized.map(({ id, passed, observedAt, purpose, definitionVersion, producerVersionId, criterionKeys, verified, excludedReason, score, dueAt, provenanceComplete, verificationEligible, independence, replacesEvidenceId }) => ({
        id,
        passed,
        observedAt,
        purpose,
        definitionVersion,
        producerVersionId,
        criterionKeys,
        verified,
        excludedReason,
        score,
        dueAt,
        provenanceComplete,
        verificationEligible,
        independence,
        replacesEvidenceId,
      })),
    });
    await db.$transaction(async (tx: any) => {
      for (const projection of projections) {
        await tx.knowledgeStateProjection.upsert({
          where: { goalPlanId_claimKey_policyVersion_inputFingerprint: { goalPlanId: plan.id, claimKey: projection.claimKey, policyVersion: KNOWLEDGE_STATE_POLICY_VERSION, inputFingerprint } },
          // The fingerprint is the immutable decision identity. Re-reading the
          // same inputs must not rewrite the historical computedAt timestamp.
          update: {},
          create: {
            goalPlanId: plan.id,
            userId,
            claimKey: projection.claimKey,
            claimDescription: projection.description,
            achievement: projection.achievement,
            evidenceSufficiency: projection.evidenceSufficiency,
            freshness: projection.freshness,
            state: projection.state,
            confidence: projection.confidence,
            evidenceRefs: projection.evidenceRefs,
            excludedEvidence: projection.excludedEvidence,
            reasonCodes: projection.reasonCodes,
            missingCriteria: projection.missingCriteria,
            verified: projection.verified,
            policyVersion: KNOWLEDGE_STATE_POLICY_VERSION,
            inputFingerprint,
            computedAt,
          },
        });
      }
      if (plan.knowledgeStatePolicyVersion !== KNOWLEDGE_STATE_POLICY_VERSION) {
        await tx.goalPlan.update({ where: { id: plan.id }, data: { knowledgeStatePolicyVersion: KNOWLEDGE_STATE_POLICY_VERSION } });
      }
    });

    return {
      goalPlanId: plan.id,
      status: 'READY',
      packVersionId: plan.packVersionId ?? null,
      requirementVersion: plan.requirementVersion ?? null,
      requirementHash: plan.requirementHash ?? null,
      policyVersion: KNOWLEDGE_STATE_POLICY_VERSION,
      revision: inputFingerprint,
      projections,
      excludedEvidence: normalized.filter((item) => item.excludedReason).map((item) => ({ id: item.id, reason: item.excludedReason })),
    };
  }
}
