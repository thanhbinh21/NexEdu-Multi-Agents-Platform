import { describe, expect, it } from 'vitest';
import { computeLearningMetrics } from '../../src/modules/measurement/metrics.js';
import type {
  MeasurementRunManifest,
  MeasurementPopulationManifest,
  MeasurementEvidenceRecord,
  MeasurementEffortInterval,
  MeasurementOutcomeSpecification,
} from '@lms/types';

describe('18-A1: Analysis Context & Outcome Contract Lock (R18-02, R18-03)', () => {
  const manifest: MeasurementRunManifest = {
    runId: 'context-lock-run',
    environmentAlias: 'test',
    sourceRevision: 'HEAD',
    contentVersion: 'pack-v4',
    policyVersion: 'goal-v1',
    measurementDefinitionVersion: '1.0.0',
    cutoffAt: '2026-09-09T12:00:00.000Z',
    createdAt: '2026-09-09T12:05:00.000Z',
  };

  const population: MeasurementPopulationManifest = {
    manifestVersion: '1.0.0',
    runId: 'context-lock-run',
    subjects: [
      {
        subjectId: 'subj-1',
        userId: 'user-1',
        populationClass: 'MAIN_STUDY',
        goalPlanIds: ['gp-goal-v1', 'gp-goal-v2'], // Same learner, two requirement versions
      },
    ],
  };

  it('isolates evidence strictly by (subjectId × goalPlanId × requirementVersion)', () => {
    // Evidence created under gp-goal-v1 (req-v1)
    const evidenceRecords: MeasurementEvidenceRecord[] = [
      {
        evidenceId: 'ev-1',
        subjectId: 'subj-1',
        goalPlanId: 'gp-goal-v1',
        requirementVersion: 'req-v1',
        producer: 'RETRIEVAL',
        purpose: 'DELAYED_RECALL',
        claimOrCriterionKey: 'SKILL_RETRY',
        definitionVersion: 'v1',
        observedAt: '2026-09-08T10:00:00.000Z',
        isPassed: true,
        scoreEarned: 100,
        provenance: {
          sourceId: 'item-1',
          sourceType: 'SPACED_REVIEW_ITEM',
          version: 'v1',
          dueAtSnapshot: '2026-09-07T00:00:00.000Z',
        },
      },
      // Evidence without goal plan context
      {
        evidenceId: 'ev-unlinked',
        subjectId: 'subj-1',
        goalPlanId: null,
        requirementVersion: null,
        exclusionReason: 'UNLINKED_GOAL_CONTEXT',
        producer: 'RETRIEVAL',
        purpose: 'DELAYED_RECALL',
        claimOrCriterionKey: 'SKILL_RETRY',
        definitionVersion: 'v1',
        observedAt: '2026-09-08T11:00:00.000Z',
        isPassed: true,
        scoreEarned: 100,
        provenance: { sourceId: 'item-2', sourceType: 'SPACED_REVIEW_ITEM', version: 'v1' },
      },
    ];

    const journeyEvents = [
      {
        eventId: 'evt-1',
        subjectId: 'subj-1',
        goalPlanId: 'gp-goal-v1',
        eventType: 'GOAL_SELECTED',
        occurredAt: '2026-09-08T08:00:00.000Z',
      },
      {
        eventId: 'evt-2',
        subjectId: 'subj-1',
        goalPlanId: 'gp-goal-v1',
        eventType: 'FIRST_PRACTICE_SUBMITTED',
        occurredAt: '2026-09-08T09:00:00.000Z',
      },
    ];

    const results = computeLearningMetrics({
      manifest,
      population,
      evidenceRecords,
      effortIntervals: [],
      journeyEvents,
      targetPopulationClass: 'MAIN_STUDY',
    });

    const coverage = results.find((r) => r.key === 'METRIC_JOURNEY_COVERAGE');
    // There are 2 analysis units (gp-goal-v1 and gp-goal-v2).
    // Only gp-goal-v1 has full loop completed. gp-goal-v2 has 0 steps.
    expect(coverage?.denominator).toBe(2);
    expect(coverage?.numerator).toBe(1);
    expect(coverage?.value).toBe(50);
  });

  it('reports NOT_AVAILABLE for outcome metrics when outcomeSpecifications are not configured in bundle', () => {
    // Calling report without outcomeSpecifications should return NOT_AVAILABLE
    const results = computeLearningMetrics({
      manifest,
      population,
      evidenceRecords: [],
      effortIntervals: [],
      journeyEvents: [],
      targetPopulationClass: 'MAIN_STUDY',
      // outcomeSpecifications is omitted
    });

    const verificationMetric = results.find((r) => r.key === 'METRIC_VERIFICATION_RATE');
    expect(verificationMetric?.status).toBe('NOT_AVAILABLE');
    expect(verificationMetric?.value).toBeNull();
  });
});
