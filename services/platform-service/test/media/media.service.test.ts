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

describe('MediaService.listAdminAssets', () => {
  it('filters by search across filename, uploaderId, courseId, creatorPathId without selecting private delivery fields', async () => {
    const prisma: any = {
      mediaAsset: {
        findMany: vi.fn().mockResolvedValue([
          {
            id: 'asset-1',
            filename: 'lesson-intro.mp4',
            mimeType: 'video/mp4',
            size: 1024,
            type: 'VIDEO',
            status: 'UPLOADED',
            accessClass: 'COURSE_CONTENT',
            uploaderId: 'creator-1',
            courseId: 'course-1',
            lessonId: 'lesson-1',
            creatorPathId: null,
            createdAt: new Date('2026-12-01T00:00:00.000Z'),
            updatedAt: new Date('2026-12-01T00:00:00.000Z'),
          },
        ]),
        count: vi.fn().mockResolvedValue(1),
        aggregate: vi.fn().mockResolvedValue({ _sum: { size: 1024 } }),
        groupBy: vi.fn().mockResolvedValue([]),
      },
    };
    const service = new MediaService(prisma, {} as any, {} as any);

    const result = await service.listAdminAssets({
      page: 1,
      limit: 20,
      type: 'VIDEO',
      search: '  lesson-intro  ',
    });

    expect(result.items).toHaveLength(1);
    const call = prisma.mediaAsset.findMany.mock.calls[0][0];
    expect(call.where).toMatchObject({
      revokedAt: null,
      purgedAt: null,
      type: 'VIDEO',
      OR: [
        { filename: { contains: 'lesson-intro', mode: 'insensitive' } },
        { uploaderId: { contains: 'lesson-intro', mode: 'insensitive' } },
        { courseId: { contains: 'lesson-intro', mode: 'insensitive' } },
        { creatorPathId: { contains: 'lesson-intro', mode: 'insensitive' } },
      ],
    });
    expect(call.select).not.toHaveProperty('storageKey');
    expect(call.select).not.toHaveProperty('url');
    expect(call.select).not.toHaveProperty('presignedUrl');
    expect(call.select).not.toHaveProperty('privateDeliveryProvenance');
  });
});
