import { describe, expect, it } from 'vitest';
import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import { executeCapture, verifyBundleIntegrity, MANDATORY_BUNDLE_FILES } from '../../src/modules/measurement/capture.js';
import type {
  MeasurementRunManifest,
  MeasurementPopulationManifest,
} from '@lms/types';

describe('18-A5: Staging Publication, Mandatory Files & Reproducibility (R18-07)', () => {
  const baseManifest: MeasurementRunManifest = {
    runId: 'staging-test-run',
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
    runId: 'staging-test-run',
    subjects: [
      {
        subjectId: 'subj-01',
        userId: 'user-01',
        populationClass: 'MAIN_STUDY',
        goalPlanIds: ['gp-01'],
      },
    ],
  };

  const mockPrisma = {
    goalPlan: { findMany: async () => [{ id: 'gp-01', userId: 'user-01', requirementVersion: 'v1' }] },
    objectiveAssessmentEvidence: { findMany: async () => [] },
    practicalSubmission: { findMany: async () => [] },
    spacedReviewItem: { findMany: async () => [] },
    learningJourneyEvent: { findMany: async () => [] },
  };

  it('enforces MANDATORY_BUNDLE_FILES so missing entries are rejected even if omitted from fileHashes', async () => {
    const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'staging-test-'));

    await executeCapture(mockPrisma, {
      runManifest: baseManifest,
      populationManifest: population,
      outputDir: tmpDir,
    });

    const validCheck = await verifyBundleIntegrity(tmpDir);
    expect(validCheck.valid).toBe(true);

    // Tamper with bundle-validation.json by deleting a mandatory file from fileHashes
    const valPath = path.join(tmpDir, 'bundle-validation.json');
    const valContent = JSON.parse(await fs.readFile(valPath, 'utf-8'));
    delete valContent.fileHashes['journey-events.jsonl'];
    await fs.writeFile(valPath, JSON.stringify(valContent), 'utf-8');

    // Must be rejected because journey-events.jsonl is mandatory!
    await expect(verifyBundleIntegrity(tmpDir)).rejects.toThrow(/missing mandatory bundle file/i);

    await fs.rm(tmpDir, { recursive: true, force: true });
  });

  it('rejects bundle if overallBundleHash is manipulated', async () => {
    const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'staging-test-'));

    await executeCapture(mockPrisma, {
      runManifest: baseManifest,
      populationManifest: population,
      outputDir: tmpDir,
    });

    // Tamper with overallBundleHash
    const valPath = path.join(tmpDir, 'bundle-validation.json');
    const valContent = JSON.parse(await fs.readFile(valPath, 'utf-8'));
    valContent.overallBundleHash = 'bad-hash';
    await fs.writeFile(valPath, JSON.stringify(valContent), 'utf-8');

    await expect(verifyBundleIntegrity(tmpDir)).rejects.toThrow(/overall bundle hash mismatch/i);

    await fs.rm(tmpDir, { recursive: true, force: true });
  });
});
