import { describe, expect, it } from 'vitest';
import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import { executeCapture, verifyBundleIntegrity } from '../../src/modules/measurement/capture.js';
import { computeLearningMetrics } from '../../src/modules/measurement/metrics.js';
import { writeReportArtifacts } from '../../src/modules/measurement/report.js';
import { validateManifestPair } from '../../src/modules/measurement/schemas.js';
import type {
  MeasurementRunManifest,
  MeasurementPopulationManifest,
} from '@lms/types';

describe('18-A6: End-to-End CLI Pipeline Verification with Fixture', () => {
  it('executes full capture -> verify bundle -> generate report pipeline with cryptographic integrity', async () => {
    const baseDir = await fs.mkdtemp(path.join(os.tmpdir(), 'meas-e2e-'));
    const bundleDir = path.join(baseDir, 'bundle');
    const reportDir = path.join(baseDir, 'report');

    const runManifest: MeasurementRunManifest = {
      runId: 'e2e-run-fixture',
      environmentAlias: 'test',
      sourceRevision: 'HEAD',
      contentVersion: 'pack-v4',
      policyVersion: 'goal-v1',
      measurementDefinitionVersion: '1.0.0',
      cutoffAt: '2026-09-09T12:00:00.000Z',
      createdAt: '2026-09-09T12:05:00.000Z',
    };

    const populationManifest: MeasurementPopulationManifest = {
      manifestVersion: '1.0.0',
      runId: 'e2e-run-fixture',
      subjects: [
        {
          subjectId: 'subj-fix-01',
          userId: 'user-fix-01',
          populationClass: 'FIXTURE',
          goalPlanIds: ['gp-fix-01'],
          notes: 'Test fixture subject with private metadata that must be stripped',
        },
      ],
    };

    // Step 1: Validate manifest pair
    const pairValidation = validateManifestPair(runManifest, populationManifest);
    expect(pairValidation.success).toBe(true);

    // Mock prisma for fixture execution
    const mockPrisma = {
      goalPlan: {
        findMany: async () => [
          {
            id: 'gp-fix-01',
            userId: 'user-fix-01',
            requirementVersion: 'req-v1',
            packVersionId: 'pack-v4',
            pathVersionId: 'path-v1',
            createdAt: new Date('2026-09-01T10:00:00.000Z'),
          },
        ],
      },
      objectiveAssessmentEvidence: { findMany: async () => [] },
      practicalSubmission: { findMany: async () => [] },
      spacedReviewItem: { findMany: async () => [] },
      learningJourneyEvent: {
        findMany: async () => [
          {
            id: 'evt-1',
            userId: 'user-fix-01',
            goalPlanId: 'gp-fix-01',
            eventType: 'GOAL_ACTIVATED',
            occurredAt: new Date('2026-09-01T10:00:00.000Z'),
            metadata: { unitKey: 'UNIT_1' },
          },
        ],
      },
    };

    // Step 2: Execute Capture
    const bundle = await executeCapture(mockPrisma, {
      runManifest,
      populationManifest,
      outputDir: bundleDir,
    });

    expect(bundle.records.goalPlansCount).toBe(0);

    // Step 3: Verify bundle integrity
    const integrity = await verifyBundleIntegrity(bundleDir);
    expect(integrity.valid).toBe(true);
    expect(integrity.validation.fileHashes['manifest.json']).toBeDefined();

    // Verify exported population.json stripped private PII/notes
    const popExportedStr = await fs.readFile(path.join(bundleDir, 'population.json'), 'utf-8');
    expect(popExportedStr).not.toContain('user-fix-01');
    expect(popExportedStr).not.toContain('private metadata');

    // Step 4: Compute Metrics
    const metrics = computeLearningMetrics({
      manifest: runManifest,
      population: populationManifest,
      evidenceRecords: [],
      effortIntervals: [],
      journeyEvents: [
        {
          eventId: 'evt-1',
          subjectId: 'subj-fix-01',
          goalPlanId: 'gp-fix-01',
          eventType: 'GOAL_ACTIVATED',
          occurredAt: '2026-09-01T10:00:00.000Z',
        },
      ],
      targetPopulationClass: 'FIXTURE',
    });

    // Step 5: Write Report Artifacts
    await fs.mkdir(reportDir, { recursive: true });
    const { reportHash } = await writeReportArtifacts(reportDir, runManifest, metrics, 'FIXTURE');
    expect(reportHash).toBeDefined();

    const mdReport = await fs.readFile(path.join(reportDir, 'report.md'), 'utf-8');
    expect(mdReport).toContain('SYNTHETIC — INSTRUMENTATION ONLY');
    expect(mdReport).toContain('e2e-run-fixture');

    const jsonReport = JSON.parse(await fs.readFile(path.join(reportDir, 'report.json'), 'utf-8'));
    expect(jsonReport.populationClass).toBe('FIXTURE');

    await fs.rm(baseDir, { recursive: true, force: true });
  });
});
