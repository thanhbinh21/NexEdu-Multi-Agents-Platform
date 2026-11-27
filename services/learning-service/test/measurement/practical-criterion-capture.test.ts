import { describe, expect, it } from 'vitest';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { executeCapture } from '../../src/modules/measurement/capture.js';
import type { MeasurementPopulationManifest, MeasurementRunManifest } from '@lms/types';

describe('measurement practical capture', () => {
  it('emits criterion evidence and does not convert a high aggregate score into a pass', async () => {
    const outputDir = await fs.mkdtemp(path.join(os.tmpdir(), 'practical-criterion-'));
    const cutoff = new Date('2026-09-09T12:00:00.000Z');
    const runManifest: MeasurementRunManifest = {
      runId: 'practical-criterion-run',
      environmentAlias: 'test',
      sourceRevision: 'HEAD',
      contentVersion: 'pack-v1',
      policyVersion: 'goal-v1',
      measurementDefinitionVersion: '1.0.0',
      cutoffAt: cutoff.toISOString(),
      createdAt: '2026-09-09T12:05:00.000Z',
    };
    const population: MeasurementPopulationManifest = {
      manifestVersion: '1.0.0',
      runId: runManifest.runId,
      subjects: [{
        subjectId: 'subject-1',
        userId: 'user-1',
        populationClass: 'MAIN_STUDY',
        goalPlanIds: ['goal-plan-1'],
        requirementVersion: 'req-v1',
      }],
    };
    const rubric = [
      { key: 'retry-reasoning', minScore: 70, weight: 50 },
      { key: 'idempotency-boundary', minScore: 70, weight: 50 },
    ];
    const mockPrisma = {
      goalPlan: { findMany: async () => [{ id: 'goal-plan-1', userId: 'user-1', requirementVersion: 'req-v1', goalId: 'goal-1' }] },
      objectiveAssessmentEvidence: { findMany: async () => [] },
      practicalSubmission: {
        findMany: async () => [{
          id: 'submission-1',
          userId: 'user-1',
          taskId: 'task-1',
          attemptNumber: 1,
          submittedAt: new Date('2026-09-08T09:00:00.000Z'),
          taskDefinitionVersion: 'task-v1',
          rubricVersion: 'rubric-v1',
          rubricSnapshot: rubric,
          rubricResult: null,
          task: {
            id: 'task-1',
            goalId: 'goal-1',
            definitionVersion: 'task-v1',
            rubricVersion: 'rubric-v1',
            skillKeys: ['retry-reasoning'],
            rubric,
          },
          reviews: [{
            id: 'review-1',
            reviewerId: 'reviewer-1',
            reviewVersion: 1,
            reviewedAt: new Date('2026-09-09T10:00:00.000Z'),
            score: 95,
            rubricResult: {
              'retry-reasoning': { score: 100 },
              'idempotency-boundary': { score: 20 },
            },
          }],
        }],
      },
      spacedReviewItem: { findMany: async () => [] },
      learningJourneyEvent: { findMany: async () => [{
        id: 'event-1',
        userId: 'user-1',
        goalPlanId: 'goal-plan-1',
        eventType: 'PRACTICE_SUBMITTED',
        entityType: 'PRACTICAL_SUBMISSION',
        entityId: 'submission-1',
        occurredAt: new Date('2026-09-01T09:00:00.000Z'),
        metadata: {},
      }] },
    };

    try {
      await executeCapture(mockPrisma, { runManifest, populationManifest: population, outputDir });
      const lines = (await fs.readFile(path.join(outputDir, 'evidence-records.jsonl'), 'utf8'))
        .split('\n')
        .filter(Boolean)
        .map((line) => JSON.parse(line));
      const practical = lines.filter((record) => record.producer === 'PRACTICAL');

      expect(practical).toHaveLength(2);
      expect(practical.find((record) => record.claimOrCriterionKey === 'retry-reasoning')).toMatchObject({
        isPassed: true,
        exclusionReason: null,
        requirementVersion: 'req-v1',
      });
      expect(practical.find((record) => record.claimOrCriterionKey === 'idempotency-boundary')).toMatchObject({
        isPassed: false,
        scoreEarned: 20,
        exclusionReason: null,
      });
    } finally {
      await fs.rm(outputDir, { recursive: true, force: true });
    }
  });
});
