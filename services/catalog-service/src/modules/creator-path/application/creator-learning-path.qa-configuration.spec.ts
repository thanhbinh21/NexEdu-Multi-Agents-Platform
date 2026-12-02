import { beforeEach, describe, expect, it, vi } from 'vitest';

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
const COMMAND_ID = '44444444-4444-4444-8444-444444444444';

const document = {
  schemaVersion: 2,
  learningMode: 'FREE',
  title: 'Lộ trình',
  description: '',
  goal: '',
  targetAudience: '',
  prerequisites: [],
  estimatedHours: null,
  stages: [],
};

function fixture() {
  const current = {
    id: PATH_ID,
    slug: 'lo-trinh',
    creatorId: CREATOR_ID,
    status: 'PUBLISHED',
    moderationStatus: 'VISIBLE',
    moderationVersion: 0,
    moderationReason: null,
    moderatedBy: null,
    moderatedAt: null,
    draftDocument: document,
    draftRevision: 2,
    publicSnapshot: document,
    publicRevision: 2,
    publicFingerprint: 'a'.repeat(64),
    publishedAt: new Date('2026-01-01T00:00:00.000Z'),
    archivedAt: null,
    createdAt: new Date('2025-01-01T00:00:00.000Z'),
    updatedAt: new Date('2026-01-01T00:00:00.000Z'),
    qaEnabled: null as boolean | null,
    qaConfigurationRevision: 0,
  };
  const updated = { ...current, qaEnabled: true, qaConfigurationRevision: 1 };
  const tx = {
    $queryRaw: vi.fn().mockResolvedValue([{ id: PATH_ID }]),
    creatorLearningPath: {
      findFirst: vi.fn().mockResolvedValue(current),
      update: vi.fn().mockResolvedValue(updated),
    },
    creatorLearningPathCommand: {
      findUnique: vi.fn().mockResolvedValue(null),
      create: vi.fn().mockResolvedValue({}),
    },
    creatorLearningPathAudit: { create: vi.fn().mockResolvedValue({}) },
  };
  const prisma = {
    creatorLearningPath: { findFirst: vi.fn().mockResolvedValue(current) },
    creatorLearningPathCommand: { findUnique: vi.fn().mockResolvedValue(null) },
    $transaction: vi.fn(),
  };
  prisma.$transaction.mockImplementation((run: (transaction: unknown) => unknown) => run(tx));

  return { service: new CreatorLearningPathService(prisma as never, {} as never), current, updated, prisma, tx };
}

describe('Creator Path Q&A configuration', () => {
  beforeEach(() => vi.clearAllMocks());

  it('updates the nullable override with its own compare-and-swap revision without changing the Path content revision', async () => {
    const { service, tx, updated } = fixture();

    const result = await (service as any).updateQaConfiguration(
      { id: CREATOR_ID, role: 'CREATOR', traceId: 'trace' },
      PATH_ID,
      { commandId: COMMAND_ID, expectedQaConfigurationRevision: 0, enabled: true },
    );

    expect(result).toMatchObject({ pathId: PATH_ID, qaEnabled: true, qaConfigurationRevision: 1 });
    expect(result).not.toHaveProperty('draftRevision');
    expect(tx.creatorLearningPath.update).toHaveBeenCalledWith({
      where: { id: PATH_ID },
      data: { qaEnabled: true, qaConfigurationRevision: { increment: 1 } },
    });
    expect(tx.creatorLearningPathAudit.create).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({ action: 'QA_CONFIGURATION_UPDATED', fromState: 'UNCONFIGURED', toState: 'ENABLED', revision: 2 }),
    }));
    expect(updated.qaConfigurationRevision).toBe(1);
  });

  it('replays a retry with the same command ID and rejects an ID reused for a different setting', async () => {
    const { service, prisma } = fixture();
    vi.mocked(prisma.creatorLearningPathCommand.findUnique).mockResolvedValueOnce({
      operation: 'SET_QA_CONFIGURATION', subjectId: PATH_ID, requestHash: 'different', result: {},
    } as never);

    await expect((service as any).updateQaConfiguration(
      { id: CREATOR_ID, role: 'CREATOR', traceId: 'trace' },
      PATH_ID,
      { commandId: COMMAND_ID, expectedQaConfigurationRevision: 0, enabled: true },
    )).rejects.toThrow(/COMMAND_REUSED/u);

    expect(prisma.$transaction).not.toHaveBeenCalled();
  });
});
