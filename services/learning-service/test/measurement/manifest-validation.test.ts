import { describe, expect, it } from 'vitest';
import {
  validateRunManifest,
  validatePopulationManifest,
  validateManifestPair,
  validateOutcomeSpecifications,
} from '../../src/modules/measurement/schemas.js';

describe('18-A1: Manifest & Population Validation Schemas (M17-01, M17-02)', () => {
  const validRunManifest = {
    runId: 'run-2026-test-1',
    environmentAlias: 'test',
    sourceRevision: 'abc1234',
    contentVersion: 'pack-v4',
    policyVersion: 'goal-v1',
    measurementDefinitionVersion: '1.0.0',
    cutoffAt: '2026-09-09T12:00:00.000Z',
    createdAt: '2026-09-09T12:05:00.000Z',
  };

  const validPopulationManifest = {
    manifestVersion: '1.0.0',
    runId: 'run-2026-test-1',
    subjects: [
      {
        subjectId: 'subj-01',
        userId: 'user-01',
        populationClass: 'MAIN_STUDY' as const,
        goalPlanIds: ['gp-01'],
        notes: 'Learner A',
      },
      {
        subjectId: 'subj-02',
        userId: 'user-02',
        populationClass: 'FORMATIVE' as const,
        goalPlanIds: ['gp-02'],
      },
    ],
  };

  it('passes for valid run manifest and population manifest', () => {
    const runResult = validateRunManifest(validRunManifest);
    expect(runResult.success).toBe(true);

    const popResult = validatePopulationManifest(validPopulationManifest);
    expect(popResult.success).toBe(true);

    const pairResult = validateManifestPair(validRunManifest, validPopulationManifest);
    expect(pairResult.success).toBe(true);
  });

  it('rejects mismatched runId between manifest and population', () => {
    const invalidPair = {
      ...validPopulationManifest,
      runId: 'different-run-id',
    };
    const pairResult = validateManifestPair(validRunManifest, invalidPair);
    expect(pairResult.success).toBe(false);
    expect(pairResult.error).toMatch(/runId mismatch/i);
  });

  it('rejects duplicate subjectId in population manifest', () => {
    const duplicateSubjectPop = {
      ...validPopulationManifest,
      subjects: [
        {
          subjectId: 'subj-dup',
          userId: 'user-01',
          populationClass: 'MAIN_STUDY' as const,
          goalPlanIds: ['gp-01'],
        },
        {
          subjectId: 'subj-dup',
          userId: 'user-02',
          populationClass: 'MAIN_STUDY' as const,
          goalPlanIds: ['gp-02'],
        },
      ],
    };
    const popResult = validatePopulationManifest(duplicateSubjectPop);
    expect(popResult.success).toBe(false);
    expect(popResult.error).toMatch(/duplicate subjectId/i);
  });

  it('rejects duplicate userId in population manifest', () => {
    const duplicateUserPop = {
      ...validPopulationManifest,
      subjects: [
        {
          subjectId: 'subj-01',
          userId: 'user-dup',
          populationClass: 'MAIN_STUDY' as const,
          goalPlanIds: ['gp-01'],
        },
        {
          subjectId: 'subj-02',
          userId: 'user-dup',
          populationClass: 'MAIN_STUDY' as const,
          goalPlanIds: ['gp-02'],
        },
      ],
    };
    const popResult = validatePopulationManifest(duplicateUserPop);
    expect(popResult.success).toBe(false);
    expect(popResult.error).toMatch(/duplicate userId/i);
  });

  it('rejects invalid cutoff date in run manifest', () => {
    const invalidDateRun = {
      ...validRunManifest,
      cutoffAt: 'not-a-date',
    };
    const runResult = validateRunManifest(invalidDateRun);
    expect(runResult.success).toBe(false);
  });

  it('rejects unknown population class', () => {
    const invalidClassPop = {
      ...validPopulationManifest,
      subjects: [
        {
          subjectId: 'subj-01',
          userId: 'user-01',
          populationClass: 'UNKNOWN_CLASS' as any,
          goalPlanIds: ['gp-01'],
        },
      ],
    };
    const popResult = validatePopulationManifest(invalidClassPop);
    expect(popResult.success).toBe(false);
  });

  it('validates outcome windows and rejects inverted bounds', () => {
    const result = validateOutcomeSpecifications([
      {
        specificationId: 'spec-1',
        claimKey: 'CLAIM_RETRY',
        targetItemOrTaskKey: 'task-heldout',
        rubricOrItemVersion: 'v1',
        purpose: 'OUTCOME',
        eligibilityRules: { minWindowDays: 0, maxWindowDays: 7, requiresDemonstratedPrior: false },
      },
    ]);
    expect(result.success).toBe(true);

    const invalid = validateOutcomeSpecifications([
      {
        specificationId: 'spec-invalid',
        claimKey: 'CLAIM_RETRY',
        targetItemOrTaskKey: 'task-heldout',
        rubricOrItemVersion: 'v1',
        purpose: 'DELAYED_RECALL',
        eligibilityRules: { minWindowDays: 14, maxWindowDays: 7, requiresDemonstratedPrior: true },
      },
    ]);
    expect(invalid.success).toBe(false);
    expect(invalid.error).toMatch(/maxWindowDays/i);
  });
});
