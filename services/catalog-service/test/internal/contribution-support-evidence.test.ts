import { describe, expect, it, vi } from 'vitest';
import { InternalController } from '../../src/internal/internal.controller.js';
import { creatorContributionContentHash } from '../../src/modules/legacy-compat/goal-pack/contribution-review.js';

function response() {
  const result: any = { statusCode: 0, body: null };
  result.status = (code: number) => { result.statusCode = code; return result; };
  result.json = (body: unknown) => { result.body = body; return body; };
  return result;
}

const contributionMetadata = {
  schemaVersion: 1,
  author: { kind: 'CREATOR', id: 'creator-owner-1', displayName: 'Creator One' },
  scopeSummary: 'An optional standalone guide about safe request recovery.',
  rights: {
    basis: 'ORIGINAL_CREATOR_CONTENT', evidenceReference: 'Development creator attestation', hostingGranted: true,
    retainPublishedVersions: true, maintenanceAllowed: false, terms: 'Host this published version.',
  },
  relations: [],
};

function contributionVersion(overrides: Record<string, unknown> = {}) {
  return {
    id: 'pack-v2', packId: 'pack-1', version: 2, goalId: 'FOUNDATION', title: 'Request recovery guide', description: 'An optional creator contribution.',
    status: 'PUBLISHED', updatedAt: new Date('2026-10-04T00:00:00.000Z'), ownerId: 'creator-owner-1',
    targetClaims: [], requirements: [], prerequisites: [], sourceReferences: [{ title: 'HTTP semantics', uri: 'https://example.com/http', version: '2026', reviewedAt: new Date('2026-10-01T00:00:00.000Z') }],
    contributionMetadata, internalReview: { note: 'PRIVATE_INTERNAL_REVIEW' },
    pack: { id: 'pack-1', key: 'CREATOR_REQUEST_GUIDE', ownerId: 'creator-owner-1', isFoundation: false },
    units: [{
      id: 'unit-v2', key: 'REQUEST_RECOVERY', title: 'Request recovery', order: 0, conceptKey: 'request.recovery',
      summary: 'Identify whether a request can safely be repeated after a failure.', mentalModel: 'A timeout leaves the operation outcome unknown until verified.',
      examples: ['Retry an idempotent read after checking the original operation.'], counterexamples: ['Do not retry a payment write blindly.'],
      misconceptions: ['Every timeout means the server did not execute the request.'], tradeoffs: ['Retries recover transient faults but can duplicate writes.'],
      verificationCues: ['Check the original operation status before retrying.'], prerequisiteKeys: [],
      assessmentBlueprint: { claims: [], rubric: [] }, workedExample: null,
      practiceItems: [{ key: 'PRACTICE_1', prompt: 'What should be checked?', expectedAnswer: 'operation status' }],
      sourceReferences: [{ title: 'HTTP semantics', uri: 'https://example.com/http', version: '2026', reviewedAt: new Date('2026-10-01T00:00:00.000Z') }],
      freshnessAt: new Date('2026-10-01T00:00:00.000Z'), estimatedMinutes: 15,
      courseId: null, courseVersionId: null, lessonVersionId: null,
    }],
    ...overrides,
  };
}

function request(overrides: { versionId?: string; unitId?: string; userId?: string } = {}) {
  return {
    params: { id: overrides.versionId ?? 'pack-v2' },
    query: { unitId: overrides.unitId ?? 'unit-v2', userId: overrides.userId ?? 'reporting-user' },
    headers: { 'x-trace-id': 'trace-support-evidence' },
  } as any;
}

describe('Internal contribution support evidence', () => {
  it('returns exact Course-free contribution identifiers and a valid hash without content or private review fields', async () => {
    const version = contributionVersion();
    const prisma = { goalLearningPackVersion: { findUnique: vi.fn().mockResolvedValue(version) } };
    const res = response();

    await new InternalController(prisma as never, undefined as never, undefined as never, undefined as never, undefined as never, undefined as never).getContributionSupportEvidence(request(), res as any);

    expect(res.statusCode).toBe(200);
    expect(res.body.data).toMatchObject({
      packVersionId: 'pack-v2', packKey: 'CREATOR_REQUEST_GUIDE', version: 2, title: 'Request recovery guide', status: 'PUBLISHED',
      unitId: 'unit-v2', unitKey: 'REQUEST_RECOVERY', unitTitle: 'Request recovery', author: contributionMetadata.author,
      contentAvailable: true,
    });
    expect(res.body.data.contentHash).toMatch(/^[a-f0-9]{64}$/);
    expect(res.body.data.contentHash).toBe(creatorContributionContentHash(version));
    expect(res.body.data.metadata).toEqual(contributionMetadata);
    for (const field of ['description', 'summary', 'mentalModel', 'examples', 'practiceItems', 'sourceReferences', 'internalReview', 'reviewerId', 'note']) {
      expect(res.body.data).not.toHaveProperty(field);
    }
    expect(JSON.stringify(res.body.data)).not.toContain('PRIVATE_INTERNAL_REVIEW');
  });

  it('allows a Creator owner to resolve private DRAFT context and denies a different requester', async () => {
    const version = contributionVersion({ status: 'DRAFT' });
    const prisma = { goalLearningPackVersion: { findUnique: vi.fn().mockResolvedValue(version) } };
    const controller = new InternalController(prisma as never, undefined as never, undefined as never, undefined as never, undefined as never, undefined as never);
    const ownerResponse = response();
    const foreignResponse = response();

    await controller.getContributionSupportEvidence(request({ userId: 'creator-owner-1' }), ownerResponse as any);
    await controller.getContributionSupportEvidence(request({ userId: 'another-creator' }), foreignResponse as any);

    expect(ownerResponse.statusCode).toBe(200);
    expect(ownerResponse.body.data.status).toBe('DRAFT');
    expect(ownerResponse.body.data.contentAvailable).toBe(false);
    expect(foreignResponse.statusCode).toBe(403);
    expect(foreignResponse.body.data).toBeNull();
  });

  it('rejects Foundation versions and Units from another revision', async () => {
    const foundationVersion = contributionVersion({ pack: { id: 'pack-1', key: 'FOUNDATION_PACK', ownerId: 'platform', isFoundation: true } });
    const foundationPrisma = { goalLearningPackVersion: { findUnique: vi.fn().mockResolvedValue(foundationVersion) } };
    const foundationResponse = response();
    await new InternalController(foundationPrisma as never, undefined as never, undefined as never, undefined as never, undefined as never, undefined as never).getContributionSupportEvidence(request(), foundationResponse as any);
    expect(foundationResponse.statusCode).toBe(404);

    const contributionPrisma = { goalLearningPackVersion: { findUnique: vi.fn().mockResolvedValue(contributionVersion()) } };
    const crossVersionResponse = response();
    await new InternalController(contributionPrisma as never, undefined as never, undefined as never, undefined as never, undefined as never, undefined as never).getContributionSupportEvidence(request({ unitId: 'unit-v1' }), crossVersionResponse as any);
    expect(crossVersionResponse.statusCode).toBe(409);
    expect(contributionPrisma.goalLearningPackVersion.findUnique).toHaveBeenCalledWith(expect.objectContaining({ where: { id: 'pack-v2' } }));
  });

  it.each([
    ['courseId', { courseId: 'course-1' }],
    ['courseVersionId', { courseVersionId: 'course-version-1' }],
    ['lessonVersionId', { lessonVersionId: 'lesson-version-1' }],
  ])('rejects a contribution Unit linked to a %s', async (_field, link) => {
    const version = contributionVersion({ units: [{ ...contributionVersion().units[0], ...link }] });
    const prisma = { goalLearningPackVersion: { findUnique: vi.fn().mockResolvedValue(version) } };
    const res = response();

    await new InternalController(prisma as never, undefined as never, undefined as never, undefined as never, undefined as never, undefined as never).getContributionSupportEvidence(request(), res as any);

    expect(res.statusCode).toBe(409);
    expect(res.body.data).toBeNull();
  });

  it('returns a body-free, unavailable context for an exact WITHDRAWN contribution revision', async () => {
    const version = contributionVersion({ status: 'WITHDRAWN' });
    const prisma = { goalLearningPackVersion: { findUnique: vi.fn().mockResolvedValue(version) } };
    const res = response();

    await new InternalController(prisma as never, undefined as never, undefined as never, undefined as never, undefined as never, undefined as never).getContributionSupportEvidence(request(), res as any);

    expect(res.statusCode).toBe(200);
    expect(res.body.data).toMatchObject({ status: 'WITHDRAWN', contentAvailable: false, unitId: 'unit-v2', unitKey: 'REQUEST_RECOVERY' });
    for (const field of ['description', 'summary', 'mentalModel', 'examples', 'practiceItems', 'sourceReferences', 'internalReview']) {
      expect(res.body.data).not.toHaveProperty(field);
    }
    expect(JSON.stringify(res.body.data)).not.toContain('operation outcome unknown');
    expect(JSON.stringify(res.body.data)).not.toContain('PRIVATE_INTERNAL_REVIEW');
  });
});
