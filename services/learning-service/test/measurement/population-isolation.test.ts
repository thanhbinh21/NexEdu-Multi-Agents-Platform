import { describe, expect, it } from 'vitest';
import { computeLearningMetrics } from '../../src/modules/measurement/metrics.js';
import { generateMarkdownReport } from '../../src/modules/measurement/report.js';
import type {
  MeasurementRunManifest,
  MeasurementPopulationManifest,
  MeasurementEvidenceRecord,
  MeasurementEffortInterval,
} from '@lms/types';

describe('18-A1: Population & Context Isolation (M17-01, M17-02)', () => {
  const baseManifest: MeasurementRunManifest = {
    runId: 'isolation-run-1',
    environmentAlias: 'test',
    sourceRevision: 'HEAD',
    contentVersion: 'pack-v4',
    policyVersion: 'goal-v1',
    measurementDefinitionVersion: '1.0.0',
    cutoffAt: '2026-09-09T12:00:00.000Z',
    createdAt: '2026-09-09T12:05:00.000Z',
  };

  const mixedPopulation: MeasurementPopulationManifest = {
    manifestVersion: '1.0.0',
    runId: 'isolation-run-1',
    subjects: [
      { subjectId: 'subj-main-1', userId: 'user-1', populationClass: 'MAIN_STUDY', goalPlanIds: ['gp-main-1'] },
      { subjectId: 'subj-main-2', userId: 'user-2', populationClass: 'MAIN_STUDY', goalPlanIds: ['gp-main-2'] },
      { subjectId: 'subj-form-1', userId: 'user-3', populationClass: 'FORMATIVE', goalPlanIds: ['gp-form-1'] },
      { subjectId: 'subj-fix-1', userId: 'user-4', populationClass: 'FIXTURE', goalPlanIds: ['gp-fix-1'] },
    ],
  };

  it('computes metrics strictly for a single population class without mixing denominators', () => {
    // Run for MAIN_STUDY
    const mainResults = computeLearningMetrics({
      manifest: baseManifest,
      population: mixedPopulation,
      evidenceRecords: [],
      effortIntervals: [],
      journeyEvents: [],
      targetPopulationClass: 'MAIN_STUDY',
    });

    const mainCoverage = mainResults.find((r) => r.key === 'METRIC_JOURNEY_COVERAGE');
    expect(mainCoverage?.denominator).toBe(2); // Only subj-main-1 and subj-main-2
    expect(mainCoverage?.excludedCount).toBe(2); // Formative (1) + Fixture (1)

    // Run for FORMATIVE
    const formResults = computeLearningMetrics({
      manifest: baseManifest,
      population: mixedPopulation,
      evidenceRecords: [],
      effortIntervals: [],
      journeyEvents: [],
      targetPopulationClass: 'FORMATIVE',
    });

    const formCoverage = formResults.find((r) => r.key === 'METRIC_JOURNEY_COVERAGE');
    expect(formCoverage?.denominator).toBe(1); // Only subj-form-1
    expect(formCoverage?.excludedCount).toBe(3); // Main (2) + Fixture (1)
  });

  it('labels FIXTURE reports with mandatory SYNTHETIC — INSTRUMENTATION ONLY notice', () => {
    const fixResults = computeLearningMetrics({
      manifest: baseManifest,
      population: mixedPopulation,
      evidenceRecords: [],
      effortIntervals: [],
      journeyEvents: [],
      targetPopulationClass: 'FIXTURE',
    });

    const md = generateMarkdownReport(baseManifest, fixResults, 'FIXTURE');
    expect(md).toContain('SYNTHETIC — INSTRUMENTATION ONLY');
    expect(md).toContain('FIXTURE');
  });

  it('isolates analysis units by (subjectId × goalPlanId × requirementVersion) so multi-goal actions are not conflated', () => {
    const multiGoalPopulation: MeasurementPopulationManifest = {
      manifestVersion: '1.0.0',
      runId: 'isolation-run-1',
      subjects: [
        {
          subjectId: 'subj-learner-multi',
          userId: 'user-multi',
          populationClass: 'MAIN_STUDY',
          goalPlanIds: ['gp-goal-A', 'gp-goal-B'],
        },
      ],
    };

    // User completed GOAL_SELECTED on Goal A, but completed PRACTICE and RETRIEVAL on Goal B
    // In M17-02, these were combined into one completed journey for subj-learner-multi!
    // With unit of analysis (subjectId × goalPlanId), neither Goal A nor Goal B has completed the full loop.
    const journeyEvents = [
      {
        eventId: 'evt-1',
        subjectId: 'subj-learner-multi',
        goalPlanId: 'gp-goal-A',
        eventType: 'GOAL_SELECTED',
        occurredAt: '2026-09-08T10:00:00.000Z',
      },
      {
        eventId: 'evt-2',
        subjectId: 'subj-learner-multi',
        goalPlanId: 'gp-goal-B',
        eventType: 'FIRST_PRACTICE_SUBMITTED',
        occurredAt: '2026-09-08T11:00:00.000Z',
      },
    ];

    const evidenceRecords: MeasurementEvidenceRecord[] = [
      {
        evidenceId: 'ev-retrieval-B',
        subjectId: 'subj-learner-multi',
        goalPlanId: 'gp-goal-B',
        requirementVersion: 'req-v1',
        producer: 'RETRIEVAL',
        purpose: 'DELAYED_RECALL',
        claimOrCriterionKey: 'SKILL_B',
        definitionVersion: 'v1',
        observedAt: '2026-09-08T12:00:00.000Z',
        isPassed: true,
        scoreEarned: 100,
        provenance: {
          sourceId: 'item-b',
          sourceType: 'SPACED_REVIEW_ITEM',
          version: 'v1',
          dueAtSnapshot: '2026-09-08T10:00:00.000Z',
        },
      },
    ];

    const results = computeLearningMetrics({
      manifest: baseManifest,
      population: multiGoalPopulation,
      evidenceRecords,
      effortIntervals: [],
      journeyEvents,
      targetPopulationClass: 'MAIN_STUDY',
    });

    const coverage = results.find((r) => r.key === 'METRIC_JOURNEY_COVERAGE');
    // Neither goal A (missing practice + retrieval) nor goal B (missing goal selection) is completed!
    // Therefore completed count must be 0!
    expect(coverage?.numerator).toBe(0);
    expect(coverage?.value).toBe(0);
  });
});
