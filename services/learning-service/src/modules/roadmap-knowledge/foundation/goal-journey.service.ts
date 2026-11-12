import crypto from 'node:crypto';
import { Injectable } from '@nestjs/common';
import {
  projectGoalPath,
  projectGoalPlacement,
  resolveGoalNextAction,
  resolveFoundationNextAction,
  selectJourneyScope,
  getFoundationCoverage,
  type FoundationProgression,
  type GoalJourneyClaimInput,
  type GoalJourneyRequirementInput,
  type GoalJourneyUnitInput,
  type CatalogSelectionSnapshot,
} from '@lms/types';
import { PrismaService } from '../../../prisma/prisma.service.js';
import { getCatalogSelectionSnapshot, getGoalLearningPackVersionSnapshot, getGoalPackVersionLifecycle } from '../../../infrastructure/clients/course-client.js';
import { KNOWLEDGE_STATE_POLICY_VERSION, KnowledgeStateService } from '../knowledge/knowledge-state.service.js';
import { PersonalPathService } from './personal-path.service.js';

export const GOAL_PATH_POLICY_VERSION = 'goal-path-v1';
export const GOAL_ACTION_POLICY_VERSION = 'goal-action-v1';

type JsonRecord = Record<string, unknown>;

function record(value: unknown): JsonRecord {
  return value && typeof value === 'object' && !Array.isArray(value) ? value as JsonRecord : {};
}

function strings(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((item): item is string => typeof item === 'string') : [];
}

function parseCatalogSelection(value: unknown): CatalogSelectionSnapshot | null {
  const candidate = record(value);
  if (candidate.schemaVersion !== 1 || typeof candidate.catalogVersionId !== 'string'
    || typeof candidate.catalogKey !== 'string' || typeof candidate.catalogVersion !== 'number'
    || typeof candidate.title !== 'string' || !['KNOWLEDGE', 'INTERVIEW'].includes(String(candidate.mode))
    || typeof candidate.compositionHash !== 'string' || !Array.isArray(candidate.modules)) return null;
  const modules = candidate.modules.flatMap((value) => {
    const module = record(value);
    if (typeof module.key !== 'string' || typeof module.title !== 'string' || typeof module.order !== 'number'
      || typeof module.canStart !== 'boolean' || !Array.isArray(module.prerequisites) || !Array.isArray(module.references)) return [];
    const references = module.references.flatMap((value) => {
      const reference = record(value);
      return typeof reference.packVersionId === 'string' && typeof reference.unitId === 'string' && typeof reference.unitKey === 'string'
        ? [{ packVersionId: reference.packVersionId, unitId: reference.unitId, unitKey: reference.unitKey }]
        : [];
    });
    if (references.length !== module.references.length) return [];
    return [{
      key: module.key,
      title: module.title,
      order: module.order,
      prerequisites: strings(module.prerequisites),
      references,
      canStart: module.canStart,
    }];
  });
  if (modules.length !== candidate.modules.length) return null;
  return {
    schemaVersion: 1,
    catalogVersionId: candidate.catalogVersionId,
    catalogKey: candidate.catalogKey,
    catalogVersion: candidate.catalogVersion,
    title: candidate.title,
    mode: candidate.mode as CatalogSelectionSnapshot['mode'],
    ...(typeof candidate.topicKey === 'string' ? { topicKey: candidate.topicKey } : {}),
    ...(typeof candidate.roleKey === 'string' ? { roleKey: candidate.roleKey } : {}),
    ...(typeof candidate.focus === 'string' ? { focus: candidate.focus } : {}),
    ...(typeof candidate.focusModuleKey === 'string' ? { focusModuleKey: candidate.focusModuleKey } : {}),
    compositionHash: candidate.compositionHash,
    ...(candidate.status === 'PUBLISHED' || candidate.status === 'RETIRED' || candidate.status === 'WITHDRAWN' ? { status: candidate.status } : {}),
    ...(typeof candidate.notice === 'string' || candidate.notice === null ? { notice: candidate.notice } : {}),
    modules,
  };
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
      // Published standalone Units are public knowledge resources. Only a Unit
      // linked to a Course requires the matching enrollment entitlement.
      entitled: courseId === null || entitledCourses.has(`${courseId}:${courseVersionId ?? ''}`) || entitledCourses.has(`${courseId}:`),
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
    private readonly personalPaths?: PersonalPathService,
  ) {}

  private async foundationJourney(userId: string | null, pack: NonNullable<Awaited<ReturnType<typeof getGoalLearningPackVersionSnapshot>>>, plan?: { id: string; topicKey?: string | null; experience?: string; timeframe?: string; weeklyBudgetMinutes?: number | null }) {
    const allUnits = mapUnits(pack.units, new Set());
    const scope = selectJourneyScope(allUnits, plan?.topicKey);
    const requirements = mapRequirements(pack.requirements).filter(requirement => requirement.unitKeys.some(key => scope.some(unit => unit.key === key)));
    const state = userId && plan ? await this.knowledgeState.getCurrent(userId, plan.id) : null;
    const claims = state?.status === 'READY' ? mapClaims(state.projections) : [];
    const path = projectGoalPath({ units: scope, requirements, claims, policyVersion: 'foundation-journey-v1' });
    const attempts = userId ? await this.prisma.foundationPracticeAttempt.findMany({ where: { userId, packVersionId: pack.id }, orderBy: [{ attemptedAt: 'desc' }, { id: 'desc' }] }) : [];
    const units: FoundationProgression['units'] = path.units.map(unit => {
      const source = (pack.units as Array<Record<string, unknown>>).find(candidate => candidate.id === unit.id);
      const items = Array.isArray(source?.practiceItems) ? source.practiceItems as Array<{ key: string }> : [];
      const latest = items.map(item => attempts.find(attempt => attempt.unitId === unit.id && attempt.practiceKey === item.key)).filter(Boolean);
      return { unitId: unit.id, unitKey: unit.key, status: latest.some(attempt => !attempt!.isCorrect) ? 'NEEDS_REVISIT' : items.length > 0 && latest.length === items.length ? 'SELF_CHECK_RECORDED' : 'NOT_STARTED', attemptIds: latest.map(attempt => attempt!.id) };
    });
    const progression: FoundationProgression = { revision: hash(units), units, recorded: units.filter(unit => unit.status === 'SELF_CHECK_RECORDED').length, total: units.length, completedSelfPractice: units.length > 0 && units.every(unit => unit.status === 'SELF_CHECK_RECORDED') };
    const placement = projectGoalPlacement({ topicKey: plan?.topicKey, packTitle: pack.title, experience: plan?.experience ?? 'BEGINNER', timeframe: plan?.timeframe ?? 'FLEXIBLE', weeklyBudgetMinutes: plan?.weeklyBudgetMinutes, path: { ...path, units: path.units.map(unit => ({ ...unit, status: unit.status !== 'BLOCKED' && units.find(progress => progress.unitId === unit.id)?.status === 'SELF_CHECK_RECORDED' ? 'SKIP' as const : unit.status })) } });
    const nextAction = scope.length > 0 ? resolveFoundationNextAction({ path, progression, entryMode: placement.entryMode }) : { action: 'BLOCKED' as const, targetType: 'GOAL', targetId: null, reasonCode: 'OUTSIDE_COVERAGE', estimatedMinutes: 0, blockingClaimKeys: [], generatedAt: new Date().toISOString() };
    return { status: 'READY' as const, mode: plan ? 'GUIDED_GOAL' as const : 'EXPLORATION' as const, availability: 'AVAILABLE' as const, coverage: getFoundationCoverage(pack.packKey, pack.version, Boolean(pack.isFoundation)), goalPlanId: plan?.id ?? null, goalId: pack.goalId, packVersionId: pack.id, knowledgeStateRevision: state?.revision ?? null, pathRevision: hash({ path, progression: progression.revision, goalPlanId: plan?.id ?? null }), pathPolicyVersion: 'foundation-journey-v1', actionPolicyVersion: 'foundation-journey-v1', claims: state?.projections ?? [], path, placement, progression, nextAction, goalAchievement: { achieved: false, claimKeys: [] }, generatedAt: new Date().toISOString() };
  }

  async getExploration(userId: string | null, versionId: string) {
    const pack = await getGoalLearningPackVersionSnapshot(versionId);
    const unavailable = (reasonCode: string, availability: 'MISSING' | 'ACCESS_REQUIRED') => ({ status: 'NEEDS_PUBLISHED_PACK' as const, availability, goalPlanId: null, packVersionId: versionId, path: null, nextAction: { action: 'BLOCKED' as const, targetType: 'GOAL_PACK', targetId: versionId, reasonCode, estimatedMinutes: 0, blockingClaimKeys: [], generatedAt: new Date().toISOString() } });
    if (!pack) return unavailable('VERSION_UNAVAILABLE', 'MISSING');
    if (!pack.isFoundation || pack.units.some(unit => unit.courseId)) return unavailable('FOUNDATION_EXPLORATION_UNSUPPORTED', 'MISSING');
    if (pack.status === 'RETIRED') {
      const priorPin = userId ? await this.prisma.goalPlan.findFirst({ where: { userId, packVersionId: versionId }, select: { id: true } }) : null;
      if (!priorPin) return unavailable('RETIRED_VERSION_REQUIRES_PRIOR_PIN', 'ACCESS_REQUIRED');
    }
    return this.foundationJourney(userId, pack);
  }

  async getCurrent(userId: string) {
    const recent = await this.prisma.foundationPracticeAttempt.findFirst({ where: { userId, goalPlanId: null }, orderBy: [{ attemptedAt: 'desc' }, { id: 'desc' }], select: { unitId: true, unitKey: true, packVersionId: true, attemptedAt: true } });
    const result = await this.getGoalCurrent(userId);
    if (result.status === 'NO_ACTIVE_GOAL' && recent) return this.getExploration(userId, recent.packVersionId);
    return { ...result, recentExploration: recent };
  }

  private async getGoalCurrent(userId: string) {
    const plan = await this.prisma.goalPlan.findFirst({ where: { userId, status: 'ACTIVE' }, orderBy: { updatedAt: 'desc' } });
    if (!plan) return { status: 'NO_ACTIVE_GOAL' as const, goalPlanId: null, path: null, nextAction: { action: 'RESELECT_PACK', targetType: 'GOAL', targetId: null, reasonCode: 'GOAL_REQUIRED', estimatedMinutes: 0, blockingClaimKeys: [], generatedAt: new Date().toISOString() } };
    if (plan.catalogSelection) {
      if (plan.personalPath !== null && this.personalPaths) return this.personalPaths.getJourneyForPlan(userId, plan);
      return this.catalogJourney(userId, plan);
    }
    if (!plan.packVersionId) return { status: 'NEEDS_PUBLISHED_PACK' as const, availability: 'MISSING' as const, goalPlanId: plan.id, packVersionId: null, packLifecycle: null, resumeAllowed: false, path: null, nextAction: { action: 'RESELECT_PACK', targetType: 'GOAL_PACK', targetId: null, reasonCode: 'PACK_REQUIRED', estimatedMinutes: 0, blockingClaimKeys: [], generatedAt: new Date().toISOString() } };

    const pack = await getGoalLearningPackVersionSnapshot(plan.packVersionId);
    const packLifecycle = await getGoalPackVersionLifecycle(plan.packVersionId);
    const unavailable = (availability: 'WITHDRAWN' | 'MISSING', reasonCode: string) => ({
      status: 'PACK_RETIRED' as const,
      availability,
      goalPlanId: plan.id,
      packVersionId: plan.packVersionId,
      packLifecycle,
      resumeAllowed: false,
      path: null,
      nextAction: { action: 'RESELECT_PACK' as const, targetType: 'GOAL_PACK' as const, targetId: plan.packVersionId, reasonCode, estimatedMinutes: 0, blockingClaimKeys: [], generatedAt: new Date().toISOString() },
    });

    // Snapshot content stays fail-closed. A separate owner lifecycle read
    // preserves the reason and replacement without returning withdrawn body.
    if (packLifecycle?.status === 'WITHDRAWN') return unavailable('WITHDRAWN', 'PACK_WITHDRAWN');
    if (!packLifecycle || !packLifecycle.contentAvailable || !pack || pack.id !== plan.packVersionId || pack.status === 'DRAFT') return unavailable('MISSING', 'PACK_MISSING');

    const journeyMetadata = { packLifecycle, resumeAllowed: ['PUBLISHED', 'RETIRED'].includes(packLifecycle.status) && packLifecycle.contentAvailable };

    if (pack.isFoundation && plan.policyVersion !== 'study-control-fixed') return { ...await this.foundationJourney(userId, pack, plan), ...journeyMetadata };

    const scopedUnitKeys = new Set(selectJourneyScope(mapUnits(pack.units, new Set()), plan.policyVersion === 'study-control-fixed' ? null : plan.topicKey).map(unit => unit.key));
    const requirements = mapRequirements(pack.requirements).filter(requirement => plan.policyVersion === 'study-control-fixed' || requirement.unitKeys.some(key => scopedUnitKeys.has(key)));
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
      units: mapUnits(pack.units, entitledCourses).filter(unit => isControlArm || scopedUnitKeys.has(unit.key)),
      requirements,
      claims,
      policyVersion: effectivePathPolicy,
      pathMode,
    });
    const placement = projectGoalPlacement({
      topicKey: plan.topicKey,
      packTitle: pack.title,
      experience: plan.experience,
      timeframe: plan.timeframe,
      weeklyBudgetMinutes: plan.weeklyBudgetMinutes,
      path,
    });
    // Historical fixed-curated study plans keep their assigned control behavior.
    const entryMode = isControlArm ? 'EVIDENCE_FIRST' : placement.entryMode;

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
        const objectiveCriteria = unitReqs.flatMap((requirement) => (requirement.criteria ?? [])
          .filter((criterion) => criterion.source === 'OBJECTIVE')
          .map((criterion) => ({ requirement, criterion })));
        if (objectiveCriteria.length === 0) continue;

        for (const { requirement, criterion } of objectiveCriteria) {
          const check = await this.prisma.assessmentVersion.findFirst({
            where: {
              status: 'PUBLISHED',
              purpose: 'KNOWLEDGE_CHECK',
              ...(criterion.producerVersionId ? { id: criterion.producerVersionId } : { contentUnitKey: unit.key }),
            },
            orderBy: { updatedAt: 'desc' },
            select: { id: true, contentUnitKey: true },
          });
          if (!check) continue;

          const projection = state.projections?.find((claim) => claim.claimKey === requirement.claimKey);
          if (!projection || projection.missingCriteria?.includes(criterion.key)) {
            nextKnowledgeCheck = check;
            break;
          }

          const producerVersionId = criterion.producerVersionId ?? check.id;
          const evidence = await this.prisma.objectiveAssessmentEvidence.findFirst({
            where: { userId, assessmentVersionId: producerVersionId, purpose: 'KNOWLEDGE_CHECK', status: 'ACTIVE' },
            orderBy: { createdAt: 'desc' },
            select: { isPassed: true, percentage: true },
          });
          if (!evidence || evidence.isPassed !== true
            || (criterion.minScore !== undefined && (typeof evidence.percentage !== 'number' || evidence.percentage < criterion.minScore))) {
            nextKnowledgeCheck = check;
            break;
          }
        }
        if (nextKnowledgeCheck) break;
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
      placement: { ...placement, entryMode },
      units: path.units.map((unit) => ({ key: unit.key, status: unit.status, reasonCodes: unit.reasonCodes, coveredClaimKeys: unit.coveredClaimKeys, entitled: unit.entitled, lifecycleAllowed: unit.lifecycleAllowed, freshness: unit.freshness })),
    });
    const nextAction = !isControlArm && placement.focus.status === 'OUTSIDE_COVERAGE'
      ? { action: 'BLOCKED' as const, targetType: 'GOAL', targetId: null, reasonCode: 'OUTSIDE_COVERAGE', estimatedMinutes: 0, blockingClaimKeys: [], generatedAt: new Date().toISOString() }
      : resolveGoalNextAction({
      path,
      claims,
      requirements,
      packReady: true,
      revisionSubmission: revisionSubmission ? { id: revisionSubmission.id, estimatedMinutes: revisionSubmission.task.estimatedMinutes } : undefined,
      dueVerification: dueVerification ? { id: dueVerification.id } : undefined,
      dueRetrieval: dueRetrieval ? { id: dueRetrieval.id } : undefined,
      nextKnowledgeCheck: nextKnowledgeCheck ? { id: nextKnowledgeCheck.id, estimatedMinutes: 10 } : undefined,
      nextPractice: nextPractice ? { id: nextPractice.id, estimatedMinutes: typeof nextPractice.estimatedMinutes === 'number' ? nextPractice.estimatedMinutes : undefined } : undefined,
      entryMode,
    });
    return {
      status: 'READY' as const,
      ...journeyMetadata,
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
      placement: { ...placement, entryMode },
      nextAction,
      goalAchievement: nextAction.action === 'GOAL_ACHIEVED' ? { achieved: true, claimKeys: requirements.map((item) => item.claimKey) } : { achieved: false, claimKeys: [] },
      generatedAt: new Date().toISOString(),
    };
  }

  private async catalogJourney(userId: string, plan: { id: string; goalId: string; catalogSelection: unknown }) {
    const saved = parseCatalogSelection(plan.catalogSelection);
    const generatedAt = new Date().toISOString();
    const unavailable = (availability: 'MISSING' | 'WITHDRAWN', reasonCode: string, notice: string | null = null) => ({
      status: 'CATALOG_UNAVAILABLE' as const,
      mode: 'CATALOG_SELECTION' as const,
      availability,
      goalPlanId: plan.id,
      catalogSelection: saved,
      catalogNotice: notice,
      resumeAllowed: false,
      catalogProgression: { recorded: 0, total: 0, completedSelfPractice: false, planned: 0 },
      modules: saved?.modules.map((module) => ({ ...module, status: 'UNAVAILABLE' as const, progression: 'NOT_STARTED' as const, attempted: 0, totalAttempts: 0 })) ?? [],
      nextAction: { action: 'RESELECT_CATALOG' as const, targetType: 'CATALOG_SELECTION' as const, targetId: saved?.catalogVersionId ?? null, reasonCode, estimatedMinutes: 0, blockingClaimKeys: [], generatedAt },
    });
    if (!saved || saved.schemaVersion !== 1) return unavailable('MISSING', 'CATALOG_SELECTION_INVALID');

    const owner = await getCatalogSelectionSnapshot(saved.catalogVersionId, { throwOnUnavailable: true });
    if (!owner) return unavailable('MISSING', 'CATALOG_VERSION_MISSING');
    if (owner.catalogVersionId !== saved.catalogVersionId || owner.compositionHash !== saved.compositionHash
      || owner.catalogKey !== saved.catalogKey || owner.catalogVersion !== saved.catalogVersion
      || owner.mode !== saved.mode || owner.mode !== (plan.goalId === 'INTERVIEW' ? 'INTERVIEW' : 'KNOWLEDGE')) {
      throw new Error('Pinned catalog snapshot no longer matches its owner version');
    }
    if (owner.status === 'WITHDRAWN') return unavailable('WITHDRAWN', 'CATALOG_VERSION_WITHDRAWN', owner.notice ?? null);

    const actionableModules = owner.modules.filter((module) => module.canStart && module.references.length > 0);
    const packVersionIds = [...new Set(actionableModules.flatMap((module) => module.references.map((reference) => reference.packVersionId)))];
    const packSnapshots = await Promise.all(packVersionIds.map((id) => getGoalLearningPackVersionSnapshot(id)));
    const packById = new Map(packSnapshots.filter((pack): pack is NonNullable<typeof pack> => Boolean(pack)).map((pack) => [pack.id, pack]));
    const packStatusAllowsContinuation = (status: string) => ['PUBLISHED', 'RETIRED'].includes(status);
    const resolved = owner.modules.map((module) => {
      const units = module.references.map((reference) => {
        const pack = packById.get(reference.packVersionId);
        const unit = pack?.units.find((candidate) => candidate.id === reference.unitId && candidate.key === reference.unitKey
          && candidate.courseId === null && candidate.courseVersionId === null && candidate.lessonVersionId === null);
        const practiceItems = Array.isArray(unit?.practiceItems) ? unit.practiceItems.flatMap((item) => {
          const key = record(item).key;
          return typeof key === 'string' && key ? [key] : [];
        }) : [];
        return { reference, pack, unit, practiceItems };
      });
      const hasContent = module.canStart && units.length > 0
        && units.every(({ pack, unit }) => Boolean(pack && packStatusAllowsContinuation(pack.status) && unit));
      return { ...module, units, hasContent };
    });
    const selectedPackIds = [...new Set(resolved.filter((module) => module.hasContent).flatMap((module) => module.units.map(({ reference }) => reference.packVersionId)))];
    const attempts = selectedPackIds.length > 0 ? await this.prisma.foundationPracticeAttempt.findMany({
      where: { userId, goalPlanId: plan.id, packVersionId: { in: selectedPackIds } },
      orderBy: [{ attemptedAt: 'desc' }, { id: 'desc' }],
    }) : [];
    const latestAttempts = new Map<string, boolean>();
    for (const attempt of attempts) {
      const key = `${attempt.packVersionId}\u0000${attempt.unitId}\u0000${attempt.practiceKey}`;
      if (!latestAttempts.has(key)) latestAttempts.set(key, attempt.isCorrect);
    }
    const completedModules = new Set<string>();
    const projectedModules = resolved.map((module) => {
      const moduleItems = module.units.flatMap(({ reference, practiceItems }) => practiceItems.map((practiceKey) => ({ reference, practiceKey })));
      const attempted = moduleItems.filter(({ reference, practiceKey }) => latestAttempts.has(`${reference.packVersionId}\u0000${reference.unitId}\u0000${practiceKey}`)).length;
      const needsRevisit = moduleItems.some(({ reference, practiceKey }) => latestAttempts.get(`${reference.packVersionId}\u0000${reference.unitId}\u0000${practiceKey}`) === false);
      const completed = module.hasContent && moduleItems.length > 0 && attempted === moduleItems.length && !needsRevisit;
      if (completed) completedModules.add(module.key);
      const status = module.hasContent ? 'AVAILABLE' as const : module.references.length === 0 ? 'PLANNED' as const : 'UNAVAILABLE' as const;
      return {
        key: module.key,
        title: module.title,
        order: module.order,
        prerequisites: module.prerequisites,
        references: module.references,
        canStart: module.hasContent,
        status,
        progression: completed ? 'SELF_CHECK_RECORDED' as const : needsRevisit ? 'NEEDS_REVISIT' as const : attempted > 0 ? 'IN_PROGRESS' as const : 'NOT_STARTED' as const,
        attempted,
        totalAttempts: moduleItems.length,
      };
    });
    const remaining = projectedModules.filter((module) => module.status === 'AVAILABLE' && module.progression !== 'SELF_CHECK_RECORDED');
    const unfinished = remaining.find((module) => module.progression === 'IN_PROGRESS' || module.progression === 'NEEDS_REVISIT');
    const focus = (saved.focusModuleKey ?? saved.focus)?.trim().toLowerCase();
    const focused = focus ? remaining.find((module) => module.key.toLowerCase() === focus) : undefined;
    const prerequisiteReady = remaining.find((module) => module.prerequisites.every((key) => completedModules.has(key)));
    const next = unfinished ?? focused ?? prerequisiteReady ?? remaining[0];
    const hasPrerequisiteGap = next ? next.prerequisites.some((key) => !completedModules.has(key)) : false;
    const nextAction = next ? {
      action: unfinished ? 'RESUME_MODULE' : 'START_MODULE',
      targetType: 'CATALOG_MODULE',
      targetId: next.key,
      reasonCode: unfinished ? 'RESUME_UNFINISHED_MODULE' : focused === next ? 'SELF_REPORTED_FOCUS' : hasPrerequisiteGap ? 'PREREQUISITE_RECOMMENDED' : 'NEXT_ACTIONABLE_MODULE',
      estimatedMinutes: 0,
      blockingClaimKeys: [],
      generatedAt,
    } : {
      action: 'NO_ACTION', targetType: 'CATALOG_SELECTION', targetId: saved.catalogVersionId,
      reasonCode: projectedModules.some((module) => module.status === 'AVAILABLE') ? 'SELF_PRACTICE_RECORDED_NOT_MASTERY' : 'NO_ACTIONABLE_MODULE',
      estimatedMinutes: 0, blockingClaimKeys: [], generatedAt,
    };
    const recorded = projectedModules.filter((module) => module.progression === 'SELF_CHECK_RECORDED').length;
    const total = projectedModules.filter((module) => module.status === 'AVAILABLE').length;
    return {
      status: 'READY' as const,
      mode: 'CATALOG_SELECTION' as const,
      availability: 'AVAILABLE' as const,
      goalPlanId: plan.id,
      catalogSelection: saved,
      catalogNotice: owner.notice ?? null,
      resumeAllowed: true,
      catalogProgression: { recorded, total, completedSelfPractice: total > 0 && recorded === total, planned: projectedModules.filter((module) => module.status === 'PLANNED').length },
      modules: projectedModules,
      nextAction,
      goalAchievement: { achieved: false, claimKeys: [] },
      pathRevision: hash({ catalogVersionId: saved.catalogVersionId, compositionHash: saved.compositionHash, attempts: [...latestAttempts.entries()].sort(([left], [right]) => left.localeCompare(right)) }),
      pathPolicyVersion: 'catalog-practice-v1',
      actionPolicyVersion: 'catalog-next-v1',
      claims: [],
      generatedAt,
    };
  }
}
