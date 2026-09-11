/**
 * HISTORICAL ARCHIVED COLLECTOR (Phase 2)
 * NOTICE: Do not use this script for current research evaluation or technical gates.
 * Use canonical CLI: pnpm --filter @lms/learning-service metrics:learning
 */
import '../lib/load-env.js';
import { PrismaClient } from '../generated/prisma/index.js';
import { auditRetrievalExperiment, calculateDoubleScoreMetrics, compareDay28Recall, compareSupportGuardrail } from '../metrics/pilot-study.js';

const prisma = new PrismaClient();
const SPACED_RETRIEVAL_EXPERIMENT_KEY = 'SPACED_RETRIEVAL_V1';

function option(name: string): string | undefined {
  const prefix = `--${name}=`;
  return process.argv.find((arg) => arg.startsWith(prefix))?.slice(prefix.length);
}

function median(values: number[]): number | null {
  if (values.length === 0) return null;
  const ordered = [...values].sort((a, b) => a - b);
  const middle = Math.floor(ordered.length / 2);
  return ordered.length % 2 === 0
    ? Math.round((ordered[middle - 1] + ordered[middle]) / 2)
    : ordered[middle];
}

function percent(numerator: number, denominator: number): number | null {
  return denominator > 0 ? Math.round((numerator / denominator) * 10_000) / 100 : null;
}

function eventEnrollmentId(event: { eventType: string; entityId?: string | null; metadata?: unknown }): string | null {
  if (event.eventType === 'ENROLLMENT_ACTIVATED') return event.entityId || null;
  const metadata = event.metadata && typeof event.metadata === 'object' ? event.metadata as Record<string, unknown> : {};
  return typeof metadata.enrollmentId === 'string' ? metadata.enrollmentId : null;
}

async function main(): Promise<void> {
  const capturedAt = new Date();
  const baselineBefore = new Date(option('baseline-before') || '2026-08-29T14:00:00.000Z');
  const retentionSince = new Date(capturedAt.getTime() - 7 * 24 * 60 * 60 * 1000);

  const [enrollments, resumeStates, lessonEvidence, decisions, journeyEvents, practicalSubmissions, reviewAttempts, supportActions, spacedReviewCohorts] = await Promise.all([
    prisma.enrollment.findMany({ select: { id: true, userId: true, enrolledAt: true } }),
    prisma.lessonResumeState.findMany({ select: { enrollmentId: true, updatedAt: true } }),
    prisma.lessonCompletionEvidence.findMany({ select: { enrollmentId: true, completedAt: true } }),
    prisma.completionDecision.findMany({ select: { enrollmentId: true, outcome: true, evaluatedAt: true } }),
    prisma.learningJourneyEvent.findMany({ orderBy: { occurredAt: 'asc' }, select: { userId: true, goalPlanId: true, eventType: true, entityId: true, occurredAt: true, metadata: true } }),
    prisma.practicalSubmission.findMany({ select: { id: true, userId: true, submittedAt: true, status: true, score: true, reviewerId: true, reviewedAt: true, reviews: { orderBy: { reviewedAt: 'asc' }, select: { reviewerId: true, score: true, rubricResult: true } } } }),
    prisma.spacedReviewAttempt.findMany({ select: { userId: true, itemId: true, isCorrect: true, reviewedAt: true } }),
    prisma.supportActionAudit.findMany({ select: { createdAt: true, action: true } }),
    prisma.spacedReviewCohort.findMany({
      where: { experimentKey: SPACED_RETRIEVAL_EXPERIMENT_KEY },
      select: {
        id: true,
        userId: true,
        arm: true,
        assignedAt: true,
        delayedRecallAt: true,
        item: { select: { userId: true, cohortId: true, attempts: { select: { userId: true, isCorrect: true, attemptType: true, reviewedAt: true, serverGraded: true, graderVersion: true }, orderBy: { reviewedAt: 'asc' } } } },
      },
    }),
  ]);

  const baselineEnrollments = enrollments.filter((item) => item.enrolledAt < baselineBefore);
  const baselineIds = new Set(baselineEnrollments.map((item) => item.id));
  const baselineEvidence = lessonEvidence.filter((item) => baselineIds.has(item.enrollmentId));
  const baselineResume = resumeStates.filter((item) => baselineIds.has(item.enrollmentId));
  const baselineDecision = decisions.filter((item) => baselineIds.has(item.enrollmentId));
  const activatedIds = new Set([
    ...baselineEvidence.map((item) => item.enrollmentId),
    ...baselineResume.map((item) => item.enrollmentId),
    ...journeyEvents.filter((item) => item.eventType === 'ENROLLMENT_ACTIVATED' && baselineIds.has(eventEnrollmentId(item) || '')).map((item) => eventEnrollmentId(item)!),
  ]);
  const firstPracticeMinutes = baselineEnrollments.flatMap((enrollment) => {
    const first = baselineEvidence
      .filter((item) => item.enrollmentId === enrollment.id)
      .sort((a, b) => a.completedAt.getTime() - b.completedAt.getTime())[0];
    return first ? [Math.max(0, Math.round((first.completedAt.getTime() - enrollment.enrolledAt.getTime()) / 60_000))] : [];
  });
  const retainedIds = new Set([
    ...baselineEvidence.filter((item) => item.completedAt >= retentionSince).map((item) => item.enrollmentId),
    ...baselineResume.filter((item) => item.updatedAt >= retentionSince).map((item) => item.enrollmentId),
  ]);

  const goalSelected = journeyEvents.filter((item) => item.eventType === 'GOAL_SELECTED');
  const firstPracticeEvents = journeyEvents.filter((item) => item.eventType === 'FIRST_PRACTICE_SUBMITTED');
  const selectedAtByPlan = new Map(goalSelected.filter((item) => item.goalPlanId).map((item) => [item.goalPlanId!, item.occurredAt]));
  const firstPracticeByPlan = new Map<string, Date>();
  for (const event of firstPracticeEvents) {
    if (!event.goalPlanId || firstPracticeByPlan.has(event.goalPlanId)) continue;
    firstPracticeByPlan.set(event.goalPlanId, event.occurredAt);
  }
  const phase2TimeToPractice = [...firstPracticeByPlan.entries()].flatMap(([planId, practiceAt]) => {
    const selectedAt = selectedAtByPlan.get(planId);
    return selectedAt ? [Math.max(0, Math.round((practiceAt.getTime() - selectedAt.getTime()) / 60_000))] : [];
  });
  const phase2Submissions = practicalSubmissions.filter((item) => item.submittedAt >= baselineBefore);
  const reviewedSubmissions = phase2Submissions.filter((item) => item.reviewedAt);
  const approvedSubmissions = reviewedSubmissions.filter((item) => item.status === 'APPROVED');
  const phase2ReviewAttempts = reviewAttempts.filter((item) => item.reviewedAt >= baselineBefore);
  const reviewersBySubmission = new Map<string, Array<{ reviewerId: string; score: number; rubricResult: unknown }>>();
  for (const item of reviewedSubmissions) {
    const reviewers = reviewersBySubmission.get(item.id) || [];
    if (item.reviews.length > 0) reviewers.push(...item.reviews);
    else if (item.reviewerId && item.score !== null) reviewers.push({ reviewerId: item.reviewerId, score: item.score, rubricResult: {} });
    reviewersBySubmission.set(item.id, reviewers);
  }
  const independentReviewSets = [...reviewersBySubmission.values()]
    .map((reviewers) => [...new Map(reviewers.map((review) => [review.reviewerId, review])).values()])
    .filter((reviewers) => reviewers.length >= 2);
  const multiReviewerSubmissions = independentReviewSets.length;
  const rubricCalibration = calculateDoubleScoreMetrics(independentReviewSets.map((reviewers) => ({ scores: reviewers.map((review) => review.score) })));
  const experimentAssignments = spacedReviewCohorts.map((assignment) => ({
    userId: assignment.userId,
    arm: assignment.arm,
    cohortId: assignment.id,
    itemUserId: assignment.item?.userId,
    itemCohortId: assignment.item?.cohortId,
    attempts: assignment.item?.attempts ?? [],
  }));
  const experimentIntegrity = auditRetrievalExperiment(experimentAssignments);
  const day28RetentionComparison = {
    experimentKey: SPACED_RETRIEVAL_EXPERIMENT_KEY,
    ...compareDay28Recall(spacedReviewCohorts.map((assignment) => ({ arm: assignment.arm, assignedAt: assignment.assignedAt, attempts: assignment.item?.attempts ?? [] })), capturedAt),
  };
  const delayedRecallComparable = day28RetentionComparison.status === 'PASS';
  const timeToFirstPracticeComparable = false;

  const goalUsers = new Set(goalSelected.map((item) => item.userId));
  const phase2SupportActions = supportActions.filter((item) => item.createdAt >= baselineBefore);
  const supportActionGuardrail = compareSupportGuardrail({
    baselineIncidents: supportActions.filter((item) => item.createdAt < baselineBefore).length,
    baselineActivated: activatedIds.size,
    pilotIncidents: phase2SupportActions.length,
    pilotActivated: goalUsers.size,
  });
  const supportGuardrail = {
    status: 'NOT_AVAILABLE' as const,
    source: 'AUTH_SUPPORT_TICKETS',
    reason: 'canonical support incident rate is owned by auth-service; collect both cohorts through its support metrics boundary',
  };
  const masteryUsers = new Set(
    (await prisma.masteryEvidence.findMany({ select: { userId: true } })).map((item) => item.userId),
  );

  console.log(JSON.stringify({
    capturedAt: capturedAt.toISOString(),
    baselineBefore: baselineBefore.toISOString(),
    phase1Baseline: {
      enrollmentCount: baselineEnrollments.length,
      activationRatePercent: percent(activatedIds.size, baselineEnrollments.length),
      firstPracticeRatePercent: percent(firstPracticeMinutes.length, baselineEnrollments.length),
      completionRatePercent: percent(new Set(baselineDecision.filter((item) => item.outcome === 'COMPLETED').map((item) => item.enrollmentId)).size, baselineEnrollments.length),
      retention7dRatePercent: percent(retainedIds.size, baselineEnrollments.length),
      medianTimeToFirstLessonEvidenceMinutes: median(firstPracticeMinutes),
      supportActionCount: supportActions.filter((item) => item.createdAt < baselineBefore).length,
    },
    phase2Outcome: {
      goalSelectedPlanCount: goalSelected.length,
      goalSelectedUserCount: goalUsers.size,
      firstPracticePlanCount: firstPracticeByPlan.size,
      medianTimeToFirstPracticalMinutes: median(phase2TimeToPractice),
      practicalSubmissionCount: phase2Submissions.length,
      approvedPracticalSubmissionCount: approvedSubmissions.length,
      practicalApprovalRatePercent: percent(approvedSubmissions.length, reviewedSubmissions.length),
      spacedReviewAttemptCount: phase2ReviewAttempts.length,
      spacedReviewCorrectRatePercent: percent(phase2ReviewAttempts.filter((item) => item.isCorrect).length, phase2ReviewAttempts.length),
      doubleScoredSubmissionCount: multiReviewerSubmissions,
      rubricAgreement: rubricCalibration,
      experimentIntegrity,
      day28RetentionComparison,
      supportActionCount: phase2SupportActions.length,
      supportActionGuardrail,
      supportGuardrail,
      goalAlignedMasteryLearnerCount: [...masteryUsers].filter((userId) => goalUsers.has(userId)).length,
    },
    gateReadiness: {
      timeToFirstPracticeComparable,
      timeToFirstPracticeReason: 'NOT_AVAILABLE: Phase 1 uses lesson evidence from enrollment; Phase 2 uses practical submission from goal selection',
      day28RetentionComparable: delayedRecallComparable,
      day28RetentionReason: day28RetentionComparison.status === 'PASS' ? null : day28RetentionComparison.reason,
      delayedRecallComparable,
      rubricAgreementAvailable: rubricCalibration.status === 'PASS',
      experimentIntegrityPass: experimentIntegrity.status === 'PASS',
      supportGuardrailComparable: false,
      supportGuardrailReason: supportGuardrail.reason,
    },
  }, null, 2));
}

main().catch((error) => {
  process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`);
  process.exitCode = 1;
}).finally(async () => {
  await prisma.$disconnect();
});
