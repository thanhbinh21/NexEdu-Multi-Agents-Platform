import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import type {
  MeasurementRunManifest,
  MeasurementPopulationManifest,
  MeasurementPopulationSubject,
  MeasurementPublicPopulationManifest,
  MeasurementEvidenceRecord,
  MeasurementEffortInterval,
  MeasurementCaptureBundle,
  MeasurementOutcomeSpecification,
} from '@lms/types';

export interface CaptureOptions {
  runManifest: MeasurementRunManifest;
  populationManifest: MeasurementPopulationManifest;
  outputDir: string;
  outcomeSpecifications?: MeasurementOutcomeSpecification[];
}

export interface MeasurementBundleValidation {
  bundleFormatVersion: string;
  manifest: MeasurementRunManifest;
  dataDictionaryVersion: string;
  records: {
    goalPlansCount: number;
    evidenceRecordsCount: number;
    effortIntervalsCount: number;
    outcomeObservationsCount: number;
  };
  fileHashes: {
    'manifest.json': string;
    'population.json': string;
    'data-dictionary.json': string;
    'evidence-records.jsonl': string;
    'effort-intervals.jsonl': string;
    'journey-events.jsonl': string;
    'outcome-specifications.json'?: string;
    'expected-outcome-observations.jsonl'?: string;
  };
  overallBundleHash: string;
}

export function sha256(data: string | Buffer): string {
  return crypto.createHash('sha256').update(data).digest('hex');
}

/**
 * Resolves the effective review at cutoff time by following reviewVersion & reviewedAt.
 * A review created AFTER cutoff is ignored, and supersessions after cutoff do not invalidate
 * the review that was standing at cutoff time (18-A3, M17-04).
 */
export function resolveEffectiveReviewsAtCutoff<
  T extends {
    id: string;
    reviewVersion: number;
    reviewedAt: Date;
    supersedesReviewId?: string | null;
    score?: number;
    reviewerId?: string;
    rubricResult?: unknown;
  },
>(reviews: T[], cutoffAt: Date): T[] {
  const eligible = reviews.filter((r) => r.reviewedAt.getTime() <= cutoffAt.getTime());
  // Sort descending by reviewedAt / reviewVersion
  eligible.sort((a, b) => b.reviewedAt.getTime() - a.reviewedAt.getTime() || b.reviewVersion - a.reviewVersion);

  const supersededIds = new Set<string>();
  for (const review of eligible) {
    if (review.supersedesReviewId) {
      supersededIds.add(review.supersedesReviewId);
    }
  }

  // Active review is the latest one that has not been superseded prior to or at cutoff
  return eligible.filter((r) => !supersededIds.has(r.id));
}

/**
 * Resolves effective objective assessment evidence standing at cutoff time (18-A3, R18-04).
 * Evidence superseded AFTER cutoff remains standing as of cutoff time.
 */
export function resolveEffectiveObjectiveEvidenceAtCutoff<
  T extends {
    id: string;
    createdAt: Date;
    supersedesEvidenceId?: string | null;
  },
>(evidences: T[], cutoffAt: Date): T[] {
  const eligible = evidences.filter((e) => e.createdAt.getTime() <= cutoffAt.getTime());
  const supersededIds = new Set<string>();
  for (const e of eligible) {
    if (e.supersedesEvidenceId) {
      supersededIds.add(e.supersedesEvidenceId);
    }
  }
  return eligible.filter((e) => !supersededIds.has(e.id));
}

export function mapMeasurementPurpose(
  raw: unknown,
): 'TRAINING' | 'PERSONAL' | 'DELAYED_RECALL' | 'OUTCOME' | 'DIAGNOSTIC' | 'JOURNEY_PROGRESS' {
  if (typeof raw !== 'string') return 'TRAINING';
  const norm = raw.toUpperCase();
  if (norm === 'OUTCOME') return 'OUTCOME';
  if (norm === 'DELAYED_RECALL') return 'DELAYED_RECALL';
  if (norm === 'PERSONAL') return 'PERSONAL';
  if (norm === 'DIAGNOSTIC') return 'DIAGNOSTIC';
  if (norm === 'JOURNEY_PROGRESS') return 'JOURNEY_PROGRESS';
  return 'TRAINING';
}

export function sanitizeEventMetadata(meta: unknown): Record<string, unknown> {
  if (!meta || typeof meta !== 'object') return {};
  const raw = meta as Record<string, unknown>;
  const allowed: Record<string, unknown> = {};
  if (typeof raw.clientReportedVisibility === 'boolean') allowed.clientReportedVisibility = raw.clientReportedVisibility;
  if (typeof raw.clientReportedInteraction === 'boolean') allowed.clientReportedInteraction = raw.clientReportedInteraction;
  if (typeof raw.activeSeconds === 'number') allowed.activeSeconds = raw.activeSeconds;
  if (typeof raw.unitKey === 'string') allowed.unitKey = raw.unitKey;
  if (typeof raw.packVersionId === 'string') allowed.packVersionId = raw.packVersionId;
  if (typeof raw.actorRole === 'string') allowed.actorRole = raw.actorRole;
  return allowed;
}

type RubricCriterionSnapshot = {
  key: string;
  minScore?: number;
};

function rubricCriteriaSnapshot(value: unknown): RubricCriterionSnapshot[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((candidate) => {
    if (!candidate || typeof candidate !== 'object') return [];
    const record = candidate as Record<string, unknown>;
    if (typeof record.key !== 'string' || record.key.trim().length === 0) return [];
    return [{
      key: record.key,
      ...(typeof record.minScore === 'number' ? { minScore: record.minScore } : {}),
    }];
  });
}

function rubricResultRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : {};
}

function rubricCriterionScore(value: unknown): number | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  const score = (value as Record<string, unknown>).score;
  return typeof score === 'number' ? score : null;
}

function rubricCriterionPassed(value: unknown, minScore = 70): boolean {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  const result = value as Record<string, unknown>;
  if (result.passed === true || result.isPassed === true) return true;
  if (typeof result.status === 'string' && ['PASS', 'PASSED'].includes(result.status.toUpperCase())) return true;
  const score = rubricCriterionScore(value);
  return score !== null && score >= minScore;
}

export const MANDATORY_BUNDLE_FILES = [
  'manifest.json',
  'population.json',
  'data-dictionary.json',
  'evidence-records.jsonl',
  'effort-intervals.jsonl',
  'journey-events.jsonl',
] as const;
const ALLOWED_BUNDLE_FILES = new Set<string>([
  ...MANDATORY_BUNDLE_FILES,
  'bundle-validation.json',
  'outcome-specifications.json',
  'expected-outcome-observations.jsonl',
]);

export async function verifyBundleIntegrity(bundleDir: string): Promise<{ valid: boolean; validation: MeasurementBundleValidation }> {
  const validationPath = path.join(bundleDir, 'bundle-validation.json');
  const validationContent = await fs.readFile(validationPath, 'utf-8').catch(() => {
    throw new Error(`Bundle validation manifest missing at ${validationPath}`);
  });

  const validation: MeasurementBundleValidation = JSON.parse(validationContent);

  // 18-A5, R18-07: Verify all mandatory files are present in the validation hashes
  for (const mandatoryFile of MANDATORY_BUNDLE_FILES) {
    if (!validation.fileHashes[mandatoryFile]) {
      throw new Error(`Bundle verification failed: missing mandatory bundle file "${mandatoryFile}" in validation hashes`);
    }
  }

  // Verify overall bundle hash
  const computedOverallHash = sha256(Object.values(validation.fileHashes).join(':'));
  if (validation.overallBundleHash !== computedOverallHash) {
    throw new Error(`Bundle verification failed: overall bundle hash mismatch. Expected ${validation.overallBundleHash}, computed ${computedOverallHash}`);
  }

  for (const [filename, expectedHash] of Object.entries(validation.fileHashes)) {
    if (!ALLOWED_BUNDLE_FILES.has(filename) || filename.includes('..') || path.isAbsolute(filename)) {
      throw new Error(`Bundle verification failed: invalid file name in validation manifest: ${filename}`);
    }
    const filePath = path.join(bundleDir, filename);
    const content = await fs.readFile(filePath, 'utf-8').catch(() => {
      throw new Error(`Bundle file missing: ${filename}`);
    });
    const actualHash = sha256(content);
    if (actualHash !== expectedHash) {
      throw new Error(`Bundle integrity verification failed: hash mismatch on ${filename}. Expected ${expectedHash}, got ${actualHash}. Tampered bundle rejected.`);
    }
  }

  return { valid: true, validation };
}

export async function executeCapture(prisma: any, options: CaptureOptions): Promise<MeasurementCaptureBundle> {
  const { runManifest, populationManifest, outputDir } = options;
  const cutoff = new Date(runManifest.cutoffAt);
  if (Number.isNaN(cutoff.getTime())) {
    throw new Error(`Invalid cutoff date: ${runManifest.cutoffAt}`);
  }

  // 18-A5, M17-07: Refuse to overwrite existing bundle directory to guarantee bundle immutability
  const existingValidation = await fs.stat(path.join(outputDir, 'bundle-validation.json')).catch(() => null);
  if (existingValidation) {
    throw new Error(
      `Output directory ${outputDir} already contains a captured bundle. Overwriting is forbidden to guarantee bundle immutability (18-A5, M17-07). Specify a new output directory or clean previous run.`,
    );
  }

  // Build subject lookup maps for pseudonymization & boundary enforcement
  const userToSubject = new Map<string, MeasurementPopulationSubject>();
  const allowedUserIds = new Set<string>();
  const allowedGoalPlanIds = new Set<string>();

  for (const subject of populationManifest.subjects) {
    userToSubject.set(subject.userId, subject);
    allowedUserIds.add(subject.userId);
    for (const gpId of subject.goalPlanIds) {
      allowedGoalPlanIds.add(gpId);
    }
  }

  // Reviewer pseudonymization map (18-A5, M17-05)
  const reviewerMap = new Map<string, string>();
  let reviewerIdx = 1;
  const getReviewerPseudo = (realId?: string | null): string | undefined => {
    if (!realId) return undefined;
    let pseudo = reviewerMap.get(realId);
    if (!pseudo) {
      pseudo = `reviewer-${reviewerIdx++}`;
      reviewerMap.set(realId, pseudo);
    }
    return pseudo;
  };

  // Perform scoped database extraction inside consistent read transaction (18-A3, M17-04)
  const readTx = async (tx: any) => {
    const goalPlans = await tx.goalPlan.findMany({
      where: {
        id: { in: [...allowedGoalPlanIds] },
        userId: { in: [...allowedUserIds] },
        createdAt: { lte: cutoff },
      },
      select: {
        id: true,
        userId: true,
        goalId: true,
        requirementVersion: true,
        packVersionId: true,
        pathVersionId: true,
        createdAt: true,
      },
      orderBy: { createdAt: 'asc' },
    });

    const rawObjectiveEvidences = await tx.objectiveAssessmentEvidence.findMany({
      where: {
        userId: { in: [...allowedUserIds] },
        createdAt: { lte: cutoff },
      },
      include: {
        gradingDecision: true,
        assessmentVersion: {
          select: { id: true, versionNumber: true, definitionVersion: true, sourceReferences: true },
        },
      },
      orderBy: { createdAt: 'asc' },
    });
    const objectiveEvidences = resolveEffectiveObjectiveEvidenceAtCutoff(rawObjectiveEvidences, cutoff);

    const practicalSubmissions = await tx.practicalSubmission.findMany({
      where: {
        userId: { in: [...allowedUserIds] },
        submittedAt: { lte: cutoff },
      },
      include: {
        reviews: {
          where: { reviewedAt: { lte: cutoff } },
          orderBy: { reviewedAt: 'asc' },
        },
        task: {
          select: { id: true, goalId: true, definitionVersion: true, rubricVersion: true, skillKeys: true, rubric: true },
        },
      },
      orderBy: { submittedAt: 'asc' },
    });

    const spacedReviewItems = await tx.spacedReviewItem.findMany({
      where: {
        userId: { in: [...allowedUserIds] },
        createdAt: { lte: cutoff },
      },
      include: {
        attempts: {
          where: { reviewedAt: { lte: cutoff } },
          orderBy: { reviewedAt: 'asc' },
        },
      },
      orderBy: { createdAt: 'asc' },
    });

    // Finding 9: Scope learning journey events query strictly to subjects and reviewer events
    const journeyEvents = await tx.learningJourneyEvent.findMany({
      where: {
        OR: [
          { userId: { in: [...allowedUserIds] } },
          { eventType: 'REVIEW_EFFORT_HEARTBEAT' },
        ],
        occurredAt: { lte: cutoff },
      },
      orderBy: { occurredAt: 'asc' },
    });

    return {
      goalPlans,
      objectiveEvidences,
      practicalSubmissions,
      spacedReviewItems,
      journeyEvents,
    };
  };

  const dbData = prisma.$transaction
    ? await prisma.$transaction(readTx, { isolationLevel: 'RepeatableRead' })
    : await readTx(prisma);

  const { goalPlans, objectiveEvidences, practicalSubmissions, spacedReviewItems, journeyEvents } = dbData;

  // Verify goal plan ownership (18-A1, M17-01, M17-02)
  const goalPlanMap = new Map<string, any>();
  for (const gp of goalPlans) {
    goalPlanMap.set(gp.id, gp);
  }

  // Build lookup maps to resolve evidence context across multiple goal plans (Finding 6)
  const entityToGoalPlan = new Map<string, string>();
  for (const evt of journeyEvents) {
    if (evt.goalPlanId && evt.entityId) {
      entityToGoalPlan.set(evt.entityId, evt.goalPlanId);
    }
  }

  const goalIdToGoalPlan = new Map<string, string>();
  for (const gp of goalPlans) {
    if (gp.goalId) {
      goalIdToGoalPlan.set(`${gp.userId}:${gp.goalId}`, gp.id);
    }
  }

  // Map to link evidence to goalPlanId
  const submissionIdsInScope = new Set(practicalSubmissions.map((s: any) => s.id));

  // Transform into normalized evidence records (pseudonymized, sanitized)
  const evidenceRecords: MeasurementEvidenceRecord[] = [];

  // Objective Evidence
  for (const obj of objectiveEvidences) {
    const subject = userToSubject.get(obj.userId);
    if (!subject) continue;

    // Finding 6: resolve goal plan per entity rather than forcing goalPlanIds[0]
    const matchedGoalPlanId = entityToGoalPlan.get(obj.id) || entityToGoalPlan.get(obj.attemptId) || null;
    const reqVersion = matchedGoalPlanId
      ? goalPlanMap.get(matchedGoalPlanId)?.requirementVersion ?? subject.requirementVersion ?? null
      : null;

    evidenceRecords.push({
      evidenceId: obj.id,
      subjectId: subject.subjectId,
      goalPlanId: matchedGoalPlanId,
      requirementVersion: reqVersion,
      exclusionReason: matchedGoalPlanId ? null : 'UNLINKED_GOAL_CONTEXT',
      producer: 'OBJECTIVE',
      purpose: mapMeasurementPurpose(obj.purpose),
      claimOrCriterionKey: Array.isArray(obj.conceptKeys) && obj.conceptKeys[0] ? String(obj.conceptKeys[0]) : 'OBJECTIVE_CRITERION',
      definitionVersion: obj.definitionVersion || 'v1',
      observedAt: obj.createdAt.toISOString(),
      scoreEarned: obj.scoreEarned,
      totalPoints: obj.totalPoints,
      isPassed: obj.isPassed,
      provenance: {
        sourceId: obj.attemptId,
        sourceType: 'ASSESSMENT_ATTEMPT',
        version: obj.assessmentVersion?.definitionVersion || 'v1',
        graderOrSchedulerVersion: 'DETERMINISTIC_V1',
        supersedesId: obj.supersedesEvidenceId ?? null,
      },
    });
  }

  // Practical Evidence
  for (const sub of practicalSubmissions) {
    const subject = userToSubject.get(sub.userId);
    if (!subject) continue;

    const standingReviews = resolveEffectiveReviewsAtCutoff(sub.reviews, cutoff);
    const latestStandingReview = standingReviews[0];

    // Finding 6: resolve goal plan by entity or task goal ID
    const matchedGoalPlanId = entityToGoalPlan.get(sub.id)
      || entityToGoalPlan.get(sub.taskId)
      || (sub.task?.goalId ? goalIdToGoalPlan.get(`${sub.userId}:${sub.task.goalId}`) : null)
      || null;
    const reqVersion = matchedGoalPlanId
      ? goalPlanMap.get(matchedGoalPlanId)?.requirementVersion ?? subject.requirementVersion ?? null
      : null;

    // 18-A3, M17-04: If no review stood at cutoff, score is null and observedAt is submittedAt.
    // A practical aggregate score is never a claim proof. Emit one record per pinned rubric
    // criterion so downstream reports can enforce criterion-level pass conditions.
    const hasReviewConflict = standingReviews.length > 1;
    const observedAt = latestStandingReview ? latestStandingReview.reviewedAt.toISOString() : sub.submittedAt.toISOString();
    const rubricCriteria = rubricCriteriaSnapshot(sub.rubricSnapshot ?? sub.task?.rubric);
    // Only a review standing at cutoff can produce practical evidence. The
    // submission-level aggregate is intentionally ignored because it has no
    // independent reviewer lineage.
    const reviewResult = rubricResultRecord(latestStandingReview?.rubricResult);
    const reviewerVersion = latestStandingReview
      ? `HUMAN_REVIEWER:${getReviewerPseudo(latestStandingReview.reviewerId)}`
      : undefined;
    const baseExclusion = !matchedGoalPlanId
      ? 'UNLINKED_GOAL_CONTEXT'
      : hasReviewConflict
        ? 'REVIEW_CONFLICT'
        : null;

    const emitPracticalEvidence = (
      criterionKey: string,
      result: unknown,
      minScore: number | undefined,
      evidenceId: string,
      fallbackExclusion?: string,
    ) => {
      const scoreEarned = rubricCriterionScore(result);
      const exclusionReason = baseExclusion ?? fallbackExclusion ?? (result === undefined ? 'MISSING_RUBRIC_RESULT' : null);
      evidenceRecords.push({
        evidenceId,
        subjectId: subject.subjectId,
        goalPlanId: matchedGoalPlanId,
        requirementVersion: reqVersion,
        exclusionReason,
        producer: 'PRACTICAL',
        purpose: 'TRAINING',
        claimOrCriterionKey: criterionKey,
        definitionVersion: sub.taskDefinitionVersion || 'v1',
        observedAt,
        scoreEarned,
        totalPoints: 100,
        isPassed: exclusionReason ? null : rubricCriterionPassed(result, minScore),
        provenance: {
          sourceId: sub.taskId,
          sourceType: 'PRACTICAL_TASK',
          version: sub.rubricVersion || 'v1',
          graderOrSchedulerVersion: reviewerVersion,
          isCorrection: sub.attemptNumber > 1,
          supersededBy: latestStandingReview?.supersedesReviewId ?? null,
        },
      });
    };

    if (rubricCriteria.length > 0) {
      for (const criterion of rubricCriteria) {
        emitPracticalEvidence(
          criterion.key,
          reviewResult[criterion.key],
          criterion.minScore,
          `${sub.id}:criterion:${criterion.key}`,
        );
      }
    } else {
      // A missing rubric definition is explicitly excluded instead of falling back to
      // the reviewer aggregate score. This keeps old rows auditable without making
      // aggregate review approval look like criterion evidence.
      emitPracticalEvidence(
        sub.task?.skillKeys && Array.isArray(sub.task.skillKeys) && sub.task.skillKeys[0]
          ? String(sub.task.skillKeys[0])
          : 'PRACTICAL_CRITERION',
        undefined,
        undefined,
        `${sub.id}:criterion:UNMAPPED`,
        'MISSING_RUBRIC_DEFINITION',
      );
    }
  }

  // Spaced Retrieval & Delayed Recall Evidence
  for (const item of spacedReviewItems) {
    const subject = userToSubject.get(item.userId);
    if (!subject) continue;

    // Finding 6: resolve retrieval goal plan
    const matchedGoalPlanId = entityToGoalPlan.get(item.id) || null;
    const reqVersion = matchedGoalPlanId
      ? goalPlanMap.get(matchedGoalPlanId)?.requirementVersion ?? subject.requirementVersion ?? null
      : null;

    for (const att of item.attempts) {
      evidenceRecords.push({
        evidenceId: att.id,
        subjectId: subject.subjectId,
        goalPlanId: matchedGoalPlanId,
        requirementVersion: reqVersion,
        exclusionReason: matchedGoalPlanId ? null : 'UNLINKED_GOAL_CONTEXT',
        producer: 'RETRIEVAL',
        purpose: mapMeasurementPurpose(att.purpose || item.purpose),
        claimOrCriterionKey: item.skillKey,
        definitionVersion: att.itemVersion || 'UNKNOWN',
        observedAt: att.reviewedAt.toISOString(),
        scoreEarned: att.isCorrect ? 100 : 0,
        totalPoints: 100,
        isPassed: att.isCorrect,
        provenance: {
          sourceId: item.id,
          sourceType: 'SPACED_REVIEW_ITEM',
          version: att.itemVersion || 'UNKNOWN',
          graderOrSchedulerVersion: att.graderVersion || 'DETERMINISTIC',
          dueAtSnapshot: att.dueAt ? att.dueAt.toISOString() : null, // 18-A3: never fallback to item.dueAt!
        },
      });
    }
  }

  // Extract Effort Intervals from Heartbeat Events
  const effortIntervals: MeasurementEffortInterval[] = [];
  for (const event of journeyEvents) {
    if (event.eventType !== 'EFFORT_HEARTBEAT' && event.eventType !== 'REVIEW_EFFORT_HEARTBEAT') continue;

    const meta = (event.metadata && typeof event.metadata === 'object' ? event.metadata : {}) as Record<string, unknown>;
    const activeSeconds = typeof meta.activeSeconds === 'number' ? meta.activeSeconds : 30;
    const isReviewerEvent = event.eventType === 'REVIEW_EFFORT_HEARTBEAT';

    let subjectId: string;
    if (isReviewerEvent) {
      // Reviewer effort is captured for submissions in scope (18-A3, M17-04)
      if (event.entityId && !submissionIdsInScope.has(event.entityId)) continue;
      subjectId = getReviewerPseudo(event.userId) ?? 'reviewer-anon';
    } else {
      const subject = userToSubject.get(event.userId);
      if (!subject) continue;
      // Isolate goal plan if specified
      if (event.goalPlanId && !allowedGoalPlanIds.has(event.goalPlanId)) continue;
      subjectId = subject.subjectId;
    }

    const endTime = event.occurredAt;
    const startTime = new Date(endTime.getTime() - activeSeconds * 1000);

    effortIntervals.push({
      intervalId: event.id,
      subjectId,
      actorRole: isReviewerEvent ? 'REVIEWER' : 'LEARNER',
      targetType: (event.entityType as any) || 'UNIT',
      targetId: event.entityId || 'UNKNOWN',
      goalPlanId: event.goalPlanId ?? undefined,
      startTime: startTime.toISOString(),
      endTime: endTime.toISOString(),
      estimatedActiveSeconds: activeSeconds,
      visibilityVerified: meta.clientReportedVisibility === true || meta.visible === true,
      interactionVerified: meta.clientReportedInteraction === true || meta.interacted === true,
    });
  }

  // 18-A5, M17-05: Sanitized Journey Events with metadata allowlist
  const sanitizedJourneyEvents = [];
  for (const evt of journeyEvents) {
    const subject = userToSubject.get(evt.userId);
    if (!subject) continue;
    if (evt.goalPlanId && !allowedGoalPlanIds.has(evt.goalPlanId)) continue;

    sanitizedJourneyEvents.push({
      eventId: evt.id,
      subjectId: subject.subjectId,
      goalPlanId: evt.goalPlanId,
      eventType: evt.eventType,
      entityType: evt.entityType,
      entityId: evt.entityId,
      occurredAt: evt.occurredAt.toISOString(),
      metadata: sanitizeEventMetadata(evt.metadata),
    });
  }

  // 18-A5, M17-05: Public population strips userId and notes
  const publicPopulation: MeasurementPublicPopulationManifest = {
    manifestVersion: populationManifest.manifestVersion,
    runId: populationManifest.runId,
    subjects: populationManifest.subjects.map((s) => ({
      subjectId: s.subjectId,
      populationClass: s.populationClass,
      goalPlanIds: [...s.goalPlanIds],
      ...(s.requirementVersion ? { requirementVersion: s.requirementVersion } : {}),
    })),
  };

  const dataDictionary = {
    version: '1.1.0',
    description: 'Data dictionary for NexEdu Phase 17/18 Learning Outcome Measurement Bundle',
    entities: {
      evidenceRecords: {
        description: 'Normalized objective, practical, and retrieval observations with goal and requirement version context',
        fields: ['evidenceId', 'subjectId', 'goalPlanId', 'requirementVersion', 'producer', 'purpose', 'claimOrCriterionKey', 'definitionVersion', 'observedAt', 'scoreEarned', 'isPassed', 'provenance'],
      },
      effortIntervals: {
        description: 'Bounded active effort observations based on verified client visibility & interaction',
        fields: ['intervalId', 'subjectId', 'actorRole', 'targetType', 'targetId', 'startTime', 'endTime', 'estimatedActiveSeconds'],
      },
      journeyEvents: {
        description: 'Discrete lifecycle events along the goal learning journey with sanitized metadata',
        fields: ['eventId', 'subjectId', 'goalPlanId', 'eventType', 'entityType', 'entityId', 'occurredAt', 'metadata'],
      },
    },
  };

  // 18-A5, R18-07: Deterministic stable sorting on all exported artifacts
  evidenceRecords.sort((a, b) => a.observedAt.localeCompare(b.observedAt) || a.evidenceId.localeCompare(b.evidenceId));
  effortIntervals.sort((a, b) => a.startTime.localeCompare(b.startTime) || a.intervalId.localeCompare(b.intervalId));
  sanitizedJourneyEvents.sort((a, b) => a.occurredAt.localeCompare(b.occurredAt) || a.eventId.localeCompare(b.eventId));

  // 18-A5, R18-07: Use staging directory to ensure atomic publication
  await fs.mkdir(outputDir, { recursive: true });
  const stagingDir = path.join(outputDir, `.__staging_${runManifest.runId}_${Date.now()}`);
  await fs.mkdir(stagingDir, { recursive: true });

  const manifestStr = JSON.stringify(runManifest, null, 2);
  const populationStr = JSON.stringify(publicPopulation, null, 2);
  const dataDictStr = JSON.stringify(dataDictionary, null, 2);
  const evidenceJsonl = evidenceRecords.map((r) => JSON.stringify(r)).join('\n');
  const effortJsonl = effortIntervals.map((r) => JSON.stringify(r)).join('\n');
  const journeyJsonl = sanitizedJourneyEvents.map((r) => JSON.stringify(r)).join('\n');

  await fs.writeFile(path.join(stagingDir, 'manifest.json'), manifestStr, 'utf-8');
  await fs.writeFile(path.join(stagingDir, 'population.json'), populationStr, 'utf-8');
  await fs.writeFile(path.join(stagingDir, 'data-dictionary.json'), dataDictStr, 'utf-8');
  await fs.writeFile(path.join(stagingDir, 'evidence-records.jsonl'), evidenceJsonl, 'utf-8');
  await fs.writeFile(path.join(stagingDir, 'effort-intervals.jsonl'), effortJsonl, 'utf-8');
  await fs.writeFile(path.join(stagingDir, 'journey-events.jsonl'), journeyJsonl, 'utf-8');

  let outcomeSpecStr: string | undefined;
  let expectedObservationsJsonl: string | undefined;

  const outcomeSpecifications = options.outcomeSpecifications;
  if (outcomeSpecifications && outcomeSpecifications.length > 0) {
    outcomeSpecStr = JSON.stringify(outcomeSpecifications, null, 2);
    await fs.writeFile(path.join(stagingDir, 'outcome-specifications.json'), outcomeSpecStr, 'utf-8');

    const expectedObservations: any[] = [];
    for (const subject of populationManifest.subjects) {
      for (const gpId of subject.goalPlanIds) {
        for (const spec of outcomeSpecifications) {
          const unitEvents = journeyEvents.filter(
            (e: any) => e.userId === subject.userId && (!e.goalPlanId || e.goalPlanId === gpId),
          );
          const anchorEvent = unitEvents.find(
            (e: any) => e.eventType === 'FIRST_PRACTICE_SUBMITTED' || e.eventType === 'PRACTICE_SUBMITTED' || e.eventType === 'GOAL_ACTIVATED',
          );

          let status = 'WINDOW_NOT_OPEN';
          let isPassed: boolean | null = null;
          let score: number | null = null;

          if (!anchorEvent && spec.eligibilityRules.requiresDemonstratedPrior) {
            expectedObservations.push({
              subjectId: subject.subjectId,
              goalPlanId: gpId,
              claimKey: spec.claimKey,
              specificationId: spec.specificationId,
              status: 'WINDOW_NOT_OPEN',
              isPassed: null,
              score: null,
            });
            continue;
          }

          const anchorTime = anchorEvent ? new Date(anchorEvent.occurredAt).getTime() : new Date(runManifest.createdAt).getTime();
          const minDays = spec.eligibilityRules.minWindowDays;
          const maxDays = spec.eligibilityRules.maxWindowDays ?? minDays + 14;
          const windowStart = anchorTime + minDays * 86400000;
          const windowEnd = anchorTime + maxDays * 86400000;

          const matchingAttempts = evidenceRecords
            .filter(
              (r) =>
                r.subjectId === subject.subjectId &&
                r.goalPlanId === gpId &&
                r.purpose === spec.purpose &&
                (r.claimOrCriterionKey === spec.claimKey || r.provenance.sourceId === spec.targetItemOrTaskKey),
            )
            .sort((a, b) => new Date(a.observedAt).getTime() - new Date(b.observedAt).getTime());

          const attemptInWindow = matchingAttempts.find((att) => {
            const obsTime = new Date(att.observedAt).getTime();
            return obsTime >= windowStart && obsTime <= windowEnd;
          });

          if (attemptInWindow) {
            status = 'OBSERVED_VALID';
            isPassed = attemptInWindow.isPassed ?? null;
            score = attemptInWindow.scoreEarned ?? null;
          } else if (cutoff.getTime() > windowEnd) {
            status = 'MISSING_AFTER_WINDOW';
          } else if (cutoff.getTime() < windowStart) {
            status = 'WINDOW_NOT_OPEN';
          } else {
            status = 'WINDOW_INCOMPLETE';
          }

          expectedObservations.push({
            subjectId: subject.subjectId,
            goalPlanId: gpId,
            claimKey: spec.claimKey,
            specificationId: spec.specificationId,
            status,
            isPassed,
            score,
          });
        }
      }
    }

    expectedObservationsJsonl = expectedObservations.map((o) => JSON.stringify(o)).join('\n');
    await fs.writeFile(path.join(stagingDir, 'expected-outcome-observations.jsonl'), expectedObservationsJsonl, 'utf-8');
  }

  const fileHashes: MeasurementBundleValidation['fileHashes'] = {
    'manifest.json': sha256(manifestStr),
    'population.json': sha256(populationStr),
    'data-dictionary.json': sha256(dataDictStr),
    'evidence-records.jsonl': sha256(evidenceJsonl),
    'effort-intervals.jsonl': sha256(effortJsonl),
    'journey-events.jsonl': sha256(journeyJsonl),
    ...(outcomeSpecStr ? { 'outcome-specifications.json': sha256(outcomeSpecStr) } : {}),
    ...(expectedObservationsJsonl ? { 'expected-outcome-observations.jsonl': sha256(expectedObservationsJsonl) } : {}),
  };

  const overallBundleHash = sha256(Object.values(fileHashes).join(':'));

  const validation: MeasurementBundleValidation = {
    bundleFormatVersion: '1.1.0',
    manifest: runManifest,
    dataDictionaryVersion: '1.1.0',
    records: {
      goalPlansCount: goalPlans.length,
      evidenceRecordsCount: evidenceRecords.length,
      effortIntervalsCount: effortIntervals.length,
      outcomeObservationsCount: expectedObservationsJsonl
        ? expectedObservationsJsonl.split('\n').filter(Boolean).length
        : 0,
    },
    fileHashes,
    overallBundleHash,
  };

  await fs.writeFile(path.join(stagingDir, 'bundle-validation.json'), JSON.stringify(validation, null, 2), 'utf-8');

  // Finalize: move/copy from stagingDir to outputDir and clean stagingDir
  const stagedFiles = await fs.readdir(stagingDir);
  for (const file of stagedFiles) {
    await fs.copyFile(path.join(stagingDir, file), path.join(outputDir, file));
  }
  await fs.rm(stagingDir, { recursive: true, force: true });

  return {
    manifest: runManifest,
    population: populationManifest,
    dataDictionaryVersion: '1.1.0',
    records: validation.records,
    hashes: {
      manifestHash: fileHashes['manifest.json'],
      populationHash: fileHashes['population.json'],
      recordsHash: sha256(evidenceJsonl + effortJsonl + journeyJsonl),
    },
  };
}
