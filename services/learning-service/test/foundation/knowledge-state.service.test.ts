import { describe, expect, it, vi } from 'vitest';
import { KnowledgeStateService } from '../../src/foundation/knowledge-state.service.js';

describe('KnowledgeStateService', () => {
  it('projects objective, practical and delayed recall evidence through one claim policy', async () => {
    const upsert = vi.fn();
    const update = vi.fn();
    const db: any = {
      goalPlan: {
        findFirst: vi.fn().mockResolvedValue({ id: 'goal-1', packVersionId: 'pack-v1', requirementVersion: 'pack:pack-v1:v1', requirementHash: 'hash', requirementSnapshot: [{
          claimKey: 'retry-classification', description: 'Retry classification', conceptKeys: ['RETRY_REASONING'], skillKeys: ['backend.retry'], unitKeys: ['RETRY_MENTAL_MODEL'], criteria: [{ key: 'objective', source: 'OBJECTIVE', itemKeys: ['Q1'] }, { key: 'practical', source: 'PRACTICAL', rubricKeys: ['retry'] }], verification: { requiresDelayedRecall: true },
        }], updatedAt: new Date('2026-09-01') }),
        update,
      },
      objectiveAssessmentEvidence: { findMany: vi.fn().mockResolvedValue([{ id: 'objective-1', status: 'ACTIVE', skillKeys: ['backend.retry'], conceptKeys: ['RETRY_REASONING'], isPassed: true, percentage: 90, definitionVersion: 'v1', createdAt: new Date('2026-09-01'), provenance: { itemResults: [{ itemKey: 'Q1', isCorrect: true }] } }]) },
      masteryEvidence: { findMany: vi.fn().mockResolvedValue([{ id: 'practical-1', status: 'ACTIVE', sourceType: 'PRACTICAL_TASK', skillKey: 'backend.retry', score: 85, verifiedAt: new Date('2026-09-02'), createdAt: new Date('2026-09-02'), evidence: { rubricResult: { retry: { score: 85 } } } }]) },
      spacedReviewAttempt: { findMany: vi.fn().mockResolvedValue([{ id: 'training-1', userId: 'learner-1', purpose: 'TRAINING', isCorrect: true, reviewedAt: new Date('2026-09-03'), item: { skillKey: 'backend.retry', sourceId: 'RETRY_MENTAL_MODEL', itemVersion: 'v1', purpose: 'TRAINING' } }, { id: 'delayed-1', userId: 'learner-1', purpose: 'DELAYED_RECALL', isCorrect: true, reviewedAt: new Date('2026-09-04'), item: { skillKey: 'backend.retry', sourceId: 'RETRY_MENTAL_MODEL', itemVersion: 'v1', purpose: 'DELAYED_RECALL' } }]) },
      $transaction: vi.fn(async (callback: (tx: any) => unknown) => callback({ knowledgeStateProjection: { upsert }, goalPlan: { update } })),
    };
    const service = new KnowledgeStateService(db);

    const result = await service.getCurrent('learner-1');

    expect(result.status).toBe('READY');
    expect(result.projections[0]).toMatchObject({ claimKey: 'retry-classification', state: 'VERIFIED' });
    expect(result.excludedEvidence).toEqual(expect.arrayContaining([expect.objectContaining({ id: 'retrieval:training-1:retry-classification' })]));
    expect(upsert).toHaveBeenCalledWith(expect.objectContaining({ where: expect.objectContaining({ goalPlanId_claimKey_policyVersion_inputFingerprint: expect.objectContaining({ goalPlanId: 'goal-1', claimKey: 'retry-classification', policyVersion: 'claim-evidence-v1' }) }) }));
  });

  it('returns a fail-closed status when the active goal has no published requirement snapshot', async () => {
    const db: any = { goalPlan: { findFirst: vi.fn().mockResolvedValue({ id: 'goal-1', requirementSnapshot: [] }) } };
    const result = await new KnowledgeStateService(db).getCurrent('learner-1');
    expect(result).toMatchObject({ goalPlanId: 'goal-1', status: 'NEEDS_PUBLISHED_PACK', projections: [] });
  });
});
