export const MIN_DELAYED_RECALL_PER_ARM = 5;
export const MIN_DOUBLE_SCORED_SUBMISSIONS = 30;
export const ICC_TARGET = 0.75;
export const PASS_FAIL_AGREEMENT_TARGET_PERCENT = 80;
export const SUPPORT_GUARDRAIL_DELTA_PER_100 = 5;
export const MAX_EXPERIMENT_ARM_SIZE_DIFFERENCE = 1;

export type ArmAssignment = {
  arm: string;
  assignedAt: Date;
  attempts: Array<{ attemptType: string; isCorrect: boolean; reviewedAt: Date }>;
};

export type DoubleScoreRecord = {
  scores: number[];
};

export type RetrievalExperimentAssignment = {
  userId: string;
  arm: string;
  cohortId?: string;
  itemUserId?: string | null;
  itemCohortId?: string | null;
  attempts: Array<{ userId: string; serverGraded: boolean; graderVersion: string }>;
};

export type SupportGuardrailInput = {
  baselineIncidents: number;
  baselineActivated: number;
  pilotIncidents: number;
  pilotActivated: number;
};

function percent(numerator: number, denominator: number): number | null {
  return denominator > 0 ? Math.round((numerator / denominator) * 10_000) / 100 : null;
}

/** ICC(2,1): two-way random effects, single rater, absolute agreement. */
export function calculateIccAbsoluteAgreement(records: DoubleScoreRecord[]): number | null {
  const matrix = records.filter((record) => record.scores.length >= 2).map((record) => record.scores.slice(0, 2));
  const n = matrix.length;
  const k = 2;
  if (n < 2) return null;

  const rowMeans = matrix.map((row) => (row[0] + row[1]) / k);
  const columnMeans = [
    matrix.reduce((sum, row) => sum + row[0], 0) / n,
    matrix.reduce((sum, row) => sum + row[1], 0) / n,
  ];
  const grandMean = matrix.flat().reduce((sum, value) => sum + value, 0) / (n * k);
  const msRows = k * rowMeans.reduce((sum, mean) => sum + (mean - grandMean) ** 2, 0) / (n - 1);
  const msColumns = n * columnMeans.reduce((sum, mean) => sum + (mean - grandMean) ** 2, 0) / (k - 1);
  const residual = matrix.reduce((sum, row, index) => sum + row.reduce((rowSum, value, column) => rowSum + (value - rowMeans[index] - columnMeans[column] + grandMean) ** 2, 0), 0);
  const msError = residual / ((n - 1) * (k - 1));
  const denominator = msRows + (k - 1) * msError + (k * (msColumns - msError)) / n;
  if (!Number.isFinite(denominator) || denominator === 0) return null;
  const icc = (msRows - msError) / denominator;
  return Number.isFinite(icc) ? Math.round(icc * 10_000) / 10_000 : null;
}

export function calculateDoubleScoreMetrics(records: DoubleScoreRecord[], passScore = 70) {
  const eligible = records.filter((record) => record.scores.length >= 2).map((record) => ({ scores: record.scores.slice(0, 2) }));
  const passFailAgreementCount = eligible.filter(({ scores }) => (scores[0] >= passScore) === (scores[1] >= passScore)).length;
  const passFailAgreementPercent = percent(passFailAgreementCount, eligible.length);
  const icc = calculateIccAbsoluteAgreement(eligible);
  const sampleReady = eligible.length >= MIN_DOUBLE_SCORED_SUBMISSIONS;
  const qualityReady = sampleReady && icc !== null && icc >= ICC_TARGET && passFailAgreementPercent !== null && passFailAgreementPercent >= PASS_FAIL_AGREEMENT_TARGET_PERCENT;
  return {
    status: qualityReady ? 'PASS' as const : 'NOT_AVAILABLE' as const,
    sampleSize: eligible.length,
    minimumSampleSize: MIN_DOUBLE_SCORED_SUBMISSIONS,
    icc,
    iccTarget: ICC_TARGET,
    passFailAgreementPercent,
    passFailAgreementTargetPercent: PASS_FAIL_AGREEMENT_TARGET_PERCENT,
    reason: qualityReady ? null : eligible.length < MIN_DOUBLE_SCORED_SUBMISSIONS
      ? 'requires at least 30 independently double-scored submissions'
      : icc === null
      ? 'ICC is not estimable from the available scores'
      : 'pre-registered ICC or pass/fail agreement target is not met',
  };
}

function ratePer100(numerator: number, denominator: number): number | null {
  return denominator > 0 ? Math.round((numerator / denominator) * 10_000) / 100 : null;
}

export function compareSupportGuardrail(input: SupportGuardrailInput) {
  const baselineRate = ratePer100(input.baselineIncidents, input.baselineActivated);
  const pilotRate = ratePer100(input.pilotIncidents, input.pilotActivated);
  const deltaPer100Activated = baselineRate !== null && pilotRate !== null
    ? Math.round((pilotRate - baselineRate) * 100) / 100
    : null;
  const status = deltaPer100Activated === null
    ? 'NOT_AVAILABLE' as const
    : deltaPer100Activated <= SUPPORT_GUARDRAIL_DELTA_PER_100
      ? 'PASS' as const
      : 'FAIL' as const;
  return {
    status,
    targetDeltaPer100Activated: SUPPORT_GUARDRAIL_DELTA_PER_100,
    baseline: { incidentCount: input.baselineIncidents, activatedLearnerCount: input.baselineActivated, ratePer100Activated: baselineRate },
    pilot: { incidentCount: input.pilotIncidents, activatedLearnerCount: input.pilotActivated, ratePer100Activated: pilotRate },
    deltaPer100Activated,
    reason: status === 'PASS' ? null : status === 'FAIL'
      ? 'support incident increase exceeds the pre-registered five-per-100 activated learner guardrail'
      : 'requires activated learner denominators for both baseline and pilot cohorts',
  };
}

export function auditRetrievalExperiment(assignments: RetrievalExperimentAssignment[]) {
  const armCounts = {
    TREATMENT: assignments.filter((assignment) => assignment.arm === 'TREATMENT').length,
    CONTROL: assignments.filter((assignment) => assignment.arm === 'CONTROL').length,
  };
  const users = new Map<string, { count: number; arms: Set<string> }>();
  const contaminatedUsers = new Set<string>();
  let missingItemCount = 0;
  let nonServerGradedAttemptCount = 0;
  let missingGraderVersionCount = 0;

  for (const assignment of assignments) {
    const current = users.get(assignment.userId) ?? { count: 0, arms: new Set<string>() };
    current.count += 1;
    current.arms.add(assignment.arm);
    users.set(assignment.userId, current);
    if (assignment.itemUserId !== assignment.userId || assignment.itemCohortId !== assignment.cohortId) contaminatedUsers.add(assignment.userId);
    if (!assignment.itemUserId || !assignment.itemCohortId) missingItemCount += 1;
    for (const attempt of assignment.attempts) {
      if (attempt.userId !== assignment.userId || attempt.serverGraded !== true) nonServerGradedAttemptCount += 1;
      if (!attempt.graderVersion.trim()) missingGraderVersionCount += 1;
    }
  }

  const duplicateAssignmentCount = [...users.values()].filter((item) => item.count > 1).length;
  for (const [userId, item] of users) if (item.arms.size > 1) contaminatedUsers.add(userId);
  const invalidArmCount = assignments.filter((assignment) => !['TREATMENT', 'CONTROL'].includes(assignment.arm)).length;
  const balanceDifference = Math.abs(armCounts.TREATMENT - armCounts.CONTROL);
  const hasAssignments = assignments.length > 0;
  const integrityFailure = invalidArmCount > 0
    || missingItemCount > 0
    || contaminatedUsers.size > 0
    || nonServerGradedAttemptCount > 0
    || missingGraderVersionCount > 0
    || balanceDifference > MAX_EXPERIMENT_ARM_SIZE_DIFFERENCE
    || armCounts.TREATMENT === 0
    || armCounts.CONTROL === 0;
  const status = !hasAssignments ? 'NOT_AVAILABLE' as const : integrityFailure ? 'FAIL' as const : 'PASS' as const;
  return {
    status,
    assignmentCount: assignments.length,
    armCounts,
    balanceDifference,
    maxArmSizeDifference: MAX_EXPERIMENT_ARM_SIZE_DIFFERENCE,
    duplicateAssignmentCount,
    contaminationCount: contaminatedUsers.size,
    missingItemCount,
    invalidArmCount,
    nonServerGradedAttemptCount,
    missingGraderVersionCount,
    reason: status === 'PASS' ? null : status === 'NOT_AVAILABLE'
      ? 'requires at least one assignment in both treatment and control arms'
      : 'experiment assignment, item ownership, arm balance or server-grading integrity check failed',
  };
}

export function compareDay28Recall(assignments: ArmAssignment[], capturedAt: Date) {
  const observationMs = 28 * 24 * 60 * 60 * 1000;
  const eligible = assignments.filter((assignment) => capturedAt.getTime() - assignment.assignedAt.getTime() >= observationMs);
  const outcomes = eligible.flatMap((assignment) => {
    const observationAt = new Date(assignment.assignedAt.getTime() + observationMs);
    const attempt = assignment.attempts.find((item) => item.attemptType === 'DELAYED_RECALL' && item.reviewedAt.getTime() >= observationAt.getTime());
    return attempt ? [{ arm: assignment.arm, isCorrect: attempt.isCorrect }] : [];
  });
  const treatment = outcomes.filter((item) => item.arm === 'TREATMENT');
  const control = outcomes.filter((item) => item.arm === 'CONTROL');
  const treatmentRate = percent(treatment.filter((item) => item.isCorrect).length, treatment.length);
  const controlRate = percent(control.filter((item) => item.isCorrect).length, control.length);
  const lift = treatmentRate !== null && controlRate !== null ? Math.round((treatmentRate - controlRate) * 100) / 100 : null;
  const sampleReady = treatment.length >= MIN_DELAYED_RECALL_PER_ARM && control.length >= MIN_DELAYED_RECALL_PER_ARM;
  return sampleReady && lift !== null
    ? {
      status: lift > 0 ? 'PASS' as const : 'FAIL' as const,
      observationWindowDays: 28,
      treatment: { sampleSize: treatment.length, correctRatePercent: treatmentRate },
      control: { sampleSize: control.length, correctRatePercent: controlRate },
      liftPercentagePoints: lift,
    }
    : {
      status: 'NOT_AVAILABLE' as const,
      observationWindowDays: 28,
      minimumPerArm: MIN_DELAYED_RECALL_PER_ARM,
      assignedCount: assignments.length,
      eligibleCount: eligible.length,
      completedOutcomeCount: outcomes.length,
      treatmentOutcomeCount: treatment.length,
      controlOutcomeCount: control.length,
      reason: eligible.length === 0
        ? 'day-28 observation window has not elapsed'
        : 'requires at least the pre-registered sample size and one day-28 recall attempt per assignment',
    };
}
