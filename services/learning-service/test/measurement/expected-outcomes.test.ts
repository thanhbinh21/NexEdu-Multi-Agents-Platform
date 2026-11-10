import { describe, expect, it } from 'vitest';
import { computeLearningMetrics } from '../../src/modules/measurement/metrics.js';
import type {
  MeasurementRunManifest,
  MeasurementPopulationManifest,
  MeasurementEvidenceRecord,
  MeasurementOutcomeSpecification,
} from '@lms/types';

describe('18-A4: Expected Outcomes, Windows & Missingness (M17-06)', () => {
  const baseManifest: MeasurementRunManifest = {
    runId: 'outcome-window-run',
    environmentAlias: 'test',
    sourceRevision: 'HEAD',
    contentVersion: 'pack-v4',
    policyVersion: 'goal-v1',
    measurementDefinitionVersion: '1.0.0',
    cutoffAt: '2026-09-20T12:00:00.000Z', // 15 days after start
    createdAt: '2026-09-20T12:05:00.000Z',
  };

  const population: MeasurementPopulationManifest = {
    manifestVersion: '1.0.0',
    runId: 'outcome-window-run',
    subjects: [
      // Learner 1: Took delayed recall in window and passed
      { subjectId: 'subj-1', userId: 'user-1', populationClass: 'MAIN_STUDY', goalPlanIds: ['gp-1'] },
      // Learner 2: Reached window, but NEVER attempted! In M17-06, this learner vanished from denominator!
      { subjectId: 'subj-2', userId: 'user-2', populationClass: 'MAIN_STUDY', goalPlanIds: ['gp-2'] },
      // Learner 3: Window has not opened yet (started yesterday)
      { subjectId: 'subj-3', userId: 'user-3', populationClass: 'MAIN_STUDY', goalPlanIds: ['gp-3'] },
    ],
  };

  const outcomeSpecifications: MeasurementOutcomeSpecification[] = [
    {
      specificationId: 'spec-delayed-retention',
      claimKey: 'RETRY_MENTAL_MODEL',
      targetItemOrTaskKey: 'item-delayed-01',
      rubricOrItemVersion: 'v1',
      purpose: 'DELAYED_RECALL',
      eligibilityRules: {
        minWindowDays: 7,
        maxWindowDays: 14,
        requiresDemonstratedPrior: true,
      },
    },
  ];

  it('keeps expected learners in outcome ledger even if they submitted no attempt', () => {
    // Learner 1 practiced on Sept 1, due on Sept 8 (window 7-14 days: Sept 8 - Sept 15)
    // Cutoff is Sept 20 -> Window is closed!
    // Learner 1 answered on Sept 9 -> OBSERVED_VALID (Passed)
    // Learner 2 practiced on Sept 1, due on Sept 8. Cutoff is Sept 20 -> MISSING_AFTER_WINDOW!
    // Learner 3 practiced on Sept 18, due on Sept 25. Cutoff is Sept 20 -> WINDOW_NOT_OPEN!

    const journeyEvents = [
      {
        eventId: 'j-1',
        subjectId: 'subj-1',
        goalPlanId: 'gp-1',
        eventType: 'FIRST_PRACTICE_SUBMITTED',
        occurredAt: '2026-09-01T10:00:00.000Z',
      },
      {
        eventId: 'j-2',
        subjectId: 'subj-2',
        goalPlanId: 'gp-2',
        eventType: 'FIRST_PRACTICE_SUBMITTED',
        occurredAt: '2026-09-01T10:00:00.000Z',
      },
      {
        eventId: 'j-3',
        subjectId: 'subj-3',
        goalPlanId: 'gp-3',
        eventType: 'FIRST_PRACTICE_SUBMITTED',
        occurredAt: '2026-09-18T10:00:00.000Z',
      },
    ];

    const evidenceRecords: MeasurementEvidenceRecord[] = [
      {
        evidenceId: 'ev-1',
        subjectId: 'subj-1',
        goalPlanId: 'gp-1',
        producer: 'RETRIEVAL',
        purpose: 'DELAYED_RECALL',
        claimOrCriterionKey: 'RETRY_MENTAL_MODEL',
        definitionVersion: 'v1',
        observedAt: '2026-09-09T10:00:00.000Z',
        isPassed: true,
        scoreEarned: 100,
        provenance: {
          sourceId: 'item-delayed-01',
          sourceType: 'SPACED_REVIEW_ITEM',
          version: 'v1',
          dueAtSnapshot: '2026-09-08T10:00:00.000Z',
        },
      },
    ];

    const results = computeLearningMetrics({
      manifest: baseManifest,
      population,
      evidenceRecords,
      effortIntervals: [],
      journeyEvents,
      targetPopulationClass: 'MAIN_STUDY',
      outcomeSpecifications,
    });

    const verificationMetric = results.find((r) => r.key === 'METRIC_VERIFICATION_RATE');
    expect(verificationMetric).toBeDefined();

    // 1 observed valid (subj-1)
    expect(verificationMetric?.missingBreakdown.OBSERVED_VALID).toBe(1);
    // 1 missing after window (subj-2, who never submitted!)
    expect(verificationMetric?.missingBreakdown.MISSING_AFTER_WINDOW).toBe(1);
    // 1 window not open (subj-3)
    expect(verificationMetric?.missingBreakdown.WINDOW_NOT_OPEN).toBe(1);

    // Numerator is 1 (passed). Valid denominator is 1.
    expect(verificationMetric?.numerator).toBe(1);
    expect(verificationMetric?.denominator).toBe(1);
    expect(verificationMetric?.value).toBe(100);

    // Missing count reports 2 subjects who have not passed validly in window
    expect(verificationMetric?.missingCount).toBe(2);
  });

  it('selects the first valid attempt in window rather than highest score when repeated attempts exist', () => {
    const evidenceRecords: MeasurementEvidenceRecord[] = [
      // First attempt in window: Failed (score 40)
      {
        evidenceId: 'ev-first',
        subjectId: 'subj-1',
        goalPlanId: 'gp-1',
        producer: 'RETRIEVAL',
        purpose: 'DELAYED_RECALL',
        claimOrCriterionKey: 'RETRY_MENTAL_MODEL',
        definitionVersion: 'v1',
        observedAt: '2026-09-09T10:00:00.000Z',
        isPassed: false,
        scoreEarned: 40,
        provenance: {
          sourceId: 'item-delayed-01',
          sourceType: 'SPACED_REVIEW_ITEM',
          version: 'v1',
          dueAtSnapshot: '2026-09-08T10:00:00.000Z',
        },
      },
      // Second attempt in window: Retried and Passed (score 100)
      {
        evidenceId: 'ev-retry',
        subjectId: 'subj-1',
        goalPlanId: 'gp-1',
        producer: 'RETRIEVAL',
        purpose: 'DELAYED_RECALL',
        claimOrCriterionKey: 'RETRY_MENTAL_MODEL',
        definitionVersion: 'v1',
        observedAt: '2026-09-09T11:00:00.000Z',
        isPassed: true,
        scoreEarned: 100,
        provenance: {
          sourceId: 'item-delayed-01',
          sourceType: 'SPACED_REVIEW_ITEM',
          version: 'v1',
          dueAtSnapshot: '2026-09-08T10:00:00.000Z',
        },
      },
    ];

    const results = computeLearningMetrics({
      manifest: baseManifest,
      population: {
        ...population,
        subjects: [population.subjects[0]],
      },
      evidenceRecords,
      effortIntervals: [],
      journeyEvents: [],
      targetPopulationClass: 'MAIN_STUDY',
      outcomeSpecifications,
    });

    const verificationMetric = results.find((r) => r.key === 'METRIC_VERIFICATION_RATE');
    // First attempt in window was FALSE (not 100% pass!)
    expect(verificationMetric?.numerator).toBe(0);
    expect(verificationMetric?.denominator).toBe(1);
    expect(verificationMetric?.value).toBe(0);
  });
});
