import { describe, expect, it } from 'vitest';
import { computeLearningMetrics } from '../../src/modules/measurement/metrics.js';
import type {
  MeasurementRunManifest,
  MeasurementPopulationManifest,
  MeasurementEvidenceRecord,
  MeasurementEffortInterval,
} from '@lms/types';

describe('Measurement Metrics & Missingness (P17-04)', () => {
  const baseManifest: MeasurementRunManifest = {
    runId: 'run-test-01',
    environmentAlias: 'test-env',
    sourceRevision: 'rev-01',
    contentVersion: 'pack-v4',
    policyVersion: 'goal-v1',
    measurementDefinitionVersion: '1.0.0',
    cutoffAt: '2026-09-09T12:00:00.000Z',
    createdAt: '2026-09-09T12:05:00.000Z',
  };

  const population: MeasurementPopulationManifest = {
    manifestVersion: '1.0.0',
    runId: 'run-test-01',
    subjects: [
      { subjectId: 'subj-01', userId: 'user-01', populationClass: 'MAIN_STUDY', goalPlanIds: ['gp-01'] },
      { subjectId: 'subj-02', userId: 'user-02', populationClass: 'MAIN_STUDY', goalPlanIds: ['gp-02'] },
      { subjectId: 'subj-fixture', userId: 'user-fix', populationClass: 'FIXTURE', goalPlanIds: ['gp-fix'] },
      { subjectId: 'subj-unclass', userId: 'user-unc', populationClass: 'UNCLASSIFIED', goalPlanIds: ['gp-unc'] },
    ],
  };

  it('strictly isolates FIXTURE and UNCLASSIFIED subjects from the outcome denominator', () => {
    const results = computeLearningMetrics({
      manifest: baseManifest,
      population,
      evidenceRecords: [],
      effortIntervals: [],
      journeyEvents: [],
    });

    const journeyMetric = results.find((r) => r.key === 'METRIC_JOURNEY_COVERAGE');
    expect(journeyMetric).toBeDefined();
    expect(journeyMetric?.denominator).toBe(2); // Only subj-01 and subj-02
    expect(journeyMetric?.excludedCount).toBe(2); // subj-fixture & subj-unclass
  });

  it('classifies delayed verification records by window boundaries and snapshot provenance', () => {
    const testPopulation: MeasurementPopulationManifest = {
      ...population,
      subjects: [
        ...population.subjects,
        { subjectId: 'subj-03', userId: 'user-03', populationClass: 'MAIN_STUDY', goalPlanIds: ['gp-03'] },
      ],
    };

    const evidenceRecords: MeasurementEvidenceRecord[] = [
      {
        evidenceId: 'ev-1',
        subjectId: 'subj-01',
        producer: 'RETRIEVAL',
        purpose: 'DELAYED_RECALL',
        claimOrCriterionKey: 'RETRY_MENTAL_MODEL',
        definitionVersion: 'v1',
        observedAt: '2026-09-08T10:00:00.000Z',
        isPassed: true,
        scoreEarned: 100,
        totalPoints: 100,
        provenance: {
          sourceId: 'item-1',
          sourceType: 'SPACED_REVIEW_ITEM',
          version: 'v1',
          dueAtSnapshot: '2026-09-07T00:00:00.000Z', // dueAt <= observedAt -> OBSERVED_VALID
        },
      },
      {
        evidenceId: 'ev-2',
        subjectId: 'subj-02',
        producer: 'RETRIEVAL',
        purpose: 'DELAYED_RECALL',
        claimOrCriterionKey: 'RETRY_MENTAL_MODEL',
        definitionVersion: 'v1',
        observedAt: '2026-09-05T10:00:00.000Z',
        isPassed: false,
        scoreEarned: 0,
        totalPoints: 100,
        provenance: {
          sourceId: 'item-2',
          sourceType: 'SPACED_REVIEW_ITEM',
          version: 'v1',
          dueAtSnapshot: '2026-09-08T00:00:00.000Z', // dueAt > observedAt -> WINDOW_NOT_OPEN
        },
      },
      {
        evidenceId: 'ev-3',
        subjectId: 'subj-03',
        producer: 'RETRIEVAL',
        purpose: 'DELAYED_RECALL',
        claimOrCriterionKey: 'RETRY_MENTAL_MODEL',
        definitionVersion: 'v1',
        observedAt: '2026-09-08T11:00:00.000Z',
        isPassed: true,
        scoreEarned: 100,
        totalPoints: 100,
        provenance: {
          sourceId: 'item-3',
          sourceType: 'SPACED_REVIEW_ITEM',
          version: 'v1',
          dueAtSnapshot: null, // missing snapshot -> INVALID_PROVENANCE
        },
      },
    ];

    const results = computeLearningMetrics({
      manifest: baseManifest,
      population: testPopulation,
      evidenceRecords,
      effortIntervals: [],
      journeyEvents: [],
      outcomeSpecifications: [
        {
          specificationId: 'spec-delayed-1',
          claimKey: 'RETRY_MENTAL_MODEL',
          targetItemOrTaskKey: 'item-1',
          rubricOrItemVersion: 'v1',
          purpose: 'DELAYED_RECALL',
          eligibilityRules: { minWindowDays: 0, requiresDemonstratedPrior: false },
        },
      ],
    });

    const retentionMetric = results.find((r) => r.key === 'METRIC_VERIFICATION_RATE');
    expect(retentionMetric).toBeDefined();
    expect(retentionMetric?.denominator).toBe(1); // Only 1 valid in-window record
    expect(retentionMetric?.numerator).toBe(1);
    expect(retentionMetric?.value).toBe(100);
    expect(retentionMetric?.missingBreakdown.OBSERVED_VALID).toBe(1);
    expect(retentionMetric?.missingBreakdown.WINDOW_NOT_OPEN).toBe(1);
    expect(retentionMetric?.missingBreakdown.INVALID_PROVENANCE).toBe(1);
  });

  it('keeps held-out outcome scores segregated from training scores', () => {
    const evidenceRecords: MeasurementEvidenceRecord[] = [
      {
        evidenceId: 'ev-training',
        subjectId: 'subj-01',
        producer: 'RETRIEVAL',
        purpose: 'TRAINING',
        claimOrCriterionKey: 'RETRY_MENTAL_MODEL',
        definitionVersion: 'v1',
        observedAt: '2026-09-08T10:00:00.000Z',
        isPassed: true,
        scoreEarned: 100,
        totalPoints: 100,
        provenance: { sourceId: 't-1', sourceType: 'SPACED_REVIEW_ITEM', version: 'v1' },
      },
      {
        evidenceId: 'ev-heldout',
        subjectId: 'subj-01',
        producer: 'RETRIEVAL',
        purpose: 'OUTCOME',
        claimOrCriterionKey: 'TRANSFER_PROBLEM_01',
        definitionVersion: 'v1',
        observedAt: '2026-09-08T10:30:00.000Z',
        isPassed: true,
        scoreEarned: 85,
        totalPoints: 100,
        provenance: { sourceId: 'h-1', sourceType: 'SPACED_REVIEW_ITEM', version: 'v1' },
      },
    ];

    const results = computeLearningMetrics({
      manifest: baseManifest,
      population,
      evidenceRecords,
      effortIntervals: [],
      journeyEvents: [],
      outcomeSpecifications: [
        {
          specificationId: 'spec-heldout-01',
          claimKey: 'TRANSFER_PROBLEM_01',
          targetItemOrTaskKey: 'h-1',
          rubricOrItemVersion: 'v1',
          purpose: 'OUTCOME',
          eligibilityRules: { minWindowDays: 0, requiresDemonstratedPrior: false },
        },
      ],
    });

    const transferMetric = results.find((r) => r.key === 'METRIC_HELDOUT_TRANSFER');
    expect(transferMetric).toBeDefined();
    expect(transferMetric?.denominator).toBe(1);
    expect(transferMetric?.value).toBe(85); // Only ev-heldout counted, ev-training segregated
  });
});
