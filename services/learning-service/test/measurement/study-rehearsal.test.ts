import { describe, expect, it } from 'vitest';
import { projectGoalPath } from '@lms/types';
import { computeLearningMetrics } from '../../src/modules/measurement/metrics.js';
import { generateMarkdownReport } from '../../src/modules/measurement/report.js';
import type {
  MeasurementRunManifest,
  MeasurementPopulationManifest,
  MeasurementEvidenceRecord,
  MeasurementEffortInterval,
  MeasurementOutcomeSpecification,
} from '@lms/types';

describe('18-C: Technical Study Rehearsal (Intervention Mechanics & Independent Outcomes)', () => {
  const studyManifest: MeasurementRunManifest = {
    runId: 'study-rehearsal-run-01',
    environmentAlias: 'test',
    sourceRevision: 'HEAD',
    contentVersion: 'pack-v4',
    policyVersion: 'goal-v1',
    measurementDefinitionVersion: '1.0.0',
    cutoffAt: '2026-09-25T12:00:00.000Z',
    createdAt: '2026-09-25T12:05:00.000Z',
  };

  const outcomeSpecifications: MeasurementOutcomeSpecification[] = [
    {
      specificationId: 'spec-heldout-transfer',
      claimKey: 'RETRY_MENTAL_MODEL_TRANSFER',
      targetItemOrTaskKey: 'task-heldout-01',
      rubricOrItemVersion: 'v1',
      purpose: 'OUTCOME',
      eligibilityRules: {
        minWindowDays: 0,
        requiresDemonstratedPrior: false,
      },
    },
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

  // Control Arm: 2 subjects on fixed curated unit path
  const controlPopulation: MeasurementPopulationManifest = {
    manifestVersion: '1.0.0',
    runId: 'study-rehearsal-run-01',
    subjects: [
      { subjectId: 'subj-ctrl-1', userId: 'user-ctrl-1', populationClass: 'FIXTURE', goalPlanIds: ['gp-ctrl-1'] },
      { subjectId: 'subj-ctrl-2', userId: 'user-ctrl-2', populationClass: 'FIXTURE', goalPlanIds: ['gp-ctrl-2'] },
    ],
  };

  // Treatment Arm: 2 subjects on deterministic gap-based unit path
  const treatmentPopulation: MeasurementPopulationManifest = {
    manifestVersion: '1.0.0',
    runId: 'study-rehearsal-run-01',
    subjects: [
      { subjectId: 'subj-treat-1', userId: 'user-treat-1', populationClass: 'FIXTURE', goalPlanIds: ['gp-treat-1'] },
      { subjectId: 'subj-treat-2', userId: 'user-treat-2', populationClass: 'FIXTURE', goalPlanIds: ['gp-treat-2'] },
    ],
  };

  it('verifies intervention mechanism: control keeps all units while treatment prunes demonstrated knowledge', () => {
    const units = [
      { id: 'u1', key: 'UNIT_RETRY', conceptKey: 'RETRY_CONCEPT', prerequisiteKeys: [], entitled: true, definitionPublished: true, lifecycleAllowed: true, freshness: 'CURRENT' as const, order: 1 },
      { id: 'u2', key: 'UNIT_BACKOFF', conceptKey: 'BACKOFF_CONCEPT', prerequisiteKeys: ['UNIT_RETRY'], entitled: true, definitionPublished: true, lifecycleAllowed: true, freshness: 'CURRENT' as const, order: 2 },
    ];
    const requirements = [
      { claimKey: 'RETRY_CLAIM', unitKeys: ['UNIT_RETRY'] },
      { claimKey: 'BACKOFF_CLAIM', unitKeys: ['UNIT_BACKOFF'] },
    ];
    // Learner already demonstrated RETRY_CLAIM
    const demonstratedClaims = [
      { claimKey: 'RETRY_CLAIM', state: 'DEMONSTRATED' as const, evidenceSufficiency: 'SUFFICIENT' as const, freshness: 'CURRENT' as const, achievement: 'ATTAINED' as const },
    ];

    // Control Arm: pathMode: 'FIXED_CURATED'
    const controlPath = projectGoalPath({
      units,
      requirements,
      claims: demonstratedClaims,
      policyVersion: 'fixed-curated-v1',
      pathMode: 'FIXED_CURATED',
    });
    // In control arm, UNIT_RETRY is NOT skipped (retained sequentially)
    expect(controlPath.units.find((u) => u.key === 'UNIT_RETRY')?.status).toBe('KEEP');
    expect(controlPath.units.find((u) => u.key === 'UNIT_BACKOFF')?.status).toBe('KEEP');

    // Treatment Arm: pathMode: 'GAP_PRUNED'
    const treatmentPath = projectGoalPath({
      units,
      requirements,
      claims: demonstratedClaims,
      policyVersion: 'adaptive-gap-v1',
      pathMode: 'GAP_PRUNED',
    });
    // In treatment arm, UNIT_RETRY is pruned based on demonstrated knowledge!
    expect(treatmentPath.units.find((u) => u.key === 'UNIT_RETRY')?.status).toBe('SKIP');
    expect(treatmentPath.units.find((u) => u.key === 'UNIT_RETRY')?.reasonCodes).toContain('CLAIMS_ALREADY_DEMONSTRATED');
    // UNIT_BACKOFF remains KEEP to resolve remaining knowledge gap
    expect(treatmentPath.units.find((u) => u.key === 'UNIT_BACKOFF')?.status).toBe('KEEP');
  });

  it('runs control arm pipeline and isolates metrics strictly to control subjects', () => {
    const controlEvidences: MeasurementEvidenceRecord[] = [
      {
        evidenceId: 'ev-ctrl-1',
        subjectId: 'subj-ctrl-1',
        goalPlanId: 'gp-ctrl-1',
        producer: 'PRACTICAL',
        purpose: 'OUTCOME',
        claimOrCriterionKey: 'RETRY_MENTAL_MODEL_TRANSFER',
        definitionVersion: 'v1',
        observedAt: '2026-09-20T10:00:00.000Z',
        scoreEarned: 75,
        totalPoints: 100,
        isPassed: true,
        provenance: { sourceId: 'task-heldout-01', sourceType: 'PRACTICAL_TASK', version: 'v1' },
      },
    ];

    const controlEfforts: MeasurementEffortInterval[] = [
      {
        intervalId: 'eff-ctrl-1',
        subjectId: 'subj-ctrl-1',
        actorRole: 'LEARNER',
        targetType: 'UNIT',
        targetId: 'unit-1',
        startTime: '2026-09-10T10:00:00.000Z',
        endTime: '2026-09-10T10:00:30.000Z',
        estimatedActiveSeconds: 30,
        visibilityVerified: true,
        interactionVerified: true,
      },
    ];

    const results = computeLearningMetrics({
      manifest: studyManifest,
      population: controlPopulation,
      evidenceRecords: controlEvidences,
      effortIntervals: controlEfforts,
      journeyEvents: [],
      targetPopulationClass: 'FIXTURE',
      outcomeSpecifications,
    });

    const transfer = results.find((r) => r.key === 'METRIC_HELDOUT_TRANSFER');
    expect(transfer?.value).toBe(75);
    expect(transfer?.denominator).toBe(1);

    const reportMd = generateMarkdownReport(studyManifest, results, 'FIXTURE');
    expect(reportMd).toContain('SYNTHETIC — INSTRUMENTATION ONLY');
    expect(reportMd).toContain('FIXTURE');
  });

  it('runs treatment arm pipeline independently and supports non-inferior/lower score results objectively', () => {
    // Treatment achieves 70 (lower than control 75) to prove pipeline does not fabricate superiority
    const treatmentEvidences: MeasurementEvidenceRecord[] = [
      {
        evidenceId: 'ev-treat-1',
        subjectId: 'subj-treat-1',
        goalPlanId: 'gp-treat-1',
        producer: 'PRACTICAL',
        purpose: 'OUTCOME',
        claimOrCriterionKey: 'RETRY_MENTAL_MODEL_TRANSFER',
        definitionVersion: 'v1',
        observedAt: '2026-09-20T11:00:00.000Z',
        scoreEarned: 70,
        totalPoints: 100,
        isPassed: true,
        provenance: { sourceId: 'task-heldout-01', sourceType: 'PRACTICAL_TASK', version: 'v1' },
      },
    ];

    const results = computeLearningMetrics({
      manifest: studyManifest,
      population: treatmentPopulation,
      evidenceRecords: treatmentEvidences,
      effortIntervals: [],
      journeyEvents: [],
      targetPopulationClass: 'FIXTURE',
      outcomeSpecifications,
    });

    const transfer = results.find((r) => r.key === 'METRIC_HELDOUT_TRANSFER');
    expect(transfer?.value).toBe(70);
    expect(transfer?.denominator).toBe(1);
  });

  it('handles worst-case pipeline degradation (all null, missing windows, zero denominators) without throwing', () => {
    const emptyPopulation: MeasurementPopulationManifest = {
      manifestVersion: '1.0.0',
      runId: 'study-rehearsal-run-01',
      subjects: [
        { subjectId: 'subj-empty-1', userId: 'user-empty-1', populationClass: 'FIXTURE', goalPlanIds: ['gp-empty'] },
      ],
    };

    // No evidences, no efforts, no journey events
    const results = computeLearningMetrics({
      manifest: studyManifest,
      population: emptyPopulation,
      evidenceRecords: [],
      effortIntervals: [],
      journeyEvents: [],
      targetPopulationClass: 'FIXTURE',
      outcomeSpecifications,
    });

    expect(results.length).toBe(5);
    for (const metric of results) {
      expect(['AVAILABLE', 'NOT_AVAILABLE', 'NOT_INSTRUMENTED']).toContain(metric.status);
      expect(metric.denominator).toBeGreaterThanOrEqual(0);
    }

    const verification = results.find((r) => r.key === 'METRIC_VERIFICATION_RATE');
    expect(verification?.status).toBe('NOT_AVAILABLE');
    expect(verification?.value).toBeNull();
  });
});
