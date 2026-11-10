import { describe, expect, it } from 'vitest';
import {
  auditRetrievalExperiment,
  calculateDoubleScoreMetrics,
  calculateIccAbsoluteAgreement,
  compareSupportGuardrail,
  compareDay28Recall,
} from '../../src/modules/measurement/pilot-study.js';

describe('pilot study metrics', () => {
  it('calculates ICC(2,1) for absolute agreement', () => {
    expect(calculateIccAbsoluteAgreement([{ scores: [80, 80] }, { scores: [90, 90] }])).toBe(1);
  });

  it('keeps double-score calibration unavailable below the pre-registered sample size', () => {
    const result = calculateDoubleScoreMetrics([{ scores: [80, 80] }, { scores: [90, 90] }]);

    expect(result).toMatchObject({ status: 'NOT_AVAILABLE', sampleSize: 2, minimumSampleSize: 30, reason: 'requires at least 30 independently double-scored submissions' });
  });

  it('passes double-score calibration only with 30 valid independent pairs and both thresholds', () => {
    const records = Array.from({ length: 30 }, (_, index) => ({ scores: [80 + (index % 10), 81 + (index % 10)] }));
    const result = calculateDoubleScoreMetrics(records);

    expect(result).toMatchObject({ status: 'PASS', sampleSize: 30, passFailAgreementPercent: 100 });
    expect(result.icc).toBeGreaterThanOrEqual(0.75);
  });

  it('compares real day-28 delayed-recall outcomes by assigned arm', () => {
    const capturedAt = new Date('2026-09-05T00:00:00.000Z');
    const assignedAt = new Date('2026-08-01T00:00:00.000Z');
    const observationAt = new Date('2026-08-29T00:00:00.000Z');
    const assignments = [
      ...Array.from({ length: 5 }, (_, index) => ({ arm: 'TREATMENT', assignedAt, attempts: [{ attemptType: 'DELAYED_RECALL', isCorrect: index < 4, reviewedAt: observationAt }] })),
      ...Array.from({ length: 5 }, (_, index) => ({ arm: 'CONTROL', assignedAt, attempts: [{ attemptType: 'DELAYED_RECALL', isCorrect: index < 2, reviewedAt: observationAt }] })),
    ];

    expect(compareDay28Recall(assignments, capturedAt)).toMatchObject({
      status: 'PASS',
      observationWindowDays: 28,
      treatment: { sampleSize: 5, correctRatePercent: 80 },
      control: { sampleSize: 5, correctRatePercent: 40 },
      liftPercentagePoints: 40,
    });
  });

  it('does not turn missing day-28 outcomes into a pass', () => {
    const capturedAt = new Date('2026-09-05T00:00:00.000Z');
    const assignedAt = new Date('2026-08-01T00:00:00.000Z');

    expect(compareDay28Recall([{ arm: 'TREATMENT', assignedAt, attempts: [] }], capturedAt)).toMatchObject({
      status: 'NOT_AVAILABLE',
      assignedCount: 1,
      eligibleCount: 1,
      completedOutcomeCount: 0,
    });
  });

  it('requires balanced, uncontaminated and server-graded retrieval assignments', () => {
    const assignments = ['TREATMENT', 'TREATMENT', 'CONTROL', 'CONTROL'].map((arm, index) => ({
      userId: `user-${index}`,
      arm,
      itemUserId: `user-${index}`,
      itemCohortId: `cohort-${index}`,
      cohortId: `cohort-${index}`,
      attempts: [{ userId: `user-${index}`, serverGraded: true, graderVersion: 'deterministic-v1' }],
    }));

    expect(auditRetrievalExperiment(assignments)).toMatchObject({
      status: 'PASS',
      assignmentCount: 4,
      armCounts: { TREATMENT: 2, CONTROL: 2 },
      contaminationCount: 0,
      nonServerGradedAttemptCount: 0,
    });

    expect(auditRetrievalExperiment([
      { ...assignments[0], itemUserId: 'other-user' },
      ...assignments.slice(1),
    ])).toMatchObject({ status: 'FAIL', contaminationCount: 1 });
  });

  it('evaluates support incident increase against the five-per-100 guardrail', () => {
    expect(compareSupportGuardrail({ baselineIncidents: 2, baselineActivated: 100, pilotIncidents: 7, pilotActivated: 100 })).toMatchObject({
      status: 'PASS',
      deltaPer100Activated: 5,
    });
    expect(compareSupportGuardrail({ baselineIncidents: 2, baselineActivated: 100, pilotIncidents: 8, pilotActivated: 100 })).toMatchObject({
      status: 'FAIL',
      deltaPer100Activated: 6,
    });
    expect(compareSupportGuardrail({ baselineIncidents: 0, baselineActivated: 0, pilotIncidents: 0, pilotActivated: 0 })).toMatchObject({
      status: 'NOT_AVAILABLE',
      deltaPer100Activated: null,
    });
  });
});
