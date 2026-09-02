import '../lib/load-env.js';
import { PrismaClient } from '../generated/prisma/index.js';

const prisma = new PrismaClient();
const SPACED_RETRIEVAL_EXPERIMENT_KEY = 'SPACED_RETRIEVAL_V1';
const DELAYED_RECALL_WINDOW_HOURS = 24;
const MIN_DELAYED_RECALL_PER_ARM = 5;
const RUBRIC_MAX_SCORE_GAP = 15;
const RUBRIC_AGREEMENT_TARGET_PERCENT = 80;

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

async function main(): Promise<void> {
  const capturedAt = new Date();
  const baselineBefore = new Date(option('baseline-before') || '2026-08-29T14:00:00.000Z');
  const retentionSince = new Date(capturedAt.getTime() - 7 * 24 * 60 * 60 * 1000);

  const [enrollments, resumeStates, lessonEvidence, decisions, journeyEvents, practicalSubmissions, reviewAttempts, supportActions, spacedReviewCohorts] = await Promise.all([
    prisma.enrollment.findMany({ select: { id: true, userId: true, enrolledAt: true } }),
    prisma.lessonResumeState.findMany({ select: { enrollmentId: true, updatedAt: true } }),
    prisma.lessonCompletionEvidence.findMany({ select: { enrollmentId: true, completedAt: true } }),
    prisma.completionDecision.findMany({ select: { enrollmentId: true, outcome: true, evaluatedAt: true } }),
    prisma.learningJourneyEvent.findMany({ orderBy: { occurredAt: 'asc' }, select: { userId: true, goalPlanId: true, eventType: true, occurredAt: true, metadata: true } }),
    prisma.practicalSubmission.findMany({ select: { id: true, userId: true, submittedAt: true, status: true, score: true, reviewerId: true, reviewedAt: true, reviews: { select: { reviewerId: true, score: true, rubricResult: true } } } }),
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
        item: { select: { attempts: { select: { isCorrect: true, attemptType: true, reviewedAt: true }, orderBy: { reviewedAt: 'asc' } } } },
      },
    }),
  ]);

  const baselineEnrollments = enrollments.filter((item) => item.enrolledAt < baselineBefore);
  const baselineIds = new Set(baselineEnrollments.map((item) => item.id));
  const baselineEvidence = lessonEvidence.filter((item) => baselineIds.has(item.enrollmentId));
  const baselineResume = resumeStates.filter((item) => baselineIds.has(item.enrollmentId));
  const baselineDecision = decisions.filter((item) => baselineIds.has(item.enrollmentId));
  const activatedIds = new Set([...baselineEvidence.map((item) => item.enrollmentId), ...baselineResume.map((item) => item.enrollmentId)]);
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
  const agreementSubmissions = independentReviewSets.filter((reviewers) => {
    for (let left = 0; left < reviewers.length; left += 1) {
      const leftRubric = typeof reviewers[left].rubricResult === 'object' && reviewers[left].rubricResult !== null ? reviewers[left].rubricResult as Record<string, unknown> : {};
      for (let right = left + 1; right < reviewers.length; right += 1) {
        const rightRubric = typeof reviewers[right].rubricResult === 'object' && reviewers[right].rubricResult !== null ? reviewers[right].rubricResult as Record<string, unknown> : {};
        const keys = [...new Set([...Object.keys(leftRubric), ...Object.keys(rightRubric)])];
        if (keys.length === 0 || keys.some((key) => typeof leftRubric[key] !== 'object' || leftRubric[key] === null || typeof rightRubric[key] !== 'object' || rightRubric[key] === null || Math.abs(Number((leftRubric[key] as { score?: unknown }).score) - Number((rightRubric[key] as { score?: unknown }).score)) > RUBRIC_MAX_SCORE_GAP)) return false;
      }
    }
    return true;
  }).length;
  const rubricAgreementPercent = percent(agreementSubmissions, multiReviewerSubmissions);

  const eligibleDelayedRecall = spacedReviewCohorts.filter((assignment) => assignment.delayedRecallAt <= capturedAt);
  const delayedRecallOutcomes = eligibleDelayedRecall.flatMap((assignment) => {
    const attempt = assignment.item?.attempts.find((item) => item.attemptType === 'DELAYED_RECALL' && item.reviewedAt >= assignment.delayedRecallAt);
    return attempt ? [{ arm: assignment.arm, isCorrect: attempt.isCorrect }] : [];
  });
  const treatmentOutcomes = delayedRecallOutcomes.filter((item) => item.arm === 'TREATMENT');
  const controlOutcomes = delayedRecallOutcomes.filter((item) => item.arm === 'CONTROL');
  const delayedRecallReady = treatmentOutcomes.length >= MIN_DELAYED_RECALL_PER_ARM && controlOutcomes.length >= MIN_DELAYED_RECALL_PER_ARM;
  const treatmentRecallRatePercent = percent(treatmentOutcomes.filter((item) => item.isCorrect).length, treatmentOutcomes.length);
  const controlRecallRatePercent = percent(controlOutcomes.filter((item) => item.isCorrect).length, controlOutcomes.length);
  const delayedRecallLiftPercentagePoints = treatmentRecallRatePercent !== null && controlRecallRatePercent !== null
    ? Math.round((treatmentRecallRatePercent - controlRecallRatePercent) * 100) / 100
    : null;
  const delayedRecallComparison = delayedRecallReady && delayedRecallLiftPercentagePoints !== null
    ? {
      status: delayedRecallLiftPercentagePoints > 0 ? 'PASS' : 'FAIL',
      experimentKey: SPACED_RETRIEVAL_EXPERIMENT_KEY,
      delayedRecallWindowHours: DELAYED_RECALL_WINDOW_HOURS,
      treatment: { sampleSize: treatmentOutcomes.length, correctRatePercent: treatmentRecallRatePercent },
      control: { sampleSize: controlOutcomes.length, correctRatePercent: controlRecallRatePercent },
      liftPercentagePoints: delayedRecallLiftPercentagePoints,
    }
    : {
      status: 'NOT_AVAILABLE',
      experimentKey: SPACED_RETRIEVAL_EXPERIMENT_KEY,
      delayedRecallWindowHours: DELAYED_RECALL_WINDOW_HOURS,
      minimumPerArm: MIN_DELAYED_RECALL_PER_ARM,
      assignedCount: spacedReviewCohorts.length,
      eligibleCount: eligibleDelayedRecall.length,
      completedOutcomeCount: delayedRecallOutcomes.length,
      treatmentOutcomeCount: treatmentOutcomes.length,
      controlOutcomeCount: controlOutcomes.length,
      reason: eligibleDelayedRecall.length === 0
        ? 'delayed recall window has not elapsed'
        : 'requires at least the pre-registered sample size and one delayed-recall attempt per assignment',
    };
  const delayedRecallComparable = delayedRecallComparison.status === 'PASS';
  const timeToFirstPracticeComparable = false;

  const phase2SupportActions = supportActions.filter((item) => item.createdAt >= baselineBefore);
  const goalUsers = new Set(goalSelected.map((item) => item.userId));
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
      rubricAgreement: multiReviewerSubmissions > 0 ? `${rubricAgreementPercent}% (target >= ${RUBRIC_AGREEMENT_TARGET_PERCENT}%, max rubric gap ${RUBRIC_MAX_SCORE_GAP})` : 'NOT_AVAILABLE: requires two independent reviewers with rubric results per submission',
      delayedRecallComparison,
      supportActionCount: phase2SupportActions.length,
      goalAlignedMasteryLearnerCount: [...masteryUsers].filter((userId) => goalUsers.has(userId)).length,
    },
    gateReadiness: {
      timeToFirstPracticeComparable,
      timeToFirstPracticeReason: 'NOT_AVAILABLE: Phase 1 uses lesson evidence from enrollment; Phase 2 uses practical submission from goal selection',
      delayedRecallComparable,
      rubricAgreementAvailable: rubricAgreementPercent !== null && rubricAgreementPercent >= RUBRIC_AGREEMENT_TARGET_PERCENT,
      supportGuardrailComparable: true,
    },
  }, null, 2));
}

main().catch((error) => {
  process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`);
  process.exitCode = 1;
}).finally(async () => {
  await prisma.$disconnect();
});
