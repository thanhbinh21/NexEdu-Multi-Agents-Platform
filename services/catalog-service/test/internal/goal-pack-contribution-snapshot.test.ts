import { describe, expect, it, vi } from 'vitest';
import { InternalController } from '../../src/internal/internal.controller.js';
import { creatorContributionContentHash } from '../../src/modules/legacy-compat/goal-pack/contribution-review.js';

function response() {
  const result: any = { statusCode: 0, body: null };
  result.status = (code: number) => { result.statusCode = code; return result; };
  result.json = (body: unknown) => { result.body = body; return body; };
  return result;
}

describe('Internal goal pack snapshot', () => {
  it.each([true, false])('preserves attribution and only projects matching editorial proof (matching=%s)', async (matching) => {
    const metadata = {
      schemaVersion: 1,
      author: { kind: 'CREATOR', id: 'creator-1', displayName: 'Creator One' },
      scopeSummary: 'A standalone guide.',
      rights: {
        basis: 'ORIGINAL_CREATOR_CONTENT', evidenceReference: 'Creator attestation', hostingGranted: true,
        retainPublishedVersions: true, maintenanceAllowed: false, terms: 'Host while available.',
      },
      relations: [],
    };
    const version = {
      id: 'pack-v2', packId: 'pack-1', version: 2, goalId: 'FOUNDATION', title: 'Creator Pack', description: null,
      status: 'PUBLISHED', publishedAt: new Date('2026-10-01T00:00:00.000Z'), targetClaims: [], requirements: [],
      prerequisites: [], sourceReferences: [], contributionMetadata: metadata,
      pack: { key: 'CREATOR_PACK', title: 'Creator Pack', isFoundation: false }, units: [],
    };
    const internalReview = {
      authority: 'NEXEDU_EDITORIAL', reviewerId: 'private-reviewer', reviewedAt: '2026-10-03T10:00:00.000Z',
      contentHash: matching ? creatorContributionContentHash(version) : '0'.repeat(64), note: 'Private operational review note', relationDecisions: [],
    };
    Object.assign(version, { internalReview });
    const prisma = { goalLearningPackVersion: { findUnique: vi.fn().mockResolvedValue(version) } };
    const controller = new InternalController(prisma as never, undefined as never, undefined as never, undefined as never, undefined as never, undefined as never);
    const res = response();

    await controller.getGoalPackVersionSnapshot({ headers: { 'x-trace-id': 'trace-snapshot' }, params: { id: 'pack-v2' } } as any, res);

    expect(res.statusCode).toBe(200);
    expect(res.body.data.contributionMetadata).toEqual(metadata);
    expect(res.body.data.contributionReview).toEqual(matching ? {
      authority: 'NEXEDU_EDITORIAL', reviewedAt: internalReview.reviewedAt,
      contentHash: internalReview.contentHash, relationDecisions: [],
    } : null);
    expect(JSON.stringify(res.body.data)).not.toContain('private-reviewer');
    expect(JSON.stringify(res.body.data)).not.toContain('Private operational review note');
    expect(prisma.goalLearningPackVersion.findUnique).toHaveBeenCalledWith(expect.objectContaining({ where: { id: 'pack-v2' } }));
  });
});
