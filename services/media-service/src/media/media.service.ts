import { Injectable } from '@nestjs/common';
import { parsePrivateDeliveryProvenance } from '../storage/storage.interface.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { StorageService } from '../storage/storage.service.js';
import { CourseAttachmentAuthorizationService } from './course-attachment-authorization.service.js';

@Injectable()
export class MediaService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly courseAuthorization: CourseAttachmentAuthorizationService,
    private readonly storage: StorageService,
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

    const provider = this.storage.getProviderForStorageKey(media.storageKey);
    try {
      await provider.deleteFile(media.storageKey);
    } catch {
      // Keep the existing orphan-file policy if storage deletion fails.
    }
    await this.prisma.mediaAsset.delete({ where: { id } });
    return { code: 200, message: 'Media asset deleted' };
  }

  async getReadiness(mediaAssetIds: string[]) {
    const assets = await this.prisma.mediaAsset.findMany({
      where: { id: { in: [...new Set(mediaAssetIds)] }, accessClass: { not: 'COMPANION_PRIVATE' } },
      select: {
        id: true, type: true, status: true, courseId: true, lessonId: true, creatorPathId: true, uploaderId: true,
        accessClass: true, url: true, privateDeliveryProvenance: true,
      },
    });
    return assets.map(({ privateDeliveryProvenance, ...asset }) => ({
      ...asset,
      contentSha256: parsePrivateDeliveryProvenance(privateDeliveryProvenance)?.contentSha256 || null,
    }));
  }

  checkDatabase() {
    return this.prisma.$queryRaw`SELECT 1`;
  }

  findLocalFileAsset(storageKey: string) {
    return this.prisma.mediaAsset.findUnique({
      where: { storageKey },
      select: { id: true, type: true, status: true, uploaderId: true, courseId: true, accessClass: true },
    });
  }

  findSignedLocalFileAsset(storageKey: string) {
    return this.prisma.mediaAsset.findUnique({
      where: { storageKey },
      select: { status: true, accessClass: true, type: true },
    });
  }

  findPreviewAsset(id: string) {
    return this.prisma.mediaAsset.findUnique({
      where: { id },
      select: {
        id: true, type: true, status: true, storageKey: true, size: true, mimeType: true,
        accessClass: true, privateDeliveryProvenance: true,
      },
    });
  }

  findForDelivery(id: string) {
    return this.prisma.mediaAsset.findUnique({
      where: { id },
      select: {
        id: true, type: true, status: true, storageKey: true, size: true, mimeType: true,
        url: true, uploaderId: true, courseId: true, accessClass: true, privateDeliveryProvenance: true,
      },
    });
  }

  findTranscriptionSource(id: string) {
    return this.prisma.mediaAsset.findUnique({ where: { id } });
  }

  listByLesson(lessonId: string) {
    return this.prisma.mediaAsset.findMany({
      where: { lessonId, status: 'UPLOADED' },
      select: {
        id: true, storageKey: true, filename: true, mimeType: true, size: true, type: true,
        url: true, courseId: true, uploaderId: true, accessClass: true, createdAt: true,
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  listByCourse(courseId: string, uploaderId: string) {
    return this.prisma.mediaAsset.findMany({
      where: { courseId, uploaderId },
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
        storageKey: true, courseId: true, lessonId: true, uploaderId: true, accessClass: true, createdAt: true,
      },
    });
  }

  async listAdminAssets(params: {
    page: number;
    limit: number;
    type?: 'VIDEO' | 'IMAGE' | 'DOCUMENT';
    accessClass?: 'PUBLIC_CATALOG' | 'COURSE_CONTENT' | 'PRIVATE_DRAFT' | 'CREATOR_APPLICATION_EVIDENCE' | 'COMPANION_PRIVATE';
    status?: 'PENDING' | 'UPLOADED' | 'PROCESSED' | 'FAILED';
  }) {
    const where: Record<string, unknown> = {};
    if (params.type) where.type = params.type;
    if (params.accessClass) where.accessClass = params.accessClass;
    if (params.status) where.status = params.status;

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
      this.prisma.mediaAsset.aggregate({ _sum: { size: true } }),
      this.prisma.mediaAsset.groupBy({ by: ['status'], _count: { _all: true } }),
      this.prisma.mediaAsset.groupBy({ by: ['accessClass'], _count: { _all: true } }),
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
