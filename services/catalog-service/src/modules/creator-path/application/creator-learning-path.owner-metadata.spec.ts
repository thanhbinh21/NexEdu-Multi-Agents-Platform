import { NotFoundException } from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';

vi.mock('../../../infrastructure/clients/media-client.js', () => ({ fetchInternalMediaReadiness: vi.fn() }));
vi.mock('../../../infrastructure/clients/auth-client.js', () => ({
  fetchInternalUsersBatch: vi.fn(), fetchPublicCreators: vi.fn(), checkCreatorMutationEligibility: vi.fn(), resolveCreatorAvatar: vi.fn(),
}));

import { CreatorLearningPathService } from './creator-learning-path.service.js';

const pathId = '11111111-1111-4111-8111-111111111111';
const creatorId = 'creator-owner';

function createService(path: unknown) {
  const findFirst = vi.fn().mockResolvedValue(path);
  const service = new CreatorLearningPathService({ creatorLearningPath: { findFirst } } as never, {} as never);
  return { service, findFirst };
}

describe('Creator Path owner learner metadata', () => {
  it('keeps a hidden published path readable to its owner', async () => {
    const { service, findFirst } = createService({ id: pathId, creatorId, moderationStatus: 'HIDDEN' });

    await expect(service.getOwnerPathMetadata(pathId, creatorId)).resolves.toEqual({ pathId, creatorId });
    expect(findFirst).toHaveBeenCalledWith({
      where: { id: pathId, creatorId, status: { not: 'DELETED' }, publishedAt: { not: null }, archivedAt: null },
      select: { id: true, creatorId: true },
    });
  });

  it('does not disclose a path owned by another Creator', async () => {
    const { service, findFirst } = createService(null);

    await expect(service.getOwnerPathMetadata(pathId, creatorId)).rejects.toBeInstanceOf(NotFoundException);
    expect(findFirst).toHaveBeenCalledWith(expect.objectContaining({
      where: expect.objectContaining({ id: pathId, creatorId }),
    }));
  });
});
