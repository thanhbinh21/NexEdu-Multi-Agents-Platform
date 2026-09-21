import crypto from 'node:crypto';
import { Injectable } from '@nestjs/common';
import {
  projectGoalPath,
  resolveGoalNextAction,
  type GoalJourneyClaimInput,
  type GoalJourneyRequirementInput,
  type GoalJourneyUnitInput,
} from '@lms/types';
import { PrismaService } from '../prisma/prisma.service.js';
import { getGoalLearningPackVersionSnapshot } from '../lib/course-client.js';
import { KNOWLEDGE_STATE_POLICY_VERSION, KnowledgeStateService } from './knowledge-state.service.js';

export const GOAL_PATH_POLICY_VERSION = 'goal-path-v1';
export const GOAL_ACTION_POLICY_VERSION = 'goal-action-v1';

type JsonRecord = Record<string, unknown>;

function record(value: unknown): JsonRecord {
  return value && typeof value === 'object' && !Array.isArray(value) ? value as JsonRecord : {};
}

function strings(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((item): item is string => typeof item === 'string') : [];
}

function hash(value: unknown): string {
  return crypto.createHash('sha256').update(JSON.stringify(value)).digest('hex');
}

function mapRequirements(value: unknown): GoalJourneyRequirementInput[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((item) => {
    const candidate = record(item);
    if (typeof candidate.claimKey !== 'string' || !Array.isArray(candidate.unitKeys)) return [];
    const verification = record(candidate.verification);
    const criteria = Array.isArray(candidate.criteria)
      ? candidate.criteria.flatMap((c) => {
          const rec = record(c);
          if (typeof rec.key !== 'string' || typeof rec.source !== 'string') return [];
          return [{
            key: rec.key,
            source: rec.source as 'OBJECTIVE' | 'PRACTICAL' | 'RETRIEVAL',
            producerVersionId: typeof rec.producerVersionId === 'string' ? rec.producerVersionId : undefined,
            minScore: typeof rec.minScore === 'number' ? rec.minScore : undefined,
          }];
        })
      : [];
    return [{
      claimKey: candidate.claimKey,
      unitKeys: strings(candidate.unitKeys),
      conceptKeys: strings(candidate.conceptKeys),
      skillKeys: strings(candidate.skillKeys),
      verification: typeof verification.requiresDelayedRecall === 'boolean' ? { requiresDelayedRecall: verification.requiresDelayedRecall } : undefined,
      criteria,
    }];
  });
}

function mapUnits(value: unknown, entitledCourses: Set<string>): GoalJourneyUnitInput[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((item) => {
    const candidate = record(item);
    if (typeof candidate.id !== 'string' || typeof candidate.key !== 'string' || typeof candidate.title !== 'string') return [];
    const courseId = typeof candidate.courseId === 'string' ? candidate.courseId : null;
    const courseVersionId = typeof candidate.courseVersionId === 'string' ? candidate.courseVersionId : null;
    // `freshnessAt` is the content owner's last-review timestamp, not an expiry
    // date. A unit can only become stale through the published requirement or
    // owner lifecycle contract; Phase 14 must not invent a global TTL.
    const freshnessAt = typeof candidate.freshnessAt === 'string' ? Date.parse(candidate.freshnessAt) : NaN;
    const freshness = Number.isFinite(freshnessAt) ? 'CURRENT' as const : 'UNKNOWN' as const;
    const courseVersion = record(candidate.courseVersion);
    const status = typeof courseVersion.status === 'string' ? courseVersion.status : 'PUBLISHED';
    return [{
      id: candidate.id,
      key: candidate.key,
      title: candidate.title,
      order: typeof candidate.order === 'number' ? candidate.order : 0,
      conceptKey: typeof candidate.conceptKey === 'string' ? candidate.conceptKey : null,
      prerequisiteKeys: strings(candidate.prerequisiteKeys),
      estimatedMinutes: typeof candidate.estimatedMinutes === 'number' ? candidate.estimatedMinutes : 15,
      courseId,
      courseVersionId,
      entitled: courseId ? entitledCourses.has(`${courseId}:${courseVersionId ?? ''}`) || entitledCourses.has(`${courseId}:`) : false,
      // The active goal pins a published snapshot. A later version may retire
      // that snapshot for new learners, but it remains valid for the learner
      // who already started it. Explicit withdrawal is represented by a
      // missing snapshot and is handled before this mapping.
      definitionPublished: status !== 'DRAFT',
      lifecycleAllowed: status !== 'WITHDRAWN',
      freshness,
    }];
  });
}

function mapClaims(value: unknown): GoalJourneyClaimInput[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((item) => {
    const candidate = record(item);
    if (typeof candidate.claimKey !== 'string' || typeof candidate.state !== 'string') return [];
    return [{
      claimKey: candidate.claimKey,
      state: candidate.state as GoalJourneyClaimInput['state'],
      achievement: (candidate.achievement as GoalJourneyClaimInput['achievement']) ?? 'UNOBSERVED',
      evidenceSufficiency: (candidate.evidenceSufficiency as GoalJourneyClaimInput['evidenceSufficiency']) ?? 'MISSING',
      freshness: (candidate.freshness as GoalJourneyClaimInput['freshness']) ?? 'UNKNOWN',
      verified: Boolean(candidate.verified),
      reasonCodes: strings(candidate.reasonCodes),
    }];
  });
}

@Injectable()
export class GoalJourneyService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly knowledgeState: KnowledgeStateService,
  ) {}

  async getCurrent(userId: string) {
    const plan = await this.prisma.goalPlan.findFirst({ where: { userId, status: 'ACTIVE' }, orderBy: { updatedAt: 'desc' } });
    if (!plan) return { status: 'NO_ACTIVE_GOAL' as const, goalPlanId: null, path: null, nextAction: { action: 'RESELECT_PACK', targetType: 'GOAL', targetId: null, reasonCode: 'GOAL_REQUIRED', estimatedMinutes: 0, blockingClaimKeys: [], generatedAt: new Date().toISOString() } };
    if (!plan.packVersionId) return { status: 'NEEDS_PUBLISHED_PACK' as const, goalPlanId: plan.id, path: null, nextAction: { action: 'RESELECT_PACK', targetType: 'GOAL_PACK', targetId: null, reasonCode: 'PACK_REQUIRED', estimatedMinutes: 0, blockingClaimKeys: [], generatedAt: new Date().toISOString() } };

    const pack = await getGoalLearningPackVersionSnapshot(plan.packVersionId);
    // A learner is allowed to finish the version pinned at activation time
    // even after a newer version is published. The course owner may still
    // explicitly withdraw access; that state is represented by a missing
    // snapshot and remains fail-closed.
    if (!pack || pack.status === 'DRAFT') return { status: 'PACK_RETIRED' as const, goalPlanId: plan.id, packVersionId: plan.packVersionId, path: null, nextAction: { action: 'RESELECT_PACK', targetType: 'GOAL_PACK', targetId: plan.packVersionId, reasonCode: 'PACK_RETIRED', estimatedMinutes: 0, blockingClaimKeys: [], generatedAt: new Date().toISOString() } };

    const requirements = mapRequirements(pack.requirements);
    const goalSkillKeys = [...new Set(requirements.flatMap((requirement) => requirement.skillKeys ?? []))];
    const goalUnitKeys = [...new Set(requirements.flatMap((requirement) => requirement.unitKeys))];
    const goalRetrievalProducerIds = [...new Set(requirements.flatMap((requirement) => (requirement.criteria ?? []).filter((c) => c.source === 'RETRIEVAL' && c.producerVersionId).map((c) => c.producerVersionId as string)))];
    const retrievalScope = goalRetrievalProducerIds.length > 0
      ? goalRetrievalProducerIds.map((sourceId) => ({ sourceId }))
      : [
          ...goalSkillKeys.map((skillKey) => ({ skillKey })),
          ...goalUnitKeys.map((sourceId) => ({ sourceId })),
        ];
    const practicalScope = goalSkillKeys.map((skillKey) => ({ skillKeys: { array_contains: [skillKey] } }));

    const [state, enrollments, revisionSubmission] = await Promise.all([
      this.knowledgeState.getCurrent(userId, plan.id),
      this.prisma.enrollment.findMany({ where: { userId, revokedAt: null }, select: { courseId: true, courseVersionId: true } }),
      this.prisma.practicalSubmission.findFirst({
        where: {
          userId,
          status: 'NEEDS_REVISION',
          task: {
            goalId: plan.goalId,
            submissions: {
              none: {
                userId,
                status: { in: ['SUBMITTED', 'UNDER_REVIEW', 'APPROVED'] },
              },
            },
          },
        },
        orderBy: { submittedAt: 'desc' },
        select: { id: true, task: { select: { estimatedMinutes: true } } },
      }),
    ]);

    const entitledCourses = new Set(enrollments.map((item) => `${item.courseId}:${item.courseVersionId ?? ''}`));
    const claims = state.status === 'READY' ? mapClaims(state.projections) : [];
    // 18-C Intervention: Control arm uses fixed curated path (no gap pruning), Treatment uses adaptive gap-based pruning
    const isControlArm = plan.policyVersion === 'study-control-fixed';
    const pathMode = isControlArm ? 'FIXED_CURATED' : 'GAP_PRUNED';
    const effectivePathPolicy = isControlArm ? 'fixed-curated-v1' : GOAL_PATH_POLICY_VERSION;
    const path = projectGoalPath({
      units: mapUnits(pack.units, entitledCourses),
      requirements,
      claims,
      policyVersion: effectivePathPolicy,
      pathMode,
    });

    const activeUnits = path.units.filter((unit) => unit.status === 'KEEP');

    // Delayed verification is only eligible for claims that have been demonstrated
    const demonstratedClaims = state.status === 'READY'
      ? (state.projections ?? []).filter((p) => p.state === 'DEMONSTRATED')
      : [];
    const demonstratedReqs = requirements.filter((r) =>
      demonstratedClaims.some((dc) => dc.claimKey === r.claimKey) && r.verification?.requiresDelayedRecall,
    );
    const demonstratedProducerIds = demonstratedReqs
      .flatMap((r) => r.criteria ?? [])
      .filter((c) => c.source === 'RETRIEVAL' && c.producerVersionId)
      .map((c) => c.producerVersionId as string);
    const demonstratedScope = demonstratedProducerIds.length > 0
      ? demonstratedProducerIds.map((sourceId) => ({ sourceId }))
      : [
          ...demonstratedReqs.flatMap((r) => r.skillKeys ?? []).map((skillKey) => ({ skillKey })),
          ...demonstratedReqs.flatMap((r) => r.unitKeys).map((sourceId) => ({ sourceId })),
        ];

    let nextKnowledgeCheck: { id: string; contentUnitKey?: string | null } | null = null;
    let nextPractice: { id: string; estimatedMinutes?: number | null } | null = null;

    if (this.prisma.assessmentVersion?.findFirst) {
      for (const unit of activeUnits) {
        const unitReqs = requirements.filter((r) => unit.coveredClaimKeys.includes(r.claimKey));
        const hasUnmetObjective = unitReqs.some((req) => {
          const proj = state.projections?.find((p) => p.claimKey === req.claimKey);
          const objCriteria = (req.criteria ?? []).filter((c) => c.source === 'OBJECTIVE');
          if (objCriteria.length === 0) return false;
          return !proj || objCriteria.some((c) => proj.missingCriteria?.includes(c.key) || ['UNKNOWN', 'INSUFFICIENT', 'CONFLICT'].includes(proj.state));
        });
        if (hasUnmetObjective) {
          const pinnedId = unitReqs.flatMap((r) => (r.criteria ?? []).filter((c) => c.source === 'OBJECTIVE' && c.producerVersionId).map((c) => c.producerVersionId))[0];
          const check = await this.prisma.assessmentVersion.findFirst({
            where: {
              status: 'PUBLISHED',
              purpose: 'KNOWLEDGE_CHECK',
              ...(pinnedId ? { id: pinnedId } : { contentUnitKey: unit.key }),
            },
            orderBy: { updatedAt: 'desc' },
            select: { id: true, contentUnitKey: true },
          });
          if (check) {
            nextKnowledgeCheck = check;
            break;
          }
        }
      }
    }

    if (this.prisma.practicalTask?.findFirst) {
      let blockedByPinnedPracticalTarget = false;
      for (const unit of activeUnits) {
        const unitReqs = requirements.filter((r) => unit.coveredClaimKeys.includes(r.claimKey));
        const hasUnmetPractical = unitReqs.some((req) => {
          const proj = state.projections?.find((p) => p.claimKey === req.claimKey);
          const pracCriteria = (req.criteria ?? []).filter((c) => c.source === 'PRACTICAL');
          if (pracCriteria.length === 0) return false;
          return !proj || pracCriteria.some((c) => proj.missingCriteria?.includes(c.key) || ['UNKNOWN', 'INSUFFICIENT', 'CONFLICT'].includes(proj.state));
        });
        if (hasUnmetPractical) {
          const unitSkills = [...new Set(unitReqs.flatMap((r) => r.skillKeys ?? []))];
          const pinnedTaskId = unitReqs.flatMap((r) => (r.criteria ?? []).filter((c) => c.source === 'PRACTICAL' && c.producerVersionId).map((c) => c.producerVersionId))[0];
          const task = await this.prisma.practicalTask.findFirst({
            where: {
              goalId: plan.goalId,
              status: 'PUBLISHED',
              submissions: {
                none: {
                  userId,
                  status: { in: ['SUBMITTED', 'APPROVED', 'UNDER_REVIEW'] },
                },
              },
              ...(pinnedTaskId ? { id: pinnedTaskId } : unitSkills.length > 0 ? { OR: unitSkills.map((k) => ({ skillKeys: { array_contains: [k] } })) } : {}),
            },
            orderBy: { updatedAt: 'desc' },
            select: { id: true, estimatedMinutes: true },
          });
          if (task) {
            nextPractice = task;
            break;
          }
          if (pinnedTaskId) {
            blockedByPinnedPracticalTarget = true;
            break;
          }
        }
      }
      // A published pack may pin a specific practical producer. Falling back
      // to another task would silently change the evidence lineage and could
      // award credit for work that the requirement did not authorize.
      if (!nextPractice && !blockedByPinnedPracticalTarget) {
        nextPractice = await this.prisma.practicalTask.findFirst({
          where: {
            goalId: plan.goalId,
            status: 'PUBLISHED',
            submissions: {
              none: {
                userId,
                status: { in: ['SUBMITTED', 'APPROVED', 'UNDER_REVIEW'] },
              },
            },
            ...(practicalScope.length > 0 ? { OR: practicalScope } : {}),
          },
          orderBy: { updatedAt: 'desc' },
          select: { id: true, estimatedMinutes: true },
        });
      }
    }

    const [dueVerification, dueRetrieval] = await Promise.all([
      demonstratedScope.length > 0
        ? this.prisma.spacedReviewItem.findFirst({ where: { userId, purpose: 'DELAYED_RECALL', dueAt: { lte: new Date() }, OR: demonstratedScope }, orderBy: { dueAt: 'asc' }, select: { id: true } })
        : Promise.resolve(null),
      retrievalScope.length > 0
        ? this.prisma.spacedReviewItem.findFirst({ where: { userId, purpose: 'TRAINING', dueAt: { lte: new Date() }, OR: retrievalScope }, orderBy: { dueAt: 'asc' }, select: { id: true } })
        : Promise.resolve(null),
    ]);
    const pathRevision = hash({
      goalPlanId: plan.id,
      packVersionId: plan.packVersionId,
      requirementVersion: plan.requirementVersion,
      requirementHash: plan.requirementHash,
      knowledgeStateRevision: state.revision,
      policyVersion: effectivePathPolicy,
      units: path.units.map((unit) => ({ key: unit.key, status: unit.status, reasonCodes: unit.reasonCodes, coveredClaimKeys: unit.coveredClaimKeys, entitled: unit.entitled, lifecycleAllowed: unit.lifecycleAllowed, freshness: unit.freshness })),
    });
    const nextAction = resolveGoalNextAction({
      path,
      claims,
      requirements,
      packReady: true,
      revisionSubmission: revisionSubmission ? { id: revisionSubmission.id, estimatedMinutes: revisionSubmission.task.estimatedMinutes } : undefined,
      dueVerification: dueVerification ? { id: dueVerification.id } : undefined,
      dueRetrieval: dueRetrieval ? { id: dueRetrieval.id } : undefined,
      nextKnowledgeCheck: nextKnowledgeCheck ? { id: nextKnowledgeCheck.id, estimatedMinutes: 10 } : undefined,
      nextPractice: nextPractice ? { id: nextPractice.id, estimatedMinutes: typeof nextPractice.estimatedMinutes === 'number' ? nextPractice.estimatedMinutes : undefined } : undefined,
    });
    return {
      status: 'READY' as const,
      goalPlanId: plan.id,
      goalId: plan.goalId,
      packVersionId: plan.packVersionId,
      requirementVersion: plan.requirementVersion,
      requirementHash: plan.requirementHash,
      knowledgeStateRevision: state.revision,
      pathRevision,
      knowledgeStatePolicyVersion: KNOWLEDGE_STATE_POLICY_VERSION,
      pathPolicyVersion: effectivePathPolicy,
      actionPolicyVersion: GOAL_ACTION_POLICY_VERSION,
      claims: state.projections,
      path,
      nextAction,
      goalAchievement: nextAction.action === 'GOAL_ACHIEVED' ? { achieved: true, claimKeys: requirements.map((item) => item.claimKey) } : { achieved: false, claimKeys: [] },
      generatedAt: new Date().toISOString(),
    };
  }
}
