import { describe, expect, it } from 'vitest';
import { ObservationController } from '../../src/modules/roadmap-knowledge/foundation/observation.controller.js';
import { resolveEffectiveReviewsAtCutoff } from '../../src/modules/measurement/capture.js';
import { computeLearningMetrics } from '../../src/modules/measurement/metrics.js';
import type {
  MeasurementRunManifest,
  MeasurementPopulationManifest,
  MeasurementEvidenceRecord,
  MeasurementEffortInterval,
} from '@lms/types';

describe('18-B: Product Readiness Rehearsal (Novice Journey, Reviewer Correction & Context Isolation)', () => {
  const rehearsalManifest: MeasurementRunManifest = {
    runId: 'rehearsal-18b-run',
    environmentAlias: 'test',
    sourceRevision: 'HEAD',
    contentVersion: 'pack-v4',
    policyVersion: 'goal-v1',
    measurementDefinitionVersion: '1.0.0',
    cutoffAt: '2026-09-09T18:00:00.000Z',
    createdAt: '2026-09-09T18:05:00.000Z',
  };

  it('Scenario 1 (Novice Journey): progresses through exposure, practice, and retrieval with active heartbeats', () => {
    const population: MeasurementPopulationManifest = {
      manifestVersion: '1.0.0',
      runId: 'rehearsal-18b-run',
      subjects: [
        { subjectId: 'novice-01', userId: 'user-novice-1', populationClass: 'FIXTURE', goalPlanIds: ['gp-novice-1'] },
      ],
    };

    const journeyEvents = [
      {
        eventId: 'evt-goal-act',
        subjectId: 'novice-01',
        goalPlanId: 'gp-novice-1',
        eventType: 'GOAL_ACTIVATED',
        occurredAt: '2026-09-09T09:00:00.000Z',
      },
      {
        eventId: 'evt-exposure',
        subjectId: 'novice-01',
        goalPlanId: 'gp-novice-1',
        eventType: 'CONTENT_EXPOSURE',
        occurredAt: '2026-09-09T09:05:00.000Z',
        metadata: { unitKey: 'UNIT_RETRY_MENTAL_MODEL' },
      },
      {
        eventId: 'evt-practice',
        subjectId: 'novice-01',
        goalPlanId: 'gp-novice-1',
        eventType: 'FIRST_PRACTICE_SUBMITTED',
        occurredAt: '2026-09-09T09:30:00.000Z',
      },
    ];

    const evidenceRecords: MeasurementEvidenceRecord[] = [
      {
        evidenceId: 'ev-obj-1',
        subjectId: 'novice-01',
        goalPlanId: 'gp-novice-1',
        producer: 'OBJECTIVE',
        purpose: 'TRAINING',
        claimOrCriterionKey: 'CRIT_OBJECTIVE_1',
        definitionVersion: 'v1',
        observedAt: '2026-09-09T09:20:00.000Z',
        scoreEarned: 100,
        isPassed: true,
        provenance: { sourceId: 'att-1', sourceType: 'ASSESSMENT_ATTEMPT', version: 'v1' },
      },
      {
        evidenceId: 'ev-retrieval-1',
        subjectId: 'novice-01',
        goalPlanId: 'gp-novice-1',
        producer: 'RETRIEVAL',
        purpose: 'DELAYED_RECALL',
        claimOrCriterionKey: 'CRIT_RETRIEVAL_1',
        definitionVersion: 'v1',
        observedAt: '2026-09-09T10:00:00.000Z',
        scoreEarned: 100,
        isPassed: true,
        provenance: { sourceId: 'item-1', sourceType: 'SPACED_REVIEW_ITEM', version: 'v1', dueAtSnapshot: '2026-09-09T09:00:00.000Z' },
      },
    ];

    const effortIntervals: MeasurementEffortInterval[] = [
      {
        intervalId: 'int-1',
        subjectId: 'novice-01',
        actorRole: 'LEARNER',
        targetType: 'UNIT',
        targetId: 'unit-1',
        startTime: '2026-09-09T09:05:00.000Z',
        endTime: '2026-09-09T09:05:30.000Z',
        estimatedActiveSeconds: 30,
        visibilityVerified: true,
        interactionVerified: true,
      },
      {
        intervalId: 'int-2',
        subjectId: 'novice-01',
        actorRole: 'LEARNER',
        targetType: 'UNIT',
        targetId: 'unit-1',
        startTime: '2026-09-09T09:05:30.000Z',
        endTime: '2026-09-09T09:06:00.000Z',
        estimatedActiveSeconds: 30,
        visibilityVerified: true,
        interactionVerified: true,
      },
    ];

    const metrics = computeLearningMetrics({
      manifest: rehearsalManifest,
      population,
      evidenceRecords,
      effortIntervals,
      journeyEvents,
      targetPopulationClass: 'FIXTURE',
    });

    const coverage = metrics.find((m) => m.key === 'METRIC_JOURNEY_COVERAGE');
    expect(coverage?.value).toBe(100);
    expect(coverage?.numerator).toBe(1);
    expect(coverage?.denominator).toBe(1);

    const workload = metrics.find((m) => m.key === 'METRIC_LEARNING_WORKLOAD');
    expect(workload?.numerator).toBe(1); // 60s total = 1.0 minute
  });

  it('Scenario 2 (Reviewer Correction): preserves review version lineage when a regrade occurs', () => {
    const cutoff = new Date('2026-09-09T18:00:00.000Z');
    const reviews = [
      {
        id: 'rev-v1',
        reviewVersion: 1,
        reviewedAt: new Date('2026-09-09T11:00:00.000Z'),
        supersedesReviewId: null,
        score: 60,
        reviewerId: 'rev-expert-1',
      },
      {
        id: 'rev-v2',
        reviewVersion: 2,
        reviewedAt: new Date('2026-09-09T14:00:00.000Z'),
        supersedesReviewId: 'rev-v1',
        score: 85,
        reviewerId: 'rev-lead-1',
      },
    ];

    const effective = resolveEffectiveReviewsAtCutoff(reviews, cutoff);
    expect(effective.length).toBe(1);
    expect(effective[0].id).toBe('rev-v2');
    expect(effective[0].score).toBe(85);
    expect(effective[0].supersedesReviewId).toBe('rev-v1');
  });

  it('Scenario 3 (Context & Cross-Owner Isolation): blocks unauthorized cross-user heartbeat forgery', async () => {
    const mockPrisma = {
      goalPlan: {
        findUnique: async ({ where }: any) => {
          if (where.id === 'gp-victim') return { id: 'gp-victim', userId: 'user-victim' };
          return null;
        },
      },
    };

    const controller = new ObservationController(mockPrisma as any);
    const res: any = { statusCode: 0, body: null, status: (c: number) => { res.statusCode = c; return res; }, json: (b: any) => { res.body = b; return b; } };

    await controller.recordHeartbeat(
      {
        headers: { 'x-trace-id': 'trace-test' },
        user: { userId: 'user-attacker', userRole: 'STUDENT' },
        body: {
          targetType: 'UNIT',
          targetId: 'unit-1',
          goalPlanId: 'gp-victim', // Forged goal plan
          visible: true,
          interacted: true,
          activeSeconds: 30,
        },
      } as any,
      res,
    );

    expect(res.statusCode).toBe(403);
    expect(res.body.message).toMatch(/does not belong to actor/i);
  });
});
