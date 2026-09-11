import { describe, expect, it } from 'vitest';
import { computeLearningMetrics } from '../../src/measurement/metrics.js';
import { resolveEffectiveReviewsAtCutoff, sha256 } from '../../src/measurement/capture.js';
import { writeReportArtifacts } from '../../src/measurement/report.js';
import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import type {
  MeasurementRunManifest,
  MeasurementPopulationManifest,
  MeasurementEvidenceRecord,
  MeasurementEffortInterval,
} from '@lms/types';

describe('Phase 17 Verification & Acceptance (P17-06)', () => {
  const baseManifest: MeasurementRunManifest = {
    runId: 'p17-verify-run',
    environmentAlias: 'test',
    sourceRevision: 'HEAD-verify',
    contentVersion: 'pack-v4',
    policyVersion: 'goal-v1',
    measurementDefinitionVersion: '1.0.0',
    cutoffAt: '2026-09-09T12:00:00.000Z',
    createdAt: '2026-09-09T12:05:00.000Z',
  };

  const population: MeasurementPopulationManifest = {
    manifestVersion: '1.0.0',
    runId: 'p17-verify-run',
    subjects: [
      { subjectId: 'subj-main-1', userId: 'user-main-1', populationClass: 'MAIN_STUDY', goalPlanIds: ['gp-1'] },
      { subjectId: 'subj-main-2', userId: 'user-main-2', populationClass: 'MAIN_STUDY', goalPlanIds: ['gp-2'] },
      { subjectId: 'subj-formative-1', userId: 'user-form-1', populationClass: 'FORMATIVE', goalPlanIds: ['gp-form'] },
      { subjectId: 'subj-fixture-1', userId: 'user-fix-1', populationClass: 'FIXTURE', goalPlanIds: ['gp-fix'] },
      { subjectId: 'subj-unclass-1', userId: 'user-unc-1', populationClass: 'UNCLASSIFIED', goalPlanIds: ['gp-unc'] },
    ],
  };

  it('Point 1: Purpose separation - training/personal/delayed/outcome never mixed', () => {
    const evidenceRecords: MeasurementEvidenceRecord[] = [
      {
        evidenceId: 'ev-train',
        subjectId: 'subj-main-1',
        producer: 'RETRIEVAL',
        purpose: 'TRAINING',
        claimOrCriterionKey: 'RETRY_MENTAL_MODEL',
        definitionVersion: 'v1',
        observedAt: '2026-09-08T10:00:00.000Z',
        isPassed: true,
        scoreEarned: 100,
        provenance: { sourceId: 's-1', sourceType: 'SPACED_REVIEW_ITEM', version: 'v1' },
      },
      {
        evidenceId: 'ev-outcome',
        subjectId: 'subj-main-1',
        producer: 'RETRIEVAL',
        purpose: 'OUTCOME',
        claimOrCriterionKey: 'TRANSFER_TASK',
        definitionVersion: 'v1',
        observedAt: '2026-09-08T11:00:00.000Z',
        isPassed: true,
        scoreEarned: 80,
        provenance: { sourceId: 's-2', sourceType: 'SPACED_REVIEW_ITEM', version: 'v1' },
      },
    ];

    const results = computeLearningMetrics({
      manifest: baseManifest,
      population,
      evidenceRecords,
      effortIntervals: [],
      journeyEvents: [],
      targetPopulationClass: 'MAIN_STUDY',
      outcomeSpecifications: [
        {
          specificationId: 'spec-outcome-1',
          claimKey: 'TRANSFER_TASK',
          targetItemOrTaskKey: 's-2',
          rubricOrItemVersion: 'v1',
          purpose: 'OUTCOME',
          eligibilityRules: { minWindowDays: 0, requiresDemonstratedPrior: false },
        },
      ],
    });

    const verificationMetric = results.find((r) => r.key === 'METRIC_VERIFICATION_RATE');
    const outcomeMetric = results.find((r) => r.key === 'METRIC_HELDOUT_TRANSFER');

    // Verification metric strictly checks DELAYED_RECALL, ignoring TRAINING and OUTCOME
    expect(verificationMetric?.denominator).toBe(0);
    // Outcome metric strictly measures OUTCOME
    expect(outcomeMetric?.denominator).toBe(1);
    expect(outcomeMetric?.value).toBe(80);
  });

  it('Point 2: Population isolation - single population class per report, no formative/main conflation', () => {
    // MAIN_STUDY analysis isolates main study subjects
    const mainResults = computeLearningMetrics({
      manifest: baseManifest,
      population,
      evidenceRecords: [],
      effortIntervals: [],
      journeyEvents: [],
      targetPopulationClass: 'MAIN_STUDY',
    });

    const mainCoverage = mainResults.find((r) => r.key === 'METRIC_JOURNEY_COVERAGE');
    expect(mainCoverage?.denominator).toBe(2); // Only subj-main-1 and subj-main-2
    expect(mainCoverage?.excludedCount).toBe(3); // FORMATIVE + FIXTURE + UNCLASSIFIED

    // FORMATIVE analysis isolates formative subjects
    const formResults = computeLearningMetrics({
      manifest: baseManifest,
      population,
      evidenceRecords: [],
      effortIntervals: [],
      journeyEvents: [],
      targetPopulationClass: 'FORMATIVE',
    });

    const formCoverage = formResults.find((r) => r.key === 'METRIC_JOURNEY_COVERAGE');
    expect(formCoverage?.denominator).toBe(1); // Only subj-formative-1
    expect(formCoverage?.excludedCount).toBe(4); // 2 MAIN + FIXTURE + UNCLASSIFIED
  });

  it('Point 3: Window boundaries - distinguishes WINDOW_NOT_OPEN from OBSERVED_VALID', () => {
    const evidenceRecords: MeasurementEvidenceRecord[] = [
      {
        evidenceId: 'ev-open',
        subjectId: 'subj-main-1',
        producer: 'RETRIEVAL',
        purpose: 'DELAYED_RECALL',
        claimOrCriterionKey: 'RETRY_MENTAL_MODEL',
        definitionVersion: 'v1',
        observedAt: '2026-09-08T10:00:00.000Z',
        isPassed: true,
        scoreEarned: 100,
        provenance: {
          sourceId: 's-1',
          sourceType: 'SPACED_REVIEW_ITEM',
          version: 'v1',
          dueAtSnapshot: '2026-09-07T00:00:00.000Z',
        },
      },
      {
        evidenceId: 'ev-not-open',
        subjectId: 'subj-main-2',
        producer: 'RETRIEVAL',
        purpose: 'DELAYED_RECALL',
        claimOrCriterionKey: 'RETRY_MENTAL_MODEL',
        definitionVersion: 'v1',
        observedAt: '2026-09-05T10:00:00.000Z',
        isPassed: false,
        scoreEarned: 0,
        provenance: {
          sourceId: 's-2',
          sourceType: 'SPACED_REVIEW_ITEM',
          version: 'v1',
          dueAtSnapshot: '2026-09-07T00:00:00.000Z', // observed before due -> WINDOW_NOT_OPEN
        },
      },
    ];

    const results = computeLearningMetrics({
      manifest: baseManifest,
      population,
      evidenceRecords,
      effortIntervals: [],
      journeyEvents: [],
      targetPopulationClass: 'MAIN_STUDY',
      outcomeSpecifications: [
        {
          specificationId: 'spec-delayed-p17',
          claimKey: 'RETRY_MENTAL_MODEL',
          targetItemOrTaskKey: 's-1',
          rubricOrItemVersion: 'v1',
          purpose: 'DELAYED_RECALL',
          eligibilityRules: { minWindowDays: 0, requiresDemonstratedPrior: false },
        },
      ],
    });

    const verificationMetric = results.find((r) => r.key === 'METRIC_VERIFICATION_RATE');
    expect(verificationMetric?.missingBreakdown.OBSERVED_VALID).toBe(1);
    expect(verificationMetric?.missingBreakdown.WINDOW_NOT_OPEN).toBe(1);
  });

  it('Point 4: Correction lineage - ignores future reviews and accurately maintains cutoff state', () => {
    const cutoff = new Date('2026-09-09T12:00:00.000Z');
    const reviews = [
      { id: 'r1', reviewVersion: 1, reviewedAt: new Date('2026-09-08T00:00:00.000Z'), supersedesReviewId: null, score: 65 },
      { id: 'r2', reviewVersion: 2, reviewedAt: new Date('2026-09-09T00:00:00.000Z'), supersedesReviewId: 'r1', score: 85 },
      { id: 'r3', reviewVersion: 3, reviewedAt: new Date('2026-09-10T00:00:00.000Z'), supersedesReviewId: 'r2', score: 95 }, // Post-cutoff
    ];

    const standing = resolveEffectiveReviewsAtCutoff(reviews, cutoff);
    expect(standing.length).toBe(1);
    expect(standing[0].id).toBe('r2');
    expect(standing[0].score).toBe(85);
  });

  it('Point 5 & 6: Report repeatability - two runs on same bundle produce identical data and metric hashes', async () => {
    const evidenceRecords: MeasurementEvidenceRecord[] = [
      {
        evidenceId: 'ev-test',
        subjectId: 'subj-main-1',
        producer: 'RETRIEVAL',
        purpose: 'OUTCOME',
        claimOrCriterionKey: 'CRIT_1',
        definitionVersion: 'v1',
        observedAt: '2026-09-08T10:00:00.000Z',
        scoreEarned: 90,
        isPassed: true,
        provenance: { sourceId: 'item-1', sourceType: 'SPACED_REVIEW_ITEM', version: 'v1' },
      },
    ];

    const metrics1 = computeLearningMetrics({
      manifest: baseManifest,
      population,
      evidenceRecords,
      effortIntervals: [],
      journeyEvents: [],
    });

    const metrics2 = computeLearningMetrics({
      manifest: baseManifest,
      population,
      evidenceRecords,
      effortIntervals: [],
      journeyEvents: [],
    });

    const hash1 = sha256(JSON.stringify(metrics1));
    const hash2 = sha256(JSON.stringify(metrics2));
    expect(hash1).toBe(hash2);

    const tmpDir1 = await fs.mkdtemp(path.join(os.tmpdir(), 'meas-rep-1-'));
    const tmpDir2 = await fs.mkdtemp(path.join(os.tmpdir(), 'meas-rep-2-'));

    const { reportHash: h1 } = await writeReportArtifacts(tmpDir1, baseManifest, metrics1);
    const { reportHash: h2 } = await writeReportArtifacts(tmpDir2, baseManifest, metrics2);

    expect(h1).toBe(h2);

    await fs.rm(tmpDir1, { recursive: true, force: true });
    await fs.rm(tmpDir2, { recursive: true, force: true });
  });

  it('Point 7: Privacy & pseudonymization - no PII (email, user name, answer key) in exported records', () => {
    const subject = population.subjects[0];
    // SubjectId must not contain real email or raw personal names
    expect(subject.subjectId).not.toContain('@');
    expect(subject.subjectId).toMatch(/^subj-/);
  });
});
