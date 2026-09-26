import crypto from 'node:crypto';
import { Body, Controller, Delete, Get, Post, Req, Res, UseGuards } from '@nestjs/common';
import type { Request, Response } from 'express';
import type { ApiResponse } from '@lms/types';
import { handlePrismaError } from '../lib/prisma-errors.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { StorageService } from '../storage/storage.service.js';
import { LocalStorageProvider } from '../storage/local.storage.js';
import { AuthGuard, InternalGuard, Roles, RolesGuard } from '@lms/nestjs-common';
import { CourseAttachmentAuthorizationService } from './course-attachment-authorization.service.js';
import { signLocalDelivery, verifyLocalDelivery } from './delivery-signature.js';
import { z } from 'zod';

const mediaReadinessSchema = z.object({
  mediaAssetIds: z.array(z.string().uuid()).min(1).max(500),
});

function inferSourceType(url?: string | null): 'UPLOAD' | 'YOUTUBE' {
  if (!url) return 'UPLOAD';
  return url.includes('youtube.com') || url.includes('youtu.be') ? 'YOUTUBE' : 'UPLOAD';
}

@Controller()
export class MediaController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: StorageService,
    private readonly courseAuthorization: CourseAttachmentAuthorizationService,
  ) {}

  private async canReadAsset(asset: { id: string; type: string; uploaderId: string; courseId?: string | null; accessClass?: string | null }, res: Response, traceId: string) {
    return this.courseAuthorization.authorizeRead({
      actorId: String(res.locals?.userId || ''), actorRole: String(res.locals?.userRole || ''),
      uploaderId: asset.uploaderId, mediaAssetId: asset.id, mediaType: asset.type,
      courseId: asset.courseId, accessClass: asset.accessClass, traceId,
    });
  }
  @Get(['health', 'livez', 'readyz'])
  health(@Req() req: Request, @Res() res: Response): Response {
    const response: ApiResponse<{ service: string; status: string }> = {
      success: true,
      code: 200,
      message: 'Media Service is healthy',
      data: {
        service: 'media-service',
        status: 'ok',
      },
      trace_id: (req.headers['x-trace-id'] as string) || 'health-check',
    };
    return res.status(200).json(response);
  }

  @Post('internal/media-assets/readiness')
  @UseGuards(InternalGuard)
  async getMediaReadiness(@Req() req: Request, @Res() res: Response, @Body() body: unknown): Promise<Response> {
    const traceId = (req.headers['x-trace-id'] as string) || crypto.randomUUID();
    const parsed = mediaReadinessSchema.safeParse(body);
    if (!parsed.success) {
      return res.status(400).json({
        success: false, code: 400, message: parsed.error.issues[0]?.message || 'Invalid media asset IDs',
        data: null, trace_id: traceId,
      } satisfies ApiResponse<null>);
    }

    const assets = await this.prisma.mediaAsset.findMany({
      where: { id: { in: [...new Set(parsed.data.mediaAssetIds)] } },
      select: { id: true, status: true, courseId: true, lessonId: true, uploaderId: true },
    });
    const response: ApiResponse<typeof assets> = {
      success: true, code: 200, message: 'Media readiness fetched', data: assets, trace_id: traceId,
    };
    return res.status(200).json(response);
  }

  @Get('api/media/file/*storageKey')
  @UseGuards(AuthGuard)
  async getLocalFile(@Req() req: Request, @Res() res: Response): Promise<Response | void> {
    try {
      const traceId = (req.headers['x-trace-id'] as string) || crypto.randomUUID();
      const storageKey = decodeURIComponent(req.params.storageKey);
      const asset = await this.prisma.mediaAsset.findUnique({
        where: { storageKey },
        select: { id: true, type: true, status: true, uploaderId: true, courseId: true, accessClass: true },
      });
      if (!asset || asset.status !== 'UPLOADED') {
        throw new Error('Local media asset is not available');
      }
      const decision = await this.canReadAsset(asset, res, traceId);
      if (!decision.allowed) {
        return res.status(decision.status!).json({ success: false, code: decision.status!, message: decision.message!, data: null, trace_id: traceId } as ApiResponse<null>);
      }

      const localStorage = new LocalStorageProvider();
      const filePath = localStorage.getAbsolutePath(storageKey);
      await import('node:fs/promises').then((fs) => fs.access(filePath));
      return res.sendFile(filePath);
    } catch (err) {
      if (err instanceof Error && err.message === 'Local media asset is not available') {
        const notFound: ApiResponse<null> = {
          success: false, code: 404,
          message: 'File not found',
          data: null, trace_id: (req.headers['x-trace-id'] as string) || '',
        };
        return res.status(404).json(notFound);
      }
      const notFound: ApiResponse<null> = {
        success: false, code: 404,
        message: 'File not found',
        data: null, trace_id: (req.headers['x-trace-id'] as string) || '',
      };
      return res.status(404).json(notFound);
    }
  }

  @Get('public/media/file/*storageKey')
  async getSignedLocalFile(@Req() req: Request, @Res() res: Response): Promise<Response | void> {
    const traceId = (req.headers['x-trace-id'] as string) || crypto.randomUUID();
    try {
      if (!this.storage.shouldEnableLocalRoutes()) {
        return res.status(404).json({ success: false, code: 404, message: 'Route not available', data: null, trace_id: traceId } as ApiResponse<null>);
      }
      const storageKey = decodeURIComponent(req.params.storageKey);
      const expiresAtEpochSec = Number(req.query.expires);
      const signature = String(req.query.signature || '');
      if (!verifyLocalDelivery({ storageKey, expiresAtEpochSec, signature, secret: this.localDeliverySecret() })) {
        return res.status(403).json({ success: false, code: 403, message: 'Invalid or expired media URL', data: null, trace_id: traceId } as ApiResponse<null>);
      }
      const asset = await this.prisma.mediaAsset.findUnique({
        where: { storageKey },
        select: { status: true },
      });
      if (!asset || asset.status !== 'UPLOADED') {
        return res.status(404).json({ success: false, code: 404, message: 'File not found', data: null, trace_id: traceId } as ApiResponse<null>);
      }
      const filePath = new LocalStorageProvider().getAbsolutePath(storageKey);
      await import('node:fs/promises').then((fs) => fs.access(filePath));
      return res.sendFile(filePath);
    } catch {
      return res.status(404).json({ success: false, code: 404, message: 'File not found', data: null, trace_id: traceId } as ApiResponse<null>);
    }
  }

  @Get('api/media/lesson/:lessonId')
  @UseGuards(AuthGuard)
  async getMediaByLesson(@Req() req: Request, @Res() res: Response): Promise<Response | void> {
    const traceId = (req.headers['x-trace-id'] as string) || crypto.randomUUID();

    try {
      const assets = await this.prisma.mediaAsset.findMany({
        where: {
          lessonId: req.params.lessonId,
          status: 'UPLOADED',
        },
        select: {
          id: true,
          filename: true,
          mimeType: true,
          size: true,
          type: true,
          url: true,
          courseId: true,
          uploaderId: true,
          accessClass: true,
          createdAt: true,
        },
        orderBy: { createdAt: 'desc' },
      });

      for (const asset of assets) {
        const decision = await this.canReadAsset(asset, res, traceId);
        if (!decision.allowed) {
          return res.status(decision.status!).json({ success: false, code: decision.status!, message: decision.message!, data: null, trace_id: traceId } as ApiResponse<null>);
        }
      }
      const assetsWithSourceType = assets.map(({ courseId: _courseId, uploaderId: _uploaderId, accessClass, ...asset }) => ({
        ...asset,
        url: accessClass === 'COURSE_CONTENT' ? null : asset.url,
        sourceType: inferSourceType(asset.url),
      }));

      const response: ApiResponse<typeof assetsWithSourceType> = {
        success: true, code: 200,
        message: 'Lesson media fetched',
        data: assetsWithSourceType,
        trace_id: traceId,
      };
      return res.status(200).json(response);
    } catch (err) {
      return handlePrismaError(err, res, traceId, 'getMediaByLesson');
    }
  }

  @Get('api/media/course/:courseId')
  @UseGuards(AuthGuard)
  async getMediaByCourse(@Req() req: Request, @Res() res: Response): Promise<Response | void> {
    const traceId = (req.headers['x-trace-id'] as string) || crypto.randomUUID();
    const userId = res.locals.userId as string;

    try {
      const assets = await this.prisma.mediaAsset.findMany({
        where: {
          courseId: req.params.courseId,
          uploaderId: userId,
        },
        select: {
          id: true,
          filename: true,
          mimeType: true,
          size: true,
          type: true,
          status: true,
          url: true,
          lessonId: true,
          createdAt: true,
        },
        orderBy: { createdAt: 'desc' },
      });

      const assetsWithSourceType = assets.map((asset) => ({
        ...asset,
        sourceType: inferSourceType(asset.url),
      }));

      const response: ApiResponse<typeof assetsWithSourceType> = {
        success: true, code: 200,
        message: 'Course media fetched',
        data: assetsWithSourceType,
        trace_id: traceId,
      };
      return res.status(200).json(response);
    } catch (err) {
      return handlePrismaError(err, res, traceId, 'getMediaByCourse');
    }
  }

  @Get('api/media/:id')
  @UseGuards(AuthGuard)
  async getMediaAsset(@Req() req: Request, @Res() res: Response): Promise<Response | void> {
    const traceId = (req.headers['x-trace-id'] as string) || crypto.randomUUID();

    try {
      const media = await this.prisma.mediaAsset.findUnique({
        where: { id: req.params.id },
        select: {
          id: true,
          filename: true,
          mimeType: true,
          size: true,
          type: true,
          status: true,
          url: true,
          courseId: true,
          lessonId: true,
          uploaderId: true,
          accessClass: true,
          createdAt: true,
        },
      });

      if (!media) {
        const notFound: ApiResponse<null> = {
          success: false, code: 404,
          message: 'Media asset not found',
          data: null, trace_id: traceId,
        };
        return res.status(404).json(notFound);
      }
      const decision = await this.canReadAsset(media, res, traceId);
      if (!decision.allowed) {
        return res.status(decision.status!).json({ success: false, code: decision.status!, message: decision.message!, data: null, trace_id: traceId } as ApiResponse<null>);
      }

      const { accessClass, uploaderId: _uploaderId, ...mediaWithoutPrivateFields } = media;
      const mediaWithSourceType = {
        ...mediaWithoutPrivateFields,
        url: accessClass === 'COURSE_CONTENT' ? null : media.url,
        sourceType: inferSourceType(media.url),
      };

      const response: ApiResponse<typeof mediaWithSourceType> = {
        success: true, code: 200,
        message: 'Media asset fetched',
        data: mediaWithSourceType,
        trace_id: traceId,
      };
      return res.status(200).json(response);
    } catch (err) {
      return handlePrismaError(err, res, traceId, 'getMediaAsset');
    }
  }

  @Get('api/media/:id/delivery')
  @UseGuards(AuthGuard)
  async getMediaDelivery(@Req() req: Request, @Res() res: Response): Promise<Response | void> {
    const traceId = (req.headers['x-trace-id'] as string) || crypto.randomUUID();
    try {
      const media = await this.prisma.mediaAsset.findUnique({
        where: { id: req.params.id },
        select: { id: true, type: true, status: true, storageKey: true, uploaderId: true, courseId: true, accessClass: true },
      });
      if (!media || media.status !== 'UPLOADED') {
        return res.status(404).json({ success: false, code: 404, message: 'Media asset is not ready', data: null, trace_id: traceId } as ApiResponse<null>);
      }
      const decision = await this.canReadAsset(media, res, traceId);
      if (!decision.allowed) {
        return res.status(decision.status!).json({ success: false, code: decision.status!, message: decision.message!, data: null, trace_id: traceId } as ApiResponse<null>);
      }
      const expiresAtEpochSec = Math.floor(Date.now() / 1000) + 55 * 60;
      let deliveryUrl: string;
      if (this.storage.shouldEnableLocalRoutes()) {
        const signature = signLocalDelivery(media.storageKey, expiresAtEpochSec, this.localDeliverySecret());
        const baseUrl = (process.env.MEDIA_PUBLIC_BASE_URL || 'http://localhost:8000/media').replace(/\/$/, '');
        deliveryUrl = `${baseUrl}/public/media/file/${encodeURIComponent(media.storageKey)}?expires=${expiresAtEpochSec}&signature=${signature}`;
      } else {
        deliveryUrl = await this.storage.getProvider().getFileUrl(media.storageKey);
      }
      return res.status(200).json({
        success: true, code: 200, message: 'Media delivery URL minted',
        data: { mediaId: media.id, deliveryUrl, expiresAt: new Date(expiresAtEpochSec * 1000).toISOString() },
        trace_id: traceId,
      });
    } catch (err) {
      return handlePrismaError(err, res, traceId, 'getMediaDelivery');
    }
  }

  private localDeliverySecret(): string {
    return process.env.MEDIA_DELIVERY_SECRET || process.env.INTERNAL_SERVICE_SECRET || '';
  }

  @Delete('api/media/:id')
  @Roles('instructor', 'admin')
  @UseGuards(AuthGuard, RolesGuard)
  async deleteMediaAsset(@Req() req: Request, @Res() res: Response): Promise<Response | void> {
    const traceId = (req.headers['x-trace-id'] as string) || crypto.randomUUID();
    const userId = res.locals.userId as string;
    const userRole = res.locals.userRole as string;

    try {
      const media = await this.prisma.mediaAsset.findUnique({ where: { id: req.params.id } });

      if (!media) {
        const notFound: ApiResponse<null> = {
          success: false, code: 404,
          message: 'Media asset not found',
          data: null, trace_id: traceId,
        };
        return res.status(404).json(notFound);
      }

      if (media.uploaderId !== userId && userRole.toUpperCase() !== 'ADMIN') {
        const forbidden: ApiResponse<null> = {
          success: false, code: 403,
          message: 'Forbidden - not your media asset',
          data: null, trace_id: traceId,
        };
        return res.status(403).json(forbidden);
      }

      const storage = this.storage.getProvider();
      try {
        await storage.deleteFile(media.storageKey);
      } catch {
        // Orphan file acceptable.
      }

      await this.prisma.mediaAsset.delete({ where: { id: req.params.id } });

      const response: ApiResponse<null> = {
        success: true, code: 200,
        message: 'Media asset deleted',
        data: null, trace_id: traceId,
      };
      return res.status(200).json(response);
    } catch (err) {
      return handlePrismaError(err, res, traceId, 'deleteMediaAsset');
    }
  }
}
