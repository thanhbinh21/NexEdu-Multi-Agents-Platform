import { describe, expect, it, vi } from 'vitest';
import { randomUUID } from 'node:crypto';
import { PrismaService } from '../../../prisma/prisma.service.js';
import { CompanionContextResolver, readCompanionLearningEvidence } from './companion-context.js';

const actor = { userId: 'g2-owner', role: 'STUDENT', traceId: 'g2-evidence' } as const;
const signal = () => new AbortController().signal;

describe('owner-scoped learning evidence', () => {
  it('reads one fresh catalog per resolution even with multiple study sources', async () => {
    const catalog = vi.fn().mockResolvedValue({ dataset: { items: [], roadmaps: [] } });
    const resolver = new CompanionContextResolver({ catalog, publicItem: vi.fn(), roadmaps: {} } as never);
    const refs = ['redis-ttl', 'redis-cache', 'redis-keys'].map(id => ({ kind: 'ITEM' as const, id }));
    for (const round of [1, 2]) {
      const result = await resolver.resolveCompanionContexts(actor, refs, signal());
      expect(result.rejected).toHaveLength(3);
      expect(catalog).toHaveBeenCalledTimes(round);
    }
  });

  it('projects only active verified evidence for exact topics without private grading payloads', async () => {
    const masteryEvidence = { findMany: vi.fn().mockResolvedValue([
      { id: 'ev-1', userId: actor.userId, skillKey: 'sql', sourceType: 'PRACTICAL', sourceId: 'submission-1',
        status: 'ACTIVE', verifiedAt: new Date('2026-12-01'), policyVersion: 'grading-v1',
        claimLevel: 1, evidenceLevel: 2, score: 80, evidenceHash: 'a'.repeat(64),
        evidence: { privateAnswer: 'never export' } },
    ]) };
    const spacedReviewAttempt = { findMany: vi.fn().mockResolvedValue([]) };
    const evidence = await readCompanionLearningEvidence({ masteryEvidence, spacedReviewAttempt } as never,
      actor, ['sql'], signal());
    expect(masteryEvidence.findMany).toHaveBeenCalledWith(expect.objectContaining({
      where: expect.objectContaining({ userId: actor.userId, status: 'ACTIVE', skillKey: { in: ['sql'] }, verifiedAt: { not: null } }),
      take: 20,
    }));
    expect(evidence).toEqual([expect.objectContaining({ origin: 'LEARNING_EVIDENCE', sourceId: 'ev-1',
      topicKey: 'sql', claimLevel: 1, evidenceLevel: 2, policyVersion: 'grading-v1' })]);
    expect(JSON.stringify(evidence)).not.toContain('privateAnswer');
  });

  it('keeps deterministic review observations separate from verified mastery and excludes superseded versions', async () => {
    const prisma = {
      masteryEvidence: { findMany: vi.fn().mockResolvedValue([]) },
      spacedReviewAttempt: { findMany: vi.fn().mockResolvedValue([
        { id: 'attempt-1', userId: actor.userId, itemVersion: 'v1', serverGraded: true, graderVersion: 'deterministic-v1',
          isCorrect: false, reviewedAt: new Date('2026-12-01'), item: { skillKey: 'sql', itemVersion: 'v1' } },
        { id: 'attempt-2', userId: actor.userId, itemVersion: 'v0', serverGraded: true, graderVersion: 'deterministic-v1',
          isCorrect: true, reviewedAt: new Date('2026-12-01'), item: { skillKey: 'sql', itemVersion: 'v1' } },
      ]) },
    };
    const evidence = await readCompanionLearningEvidence(prisma as never, actor, ['sql'], signal());
    expect(evidence).toEqual([expect.objectContaining({ sourceId: 'attempt-1', kind: 'DETERMINISTIC_REVIEW', isCorrect: false })]);
    expect(evidence[0]).not.toHaveProperty('claimLevel');
  });

  it('does not treat canonical roadmap item ids as skill keys when projecting learning evidence', async () => {
    const evidence = [{ origin: 'LEARNING_EVIDENCE', kind: 'VERIFIED_MASTERY', sourceId: 'ev-1', topicKey: 'sql',
      observedAt: '2026-12-01T00:00:00.000Z', policyVersion: 'grading-v1', claimLevel: 1, evidenceLevel: 2 }] as const;
    const readLearningEvidence = vi.fn().mockResolvedValue(evidence);
    const get = vi.fn().mockResolvedValue(null);
    const resolver = new CompanionContextResolver({ roadmaps: { get }, readLearningEvidence,
      catalog: vi.fn(), publicItem: vi.fn() } as never);
    const refs = [{ kind: 'MY_ROADMAP', id: '11111111-1111-4111-8111-111111111111' }] as const;
    expect((await resolver.resolveCompanionContexts(actor, [...refs], signal())).contexts).toEqual([]);
    expect(readLearningEvidence).not.toHaveBeenCalled();
    get.mockResolvedValue({ id: refs[0].id, title: 'SQL', status: 'ACTIVE', revision: 1,
      document: { placements: [{ id: 'p1', ref: { kind: 'CANONICAL', itemId: 'roadmap-item-sql-101' } }] } });
    const generic = (await resolver.resolveCompanionContexts(actor, [...refs], signal())).contexts[0];
    expect(generic.learningEvidence).toBeUndefined();
    expect(readLearningEvidence).not.toHaveBeenCalled();
    const first = (await resolver.resolveCompanionContexts(actor, [...refs], signal(), { includeLearningEvidence: true })).contexts[0];
    expect(first.learningEvidence).toBeUndefined();
    expect(first.omittedFields).toContain('learning evidence: roadmap item-to-skill mapping unavailable');
    expect(first.providerDisposition).toBe('LOCAL_ONLY');
    expect(first.freshness.contentHash).not.toBe(generic.freshness.contentHash);
    const next = (await resolver.resolveCompanionContexts(actor, [...refs], signal(), { includeLearningEvidence: true })).contexts[0];
    expect(next.freshness.contentHash).toBe(first.freshness.contentHash);
    expect(readLearningEvidence).not.toHaveBeenCalled();
  });
});

describe.skipIf(process.env.RUN_DATABASE_TESTS !== 'true')('learning evidence on verified Development owner DB', () => {
  it('reads only the current owner evidence and deterministic versions, preserving historical records', async () => {
    const prisma = new PrismaService();
    const rollback = new Error('ROLLBACK_G2_EVIDENCE_FIXTURE');
    const userId = `g2-evidence-${randomUUID()}`;
    try {
      await expect(prisma.$transaction(async tx => {
        const current = await tx.masteryEvidence.create({ data: { userId, skillKey: 'g2-sql', sourceType: 'G2_FIXTURE', sourceId: randomUUID(),
          score: 70, claimLevel: 1, evidenceLevel: 1, verifiedAt: new Date(), policyVersion: 'g2-fixture-v1' } });
        const source = await tx.spacedReviewItem.create({ data: { userId, skillKey: 'g2-sql', sourceType: 'G2_FIXTURE', sourceId: randomUUID(), prompt: 'Fixture', itemVersion: 'v2' } });
        await tx.spacedReviewAttempt.create({ data: { userId, itemId: source.id, itemVersion: 'v1', isCorrect: true } });
        const recent = await tx.spacedReviewAttempt.create({ data: { userId, itemId: source.id, itemVersion: 'v2', isCorrect: false } });
        const reader = { masteryEvidence: tx.masteryEvidence, spacedReviewAttempt: tx.spacedReviewAttempt } as never;
        const owned = { ...actor, userId };
        const first = await readCompanionLearningEvidence(reader, owned, ['g2-sql'], signal());
        expect(first.map(item => item.sourceId)).toEqual([current.id, recent.id]);
        expect(await readCompanionLearningEvidence(reader, actor, ['g2-sql'], signal())).toEqual([]);
        await tx.masteryEvidence.update({ where: { id: current.id }, data: { status: 'SUPERSEDED' } });
        expect((await readCompanionLearningEvidence(reader, owned, ['g2-sql'], signal())).map(item => item.sourceId)).toEqual([recent.id]);
        expect(await tx.masteryEvidence.count({ where: { id: current.id } })).toBe(1);
        throw rollback;
      }, { timeout: 20_000 })).rejects.toBe(rollback);
    } finally { await prisma.$disconnect(); }
  }, 30_000);
});
