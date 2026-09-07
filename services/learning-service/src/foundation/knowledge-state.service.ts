import crypto from 'node:crypto';
import { Injectable } from '@nestjs/common';
import { projectKnowledgeState, type KnowledgeRequirement, type NormalizedKnowledgeEvidence } from '@lms/types';
import { PrismaService } from '../prisma/prisma.service.js';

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
        normalized.push({
          id: `objective:${row.id}:${requirement.claimKey}`,
          source: 'OBJECTIVE',
          claimKeys: [requirement.claimKey],
          criterionKeys: explicitCriterionKeys(requirement, 'OBJECTIVE', itemResults.flatMap((item: any) => typeof item?.itemKey === 'string' ? [item.itemKey] : [])),
          passed: itemResults.length > 0 ? itemResults.every((item: any) => item?.isCorrect === true) : false,
          verified: true,
          observedAt: dateString(row.createdAt),
          definitionVersion: version || null,
          score: row.percentage,
        });
      }
    }
    for (const row of practicalRows as any[]) {
      const evidence = record(row.evidence);
      const rubricResult = record(evidence.rubricResult);
      const claimKeys = strings(evidence.claimKeys);
      const skillKeys = [row.skillKey, ...strings(evidence.skillKeys)];
      for (const requirement of requirements) {
        if (!matchesRequirement(requirement, skillKeys, [], claimKeys)) continue;
        normalized.push({
          id: `practical:${row.id}:${requirement.claimKey}`,
          source: 'PRACTICAL',
          claimKeys: [requirement.claimKey],
          criterionKeys: explicitCriterionKeys(requirement, 'PRACTICAL', Object.keys(rubricResult)),
          passed: typeof row.score === 'number' ? row.score >= 70 : false,
          verified: false,
          observedAt: dateString(row.createdAt),
          definitionVersion: typeof evidence.taskDefinitionVersion === 'string' ? evidence.taskDefinitionVersion : null,
          score: row.score,
        });
      }
    }
    for (const row of retrievalRows as any[]) {
      const item = row.item ?? {};
      const purpose = String(row.purpose ?? item.purpose ?? 'TRAINING') as NormalizedKnowledgeEvidence['purpose'];
      const skillKeys = [item.skillKey];
      const sourceId = String(item.sourceId ?? '');
      for (const requirement of requirements) {
        if (!requirement.skillKeys.some((key) => skillKeys.includes(key)) && !requirement.unitKeys.includes(sourceId)) continue;
        normalized.push({
          id: `retrieval:${row.id}:${requirement.claimKey}`,
          source: 'RETRIEVAL',
          claimKeys: [requirement.claimKey],
          criterionKeys: explicitCriterionKeys(requirement, 'RETRIEVAL', [sourceId]),
          passed: Boolean(row.isCorrect),
          verified: purpose === 'DELAYED_RECALL',
          observedAt: dateString(row.reviewedAt),
          purpose,
          definitionVersion: item.itemVersion ?? null,
          excludedReason: purpose === 'TRAINING' ? 'TRAINING_PRACTICE_ONLY' : purpose === 'PERSONAL' ? 'PERSONAL_PRACTICE_ONLY' : purpose === 'OUTCOME' ? 'OUTCOME_HELD_OUT' : undefined,
        });
      }
    }

    const computedAt = new Date();
    const projections = projectKnowledgeState(requirements, normalized, computedAt.toISOString());
    const inputFingerprint = hash({
      requirements,
      normalized: normalized.map(({ id, passed, observedAt, purpose, definitionVersion, criterionKeys, verified, excludedReason, score }) => ({
        id,
        passed,
        observedAt,
        purpose,
        definitionVersion,
        criterionKeys,
        verified,
        excludedReason,
        score,
      })),
    });
    await db.$transaction(async (tx: any) => {
      for (const projection of projections) {
        await tx.knowledgeStateProjection.upsert({
          where: { goalPlanId_claimKey_policyVersion_inputFingerprint: { goalPlanId: plan.id, claimKey: projection.claimKey, policyVersion: KNOWLEDGE_STATE_POLICY_VERSION, inputFingerprint } },
          update: {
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
            inputFingerprint,
            computedAt,
          },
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
      await tx.goalPlan.update({ where: { id: plan.id }, data: { knowledgeStatePolicyVersion: KNOWLEDGE_STATE_POLICY_VERSION } });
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
