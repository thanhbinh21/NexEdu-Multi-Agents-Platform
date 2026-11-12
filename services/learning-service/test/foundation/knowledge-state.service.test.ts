import { describe, expect, it, vi } from 'vitest';
import { KnowledgeStateService } from '../../src/modules/roadmap-knowledge/knowledge/knowledge-state.service.js';

describe('KnowledgeStateService', () => {
  it('projects objective, practical and delayed recall evidence through one claim policy', async () => {
    const upsert = vi.fn();
    const update = vi.fn();
    const db: any = {
      goalPlan: {
        findFirst: vi.fn().mockResolvedValue({ id: 'goal-1', packVersionId: 'pack-v1', requirementVersion: 'pack:pack-v1:v1', requirementHash: 'hash', requirementSnapshot: [{
          claimKey: 'retry-classification', description: 'Retry classification', conceptKeys: ['RETRY_REASONING'], skillKeys: ['backend.retry'], unitKeys: ['RETRY_MENTAL_MODEL'], criteria: [{ key: 'objective', source: 'OBJECTIVE', itemKeys: ['Q1'] }, { key: 'practical', source: 'PRACTICAL', rubricKeys: ['retry'] }, { key: 'delayed', source: 'RETRIEVAL', retrievalItemIds: ['RETRY_MENTAL_MODEL'] }], verification: { requiresDelayedRecall: true },
        }], knowledgeStatePolicyVersion: 'claim-evidence-v1', updatedAt: new Date('2026-09-01') }),
        update,
      },
      objectiveAssessmentEvidence: { findMany: vi.fn().mockResolvedValue([{ id: 'objective-1', status: 'ACTIVE', skillKeys: ['backend.retry'], conceptKeys: ['RETRY_REASONING'], isPassed: true, percentage: 90, definitionVersion: 'v1', createdAt: new Date('2026-09-01'), provenance: { itemResults: [{ itemKey: 'Q1', isCorrect: true }] } }]) },
      masteryEvidence: { findMany: vi.fn().mockResolvedValue([{ id: 'practical-1', status: 'ACTIVE', sourceType: 'PRACTICAL_TASK', skillKey: 'backend.retry', score: 85, verifiedAt: new Date('2026-09-02'), createdAt: new Date('2026-09-02'), evidence: { taskDefinitionVersion: 'v1', rubricVersion: 'v1', rubricResult: { retry: { score: 85 } } } }]) },
      spacedReviewAttempt: { findMany: vi.fn().mockResolvedValue([{ id: 'training-1', itemId: 'item-1', userId: 'learner-1', purpose: 'TRAINING', attemptType: 'TRAINING', isCorrect: true, reviewedAt: new Date('2026-09-03'), item: { id: 'item-1', skillKey: 'backend.retry', sourceId: 'RETRY_MENTAL_MODEL', itemVersion: 'v1', purpose: 'TRAINING' } }, { id: 'delayed-1', itemId: 'item-2', userId: 'learner-1', purpose: 'DELAYED_RECALL', attemptType: 'DELAYED_RECALL', isCorrect: true, dueAt: new Date('2026-09-03'), itemVersion: 'v1', reviewedAt: new Date('2026-09-04'), item: { id: 'RETRY_MENTAL_MODEL', skillKey: 'backend.retry', sourceId: 'RETRY_MENTAL_MODEL', itemVersion: 'v1', purpose: 'DELAYED_RECALL' } }]) },
      $transaction: vi.fn(async (callback: (tx: any) => unknown) => callback({ knowledgeStateProjection: { upsert }, goalPlan: { update } })),
    };
    const service = new KnowledgeStateService(db);

    const result = await service.getCurrent('learner-1');
    await service.getCurrent('learner-1');

    expect(result.status).toBe('READY');
    expect(update).not.toHaveBeenCalled();
    for (const [projection] of upsert.mock.calls) expect(projection.update).toEqual({});
    expect(result.projections[0]).toMatchObject({ claimKey: 'retry-classification', state: 'VERIFIED' });
    expect(result.excludedEvidence).toEqual(expect.arrayContaining([expect.objectContaining({ id: 'retrieval:training-1:retry-classification' })]));
    expect(upsert).toHaveBeenCalledWith(expect.objectContaining({ where: expect.objectContaining({ goalPlanId_claimKey_policyVersion_inputFingerprint: expect.objectContaining({ goalPlanId: 'goal-1', claimKey: 'retry-classification', policyVersion: 'claim-evidence-v1' }) }) }));
  });

  it('returns a fail-closed status when the active goal has no published requirement snapshot', async () => {
    const db: any = { goalPlan: { findFirst: vi.fn().mockResolvedValue({ id: 'goal-1', requirementSnapshot: [] }) } };
    const result = await new KnowledgeStateService(db).getCurrent('learner-1');
    expect(result).toMatchObject({ goalPlanId: 'goal-1', status: 'NEEDS_PUBLISHED_PACK', projections: [] });
  });

  it('interprets objective and practical criteria independently instead of using aggregate results', async () => {
    const upsert = vi.fn();
    const db: any = {
      goalPlan: { findFirst: vi.fn().mockResolvedValue({ id: 'goal-criteria', requirementSnapshot: [{ claimKey: 'claim', description: 'Claim', conceptKeys: [], skillKeys: ['skill'], unitKeys: ['unit'], criteria: [{ key: 'objective-a', source: 'OBJECTIVE', itemKeys: ['Q1'] }, { key: 'objective-b', source: 'OBJECTIVE', itemKeys: ['Q2'] }, { key: 'practical-a', source: 'PRACTICAL', rubricKeys: ['criterion-a'] }] }], updatedAt: new Date() }), update: vi.fn() },
      objectiveAssessmentEvidence: { findMany: vi.fn().mockResolvedValue([{ id: 'objective-mixed', skillKeys: ['skill'], conceptKeys: [], definitionVersion: 'v1', createdAt: new Date(), provenance: { itemResults: [{ itemKey: 'Q1', isCorrect: true }, { itemKey: 'Q2', isCorrect: false }] } }]) },
      masteryEvidence: { findMany: vi.fn().mockResolvedValue([{ id: 'practical-aggregate-pass', sourceType: 'PRACTICAL_TASK', skillKey: 'skill', score: 95, createdAt: new Date(), evidence: { taskDefinitionVersion: 'v1', rubricVersion: 'v1', rubricResult: { 'criterion-a': { status: 'APPROVED' } } } }]) },
      spacedReviewAttempt: { findMany: vi.fn().mockResolvedValue([]) },
      $transaction: vi.fn(async (callback: (tx: any) => unknown) => callback({ knowledgeStateProjection: { upsert }, goalPlan: { update: vi.fn() } })),
    };
    const result = await new KnowledgeStateService(db).getCurrent('learner-1');
    expect(result.projections[0]).toMatchObject({ state: 'INSUFFICIENT', achievement: 'BELOW', missingCriteria: [] });
    expect(result.projections[0].reasonCodes).toContain('FAILED_CRITERION');
    expect(upsert).toHaveBeenCalled();
  });

  it('does not let an aggregate passed flag bypass a published criterion score', async () => {
    const upsert = vi.fn();
    const db: any = {
      goalPlan: { findFirst: vi.fn().mockResolvedValue({ id: 'goal-pass-condition', requirementSnapshot: [{ claimKey: 'claim', description: 'Claim', conceptKeys: [], skillKeys: ['skill'], unitKeys: ['unit'], criteria: [{ key: 'practical-a', source: 'PRACTICAL', rubricKeys: ['criterion-a'], minScore: 80 }] }], updatedAt: new Date() }) },
      objectiveAssessmentEvidence: { findMany: vi.fn().mockResolvedValue([]) },
      masteryEvidence: { findMany: vi.fn().mockResolvedValue([{ id: 'practical-conflicting', sourceType: 'PRACTICAL_TASK', skillKey: 'skill', createdAt: new Date(), evidence: { taskDefinitionVersion: 'v1', rubricVersion: 'v1', rubricResult: { 'criterion-a': { passed: true, score: 70 } } } }]) },
      spacedReviewAttempt: { findMany: vi.fn().mockResolvedValue([]) },
      $transaction: vi.fn(async (callback: (tx: any) => unknown) => callback({ knowledgeStateProjection: { upsert }, goalPlan: { update: vi.fn() } })),
    };

    const result = await new KnowledgeStateService(db).getCurrent('learner-1');

    expect(result.projections[0]).toMatchObject({ state: 'INSUFFICIENT', achievement: 'BELOW' });
    expect(result.projections[0].reasonCodes).toContain('FAILED_CRITERION');
    expect(upsert).toHaveBeenCalled();
  });

  it('does not mark an objective criterion passed when one pinned item result is missing', async () => {
    const upsert = vi.fn();
    const db: any = {
      goalPlan: { findFirst: vi.fn().mockResolvedValue({ id: 'goal-item-coverage', requirementSnapshot: [{ claimKey: 'claim', description: 'Claim', conceptKeys: [], skillKeys: ['skill'], unitKeys: ['unit'], criteria: [{ key: 'objective', source: 'OBJECTIVE', itemKeys: ['Q1', 'Q2'] }] }], updatedAt: new Date() }) },
      objectiveAssessmentEvidence: { findMany: vi.fn().mockResolvedValue([{ id: 'objective-partial', skillKeys: ['skill'], definitionVersion: 'v1', createdAt: new Date(), provenance: { itemResults: [{ itemKey: 'Q1', isCorrect: true }] } }]) },
      masteryEvidence: { findMany: vi.fn().mockResolvedValue([]) },
      spacedReviewAttempt: { findMany: vi.fn().mockResolvedValue([]) },
      $transaction: vi.fn(async (callback: (tx: any) => unknown) => callback({ knowledgeStateProjection: { upsert }, goalPlan: { update: vi.fn() } })),
    };

    const result = await new KnowledgeStateService(db).getCurrent('learner-1');

    expect(result.projections[0]).toMatchObject({ state: 'UNKNOWN', achievement: 'UNOBSERVED' });
    expect(result.excludedEvidence).toEqual(expect.arrayContaining([expect.objectContaining({ reason: 'INCOMPLETE_ITEM_RESULTS' })]));
  });

  it('uses deterministic grading pointsEarned when evaluating an objective minScore', async () => {
    const upsert = vi.fn();
    const db: any = {
      goalPlan: {
        findFirst: vi.fn().mockResolvedValue({
          id: 'goal-objective-score',
          requirementSnapshot: [{
            claimKey: 'claim',
            description: 'Claim',
            conceptKeys: [],
            skillKeys: ['skill'],
            unitKeys: ['unit'],
            criteria: [{ key: 'objective', source: 'OBJECTIVE', itemKeys: ['Q1'], minScore: 70, producerVersionId: 'assessment-v1' }],
          }],
          updatedAt: new Date(),
        }),
        update: vi.fn(),
      },
      objectiveAssessmentEvidence: {
        findMany: vi.fn().mockResolvedValue([{
          id: 'objective-score',
          assessmentVersionId: 'assessment-v1',
          skillKeys: ['skill'],
          conceptKeys: [],
          definitionVersion: 'v1',
          createdAt: new Date(),
          provenance: { itemResults: [{ itemKey: 'Q1', isCorrect: true, pointsEarned: 100, maxPoints: 100 }] },
        }]),
      },
      masteryEvidence: { findMany: vi.fn().mockResolvedValue([]) },
      spacedReviewAttempt: { findMany: vi.fn().mockResolvedValue([]) },
      $transaction: vi.fn(async (callback: (tx: any) => unknown) => callback({ knowledgeStateProjection: { upsert }, goalPlan: { update: vi.fn() } })),
    };

    const result = await new KnowledgeStateService(db).getCurrent('learner-1');

    expect(result.projections[0]).toMatchObject({ state: 'VERIFIED', achievement: 'ATTAINED' });
  });

  it('does not mark a practical criterion passed when one pinned rubric result is missing', async () => {
    const upsert = vi.fn();
    const db: any = {
      goalPlan: { findFirst: vi.fn().mockResolvedValue({ id: 'goal-rubric-coverage', requirementSnapshot: [{ claimKey: 'claim', description: 'Claim', conceptKeys: [], skillKeys: ['skill'], unitKeys: ['unit'], criteria: [{ key: 'practical', source: 'PRACTICAL', rubricKeys: ['R1', 'R2'] }] }], updatedAt: new Date() }) },
      objectiveAssessmentEvidence: { findMany: vi.fn().mockResolvedValue([]) },
      masteryEvidence: { findMany: vi.fn().mockResolvedValue([{ id: 'practical-partial', sourceType: 'PRACTICAL_TASK', skillKey: 'skill', createdAt: new Date(), evidence: { taskDefinitionVersion: 'v1', rubricVersion: 'v1', rubricResult: { R1: { passed: true, score: 90 } } } }]) },
      spacedReviewAttempt: { findMany: vi.fn().mockResolvedValue([]) },
      $transaction: vi.fn(async (callback: (tx: any) => unknown) => callback({ knowledgeStateProjection: { upsert }, goalPlan: { update: vi.fn() } })),
    };

    const result = await new KnowledgeStateService(db).getCurrent('learner-1');

    expect(result.projections[0]).toMatchObject({ state: 'UNKNOWN', achievement: 'UNOBSERVED' });
    expect(result.excludedEvidence).toEqual(expect.arrayContaining([expect.objectContaining({ reason: 'INCOMPLETE_RUBRIC_RESULTS' })]));
  });

  it('normalizes binary delayed retrieval grading for a published minScore criterion', async () => {
    const upsert = vi.fn();
    const dueAt = new Date('2026-09-01T00:00:00.000Z');
    const db: any = {
      goalPlan: { findFirst: vi.fn().mockResolvedValue({ id: 'goal-retrieval-score', requirementSnapshot: [{ claimKey: 'claim', description: 'Claim', conceptKeys: [], skillKeys: ['skill'], unitKeys: ['unit'], criteria: [{ key: 'delayed', source: 'RETRIEVAL', retrievalItemIds: ['review-1'], minScore: 70 }], verification: { requiresDelayedRecall: true } }], updatedAt: new Date() }) },
      objectiveAssessmentEvidence: { findMany: vi.fn().mockResolvedValue([]) },
      masteryEvidence: { findMany: vi.fn().mockResolvedValue([]) },
      spacedReviewAttempt: { findMany: vi.fn().mockResolvedValue([{ id: 'attempt-1', itemId: 'review-1', purpose: 'DELAYED_RECALL', attemptType: 'DELAYED_RECALL', isCorrect: true, serverGraded: true, itemVersion: 'v1', dueAt, reviewedAt: new Date('2026-09-03T00:00:00.000Z'), item: { id: 'review-1', sourceId: 'unit', skillKey: 'skill', itemVersion: 'v1', purpose: 'DELAYED_RECALL' } }]) },
      $transaction: vi.fn(async (callback: (tx: any) => unknown) => callback({ knowledgeStateProjection: { upsert }, goalPlan: { update: vi.fn() } })),
    };

    const result = await new KnowledgeStateService(db).getCurrent('learner-1');

    expect(result.projections[0]).toMatchObject({ state: 'VERIFIED', achievement: 'ATTAINED' });
    expect(upsert).toHaveBeenCalledWith(expect.objectContaining({
      create: expect.objectContaining({ evidenceRefs: ['retrieval:attempt-1:claim'] }),
    }));
  });

  it('filters out evidence from a mismatched producerVersionId', async () => {
    const upsert = vi.fn();
    const db: any = {
      goalPlan: {
        findFirst: vi.fn().mockResolvedValue({
          id: 'goal-producer-pin',
          requirementSnapshot: [{
            claimKey: 'claim',
            description: 'Claim',
            conceptKeys: [],
            skillKeys: ['skill'],
            unitKeys: ['unit'],
            criteria: [{
              key: 'objective',
              source: 'OBJECTIVE',
              itemKeys: ['Q1'],
              producerVersionId: 'pinned-assessment-version-1',
            }],
            verification: undefined,
          }],
          updatedAt: new Date(),
        }),
      },
      objectiveAssessmentEvidence: {
        findMany: vi.fn().mockResolvedValue([{
          id: 'obj-mismatched',
          assessmentVersionId: 'other-assessment-version-2',
          skillKeys: ['skill'],
          definitionVersion: 'v1',
          createdAt: new Date(),
          provenance: { itemResults: [{ itemKey: 'Q1', isCorrect: true }] },
        }]),
      },
      masteryEvidence: { findMany: vi.fn().mockResolvedValue([]) },
      spacedReviewAttempt: { findMany: vi.fn().mockResolvedValue([]) },
      $transaction: vi.fn(async (callback: (tx: any) => unknown) => callback({ knowledgeStateProjection: { upsert }, goalPlan: { update: vi.fn() } })),
    };

    const result = await new KnowledgeStateService(db).getCurrent('learner-1');
    expect(result.projections[0]).toMatchObject({ state: 'UNKNOWN', achievement: 'UNOBSERVED', missingCriteria: ['objective'] });
  });

  it('aligns canonical retrieval itemVersion with pack definitionVersion', async () => {
    const upsert = vi.fn();
    const dueAt = new Date('2026-09-01T00:00:00.000Z');
    const db: any = {
      goalPlan: {
        findFirst: vi.fn().mockResolvedValue({
          id: 'goal-canonical-version',
          packVersionId: 'pack-be-v1',
          requirementSnapshot: [{
            claimKey: 'claim',
            description: 'Claim',
            conceptKeys: [],
            skillKeys: ['skill'],
            unitKeys: ['unit'],
            definitionVersion: 'canonical-backend-retry-v1',
            criteria: [{ key: 'delayed', source: 'RETRIEVAL', retrievalItemIds: ['review-1'] }],
            verification: { requiresDelayedRecall: true },
          }],
          updatedAt: new Date(),
        }),
      },
      objectiveAssessmentEvidence: { findMany: vi.fn().mockResolvedValue([]) },
      masteryEvidence: { findMany: vi.fn().mockResolvedValue([]) },
      spacedReviewAttempt: {
        findMany: vi.fn().mockResolvedValue([{
          id: 'attempt-1',
          itemId: 'review-1',
          purpose: 'DELAYED_RECALL',
          attemptType: 'DELAYED_RECALL',
          isCorrect: true,
          serverGraded: true,
          itemVersion: 'v1',
          dueAt,
          reviewedAt: new Date('2026-09-03T00:00:00.000Z'),
          item: { id: 'review-1', sourceId: 'unit', skillKey: 'skill', itemVersion: 'v1', purpose: 'DELAYED_RECALL' },
        }]),
      },
      $transaction: vi.fn(async (callback: (tx: any) => unknown) => callback({ knowledgeStateProjection: { upsert }, goalPlan: { update: vi.fn() } })),
    };

    const result = await new KnowledgeStateService(db).getCurrent('learner-1');
    expect(result.projections[0]).toMatchObject({ state: 'VERIFIED', freshness: 'CURRENT' });
  });

  it('supersedes earlier retrieval attempts on the same item, preventing trapped CONFLICT state', async () => {
    const upsert = vi.fn();
    const dueAt = new Date('2026-09-01T00:00:00.000Z');
    const db: any = {
      goalPlan: {
        findFirst: vi.fn().mockResolvedValue({
          id: 'goal-supersede-retrieval',
          packVersionId: 'pack-be-v1',
          requirementSnapshot: [{
            claimKey: 'claim-supersede',
            description: 'Claim',
            conceptKeys: [],
            skillKeys: ['skill'],
            unitKeys: ['unit'],
            definitionVersion: 'canonical-backend-retry-v1',
            criteria: [{ key: 'delayed', source: 'RETRIEVAL', retrievalItemIds: ['review-1'] }],
            verification: { requiresDelayedRecall: true },
          }],
          updatedAt: new Date(),
        }),
      },
      objectiveAssessmentEvidence: { findMany: vi.fn().mockResolvedValue([]) },
      masteryEvidence: { findMany: vi.fn().mockResolvedValue([]) },
      spacedReviewAttempt: {
        findMany: vi.fn().mockResolvedValue([
          {
            id: 'attempt-failed',
            itemId: 'review-1',
            purpose: 'DELAYED_RECALL',
            attemptType: 'DELAYED_RECALL',
            isCorrect: false,
            serverGraded: true,
            itemVersion: 'v1',
            dueAt,
            reviewedAt: new Date('2026-09-02T00:00:00.000Z'),
            item: { id: 'review-1', sourceId: 'unit', skillKey: 'skill', itemVersion: 'v1', purpose: 'DELAYED_RECALL' },
          },
          {
            id: 'attempt-passed',
            itemId: 'review-1',
            purpose: 'DELAYED_RECALL',
            attemptType: 'DELAYED_RECALL',
            isCorrect: true,
            serverGraded: true,
            itemVersion: 'v1',
            dueAt,
            reviewedAt: new Date('2026-09-04T00:00:00.000Z'),
            item: { id: 'review-1', sourceId: 'unit', skillKey: 'skill', itemVersion: 'v1', purpose: 'DELAYED_RECALL' },
          },
        ]),
      },
      $transaction: vi.fn(async (callback: (tx: any) => unknown) => callback({ knowledgeStateProjection: { upsert }, goalPlan: { update: vi.fn() } })),
    };

    const result = await new KnowledgeStateService(db).getCurrent('learner-1');
    expect(result.projections[0]).toMatchObject({
      state: 'VERIFIED',
      achievement: 'ATTAINED',
      evidenceSufficiency: 'SUFFICIENT',
    });
    expect(result.projections[0].reasonCodes).not.toContain('CONFLICTING_DECISIONS');
  });
});
