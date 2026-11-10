import { describe, expect, it } from 'vitest';
import { computeLearningMetrics } from '../../src/modules/measurement/metrics.js';
import type {
  MeasurementRunManifest,
  MeasurementPopulationManifest,
  MeasurementEvidenceRecord,
  MeasurementEffortInterval,
  MeasurementOutcomeSpecification,
} from '@lms/types';

describe('18-A4: Metric Formulas, Missingness & Stage Definitions (R18-02, R18-06)', () => {
  const manifest: MeasurementRunManifest = {
    runId: 'metric-audit-run',
    environmentAlias: 'test',
    sourceRevision: 'HEAD',
    contentVersion: 'pack-v4',
    policyVersion: 'goal-v1',
    measurementDefinitionVersion: '1.0.0',
    cutoffAt: '2026-09-20T12:00:00.000Z',
    createdAt: '2026-09-20T12:05:00.000Z',
  };

  const population: MeasurementPopulationManifest = {
    manifestVersion: '1.0.0',
    runId: 'metric-audit-run',
    subjects: [
      { subjectId: 'subj-active', userId: 'user-active', populationClass: 'MAIN_STUDY', goalPlanIds: ['gp-active'] },
      { subjectId: 'subj-silent', userId: 'user-silent', populationClass: 'MAIN_STUDY', goalPlanIds: ['gp-silent'] },
    ],
  };

  it('R18-06 check: does not mark unobserved learners as OBSERVED_VALID in effort breakdown', () => {
    // Only subj-active has an effort interval recorded (30 seconds)
    const effortIntervals: MeasurementEffortInterval[] = [
      {
        intervalId: 'eff-1',
        subjectId: 'subj-active',
        actorRole: 'LEARNER',
        targetType: 'UNIT',
        targetId: 'unit-1',
        startTime: '2026-09-15T10:00:00.000Z',
        endTime: '2026-09-15T10:00:30.000Z',
        estimatedActiveSeconds: 30,
        visibilityVerified: true,
        interactionVerified: true,
      },
    ];

    const results = computeLearningMetrics({
      manifest,
      population,
      evidenceRecords: [],
      effortIntervals,
      journeyEvents: [],
      targetPopulationClass: 'MAIN_STUDY',
    });

    const workload = results.find((r) => r.key === 'METRIC_LEARNING_WORKLOAD');
    expect(workload).toBeDefined();
    // Subj-active is observed valid (1)
    expect(workload?.missingBreakdown.OBSERVED_VALID).toBe(1);
    // Subj-silent is NOT_INSTRUMENTED (1), NOT marked observed valid!
    expect(workload?.missingBreakdown.NOT_INSTRUMENTED).toBe(1);
    expect(workload?.missingCount).toBe(1);
  });

  it('R18-06 check: journey coverage rejects TRAINING flashcard as full-loop verification stage', () => {
    const journeyEvents = [
      {
        eventId: 'j-1',
        subjectId: 'subj-active',
        goalPlanId: 'gp-active',
        eventType: 'GOAL_SELECTED',
        occurredAt: '2026-09-10T10:00:00.000Z',
      },
      {
        eventId: 'j-2',
        subjectId: 'subj-active',
        goalPlanId: 'gp-active',
        eventType: 'FIRST_PRACTICE_SUBMITTED',
        occurredAt: '2026-09-11T10:00:00.000Z',
      },
    ];

    // Only has a TRAINING flashcard attempt, NO delayed recall verification!
    const evidenceRecords: MeasurementEvidenceRecord[] = [
      {
        evidenceId: 'ev-train-only',
        subjectId: 'subj-active',
        goalPlanId: 'gp-active',
        producer: 'RETRIEVAL',
        purpose: 'TRAINING', // Training purpose should NOT satisfy full-loop verification!
        claimOrCriterionKey: 'SKILL_1',
        definitionVersion: 'v1',
        observedAt: '2026-09-12T10:00:00.000Z',
        isPassed: true,
        scoreEarned: 100,
        provenance: { sourceId: 'item-1', sourceType: 'SPACED_REVIEW_ITEM', version: 'v1' },
      },
    ];

    const results = computeLearningMetrics({
      manifest,
      population: { ...population, subjects: [population.subjects[0]] },
      evidenceRecords,
      effortIntervals: [],
      journeyEvents,
      targetPopulationClass: 'MAIN_STUDY',
    });

    const coverage = results.find((r) => r.key === 'METRIC_JOURNEY_COVERAGE');
    // Training flashcard does not complete the verification stage of the loop!
    expect(coverage?.numerator).toBe(0);
    expect(coverage?.missingBreakdown.WINDOW_INCOMPLETE).toBe(1);
  });

  it('R18-06 check: reviewer effort counts unique submissions belonging strictly to analyzed population', () => {
    const mixedPopulation: MeasurementPopulationManifest = {
      manifestVersion: '1.0.0',
      runId: 'metric-audit-run',
      subjects: [
        { subjectId: 'subj-main', userId: 'user-main', populationClass: 'MAIN_STUDY', goalPlanIds: ['gp-main'] },
        { subjectId: 'subj-form', userId: 'user-form', populationClass: 'FORMATIVE', goalPlanIds: ['gp-form'] },
      ],
    };

    const evidenceRecords: MeasurementEvidenceRecord[] = [
      // Practical submission for main study
      {
        evidenceId: 'sub-main-01',
        subjectId: 'subj-main',
        goalPlanId: 'gp-main',
        producer: 'PRACTICAL',
        purpose: 'TRAINING',
        claimOrCriterionKey: 'CRIT_1',
        definitionVersion: 'v1',
        observedAt: '2026-09-15T10:00:00.000Z',
        scoreEarned: 80,
        isPassed: true,
        provenance: { sourceId: 'task-1', sourceType: 'PRACTICAL_TASK', version: 'v1' },
      },
      // Practical submission for formative (must be excluded from MAIN_STUDY reviewer metrics!)
      {
        evidenceId: 'sub-form-01',
        subjectId: 'subj-form',
        goalPlanId: 'gp-form',
        producer: 'PRACTICAL',
        purpose: 'TRAINING',
        claimOrCriterionKey: 'CRIT_1',
        definitionVersion: 'v1',
        observedAt: '2026-09-15T10:00:00.000Z',
        scoreEarned: 70,
        isPassed: true,
        provenance: { sourceId: 'task-1', sourceType: 'PRACTICAL_TASK', version: 'v1' },
      },
    ];

    const effortIntervals: MeasurementEffortInterval[] = [
      {
        intervalId: 'eff-rev-main',
        subjectId: 'reviewer-1',
        actorRole: 'REVIEWER',
        targetType: 'PRACTICAL_REVIEW',
        targetId: 'sub-main-01',
        startTime: '2026-09-15T10:00:00.000Z',
        endTime: '2026-09-15T10:10:00.000Z', // 10 minutes on main submission
        estimatedActiveSeconds: 600,
        visibilityVerified: true,
        interactionVerified: true,
      },
      {
        intervalId: 'eff-rev-form',
        subjectId: 'reviewer-1',
        actorRole: 'REVIEWER',
        targetType: 'PRACTICAL_REVIEW',
        targetId: 'sub-form-01',
        startTime: '2026-09-15T11:00:00.000Z',
        endTime: '2026-09-15T11:15:00.000Z', // 15 minutes on formative submission
        estimatedActiveSeconds: 900,
        visibilityVerified: true,
        interactionVerified: true,
      },
    ];

    const results = computeLearningMetrics({
      manifest,
      population: mixedPopulation,
      evidenceRecords,
      effortIntervals,
      journeyEvents: [],
      targetPopulationClass: 'MAIN_STUDY',
    });

    const revEffort = results.find((r) => r.key === 'METRIC_REVIEWER_EFFORT');
    // For MAIN_STUDY, only 1 submission (sub-main-01) and 10 minutes should be counted!
    expect(revEffort?.denominator).toBe(1);
    expect(revEffort?.numerator).toBe(10);
    expect(revEffort?.value).toBe(10);
  });
});
