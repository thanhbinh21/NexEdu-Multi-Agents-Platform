import { beforeEach, describe, expect, it, vi } from 'vitest';
import { MediaService } from '../../src/media/media.service.js';

describe('MediaService.deleteAsset', () => {
  const asset = {
    id: 'media-1',
    uploaderId: 'creator-1',
    storageKey: 'private/media-1',
    accessClass: 'PRIVATE_DRAFT',
    courseId: null,
    lessonId: null,
    creatorPathId: null,
    revokedAt: null,
    purgedAt: null,
    presignedExp: null,
  };
  let prisma: any;
  let authorization: any;
  let provider: any;
  let storage: any;
  let service: MediaService;

  beforeEach(() => {
    prisma = {
      mediaAsset: {
        findUnique: vi.fn().mockResolvedValue({ ...asset }),
        updateMany: vi.fn().mockResolvedValue({ count: 1 }),
        deleteMany: vi.fn().mockResolvedValue({ count: 1 }),
        delete: vi.fn().mockResolvedValue(undefined),
      },
    };
    authorization = {
      authorizeActiveAccount: vi.fn().mockResolvedValue({ allowed: true }),
      authorizePrivateCreatorUpload: vi.fn().mockResolvedValue({ allowed: true }),
    };
    provider = { deleteFile: vi.fn().mockResolvedValue(undefined), fileExists: vi.fn().mockResolvedValue(true) };
    storage = { getProviderForStorageKey: vi.fn().mockReturnValue(provider) };
    service = new MediaService(prisma, authorization, storage);
  });

  it('keeps a revoked owner row when storage deletion fails so the owner can retry', async () => {
    provider.deleteFile.mockRejectedValueOnce(new Error('provider details must stay private'));

    const result = await service.deleteAsset(asset.id, asset.uploaderId, 'CREATOR', 'trace-1');

    expect(result.code).toBe(503);
    expect(prisma.mediaAsset.updateMany).toHaveBeenCalledWith({
      where: { id: asset.id, revokedAt: null },
      data: { revokedAt: expect.any(Date) },
    });
    expect(prisma.mediaAsset.updateMany.mock.invocationCallOrder[0]).toBeLessThan(provider.deleteFile.mock.invocationCallOrder[0]);
    expect(result.message).not.toContain('provider details');
    expect(prisma.mediaAsset.deleteMany).not.toHaveBeenCalled();
  });
});
