import type {
  MeasurementEvidenceRecord,
  MeasurementEffortInterval,
  MeasurementPopulationManifest,
  MeasurementRunManifest,
  MeasurementMetricResult,
  MeasurementOutcomeState,
  MeasurementPopulationSubject,
  MeasurementPopulationClass,
  MeasurementOutcomeSpecification,
} from '@lms/types';

export interface ReportInputs {
  manifest: MeasurementRunManifest;
  population: MeasurementPopulationManifest;
  evidenceRecords: MeasurementEvidenceRecord[];
  effortIntervals: MeasurementEffortInterval[];
  journeyEvents: Array<{
    eventId: string;
    subjectId: string;
    goalPlanId?: string | null;
    eventType: string;
    entityType?: string | null;
    entityId?: string | null;
    occurredAt: string;
    metadata?: any;
  }>;
  targetPopulationClass?: MeasurementPopulationClass;
  outcomeSpecifications?: MeasurementOutcomeSpecification[];
}

export function createEmptyBreakdown(): Record<MeasurementOutcomeState, number> {
  return {
    OBSERVED_VALID: 0,
    WINDOW_NOT_OPEN: 0,
    WINDOW_INCOMPLETE: 0,
    MISSING_AFTER_WINDOW: 0,
    INVALID_PROVENANCE: 0,
    CONTAMINATED: 0,
    NOT_INSTRUMENTED: 0,
  };
}

/**
 * Coalesces overlapping intervals per subject/actor so that multiple concurrent tabs
 * or target switches in the same time window never exceed real clock time (18-A2, M17-03).
 */
export function coalesceActiveSeconds(intervals: MeasurementEffortInterval[]): number {
  if (intervals.length === 0) return 0;

  const bySubject = new Map<string, Array<{ startMs: number; endMs: number }>>();
  for (const int of intervals) {
    const startMs = new Date(int.startTime).getTime();
    const endMs = new Date(int.endTime).getTime();
    if (Number.isNaN(startMs) || Number.isNaN(endMs) || endMs <= startMs) continue;

    const list = bySubject.get(int.subjectId) ?? [];
    list.push({ startMs, endMs });
    bySubject.set(int.subjectId, list);
  }

  let totalMs = 0;
  for (const list of bySubject.values()) {
    list.sort((a, b) => a.startMs - b.startMs);
    const merged: Array<{ startMs: number; endMs: number }> = [];

    for (const item of list) {
      if (merged.length === 0) {
        merged.push({ ...item });
      } else {
        const last = merged[merged.length - 1];
        if (item.startMs <= last.endMs) {
          last.endMs = Math.max(last.endMs, item.endMs);
        } else {
          merged.push({ ...item });
        }
      }
    }

    for (const m of merged) {
      totalMs += (m.endMs - m.startMs);
    }
  }

  return Math.round(totalMs / 1000);
}

export function computeLearningMetrics(inputs: ReportInputs): MeasurementMetricResult[] {
  const { manifest, population, evidenceRecords, effortIntervals, journeyEvents, targetPopulationClass } = inputs;
  const cutoffTime = new Date(manifest.cutoffAt).getTime();

  // Strict population class isolation (18-A1, M17-01, M17-02):
  // Each analytical report strictly analyzes ONE population class.
  // Default to MAIN_STUDY if not specified, but never merge MAIN_STUDY with FORMATIVE or FIXTURE.
  const targetClass: MeasurementPopulationClass = targetPopulationClass || 'MAIN_STUDY';

  const eligibleSubjects = population.subjects.filter((s) => s.populationClass === targetClass);
  const eligibleSubjectIds = new Set(eligibleSubjects.map((s) => s.subjectId));
  const excludedSubjectCount = population.subjects.length - eligibleSubjects.length;

  // Analysis Units: subjectId × goalPlanId (18-A1, M17-02)
  interface AnalysisUnit {
    subjectId: string;
    goalPlanId: string;
    requirementVersion?: string;
  }
  const analysisUnits: AnalysisUnit[] = [];
  const subjectGoalCounts = new Map<string, number>();
  for (const subject of eligibleSubjects) {
    if (subject.goalPlanIds && subject.goalPlanIds.length > 0) {
      subjectGoalCounts.set(subject.subjectId, subject.goalPlanIds.length);
      for (const gpId of subject.goalPlanIds) {
        const versions = new Set(
          evidenceRecords
            .filter((record) => record.subjectId === subject.subjectId && record.goalPlanId === gpId && record.requirementVersion)
            .map((record) => record.requirementVersion as string),
        );
        const requirementVersion = subject.requirementVersion || (versions.size === 1 ? [...versions][0] : undefined);
        analysisUnits.push({ subjectId: subject.subjectId, goalPlanId: gpId, requirementVersion });
      }
    } else {
      analysisUnits.push({ subjectId: subject.subjectId, goalPlanId: 'NO_GOAL' });
    }
  }

  const matchesUnit = (subjectId: string, goalPlanId: string, requirementVersion: string | undefined, recordGoalPlanId?: string | null, recordRequirementVersion?: string | null) =>
    (recordGoalPlanId === goalPlanId || (recordGoalPlanId == null && subjectGoalCounts.get(subjectId) === 1)) &&
    (!requirementVersion || recordRequirementVersion === requirementVersion);

  const results: MeasurementMetricResult[] = [];

  // 1. Metric: Journey Coverage (Proportion of eligible analysis units who completed all core stages in their goal loop)
  // Stages: GOAL_SELECTED/ACTIVATED -> FIRST_PRACTICE_SUBMITTED -> DELAYED_RECALL.
  const journeyBreakdown = createEmptyBreakdown();
  let journeyCompletedCount = 0;
  for (const unit of analysisUnits) {
    const sEvents = journeyEvents.filter(
      (e) => e.subjectId === unit.subjectId && e.goalPlanId === unit.goalPlanId,
    );
    const hasGoal = sEvents.some(
      (e) => (e.eventType === 'GOAL_SELECTED' || e.eventType === 'GOAL_ACTIVATED') && e.goalPlanId === unit.goalPlanId,
    );
    const hasPractice = sEvents.some(
      (e) => (e.eventType === 'FIRST_PRACTICE_SUBMITTED' || e.eventType === 'PRACTICE_SUBMITTED') && e.goalPlanId === unit.goalPlanId,
    );
    const hasRetrieval = evidenceRecords.some(
      (ev) =>
        ev.subjectId === unit.subjectId &&
        matchesUnit(unit.subjectId, unit.goalPlanId, unit.requirementVersion, ev.goalPlanId, ev.requirementVersion) &&
        ev.purpose === 'DELAYED_RECALL' &&
        !ev.exclusionReason,
    );

    if (hasGoal && hasPractice && hasRetrieval) {
      journeyCompletedCount++;
      journeyBreakdown.OBSERVED_VALID++;
    } else if (hasGoal && hasPractice) {
      journeyBreakdown.WINDOW_INCOMPLETE++;
    } else {
      journeyBreakdown.MISSING_AFTER_WINDOW++;
    }
  }

  const journeyDenominator = analysisUnits.length;
  results.push({
    key: 'METRIC_JOURNEY_COVERAGE',
    name: 'Goal Journey Full-Loop Coverage',
    definitionVersion: manifest.measurementDefinitionVersion,
    status: journeyDenominator > 0 ? 'AVAILABLE' : 'NOT_AVAILABLE',
    value: journeyDenominator > 0 ? Math.round((journeyCompletedCount / journeyDenominator) * 10000) / 100 : null,
    numerator: journeyCompletedCount,
    denominator: journeyDenominator,
    excludedCount: excludedSubjectCount,
    missingCount: journeyDenominator - journeyCompletedCount,
    missingBreakdown: journeyBreakdown,
    unit: 'PERCENT',
    interpretationBoundary: 'Measures proportion of analysis units progressing through goal, practice, and verification stages. Does not imply mastery depth.',
  });

  // 2. Metric: Learning Workload & Active Effort (Average Estimated Active Minutes)
  const effortBreakdown = createEmptyBreakdown();
  const learnerEffortIntervals = effortIntervals.filter(
    (interval) => eligibleSubjectIds.has(interval.subjectId) && interval.actorRole === 'LEARNER',
  );
  const totalActiveSeconds = coalesceActiveSeconds(learnerEffortIntervals);
  const totalActiveMinutes = Math.round((totalActiveSeconds / 60) * 10) / 10;
  const avgActiveMinutes = eligibleSubjects.length > 0 ? Math.round((totalActiveMinutes / eligibleSubjects.length) * 10) / 10 : null;

  // R18-06: Count observed vs not-instrumented per subject
  const observedSubjectIds = new Set(learnerEffortIntervals.map((i) => i.subjectId));
  let observedCount = 0;
  let notInstrumentedCount = 0;
  for (const subject of eligibleSubjects) {
    if (observedSubjectIds.has(subject.subjectId)) {
      observedCount++;
    } else {
      notInstrumentedCount++;
    }
  }
  effortBreakdown.OBSERVED_VALID = observedCount;
  effortBreakdown.NOT_INSTRUMENTED = notInstrumentedCount;

  results.push({
    key: 'METRIC_LEARNING_WORKLOAD',
    name: 'Estimated Active Learner Effort (Mean Minutes)',
    definitionVersion: manifest.measurementDefinitionVersion,
    status: learnerEffortIntervals.length > 0 ? 'AVAILABLE' : 'NOT_INSTRUMENTED',
    value: avgActiveMinutes,
    numerator: totalActiveMinutes,
    denominator: eligibleSubjects.length,
    excludedCount: excludedSubjectCount,
    missingCount: notInstrumentedCount,
    missingBreakdown: effortBreakdown,
    unit: 'MINUTES',
    interpretationBoundary: 'Bounded by verified active heartbeats (max 30s intervals). Does not equal raw tab-open duration.',
  });

  // 3. Metric: Delayed Verification / Retention Pass Rate (18-A4, M17-06)
  const delayedBreakdown = createEmptyBreakdown();
  let delayedValidCount = 0;
  let delayedPassedCount = 0;
  let delayedExpectedTotal = 0;

  if (inputs.outcomeSpecifications && inputs.outcomeSpecifications.length > 0) {
    const delayedSpecs = inputs.outcomeSpecifications.filter((s) => s.purpose === 'DELAYED_RECALL');

    for (const unit of analysisUnits) {
      for (const spec of delayedSpecs) {
        delayedExpectedTotal++;
        // Find anchor event: FIRST_PRACTICE_SUBMITTED or GOAL_ACTIVATED
        const unitEvents = journeyEvents.filter(
          (e) => e.subjectId === unit.subjectId && e.goalPlanId === unit.goalPlanId,
        );
        const anchorEvent = unitEvents.find(
          (e) => e.eventType === 'FIRST_PRACTICE_SUBMITTED' || e.eventType === 'PRACTICE_SUBMITTED' || e.eventType === 'GOAL_ACTIVATED',
        );

        // Find attempts for this unit & spec, sorted chronologically
        const matchingAttempts = evidenceRecords
          .filter(
            (r) =>
              r.subjectId === unit.subjectId &&
              matchesUnit(unit.subjectId, unit.goalPlanId, unit.requirementVersion, r.goalPlanId, r.requirementVersion) &&
              r.purpose === 'DELAYED_RECALL' &&
              (r.claimOrCriterionKey === spec.claimKey || r.provenance.sourceId === spec.targetItemOrTaskKey),
          )
          .sort((a, b) => new Date(a.observedAt).getTime() - new Date(b.observedAt).getTime());

        let windowStart: number;
        let windowEnd: number;

        const minDays = spec.eligibilityRules.minWindowDays;
        const maxDays = spec.eligibilityRules.maxWindowDays ?? minDays + 14;

        if (anchorEvent) {
          const anchorTime = new Date(anchorEvent.occurredAt).getTime();
          windowStart = anchorTime + minDays * 86400000;
          windowEnd = anchorTime + maxDays * 86400000;
        } else if (matchingAttempts[0]?.provenance?.dueAtSnapshot) {
          const dueTime = new Date(matchingAttempts[0].provenance.dueAtSnapshot).getTime();
          windowStart = dueTime;
          windowEnd = dueTime + ((maxDays - minDays) || 7) * 86400000;
        } else if (spec.eligibilityRules.requiresDemonstratedPrior) {
          delayedBreakdown.WINDOW_NOT_OPEN++;
          continue;
        } else {
          const anchorTime = new Date(manifest.createdAt).getTime();
          windowStart = anchorTime + minDays * 86400000;
          windowEnd = anchorTime + maxDays * 86400000;
        }

        // Find the FIRST valid attempt in window (18-A4: do not pick highest score on retry)
        const attemptInWindow = matchingAttempts.find((att) => {
          const obsTime = new Date(att.observedAt).getTime();
          return obsTime >= windowStart && obsTime <= windowEnd;
        });

        if (attemptInWindow) {
          delayedValidCount++;
          delayedBreakdown.OBSERVED_VALID++;
          if (attemptInWindow.isPassed) {
            delayedPassedCount++;
          }
        } else {
          // Check why there was no attempt in window (18-A4, R18-02, R18-06)
          const earlyAttempt = matchingAttempts.find((att) => {
            const obsTime = new Date(att.observedAt).getTime();
            const dueTime = att.provenance?.dueAtSnapshot ? new Date(att.provenance.dueAtSnapshot).getTime() : windowStart;
            return obsTime < dueTime;
          });
          const invalidAttempt = matchingAttempts.find((att) => !att.provenance?.dueAtSnapshot);

          if (invalidAttempt) {
            delayedBreakdown.INVALID_PROVENANCE++;
          } else if (cutoffTime > windowEnd) {
            delayedBreakdown.MISSING_AFTER_WINDOW++;
          } else if (earlyAttempt || cutoffTime < windowStart) {
            delayedBreakdown.WINDOW_NOT_OPEN++;
          } else {
            delayedBreakdown.WINDOW_INCOMPLETE++;
          }
        }
      }
    }

    const delayedMissingCount = delayedExpectedTotal > 0
      ? delayedExpectedTotal - delayedValidCount
      : delayedBreakdown.MISSING_AFTER_WINDOW + delayedBreakdown.WINDOW_INCOMPLETE + delayedBreakdown.WINDOW_NOT_OPEN;
    results.push({
      key: 'METRIC_VERIFICATION_RATE',
      name: 'Delayed Verification Pass Rate',
      definitionVersion: manifest.measurementDefinitionVersion,
      status: delayedValidCount > 0 ? 'AVAILABLE' : 'NOT_AVAILABLE',
      value: delayedValidCount > 0 ? Math.round((delayedPassedCount / delayedValidCount) * 10000) / 100 : null,
      numerator: delayedPassedCount,
      denominator: delayedValidCount,
      excludedCount: excludedSubjectCount,
      missingCount: delayedMissingCount,
      missingBreakdown: delayedBreakdown,
      unit: 'PERCENT',
      interpretationBoundary: 'Reflects first server-graded delayed recall observations strictly within scheduled due window. Positive lift is NOT an effectiveness proof.',
    });
  } else {
    // 18-A1, R18-02: Omit outcome calculation when outcome specifications are missing, preventing attempt denominator skew
    results.push({
      key: 'METRIC_VERIFICATION_RATE',
      name: 'Delayed Verification Pass Rate',
      definitionVersion: manifest.measurementDefinitionVersion,
      status: 'NOT_AVAILABLE',
      value: null,
      numerator: null,
      denominator: 0,
      excludedCount: excludedSubjectCount,
      missingCount: 0,
      missingBreakdown: createEmptyBreakdown(),
      unit: 'PERCENT',
      interpretationBoundary: 'Outcome specifications not configured for run. Calculation omitted to prevent unverified attempt denominators.',
    });
  }

  // 4. Metric: Held-out Transfer Score (18-A1, R18-02)
  const heldOutSpecs = (inputs.outcomeSpecifications ?? []).filter((s) => s.purpose === 'OUTCOME');
  if (heldOutSpecs.length > 0) {
    const transferBreakdown = createEmptyBreakdown();
    let heldOutValidCount = 0;
    let heldOutScoreSum = 0;
    let heldOutExpectedCount = 0;

    for (const unit of analysisUnits) {
      for (const spec of heldOutSpecs) {
        heldOutExpectedCount++;
        const matchingRecords = evidenceRecords
          .filter((record) =>
            record.subjectId === unit.subjectId &&
            matchesUnit(unit.subjectId, unit.goalPlanId, unit.requirementVersion, record.goalPlanId, record.requirementVersion) &&
            record.purpose === 'OUTCOME' &&
            !record.exclusionReason &&
            (spec.claimKey === record.claimOrCriterionKey || spec.targetItemOrTaskKey === record.provenance.sourceId) &&
            record.definitionVersion === spec.rubricOrItemVersion,
          )
          .sort((a, b) => new Date(a.observedAt).getTime() - new Date(b.observedAt).getTime());
        const firstValid = matchingRecords.find((record) => {
          const observedAt = new Date(record.observedAt).getTime();
          return !Number.isNaN(observedAt) && observedAt <= cutoffTime && typeof record.scoreEarned === 'number';
        });

        if (!firstValid) {
          transferBreakdown.MISSING_AFTER_WINDOW++;
          continue;
        }

        heldOutValidCount++;
        transferBreakdown.OBSERVED_VALID++;
        heldOutScoreSum += firstValid.scoreEarned as number;
      }
    }

    results.push({
      key: 'METRIC_HELDOUT_TRANSFER',
      name: 'Held-out Transfer Mean Score',
      definitionVersion: manifest.measurementDefinitionVersion,
      status: heldOutValidCount > 0 ? 'AVAILABLE' : 'NOT_AVAILABLE',
      value: heldOutValidCount > 0 ? Math.round((heldOutScoreSum / heldOutValidCount) * 100) / 100 : null,
      numerator: heldOutScoreSum,
      denominator: heldOutValidCount,
      excludedCount: excludedSubjectCount,
      missingCount: heldOutExpectedCount - heldOutValidCount,
      missingBreakdown: transferBreakdown,
      unit: 'SCORE_POINTS',
      interpretationBoundary: 'Assesses held-out task transfer. Training scores are strictly segregated and never substituted.',
    });
  } else {
    results.push({
      key: 'METRIC_HELDOUT_TRANSFER',
      name: 'Held-out Transfer Mean Score',
      definitionVersion: manifest.measurementDefinitionVersion,
      status: 'NOT_AVAILABLE',
      value: null,
      numerator: null,
      denominator: 0,
      excludedCount: excludedSubjectCount,
      missingCount: 0,
      missingBreakdown: createEmptyBreakdown(),
      unit: 'SCORE_POINTS',
      interpretationBoundary: 'Outcome specifications for held-out tasks not configured for run.',
    });
  }

  // 5. Metric: Reviewer Effort & Workload (Finding 12 & R18-06: strictly filter by evaluated population class)
  const eligiblePracticalSubmissionIds = new Set(
    evidenceRecords
      .filter((r) => r.producer === 'PRACTICAL' && eligibleSubjectIds.has(r.subjectId) && !r.exclusionReason)
      .map((r) => r.evidenceId),
  );
  const practicalReviewsCount = eligiblePracticalSubmissionIds.size;

  const reviewerIntervals = effortIntervals.filter(
    (i) => i.actorRole === 'REVIEWER' && eligiblePracticalSubmissionIds.has(i.targetId),
  );
  const totalReviewerSeconds = coalesceActiveSeconds(reviewerIntervals);
  const totalReviewerMinutes = Math.round((totalReviewerSeconds / 60) * 10) / 10;
  const meanReviewerMinutes = practicalReviewsCount > 0
    ? Math.round((totalReviewerMinutes / practicalReviewsCount) * 10) / 10
    : null;

  results.push({
    key: 'METRIC_REVIEWER_EFFORT',
    name: 'Mean Reviewer Effort per Submission (Minutes)',
    definitionVersion: manifest.measurementDefinitionVersion,
    status: reviewerIntervals.length > 0 && practicalReviewsCount > 0 ? 'AVAILABLE' : 'NOT_INSTRUMENTED',
    value: meanReviewerMinutes,
    numerator: totalReviewerMinutes,
    denominator: practicalReviewsCount,
    excludedCount: 0,
    missingCount: 0,
    missingBreakdown: createEmptyBreakdown(),
    unit: 'MINUTES',
    interpretationBoundary: 'Mean active reviewer grading time per practical submission. Does not include queue idle latency.',
  });

  return results;
}
