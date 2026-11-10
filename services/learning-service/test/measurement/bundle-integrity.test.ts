import { describe, expect, it } from 'vitest';
import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import { executeCapture, verifyBundleIntegrity, sha256 } from '../../src/modules/measurement/capture.js';
import type {
  MeasurementRunManifest,
  MeasurementPopulationManifest,
} from '@lms/types';

describe('18-A5: Bundle Immutability & Validation (M17-05, M17-07)', () => {
  const baseManifest: MeasurementRunManifest = {
    runId: 'bundle-test-run',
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
    runId: 'bundle-test-run',
    subjects: [
      {
        subjectId: 'subj-01',
        userId: 'user-01-secret-uuid',
        populationClass: 'MAIN_STUDY',
        goalPlanIds: ['gp-01'],
        notes: 'SECRET_NOTE_PII_SHOULD_BE_STRIPPED',
      },
    ],
  };

  it('strips private userId and notes from exported population.json', async () => {
    const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'bundle-sec-'));
    const mockPrisma = {
      goalPlan: { findMany: async () => [{ id: 'gp-01', userId: 'user-01-secret-uuid', requirementVersion: 'v1' }] },
      objectiveAssessmentEvidence: { findMany: async () => [] },
      practicalSubmission: { findMany: async () => [] },
      spacedReviewItem: { findMany: async () => [] },
      learningJourneyEvent: { findMany: async () => [] },
    };

    await executeCapture(mockPrisma, {
      runManifest: baseManifest,
      populationManifest: population,
      outputDir: tmpDir,
    });

    const popExportedStr = await fs.readFile(path.join(tmpDir, 'population.json'), 'utf-8');
    const popExported = JSON.parse(popExportedStr);

    expect(popExportedStr).not.toContain('user-01-secret-uuid');
    expect(popExportedStr).not.toContain('SECRET_NOTE_PII_SHOULD_BE_STRIPPED');
    expect(popExported.subjects[0].subjectId).toBe('subj-01');
    expect(popExported.subjects[0].userId).toBeUndefined();
    expect(popExported.subjects[0].notes).toBeUndefined();

    await fs.rm(tmpDir, { recursive: true, force: true });
  });

  it('detects tampering when any byte in bundle is altered', async () => {
    const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'bundle-tamper-'));
    const mockPrisma = {
      goalPlan: { findMany: async () => [{ id: 'gp-01', userId: 'user-01-secret-uuid', requirementVersion: 'v1' }] },
      objectiveAssessmentEvidence: { findMany: async () => [] },
      practicalSubmission: { findMany: async () => [] },
      spacedReviewItem: { findMany: async () => [] },
      learningJourneyEvent: { findMany: async () => [] },
    };

    await executeCapture(mockPrisma, {
      runManifest: baseManifest,
      populationManifest: population,
      outputDir: tmpDir,
    });

    // Untampered bundle passes verification
    const validCheck = await verifyBundleIntegrity(tmpDir);
    expect(validCheck.valid).toBe(true);

    // Tamper with manifest.json
    const manifestPath = path.join(tmpDir, 'manifest.json');
    await fs.writeFile(manifestPath, '{"tampered": true}', 'utf-8');

    // Tampered bundle must be rejected!
    await expect(verifyBundleIntegrity(tmpDir)).rejects.toThrow(/tampered|hash mismatch/i);

    await fs.rm(tmpDir, { recursive: true, force: true });
  });

  it('refuses to overwrite an existing bundle in output directory', async () => {
    const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'bundle-overwrite-'));
    const mockPrisma = {
      goalPlan: { findMany: async () => [{ id: 'gp-01', userId: 'user-01-secret-uuid', requirementVersion: 'v1' }] },
      objectiveAssessmentEvidence: { findMany: async () => [] },
      practicalSubmission: { findMany: async () => [] },
      spacedReviewItem: { findMany: async () => [] },
      learningJourneyEvent: { findMany: async () => [] },
    };

    // First capture succeeds
    await executeCapture(mockPrisma, {
      runManifest: baseManifest,
      populationManifest: population,
      outputDir: tmpDir,
    });

    // Second capture to same directory without clean must fail
    await expect(
      executeCapture(mockPrisma, {
        runManifest: baseManifest,
        populationManifest: population,
        outputDir: tmpDir,
      }),
    ).rejects.toThrow(/already contains a captured bundle/i);

    await fs.rm(tmpDir, { recursive: true, force: true });
  });
});
