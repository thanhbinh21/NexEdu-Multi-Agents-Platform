import { Injectable, Optional } from '@nestjs/common';
import { parsePrivateDeliveryProvenance } from '../storage/storage.interface.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { StorageService } from '../storage/storage.service.js';
import { CourseAttachmentAuthorizationService } from './course-attachment-authorization.service.js';
import { MuxPlaybackService } from './mux-playback.service.js';

@Injectable()
export class MediaService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly courseAuthorization: CourseAttachmentAuthorizationService,
    private readonly storage: StorageService,
    @Optional() private readonly muxPlayback?: MuxPlaybackService,
  ) {}

  async deleteAsset(id: string, userId: string, userRole: string, traceId: string): Promise<{ code: number; message: string }> {
    const account = await this.courseAuthorization.authorizeActiveAccount(userId, userRole, traceId);
    if (!account.allowed) return { code: account.status!, message: account.message! };

    const media = await this.prisma.mediaAsset.findUnique({ where: { id } });
    if (!media || media.accessClass === 'COMPANION_PRIVATE') return { code: 404, message: 'Media asset not found' };
    if (media.uploaderId !== userId && userRole.toUpperCase() !== 'ADMIN') {
      return { code: 403, message: 'Forbidden - not your media asset' };
    }
    if (userRole.toUpperCase() !== 'ADMIN') {
      const creator = await this.courseAuthorization.authorizePrivateCreatorUpload(userId, 'CREATOR', traceId);
      if (!creator.allowed) return { code: creator.status!, message: creator.message! };
    }
    if (media.accessClass === 'COURSE_CONTENT' || media.courseId || media.lessonId) {
      return { code: 409, message: 'Course content media is retained to protect published course versions' };
    }
    if (media.creatorPathId) {
      return { code: 409, message: 'Creator Path thumbnail media is retained to protect reviewed and published snapshots' };
    }

    const revokedAt = media.revokedAt || new Date();
    const revoked = await this.prisma.mediaAsset.updateMany({
      where: { id, revokedAt: null },
      data: { revokedAt },
    });

    const current = revoked.count === 1
      ? { ...media, revokedAt }
      : await this.prisma.mediaAsset.findUnique({ where: { id } });
    if (!current) return { code: 200, message: 'Media asset deleted' };
    if (current.purgedAt) {
      await this.prisma.mediaAsset.deleteMany({ where: { id, revokedAt: { not: null }, purgedAt: { not: null } } });
      return { code: 200, message: 'Media asset deleted' };
    }
    if (current.presignedExp && current.presignedExp > new Date()) {
      return { code: 503, message: 'Không thể xóa tệp lúc này. Hệ thống sẽ thử lại sau khi quyền tải lên hết hạn.' };
    }
    if (!await this.purgeRevokedAsset(current)) {
      return { code: 503, message: 'Không thể xóa tệp lúc này. Hệ thống sẽ thử lại sau.' };
    }
    return { code: 200, message: 'Media asset deleted' };
  }

  async retryPendingDeletes(now = new Date()): Promise<number> {
    const pending = await this.prisma.mediaAsset.findMany({
      where: {
        accessClass: { not: 'COMPANION_PRIVATE' },
        revokedAt: { not: null },
        purgedAt: null,
        OR: [{ presignedExp: null }, { presignedExp: { lte: now } }],
      },
      orderBy: { revokedAt: 'asc' },
      take: 20,
    });
    let deleted = 0;
    for (const media of pending) {
      if (await this.purgeRevokedAsset(media)) deleted += 1;
    }

    const finalized = await this.prisma.mediaAsset.findMany({
      where: { accessClass: { not: 'COMPANION_PRIVATE' }, revokedAt: { not: null }, purgedAt: { not: null } },
      orderBy: { purgedAt: 'asc' },
      take: 20,
      select: { id: true },
    });
    if (finalized.length > 0) {
      await this.prisma.mediaAsset.deleteMany({
        where: { id: { in: finalized.map(({ id }) => id) }, revokedAt: { not: null }, purgedAt: { not: null } },
      });
    }
    return deleted;
  }

  private async purgeRevokedAsset(media: { id: string; storageKey: string; revokedAt: Date | null; purgedAt: Date | null }): Promise<boolean> {
    if (!media.revokedAt) return false;
    if (!media.purgedAt) {
      try {
        const provider = this.storage.getProviderForStorageKey(media.storageKey);
        try {
          await provider.deleteFile(media.storageKey);
        } catch {
          if (await provider.fileExists(media.storageKey)) return false;
        }
      } catch {
        return false;
      }
      await this.prisma.mediaAsset.updateMany({
        where: { id: media.id, revokedAt: { not: null }, purgedAt: null },
        data: { purgedAt: new Date() },
      });
    }
    await this.prisma.mediaAsset.deleteMany({
      where: { id: media.id, revokedAt: { not: null }, purgedAt: { not: null } },
    });
    return true;
  }

  async getReadiness(mediaAssetIds: string[]) {
    const assets = await this.prisma.mediaAsset.findMany({
      where: { id: { in: [...new Set(mediaAssetIds)] }, accessClass: { not: 'COMPANION_PRIVATE' }, revokedAt: null, purgedAt: null },
      select: {
        id: true, type: true, status: true, courseId: true, lessonId: true, creatorPathId: true, uploaderId: true,
        accessClass: true, url: true, privateDeliveryProvenance: true,
      },
    });
    return assets.map(({ privateDeliveryProvenance, ...asset }) => {
      const provenance = parsePrivateDeliveryProvenance(privateDeliveryProvenance);
      const thumbnailUrl = asset.type === 'VIDEO'
        && ['UPLOADED', 'PROCESSED'].includes(asset.status)
        && provenance?.muxPlayback?.status === 'READY'
        && provenance.muxPlayback.playbackId
        ? this.muxPlayback?.issueThumbnailUrl({ playbackId: provenance.muxPlayback.playbackId }) ?? null
        : null;
      return {
        ...asset,
        contentSha256: provenance?.contentSha256 || null,
        ...(thumbnailUrl ? { thumbnailUrl } : {}),
      };
    });
  }

  checkDatabase() {
    return this.prisma.$queryRaw`SELECT 1`;
  }

  findLocalFileAsset(storageKey: string) {
    return this.prisma.mediaAsset.findUnique({
      where: { storageKey },
      select: { id: true, type: true, status: true, uploaderId: true, courseId: true, accessClass: true, revokedAt: true, purgedAt: true },
    }).then((asset) => asset?.revokedAt || asset?.purgedAt ? null : asset);
  }

  findSignedLocalFileAsset(storageKey: string) {
    return this.prisma.mediaAsset.findUnique({
      where: { storageKey },
      select: { status: true, accessClass: true, type: true, revokedAt: true, purgedAt: true },
    }).then((asset) => asset?.revokedAt || asset?.purgedAt ? null : asset);
  }

  findPreviewAsset(id: string) {
    return this.prisma.mediaAsset.findUnique({
      where: { id },
      select: {
        id: true, type: true, status: true, storageKey: true, size: true, mimeType: true,
        accessClass: true, privateDeliveryProvenance: true, revokedAt: true, purgedAt: true,
      },
    }).then((asset) => asset?.revokedAt || asset?.purgedAt ? null : asset);
  }

  findForDelivery(id: string) {
    return this.prisma.mediaAsset.findUnique({
      where: { id },
      select: {
        id: true, type: true, status: true, storageKey: true, size: true, mimeType: true,
        url: true, uploaderId: true, courseId: true, accessClass: true, privateDeliveryProvenance: true, revokedAt: true, purgedAt: true,
      },
    }).then((asset) => asset?.revokedAt || asset?.purgedAt ? null : asset);
  }

  findTranscriptionSource(id: string) {
    return this.prisma.mediaAsset.findUnique({ where: { id } })
      .then((asset) => asset?.revokedAt || asset?.purgedAt ? null : asset);
  }

  listByLesson(lessonId: string) {
    return this.prisma.mediaAsset.findMany({
      where: { lessonId, status: 'UPLOADED', revokedAt: null, purgedAt: null },
      select: {
        id: true, storageKey: true, filename: true, mimeType: true, size: true, type: true,
        url: true, courseId: true, uploaderId: true, accessClass: true, createdAt: true,
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  listByCourse(courseId: string, uploaderId: string) {
    return this.prisma.mediaAsset.findMany({
      where: { courseId, uploaderId, revokedAt: null, purgedAt: null },
      select: {
        id: true, storageKey: true, filename: true, mimeType: true, size: true, type: true,
        status: true, url: true, lessonId: true, accessClass: true, createdAt: true,
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  findForRead(id: string) {
    return this.prisma.mediaAsset.findUnique({
      where: { id },
      select: {
        id: true, filename: true, mimeType: true, size: true, type: true, status: true, url: true,
        storageKey: true, courseId: true, lessonId: true, uploaderId: true, accessClass: true, createdAt: true, revokedAt: true, purgedAt: true,
      },
    }).then((asset) => asset?.revokedAt || asset?.purgedAt ? null : asset);
  }

  async listAdminAssets(params: {
    page: number;
    limit: number;
    type?: 'VIDEO' | 'IMAGE' | 'DOCUMENT';
    accessClass?: 'PUBLIC_CATALOG' | 'COURSE_CONTENT' | 'PRIVATE_DRAFT' | 'CREATOR_APPLICATION_EVIDENCE' | 'COMPANION_PRIVATE';
    status?: 'PENDING' | 'UPLOADED' | 'PROCESSED' | 'FAILED';
    search?: string;
  }) {
    const where: Record<string, unknown> = { revokedAt: null, purgedAt: null };
    if (params.type) where.type = params.type;
    if (params.accessClass) where.accessClass = params.accessClass;
    if (params.status) where.status = params.status;
    const trimmedSearch = params.search?.trim();
    if (trimmedSearch) {
      where.OR = [
        { filename: { contains: trimmedSearch, mode: 'insensitive' } },
        { uploaderId: { contains: trimmedSearch, mode: 'insensitive' } },
        { courseId: { contains: trimmedSearch, mode: 'insensitive' } },
        { creatorPathId: { contains: trimmedSearch, mode: 'insensitive' } },
      ];
    }

    const [items, total, aggregate, statusCounts, accessClassCounts] = await Promise.all([
      this.prisma.mediaAsset.findMany({
        where,
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        skip: (params.page - 1) * params.limit,
        take: params.limit,
        select: {
          id: true,
          filename: true,
          mimeType: true,
          size: true,
          type: true,
          status: true,
          accessClass: true,
          uploaderId: true,
          courseId: true,
          lessonId: true,
          creatorPathId: true,
          createdAt: true,
          updatedAt: true,
        },
      }),
      this.prisma.mediaAsset.count({ where }),
      this.prisma.mediaAsset.aggregate({ where, _sum: { size: true } }),
      this.prisma.mediaAsset.groupBy({ by: ['status'], where, _count: { _all: true } }),
      this.prisma.mediaAsset.groupBy({ by: ['accessClass'], where, _count: { _all: true } }),
    ]);

    return {
      items,
      pagination: {
        page: params.page,
        limit: params.limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / params.limit)),
      },
      summary: {
        totalBytes: aggregate._sum.size ?? 0,
        byStatus: Object.fromEntries(statusCounts.map((row) => [row.status, row._count._all])),
        byAccessClass: Object.fromEntries(accessClassCounts.map((row) => [row.accessClass, row._count._all])),
      },
    };
  }
}
