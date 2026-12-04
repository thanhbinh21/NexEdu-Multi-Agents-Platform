import { describe, expect, it, vi } from 'vitest';

vi.mock('../../../infrastructure/clients/auth-client.js', () => ({
  checkCreatorMutationEligibility: vi.fn().mockResolvedValue({ allowed: true }),
  fetchInternalUsersBatch: vi.fn(),
  fetchPublicCreators: vi.fn(),
  resolveCreatorAvatar: vi.fn(),
}));
vi.mock('../../../infrastructure/clients/media-client.js', () => ({ fetchInternalMediaReadiness: vi.fn().mockResolvedValue(new Map()) }));
vi.mock('../../../infrastructure/clients/ai-creator-path-thumbnail-client.js', () => ({ requestCreatorPathThumbnail: vi.fn() }));

import { CreatorLearningPathService } from './creator-learning-path.service.js';

const PATH_ID = '11111111-1111-4111-8111-111111111111';
const CREATOR_ID = 'creator-1';
const CONTENT_ID = '22222222-2222-4222-8222-222222222222';
const VERSION_ID = '33333333-3333-4333-8333-333333333333';

function publicationSnapshot(contentIds: string[]) {
  return {
    schemaVersion: 2,
    learningMode: 'FREE',
    title: 'Lộ trình',
    description: '',
    goal: '',
    targetAudience: '',
    prerequisites: [],
    estimatedHours: null,
    stages: [{
      id: 'stage-1',
      title: 'Chặng 1',
      entries: contentIds.map((contentId, index) => ({
        id: `entry-${index + 1}`,
        kind: 'CONTENT',
        contentId,
        context: 'Nội dung trong chặng.',
      })),
    }],
  };
}

function createService(options: {
  qaEnabled?: boolean | null;
  qaConfigurationRevision?: number;
  snapshotContentIds?: string[];
  contentOwnerId?: string;
  versionBelongsToContent?: boolean;
} = {}) {
  const creatorLearningPath = {
    findFirst: vi.fn().mockResolvedValue({
      id: PATH_ID,
      creatorId: CREATOR_ID,
      status: 'ARCHIVED',
      publishedAt: new Date('2026-01-01T00:00:00.000Z'),
      qaEnabled: options.qaEnabled ?? null,
      qaConfigurationRevision: options.qaConfigurationRevision ?? 0,
    }),
  };
  const creatorLearningPathPublication = {
    findUnique: vi.fn().mockResolvedValue({
      pathId: PATH_ID,
      revision: 7,
      snapshot: publicationSnapshot(options.snapshotContentIds ?? [CONTENT_ID]),
    }),
  };
  const course = {
    findFirst: vi.fn().mockResolvedValue(options.contentOwnerId === null ? null : {
      id: CONTENT_ID,
      instructorId: options.contentOwnerId ?? CREATOR_ID,
    }),
  };
  const courseVersion = {
    findFirst: vi.fn().mockResolvedValue(options.versionBelongsToContent === false ? null : {
      id: VERSION_ID,
      courseId: CONTENT_ID,
      creatorResourceKind: 'CONTENT',
      publishedAt: new Date('2025-06-01T00:00:00.000Z'),
    }),
  };

  const service = new CreatorLearningPathService({
    creatorLearningPath,
    creatorLearningPathPublication,
    course,
    courseVersion,
  } as never, {} as never);

  return { service, creatorLearningPath, creatorLearningPathPublication, course, courseVersion };
}

describe('Creator Path Q&A context', () => {
  it('resolves the live Path override against the exact pinned publication and Content version', async () => {
    const { service, creatorLearningPathPublication, courseVersion } = createService({
      qaEnabled: true,
      qaConfigurationRevision: 4,
    });

    const result = await service.getQaContext({
      pathId: PATH_ID,
      revision: 7,
      courseId: CONTENT_ID,
      courseVersionId: VERSION_ID,
      actorId: CREATOR_ID,
      actorRole: 'CREATOR',
    });

    expect(creatorLearningPathPublication.findUnique).toHaveBeenCalledWith(expect.objectContaining({
      where: { pathId_revision: { pathId: PATH_ID, revision: 7 } },
    }));
    expect(courseVersion.findFirst).toHaveBeenCalledWith(expect.objectContaining({
      where: expect.objectContaining({ id: VERSION_ID, courseId: CONTENT_ID, creatorResourceKind: 'CONTENT' }),
    }));
    expect(result).toEqual({
      pathId: PATH_ID,
      pathRevision: 7,
      creatorId: CREATOR_ID,
      membershipValid: true,
      courseId: CONTENT_ID,
      courseVersionId: VERSION_ID,
      qaEnabled: true,
      qaConfigurationRevision: 4,
      actorCanManage: true,
    });
  });

  it('does not grant path management to a different Creator', async () => {
    const { service } = createService({ qaEnabled: true });

    const result = await service.getQaContext({
      pathId: PATH_ID,
      revision: 7,
      courseId: CONTENT_ID,
      courseVersionId: VERSION_ID,
      actorId: 'creator-2',
      actorRole: 'CREATOR',
    });

    expect(result).toMatchObject({ membershipValid: true, qaEnabled: true, actorCanManage: false });
  });

  it('preserves the legacy Content policy when the Path override is unconfigured', async () => {
    const { service } = createService({ qaEnabled: null, qaConfigurationRevision: 0 });

    const result = await service.getQaContext({
      pathId: PATH_ID,
      revision: 7,
      courseId: CONTENT_ID,
      courseVersionId: VERSION_ID,
      actorId: 'learner-1',
      actorRole: 'LEARNER',
    });

    expect(result).toMatchObject({ membershipValid: true, qaEnabled: null, actorCanManage: false });
  });

  it('returns an explicit disabled Path override instead of falling back to the Content policy', async () => {
    const { service } = createService({ qaEnabled: false, qaConfigurationRevision: 2 });

    const result = await service.getQaContext({
      pathId: PATH_ID,
      revision: 7,
      courseId: CONTENT_ID,
      courseVersionId: VERSION_ID,
      actorId: 'learner-1',
      actorRole: 'LEARNER',
    });

    expect(result).toMatchObject({ membershipValid: true, qaEnabled: false, qaConfigurationRevision: 2 });
  });

  it('does not accept a client-supplied Content that is absent from the pinned Path revision', async () => {
    const { service, course, courseVersion } = createService({
      qaEnabled: true,
      snapshotContentIds: ['44444444-4444-4444-8444-444444444444'],
    });

    const result = await service.getQaContext({
      pathId: PATH_ID,
      revision: 7,
      courseId: CONTENT_ID,
      courseVersionId: VERSION_ID,
      actorId: CREATOR_ID,
      actorRole: 'CREATOR',
    });

    expect(result).toMatchObject({ membershipValid: false, qaEnabled: null, actorCanManage: false });
    expect(course.findFirst).not.toHaveBeenCalled();
    expect(courseVersion.findFirst).not.toHaveBeenCalled();
  });

  it('rejects a version that does not belong to the Path Content and owner', async () => {
    const { service, courseVersion } = createService({ versionBelongsToContent: false });

    const result = await service.getQaContext({
      pathId: PATH_ID,
      revision: 7,
      courseId: CONTENT_ID,
      courseVersionId: VERSION_ID,
      actorId: CREATOR_ID,
      actorRole: 'CREATOR',
    });

    expect(result).toMatchObject({ membershipValid: false, qaEnabled: null, actorCanManage: false });
    expect(courseVersion.findFirst).toHaveBeenCalledWith(expect.objectContaining({
      where: expect.objectContaining({ id: VERSION_ID, courseId: CONTENT_ID }),
    }));
  });
});
