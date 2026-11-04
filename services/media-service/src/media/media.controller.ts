import crypto from 'node:crypto';
import { Body, Controller, Delete, Get, HttpStatus, Post, Req, Res, UseGuards } from '@nestjs/common';
import type { Request, Response } from 'express';
import { Transform } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import type { ApiResponse } from '@lms/types';
import { Prisma } from '../generated/prisma/index.js';
import { handlePrismaError } from '../lib/prisma-errors.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { StorageService } from '../storage/storage.service.js';
import { LocalStorageProvider } from '../storage/local.storage.js';
import { AuthGuard, InternalGuard, Roles, RolesGuard } from '@lms/nestjs-common';
import { CourseAttachmentAuthorizationService } from './course-attachment-authorization.service.js';
import { MuxPlaybackService, type MuxPlaybackState } from './mux-playback.service.js';
import { hasExternalStorageKey, isAllowlistedYoutubeUrl, isPublicExternalReference, PUBLIC_EXTERNAL_REFERENCE } from './external-reference.js';
import { verifyLocalDelivery } from './delivery-signature.js';
import { InvalidByteRangeError, MAX_PRIVATE_MEDIA_BYTES, normalizeByteRange } from '../storage/byte-range.js';
import {
  isSupportedLegacyCloudinaryStorageKey,
  parsePrivateDeliveryProvenance,
  resolveLegacyCloudinaryUploadExpiry,
  type PrivateDeliveryProvenance,
} from '../storage/storage.interface.js';
import { z } from 'zod';

const mediaReadinessSchema = z.object({
  mediaAssetIds: z.array(z.string().uuid()).min(1).max(500),
});

const privateDeliveryRemediationSchema = z.object({
  legacyProvenance: z.object({
    sourceStorageKey: z.string().min(1).max(1024),
    sourceVersion: z.number().int().positive(),
    urls: z.array(z.string().url()).min(1).max(12),
    signatureExpiredAt: z.string().datetime().optional(),
  }).strict().optional(),
}).strict();

function isPrivateUploadDigestMarker(media: {
  storageKey: string;
  size: number;
  mimeType: string;
  privateDeliveryProvenance: unknown;
}): boolean {
  const provenance = parsePrivateDeliveryProvenance(media.privateDeliveryProvenance);
  return Boolean(
    provenance
    && provenance.sourceStorageKey === media.storageKey
    && provenance.urls.length === 0
    && provenance.contentSha256
    && provenance.contentSize === media.size
    && provenance.contentMimeType?.toLowerCase() === media.mimeType.toLowerCase(),
  );
}

function isCompleteLegacyCheckpoint(provenance: PrivateDeliveryProvenance | null, storageKey: string): boolean {
  return Boolean(
    provenance
    && provenance.sourceStorageKey !== provenance.targetStorageKey
    && provenance.targetStorageKey
    && (provenance.sourceStorageKey === storageKey || provenance.targetStorageKey === storageKey)
    && provenance.sourceVersion
    && provenance.urls.length > 0
    && provenance.uploadSignatureExpiresAt
    && provenance.uploadSignatureExpiryBasis
  );
}

function isCanonicalCloudinaryTargetForAsset(storageKey: string, mediaAssetId: string, resourceType: string): boolean {
  const canonical = storageKey.match(/^cloudinary\/(image|video|raw)\/authenticated\/nexedu-private\/([a-f0-9-]{36})(?:\.[a-z0-9]{1,12})?$/i);
  return Boolean(canonical && canonical[1].toLowerCase() === resourceType && canonical[2].toLowerCase() === mediaAssetId.toLowerCase());
}

function legacySourceMatchesMedia(sourceStorageKey: string, media: { courseId?: string | null; lessonId?: string | null; uploaderId: string }): boolean {
  if (!isSupportedLegacyCloudinaryStorageKey(sourceStorageKey)) return false;
  const matched = sourceStorageKey.match(/^cloudinary\/(?:image|video|raw)\/(?:upload|authenticated)\/(.+)$/);
  const publicId = matched?.[1];
  if (!publicId) return false;
  const course = publicId.match(/^courses\/([a-f0-9-]{36})(?:\/lessons\/([a-f0-9-]{36}))?\/[a-f0-9-]{36}(?:\.[a-z0-9]+)?$/i);
  if (course) {
    return media.courseId === course[1]
      && (media.lessonId ?? null) === (course[2] ?? null);
  }
  const upload = publicId.match(/^uploads\/([a-z0-9_-]{1,128})\/[a-f0-9-]{36}(?:\.[a-z0-9]+)?$/i);
  return Boolean(upload && media.uploaderId === upload[1]);
}

function legacyProofExpiry(input: {
  sourceStorageKey: string;
  signatureExpiredAt?: string;
  createdAt: Date;
  presignedExp?: Date | null;
}): { expiresAt: Date; basis: NonNullable<PrivateDeliveryProvenance['uploadSignatureExpiryBasis']> } | null {
  const operatorExpiry = input.signatureExpiredAt ? new Date(input.signatureExpiredAt) : null;
  if (input.presignedExp) {
    if (operatorExpiry && operatorExpiry.getTime() !== input.presignedExp.getTime()) return null;
    return resolveLegacyCloudinaryUploadExpiry({
      storageKey: input.sourceStorageKey, createdAt: input.createdAt, presignedExp: input.presignedExp,
    });
  }
  if (operatorExpiry) {
    return Number.isNaN(operatorExpiry.getTime())
      ? null
      : { expiresAt: operatorExpiry, basis: 'OPERATOR_RETAINED_EVIDENCE' };
  }
  return resolveLegacyCloudinaryUploadExpiry({
    storageKey: input.sourceStorageKey, createdAt: input.createdAt,
  });
}

function inferSourceType(url?: string | null): 'UPLOAD' | 'YOUTUBE' {
  if (!url) return 'UPLOAD';
  return isAllowlistedYoutubeUrl(url) ? 'YOUTUBE' : 'UPLOAD';
}

function privateContentErrorMessage(status: number): string {
  switch (status) {
    case HttpStatus.UNAUTHORIZED: return 'Vui lòng đăng nhập để tiếp tục.';
    case HttpStatus.FORBIDDEN: return 'Bạn chưa có quyền xem nội dung này.';
    case HttpStatus.NOT_FOUND: return 'Nội dung hiện không khả dụng.';
    case HttpStatus.CONFLICT: return 'Nội dung này không thể phát theo yêu cầu hiện tại.';
    case HttpStatus.REQUESTED_RANGE_NOT_SATISFIABLE: return 'Vị trí tải dữ liệu không hợp lệ. Hãy tải lại rồi thử.';
    default: return 'Không thể tải nội dung lúc này. Vui lòng thử lại sau.';
  }
}

function privateProvenanceEquals(value: unknown) {
  return { equals: value === null || value === undefined ? Prisma.DbNull : value as Prisma.InputJsonValue };
}

function formatVttTime(totalSeconds: number): string {
  const sec = Math.max(0, totalSeconds);
  const hours = Math.floor(sec / 3600);
  const minutes = Math.floor((sec % 3600) / 60);
  const seconds = Math.floor(sec % 60);
  const milliseconds = Math.floor((sec % 1) * 1000);
  return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}.${String(milliseconds).padStart(3, '0')}`;
}

@Controller()
export class MediaController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: StorageService,
    private readonly courseAuthorization: CourseAttachmentAuthorizationService,
    private readonly muxPlayback: MuxPlaybackService,
  ) {}

  private async resolveMuxSignedPlayback(media: {
    id: string;
    storageKey: string;
    status: string;
    privateDeliveryProvenance: unknown;
  }, viewerId: string | null): Promise<ReturnType<MuxPlaybackService['issueCredentials']> | null> {
    const provenance = parsePrivateDeliveryProvenance(media.privateDeliveryProvenance);
    if (!provenance?.muxPlayback) return null;
    let expectedProvenance = media.privateDeliveryProvenance;
    const checkpoint = async (muxPlayback: MuxPlaybackState) => {
      const next: PrivateDeliveryProvenance = { ...provenance, muxPlayback };
      const result = await this.prisma.mediaAsset.updateMany({
        where: { id: media.id, storageKey: media.storageKey, status: 'UPLOADED', privateDeliveryProvenance: privateProvenanceEquals(expectedProvenance) },
        data: { privateDeliveryProvenance: next },
      });
      if (result.count !== 1) throw new Error('Signed playback state changed');
      expectedProvenance = next;
    };
    const ready = await this.muxPlayback.resolveReady({ mediaId: media.id, state: provenance.muxPlayback, checkpoint });
    if (!ready || ready.status !== 'READY' || !ready.playbackId || !ready.durationSeconds) return null;
    return this.muxPlayback.issueCredentials({ playbackId: ready.playbackId, durationSeconds: ready.durationSeconds, viewerId });
  }

  private async canReadAsset(asset: { id: string; type: string; uploaderId: string; courseId?: string | null; accessClass?: string | null }, res: Response, traceId: string) {
    return this.courseAuthorization.authorizeRead({
      actorId: String(res.locals?.userId || ''), actorRole: String(res.locals?.userRole || ''),
      uploaderId: asset.uploaderId, mediaAssetId: asset.id, mediaType: asset.type,
      courseId: asset.courseId, accessClass: asset.accessClass, traceId,
    });
  }

  private hasTrustedCloudinaryPrivateDelivery(asset: {
    id: string;
    storageKey: string;
    size: number;
    mimeType: string;
    privateDeliveryProvenance: unknown;
  }): boolean {
    if (!asset.storageKey.startsWith('cloudinary/')) return true;
    const canonical = asset.storageKey.match(/^cloudinary\/(image|video|raw)\/authenticated\/nexedu-private\/([a-f0-9-]{36})(?:\.[a-z0-9]+)?$/i);
    if (!canonical || canonical[2].toLowerCase() !== asset.id.toLowerCase()) return false;

    const provenance = parsePrivateDeliveryProvenance(asset.privateDeliveryProvenance);
    if (!provenance) return false;
    if (provenance.sourceStorageKey === asset.storageKey && provenance.urls.length === 0) {
      return Boolean(
        provenance.deliveryVerifiedAt
        && provenance.contentSha256
        && provenance.contentSize === asset.size
        && provenance.contentMimeType?.toLowerCase() === asset.mimeType.toLowerCase(),
      );
    }
    return Boolean(
      provenance.sourceStorageKey !== asset.storageKey
      && provenance.targetStorageKey === asset.storageKey
      && provenance.sourceVersion
      && provenance.uploadSignatureExpiresAt
      && provenance.deliveryVerifiedAt
      && provenance.urls.length > 0,
    );
  }

  private setPrivateNoStore(res: Response): void {
    res.setHeader('Cache-Control', 'private, no-store, max-age=0');
    res.setHeader('Pragma', 'no-cache');
    res.setHeader('Expires', '0');
    res.setHeader('Vary', 'Authorization, Cookie');
    res.setHeader('X-Content-Type-Options', 'nosniff');
  }

  private async streamPrivateObject(input: {
    storageKey: string;
    size: number;
    mimeType: string;
    request: Request;
    response: Response;
    traceId: string;
  }): Promise<Response | void> {
    const { storageKey, size, mimeType, request, response } = input;
    this.setPrivateNoStore(response);
    let range: string | undefined;
    try {
      range = normalizeByteRange(request.get('range'), size);
    } catch (error) {
      if (error instanceof InvalidByteRangeError) {
        response.setHeader('Content-Range', `bytes */${Math.max(0, size)}`);
        return response.status(HttpStatus.REQUESTED_RANGE_NOT_SATISFIABLE).json({
          success: false, code: HttpStatus.REQUESTED_RANGE_NOT_SATISFIABLE,
          message: privateContentErrorMessage(HttpStatus.REQUESTED_RANGE_NOT_SATISFIABLE), data: null, trace_id: input.traceId,
        } satisfies ApiResponse<null>);
      }
      return response.status(HttpStatus.SERVICE_UNAVAILABLE).json({
        success: false, code: HttpStatus.SERVICE_UNAVAILABLE,
        message: privateContentErrorMessage(HttpStatus.SERVICE_UNAVAILABLE), data: null, trace_id: input.traceId,
      } satisfies ApiResponse<null>);
    }

    try {
      const object = await this.storage.getProviderForStorageKey(storageKey).getPrivateFile(storageKey, range);
      const rangeMatch = range?.match(/^bytes=(\d+)-(\d+)$/);
      const expectedLength = rangeMatch
        ? Number(rangeMatch[2]) - Number(rangeMatch[1]) + 1
        : size;
      if (!Number.isSafeInteger(expectedLength) || expectedLength <= 0 || expectedLength > MAX_PRIVATE_MEDIA_BYTES) {
        object.body.destroy();
        return response.status(413).json({
          success: false, code: 413,
          message: 'Nội dung vượt quá giới hạn hỗ trợ.', data: null, trace_id: input.traceId,
        } satisfies ApiResponse<null>);
      }
      if (object.contentLength !== undefined && object.contentLength !== expectedLength) {
        object.body.destroy();
        throw new Error('Private provider response length does not match the authorized range');
      }
      if (rangeMatch) {
        const expectedContentRange = `bytes ${rangeMatch[1]}-${rangeMatch[2]}/${size}`;
        if (object.contentRange !== expectedContentRange) {
          object.body.destroy();
          throw new Error('Private provider response range does not match the authorized range');
        }
      } else if (object.contentRange) {
        object.body.destroy();
        throw new Error('Private provider returned a partial object without a range request');
      }
      response.status(object.statusCode);
      response.setHeader('Content-Type', mimeType || object.contentType || 'application/octet-stream');
      response.setHeader('Accept-Ranges', 'bytes');
      response.setHeader('Content-Length', expectedLength);
      if (object.contentRange) response.setHeader('Content-Range', object.contentRange);
      if (request.method === 'HEAD') {
        object.body.destroy();
        return response.end();
      }
      let streamedBytes = 0;
      const byteLimit = new Transform({
        transform(chunk: Buffer | Uint8Array | string, encoding, callback) {
          const chunkBytes = typeof chunk === 'string' ? Buffer.byteLength(chunk, encoding) : chunk.byteLength;
          streamedBytes += chunkBytes;
          if (streamedBytes > expectedLength) callback(new Error('Private provider stream exceeded its authorized length'));
          else callback(null, chunk);
        },
        flush(callback) {
          callback(streamedBytes === expectedLength ? undefined : new Error('Private provider stream ended before its authorized length'));
        },
      });
      await pipeline(object.body, byteLimit, response);
    } catch {
      if (response.headersSent) {
        response.destroy();
        return;
      }
      return response.status(HttpStatus.SERVICE_UNAVAILABLE).json({
        success: false, code: HttpStatus.SERVICE_UNAVAILABLE,
        message: privateContentErrorMessage(HttpStatus.SERVICE_UNAVAILABLE), data: null, trace_id: input.traceId,
      } satisfies ApiResponse<null>);
    }
  }
  @Get(['health', 'livez'])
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
      where: { id: { in: [...new Set(parsed.data.mediaAssetIds)] }, accessClass: { not: 'COMPANION_PRIVATE' } },
      select: { id: true, type: true, status: true, courseId: true, lessonId: true, uploaderId: true, accessClass: true, privateDeliveryProvenance: true },
    });
    const data = assets.map(({ privateDeliveryProvenance, ...asset }) => ({ ...asset, contentSha256: parsePrivateDeliveryProvenance(privateDeliveryProvenance)?.contentSha256 || null }));
    const response: ApiResponse<typeof data> = {
      success: true, code: 200, message: 'Media readiness fetched', data, trace_id: traceId,
    };
    return res.status(200).json(response);
  }

  @Post('internal/media-assets/:id/transcription-source')
  @UseGuards(InternalGuard)
  async transcriptionSource(@Req() req: Request, @Res() res: Response): Promise<Response | void> {
    const traceId = String(req.headers['x-trace-id'] || crypto.randomUUID());
    const input = z.object({ actorId: z.string().trim().min(1).max(255), courseId: z.string().uuid(), lessonId: z.string().uuid() }).strict().safeParse(req.body);
    if (!input.success) return res.status(400).json({ success: false, code: 400, message: 'Invalid transcription binding', data: null, trace_id: traceId });
    const asset = await this.prisma.mediaAsset.findUnique({ where: { id: req.params.id } });
    if (!asset || asset.uploaderId !== input.data.actorId || asset.courseId !== input.data.courseId || asset.lessonId !== input.data.lessonId
      || asset.type !== 'VIDEO' || !['UPLOADED', 'PROCESSED'].includes(asset.status)
      || !['PRIVATE_DRAFT', 'COURSE_CONTENT'].includes(asset.accessClass) || !this.hasTrustedCloudinaryPrivateDelivery(asset)
      || !parsePrivateDeliveryProvenance(asset.privateDeliveryProvenance)?.contentSha256) {
      return res.status(404).json({ success: false, code: 404, message: 'Transcription source unavailable', data: null, trace_id: traceId });
    }
    const decision = await this.courseAuthorization.authorizeRead({ actorId: input.data.actorId, actorRole: 'CREATOR', uploaderId: asset.uploaderId,
      mediaAssetId: asset.id, mediaType: asset.type, courseId: asset.courseId, accessClass: asset.accessClass, traceId });
    if (!decision.allowed) return res.status(decision.status || 403).json({ success: false, code: decision.status || 403, message: 'Transcription source authorization unavailable', data: null, trace_id: traceId });
    return this.streamPrivateObject({ storageKey: asset.storageKey, size: asset.size, mimeType: asset.mimeType, request: req, response: res, traceId });
  }

  @Get('readyz')
  async ready(@Req() req: Request, @Res() res: Response): Promise<Response> {
    const traceId = (req.headers['x-trace-id'] as string) || 'health-check';
    try {
      await this.prisma.$queryRaw`SELECT 1`;
      return res.status(HttpStatus.OK).json({
        success: true,
        code: HttpStatus.OK,
        message: 'Ready',
        data: { service: 'media-service', ready: true },
        trace_id: traceId,
      } satisfies ApiResponse<{ service: string; ready: boolean }>);
    } catch {
      return res.status(HttpStatus.SERVICE_UNAVAILABLE).json({
        success: false,
        code: HttpStatus.SERVICE_UNAVAILABLE,
        message: 'Media database is not ready',
        data: { service: 'media-service', ready: false },
        trace_id: traceId,
      } satisfies ApiResponse<{ service: string; ready: boolean }>);
    }
  }

  @Get('api/media/file/*storageKey')
  @UseGuards(AuthGuard)
  async getLocalFile(@Req() req: Request, @Res() res: Response): Promise<Response | void> {
    this.setPrivateNoStore(res);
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
        return res.status(decision.status!).json({ success: false, code: decision.status!, message: privateContentErrorMessage(decision.status!), data: null, trace_id: traceId } as ApiResponse<null>);
      }
      if (asset.type === 'VIDEO') {
        return res.status(HttpStatus.CONFLICT).json({
          success: false, code: HttpStatus.CONFLICT,
          message: privateContentErrorMessage(HttpStatus.CONFLICT), data: null, trace_id: traceId,
        } satisfies ApiResponse<null>);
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
    this.setPrivateNoStore(res);
    const traceId = (req.headers['x-trace-id'] as string) || crypto.randomUUID();
    try {
      if (!this.storage.shouldEnableLocalRoutes()) {
        return res.status(404).json({ success: false, code: 404, message: 'Route not available', data: null, trace_id: traceId } as ApiResponse<null>);
      }
      const storageKey = decodeURIComponent(req.params.storageKey);
      const expiresAtEpochSec = Number(req.query.expires);
      const signature = String(req.query.signature || '');
      const asset = await this.prisma.mediaAsset.findUnique({
        where: { storageKey },
        select: { status: true, accessClass: true, type: true },
      });
      if (!asset || asset.status !== 'UPLOADED') {
        return res.status(404).json({ success: false, code: 404, message: 'File not found', data: null, trace_id: traceId } as ApiResponse<null>);
      }
      if (
        asset.accessClass !== 'PUBLIC_CATALOG'
        && !verifyLocalDelivery({ storageKey, expiresAtEpochSec, signature, secret: this.localDeliverySecret() })
      ) {
        return res.status(403).json({ success: false, code: 403, message: 'Invalid or expired media URL', data: null, trace_id: traceId } as ApiResponse<null>);
      }
      if (asset.accessClass !== 'PUBLIC_CATALOG') {
        return res.status(403).json({ success: false, code: 403, message: 'Signed local delivery is no longer available for private media', data: null, trace_id: traceId } as ApiResponse<null>);
      }
      if (asset.type === 'VIDEO') {
        return res.status(HttpStatus.CONFLICT).json({
          success: false, code: HttpStatus.CONFLICT,
          message: privateContentErrorMessage(HttpStatus.CONFLICT), data: null, trace_id: traceId,
        } satisfies ApiResponse<null>);
      }
      const filePath = new LocalStorageProvider().getAbsolutePath(storageKey);
      await import('node:fs/promises').then((fs) => fs.access(filePath));
      return res.sendFile(filePath);
    } catch {
      return res.status(404).json({ success: false, code: 404, message: 'File not found', data: null, trace_id: traceId } as ApiResponse<null>);
    }
  }

  @Get('api/public/preview/course-versions/:courseVersionId/resources/:key')
  async getPublicResourcePreview(@Req() req: Request, @Res() res: Response): Promise<Response | void> {
    const traceId = (req.headers['x-trace-id'] as string) || crypto.randomUUID();
    this.setPrivateNoStore(res);
    try {
      const decision = await this.courseAuthorization.authorizeResourcePreview(req.params.courseVersionId, req.params.key, traceId);
      if (!decision.allowed) {
        return res.status(decision.status).json({
          success: false,
          code: decision.status,
          message: privateContentErrorMessage(decision.status),
          data: null,
          trace_id: traceId,
        } satisfies ApiResponse<null>);
      }
      if (!decision.mediaAssetId) {
        return res.status(HttpStatus.NOT_FOUND).json({
          success: false,
          code: HttpStatus.NOT_FOUND,
          message: 'Resource media asset not found',
          data: null,
          trace_id: traceId,
        } satisfies ApiResponse<null>);
      }
      const media = await this.prisma.mediaAsset.findUnique({
        where: { id: decision.mediaAssetId },
        select: {
          id: true, type: true, status: true, storageKey: true, size: true, mimeType: true,
          accessClass: true, privateDeliveryProvenance: true,
        },
      });
      if (!media || media.status !== 'UPLOADED' || media.type !== decision.kind) {
        return res.status(HttpStatus.NOT_FOUND).json({
          success: false,
          code: HttpStatus.NOT_FOUND,
          message: 'Media asset is not ready',
          data: null,
          trace_id: traceId,
        } satisfies ApiResponse<null>);
      }
      return this.streamPrivateObject({
        storageKey: media.storageKey,
        size: media.size,
        mimeType: media.mimeType,
        request: req,
        response: res,
        traceId,
      });
    } catch {
      return res.status(HttpStatus.SERVICE_UNAVAILABLE).json({
        success: false,
        code: HttpStatus.SERVICE_UNAVAILABLE,
        message: 'Public resource preview is unavailable',
        data: null,
        trace_id: traceId,
      } satisfies ApiResponse<null>);
    }
  }

  @Get('api/public/preview/course-versions/:courseVersionId/lessons/:lessonId/captions/:language')
  async getPublicLessonPreviewCaptions(@Req() req: Request, @Res() res: Response): Promise<Response | void> {
    const traceId = (req.headers['x-trace-id'] as string) || crypto.randomUUID();
    this.setPrivateNoStore(res);
    try {
      const result = await this.courseAuthorization.getLessonPreviewCaptions(
        req.params.courseVersionId,
        req.params.lessonId,
        req.params.language,
        traceId,
      );
      if (!result.ok) {
        return res.status(result.status).json({
          success: false,
          code: result.status,
          message: result.message,
          data: null,
          trace_id: traceId,
        } satisfies ApiResponse<null>);
      }

      let vttContent = 'WEBVTT\n\n';
      const { segments, fullText } = result.transcript;
      if (Array.isArray(segments) && segments.length > 0) {
        for (let i = 0; i < segments.length; i++) {
          const seg = segments[i];
          const start = formatVttTime(seg.start ?? 0);
          const end = formatVttTime(seg.end ?? (seg.start ?? 0) + 3);
          vttContent += `${i + 1}\n${start} --> ${end}\n${seg.text || ''}\n\n`;
        }
      } else if (fullText) {
        vttContent += `1\n00:00:00.000 --> 00:10:00.000\n${fullText}\n\n`;
      }

      res.setHeader('Content-Type', 'text/vtt; charset=utf-8');
      if (req.method === 'HEAD') {
        res.setHeader('Content-Length', Buffer.byteLength(vttContent, 'utf-8'));
        return res.end();
      }
      return res.status(200).send(vttContent);
    } catch {
      return res.status(HttpStatus.SERVICE_UNAVAILABLE).json({
        success: false,
        code: HttpStatus.SERVICE_UNAVAILABLE,
        message: 'Public caption preview is unavailable',
        data: null,
        trace_id: traceId,
      } satisfies ApiResponse<null>);
    }
  }

  @Get('api/public/preview/course-versions/:courseVersionId/lessons/:lessonId')
  async getPublicLessonPreview(@Req() req: Request, @Res() res: Response): Promise<Response | void> {
    const traceId = (req.headers['x-trace-id'] as string) || crypto.randomUUID();
    this.setPrivateNoStore(res);
    try {
      const decision = await this.courseAuthorization.authorizeLessonPreview(req.params.courseVersionId, req.params.lessonId, traceId);
      if (!decision.allowed) {
        return res.status(decision.status).json({
          success: false,
          code: decision.status,
          message: privateContentErrorMessage(decision.status),
          data: null,
          trace_id: traceId,
        } satisfies ApiResponse<null>);
      }
      const mediaAssetId = decision.mediaAssetId;
      if (!mediaAssetId) {
        return res.status(HttpStatus.NOT_FOUND).json({
          success: false,
          code: HttpStatus.NOT_FOUND,
          message: 'Video xem thử hiện không khả dụng.',
          data: null,
          trace_id: traceId,
        } satisfies ApiResponse<null>);
      }
      const media = await this.prisma.mediaAsset.findUnique({
        where: { id: mediaAssetId },
        select: {
          id: true, type: true, status: true, storageKey: true, size: true, mimeType: true,
          accessClass: true, privateDeliveryProvenance: true,
        },
      });
      if (!media || media.status !== 'UPLOADED' || media.type !== 'VIDEO' || decision.type !== 'VIDEO') {
        return res.status(HttpStatus.NOT_FOUND).json({
          success: false,
          code: HttpStatus.NOT_FOUND,
          message: 'Video xem thử hiện không khả dụng.',
          data: null,
          trace_id: traceId,
        } satisfies ApiResponse<null>);
      }
      const playback = await this.resolveMuxSignedPlayback(media, null);
      if (!playback) {
        return res.status(HttpStatus.SERVICE_UNAVAILABLE).json({
          success: false, code: HttpStatus.SERVICE_UNAVAILABLE,
          message: 'Video xem thử chưa sẵn sàng. Vui lòng thử lại sau.', data: null, trace_id: traceId,
        } satisfies ApiResponse<null>);
      }
      return res.status(HttpStatus.OK).json({
        success: true, code: HttpStatus.OK, message: 'Đã xác thực quyền xem thử.',
        data: { mediaId: media.id, deliveryPolicy: 'MUX_SIGNED_PLAYBACK', ...playback }, trace_id: traceId,
      } satisfies ApiResponse<{ mediaId: string; deliveryPolicy: 'MUX_SIGNED_PLAYBACK' } & ReturnType<MuxPlaybackService['issueCredentials']>>);
    } catch {
      return res.status(HttpStatus.SERVICE_UNAVAILABLE).json({
        success: false,
        code: HttpStatus.SERVICE_UNAVAILABLE,
        message: 'Không thể tải video xem thử lúc này. Vui lòng thử lại sau.',
        data: null,
        trace_id: traceId,
      } satisfies ApiResponse<null>);
    }
  }

  @Get('api/media/:id/content')
  @UseGuards(AuthGuard)
  async getMediaContent(@Req() req: Request, @Res() res: Response): Promise<Response | void> {
    const traceId = (req.headers['x-trace-id'] as string) || crypto.randomUUID();
    this.setPrivateNoStore(res);
    try {
      const media = await this.prisma.mediaAsset.findUnique({
        where: { id: req.params.id },
        select: {
          id: true, type: true, status: true, storageKey: true, size: true, mimeType: true,
          url: true, uploaderId: true, courseId: true, accessClass: true, privateDeliveryProvenance: true,
        },
      });
      if (!media || media.status !== 'UPLOADED') {
        return res.status(HttpStatus.NOT_FOUND).json({
          success: false, code: HttpStatus.NOT_FOUND, message: privateContentErrorMessage(HttpStatus.NOT_FOUND), data: null, trace_id: traceId,
        } satisfies ApiResponse<null>);
      }
      const decision = await this.canReadAsset(media, res, traceId);
      if (!decision.allowed) {
        return res.status(decision.status!).json({
          success: false, code: decision.status!, message: privateContentErrorMessage(decision.status!), data: null, trace_id: traceId,
        } satisfies ApiResponse<null>);
      }
      if (media.accessClass === 'PUBLIC_CATALOG') {
        return res.status(HttpStatus.CONFLICT).json({
          success: false, code: HttpStatus.CONFLICT,
          message: privateContentErrorMessage(HttpStatus.CONFLICT), data: null, trace_id: traceId,
        } satisfies ApiResponse<null>);
      }
      if (media.type === 'VIDEO') {
        return res.status(HttpStatus.CONFLICT).json({
          success: false, code: HttpStatus.CONFLICT,
          message: privateContentErrorMessage(HttpStatus.CONFLICT), data: null, trace_id: traceId,
        } satisfies ApiResponse<null>);
      }
      if (hasExternalStorageKey(media.storageKey)) {
        return res.status(HttpStatus.CONFLICT).json({
          success: false, code: HttpStatus.CONFLICT,
          message: privateContentErrorMessage(HttpStatus.CONFLICT), data: null, trace_id: traceId,
        } satisfies ApiResponse<null>);
      }
      if (!this.hasTrustedCloudinaryPrivateDelivery(media)) {
        return res.status(HttpStatus.SERVICE_UNAVAILABLE).json({
          success: false, code: HttpStatus.SERVICE_UNAVAILABLE,
          message: privateContentErrorMessage(HttpStatus.SERVICE_UNAVAILABLE), data: null, trace_id: traceId,
        } satisfies ApiResponse<null>);
      }
      return this.streamPrivateObject({
        storageKey: media.storageKey,
        size: media.size,
        mimeType: media.mimeType,
        request: req,
        response: res,
        traceId,
      });
    } catch {
      return res.status(HttpStatus.SERVICE_UNAVAILABLE).json({
        success: false, code: HttpStatus.SERVICE_UNAVAILABLE,
        message: privateContentErrorMessage(HttpStatus.SERVICE_UNAVAILABLE), data: null, trace_id: traceId,
      } satisfies ApiResponse<null>);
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
          storageKey: true,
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
          return res.status(decision.status!).json({ success: false, code: decision.status!, message: privateContentErrorMessage(decision.status!), data: null, trace_id: traceId } as ApiResponse<null>);
        }
      }
      const assetsWithSourceType = assets.map((asset) => {
        const publicExternalReference = isPublicExternalReference(asset);
        const { courseId: _courseId, uploaderId: _uploaderId, accessClass, storageKey: _storageKey, ...publicFields } = asset;
        return {
          ...publicFields,
          url: (accessClass === 'PUBLIC_CATALOG' && asset.type !== 'VIDEO') || publicExternalReference ? asset.url : null,
          sourceType: inferSourceType(asset.url),
          ...(publicExternalReference ? { deliveryPolicy: PUBLIC_EXTERNAL_REFERENCE } : {}),
        };
      });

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

    const account = await this.courseAuthorization.authorizeActiveAccount(userId, String(res.locals.userRole || ''), traceId);
    if (!account.allowed) {
      return res.status(account.status!).json({ success: false, code: account.status!, message: account.message!, data: null, trace_id: traceId } as ApiResponse<null>);
    }

    try {
      const assets = await this.prisma.mediaAsset.findMany({
        where: {
          courseId: req.params.courseId,
          uploaderId: userId,
        },
        select: {
          id: true,
          storageKey: true,
          filename: true,
          mimeType: true,
          size: true,
          type: true,
          status: true,
          url: true,
          lessonId: true,
          accessClass: true,
          createdAt: true,
        },
        orderBy: { createdAt: 'desc' },
      });

      const assetsWithSourceType = assets.map((asset) => {
        const publicExternalReference = isPublicExternalReference(asset);
        const { accessClass, storageKey: _storageKey, ...publicFields } = asset;
        return {
          ...publicFields,
          url: (accessClass === 'PUBLIC_CATALOG' && asset.type !== 'VIDEO') || publicExternalReference ? asset.url : null,
          sourceType: inferSourceType(asset.url),
          ...(publicExternalReference ? { deliveryPolicy: PUBLIC_EXTERNAL_REFERENCE } : {}),
        };
      });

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
          storageKey: true,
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
        return res.status(decision.status!).json({
          success: false, code: decision.status!, message: privateContentErrorMessage(decision.status!), data: null, trace_id: traceId,
        } satisfies ApiResponse<null>);
      }

      const publicExternalReference = isPublicExternalReference(media);
      const { accessClass, uploaderId: _uploaderId, storageKey: _storageKey, ...mediaWithoutPrivateFields } = media;
      const mediaWithSourceType = {
        ...mediaWithoutPrivateFields,
        url: (accessClass === 'PUBLIC_CATALOG' && media.type !== 'VIDEO') || publicExternalReference ? media.url : null,
        sourceType: inferSourceType(media.url),
        ...(publicExternalReference ? { deliveryPolicy: PUBLIC_EXTERNAL_REFERENCE } : {}),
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
    this.setPrivateNoStore(res);
    try {
      const media = await this.prisma.mediaAsset.findUnique({
        where: { id: req.params.id },
        select: {
          id: true, type: true, status: true, storageKey: true, size: true, mimeType: true, url: true,
          uploaderId: true, courseId: true, accessClass: true, privateDeliveryProvenance: true,
        },
      });
      if (!media || media.status !== 'UPLOADED') {
        return res.status(404).json({ success: false, code: 404, message: 'Media asset is not ready', data: null, trace_id: traceId } as ApiResponse<null>);
      }
      const decision = await this.canReadAsset(media, res, traceId);
      if (!decision.allowed) {
        return res.status(decision.status!).json({ success: false, code: decision.status!, message: privateContentErrorMessage(decision.status!), data: null, trace_id: traceId } as ApiResponse<null>);
      }
      if (media.accessClass === 'PUBLIC_CATALOG' && media.type !== 'VIDEO') {
        try {
          const publicUrl = await this.storage.getProviderForStorageKey(media.storageKey).getFileUrl(media.storageKey);
          return res.status(HttpStatus.OK).json({
            success: true, code: HttpStatus.OK, message: 'Public catalog delivery resolved',
            data: {
              mediaId: media.id,
              deliveryUrl: publicUrl,
              expiresAt: null,
              deliveryPolicy: 'PROVIDER_MANAGED' as const,
            },
            trace_id: traceId,
          });
        } catch {
          return res.status(HttpStatus.SERVICE_UNAVAILABLE).json({
            success: false, code: HttpStatus.SERVICE_UNAVAILABLE,
            message: 'Public catalog delivery is unavailable', data: null, trace_id: traceId,
          } satisfies ApiResponse<null>);
        }
      }
      if (!hasExternalStorageKey(media.storageKey) && !this.hasTrustedCloudinaryPrivateDelivery(media)) {
        return res.status(HttpStatus.SERVICE_UNAVAILABLE).json({
          success: false, code: HttpStatus.SERVICE_UNAVAILABLE,
          message: 'Private media delivery provenance is not verified', data: null, trace_id: traceId,
        } satisfies ApiResponse<null>);
      }
      if (hasExternalStorageKey(media.storageKey)) {
        if (!isPublicExternalReference(media)) {
          return res.status(HttpStatus.CONFLICT).json({
            success: false, code: HttpStatus.CONFLICT,
            message: 'External media reference is invalid or unsupported', data: null, trace_id: traceId,
          } satisfies ApiResponse<null>);
        }
        return res.status(HttpStatus.OK).json({
          success: true, code: HttpStatus.OK, message: 'Public external reference resolved',
          data: {
            mediaId: media.id,
            deliveryUrl: media.url,
            expiresAt: null,
            deliveryPolicy: PUBLIC_EXTERNAL_REFERENCE,
          },
          trace_id: traceId,
        });
      }
      if (media.type === 'VIDEO' && ['COURSE_CONTENT', 'PRIVATE_DRAFT'].includes(media.accessClass)) {
        let playback: ReturnType<MuxPlaybackService['issueCredentials']> | null;
        try {
          playback = await this.resolveMuxSignedPlayback(media, String(res.locals?.userId || ''));
        } catch {
          playback = null;
        }
        if (!playback) {
          return res.status(HttpStatus.SERVICE_UNAVAILABLE).json({
            success: false, code: HttpStatus.SERVICE_UNAVAILABLE,
            message: 'Video bảo vệ chưa sẵn sàng. Vui lòng thử lại sau.', data: null, trace_id: traceId,
          } satisfies ApiResponse<null>);
        }
        return res.status(HttpStatus.OK).json({
          success: true, code: HttpStatus.OK, message: 'Protected media delivery resolved',
          data: { mediaId: media.id, expiresAt: null, deliveryPolicy: 'MUX_SIGNED_PLAYBACK' as const, ...playback },
          trace_id: traceId,
        });
      }
      if (media.type === 'VIDEO') {
        return res.status(HttpStatus.CONFLICT).json({
          success: false, code: HttpStatus.CONFLICT,
          message: privateContentErrorMessage(HttpStatus.CONFLICT), data: null, trace_id: traceId,
        } satisfies ApiResponse<null>);
      }
      return res.status(200).json({
        success: true, code: 200, message: 'Authenticated media delivery endpoint resolved',
        data: {
          mediaId: media.id,
          deliveryUrl: `/api/media/${encodeURIComponent(media.id)}/content`,
          expiresAt: null,
          deliveryPolicy: 'AUTHENTICATED_REQUEST' as const,
        },
        trace_id: traceId,
      });
    } catch (err) {
      return handlePrismaError(err, res, traceId, 'getMediaDelivery');
    }
  }

  private localDeliverySecret(): string {
    return process.env.MEDIA_DELIVERY_SECRET || process.env.INTERNAL_SERVICE_SECRET || '';
  }

  @Post('api/media/:id/private-delivery')
  @Roles('admin')
  @UseGuards(AuthGuard, RolesGuard)
  async remediatePrivateDelivery(@Req() req: Request, @Res() res: Response): Promise<Response | void> {
    const traceId = (req.headers['x-trace-id'] as string) || crypto.randomUUID();
    this.setPrivateNoStore(res);
    const adminId = String(res.locals.userId || '');
    const adminRole = String(res.locals.userRole || '');
    const account = await this.courseAuthorization.authorizeActiveAccount(adminId, adminRole, traceId);
    if (!account.allowed) {
      return res.status(account.status!).json({
        success: false, code: account.status!, message: account.message!, data: null, trace_id: traceId,
      } satisfies ApiResponse<null>);
    }
    try {
      const parsedBody = privateDeliveryRemediationSchema.safeParse(req.body ?? {});
      if (!parsedBody.success) {
        return res.status(HttpStatus.BAD_REQUEST).json({
          success: false, code: HttpStatus.BAD_REQUEST,
          message: 'Legacy private-delivery provenance is invalid', data: null, trace_id: traceId,
        } satisfies ApiResponse<null>);
      }
      const legacyProof = parsedBody.data.legacyProvenance;
      const media = await this.prisma.mediaAsset.findUnique({
        where: { id: req.params.id },
        select: {
          id: true, storageKey: true, url: true, status: true, type: true, accessClass: true, size: true, mimeType: true,
          uploaderId: true, courseId: true, lessonId: true,
          presignedExp: true, createdAt: true, privateDeliveryProvenance: true,
        },
      });
      if (!media || media.status !== 'UPLOADED') {
        return res.status(HttpStatus.NOT_FOUND).json({
          success: false, code: HttpStatus.NOT_FOUND, message: 'Media asset is not ready', data: null, trace_id: traceId,
        } satisfies ApiResponse<null>);
      }
      if (!['COURSE_CONTENT', 'PRIVATE_DRAFT'].includes(media.accessClass)) {
        return res.status(HttpStatus.CONFLICT).json({
          success: false, code: HttpStatus.CONFLICT,
          message: 'Only private media assets can be converted to private delivery', data: null, trace_id: traceId,
        } satisfies ApiResponse<null>);
      }
      if (hasExternalStorageKey(media.storageKey)) {
        return res.status(HttpStatus.CONFLICT).json({
          success: false, code: HttpStatus.CONFLICT,
          message: 'Public external references cannot be converted to private Media delivery', data: null, trace_id: traceId,
        } satisfies ApiResponse<null>);
      }

      let provenance = parsePrivateDeliveryProvenance(media.privateDeliveryProvenance);
      let expectedProvenance = media.privateDeliveryProvenance;
      const cloudinaryPrivate = media.storageKey.startsWith('cloudinary/');
      const serverUploadMarker = isPrivateUploadDigestMarker(media);
      if (legacyProof && !cloudinaryPrivate) {
        return res.status(HttpStatus.CONFLICT).json({
          success: false, code: HttpStatus.CONFLICT,
          message: 'Legacy Cloudinary provenance cannot be applied to this storage provider', data: null, trace_id: traceId,
        } satisfies ApiResponse<null>);
      }
      if (serverUploadMarker && legacyProof) {
        return res.status(HttpStatus.CONFLICT).json({
          success: false, code: HttpStatus.CONFLICT,
          message: 'Server-uploaded private media does not accept legacy provider proof', data: null, trace_id: traceId,
        } satisfies ApiResponse<null>);
      }
      if (cloudinaryPrivate && !serverUploadMarker) {
        const completeCheckpoint = isCompleteLegacyCheckpoint(provenance, media.storageKey);
        if (media.presignedExp && media.presignedExp.getTime() >= Date.now()) {
          return res.status(HttpStatus.CONFLICT).json({
            success: false, code: HttpStatus.CONFLICT,
            message: 'Legacy provider upload signature is still active', data: null, trace_id: traceId,
          } satisfies ApiResponse<null>);
        }
        if (provenance?.uploadSignatureExpiresAt && Date.parse(provenance.uploadSignatureExpiresAt) >= Date.now()) {
          return res.status(HttpStatus.CONFLICT).json({
            success: false, code: HttpStatus.CONFLICT,
            message: 'Legacy provider upload signature is still active', data: null, trace_id: traceId,
          } satisfies ApiResponse<null>);
        }

        if (legacyProof) {
          const source = legacyProof.sourceStorageKey.match(/^cloudinary\/(image|video|raw)\/(upload|authenticated)\/(.+)$/);
          const matchesCurrentSource = legacyProof.sourceStorageKey === media.storageKey;
          const matchesCurrentTarget = Boolean(
            source && isCanonicalCloudinaryTargetForAsset(media.storageKey, media.id, source[1]),
          );
          const expectedResourceType = media.mimeType.startsWith('image/') ? 'image' : media.mimeType.startsWith('video/') ? 'video' : 'raw';
          if (
            !source
            || source[1] !== expectedResourceType
            || source[3].startsWith('nexedu-private/')
            || !legacySourceMatchesMedia(legacyProof.sourceStorageKey, media)
            || (!matchesCurrentSource && !matchesCurrentTarget)
          ) {
            return res.status(HttpStatus.CONFLICT).json({
              success: false, code: HttpStatus.CONFLICT,
              message: 'Legacy provenance does not match this Media asset', data: null, trace_id: traceId,
            } satisfies ApiResponse<null>);
          }
          if (completeCheckpoint && (
            provenance!.sourceStorageKey !== legacyProof.sourceStorageKey
            || provenance!.sourceVersion !== legacyProof.sourceVersion
            || legacyProof.urls.some((url) => !provenance!.urls.includes(url))
            || (legacyProof.signatureExpiredAt && Date.parse(legacyProof.signatureExpiredAt) !== Date.parse(provenance!.uploadSignatureExpiresAt!))
          )) {
            return res.status(HttpStatus.CONFLICT).json({
              success: false, code: HttpStatus.CONFLICT,
              message: 'Legacy provenance conflicts with the saved provider checkpoint', data: null, trace_id: traceId,
            } satisfies ApiResponse<null>);
          }
          const expiry = legacyProofExpiry({
            sourceStorageKey: legacyProof.sourceStorageKey,
            signatureExpiredAt: legacyProof.signatureExpiredAt,
            createdAt: media.createdAt,
            presignedExp: media.presignedExp,
          });
          if (!expiry || expiry.expiresAt.getTime() >= Date.now()) {
            return res.status(HttpStatus.CONFLICT).json({
              success: false, code: HttpStatus.CONFLICT,
              message: 'Legacy provider signature expiry is not verified', data: null, trace_id: traceId,
            } satisfies ApiResponse<null>);
          }
          if (completeCheckpoint) {
            provenance = {
              ...provenance!,
              urls: [...new Set([...provenance!.urls, ...legacyProof.urls, ...(media.url ? [media.url] : [])])],
            };
          } else {
            provenance = {
              sourceStorageKey: legacyProof.sourceStorageKey,
              ...(matchesCurrentTarget ? { targetStorageKey: media.storageKey } : {}),
              sourceVersion: legacyProof.sourceVersion,
              urls: [...new Set([...legacyProof.urls, ...(media.url ? [media.url] : [])])],
              uploadSignatureExpiresAt: expiry.expiresAt.toISOString(),
              uploadSignatureExpiryBasis: expiry.basis,
            };
          }
        } else if (!completeCheckpoint) {
          return res.status(HttpStatus.CONFLICT).json({
            success: false, code: HttpStatus.CONFLICT,
            message: 'Typed legacy provider provenance is required', data: null, trace_id: traceId,
          } satisfies ApiResponse<null>);
        } else if (media.url && !provenance!.urls.includes(media.url)) {
          provenance = { ...provenance!, urls: [...provenance!.urls, media.url] };
        }
      }

      if (
        serverUploadMarker
        && provenance?.deliveryVerifiedAt
        && !legacyProof
        && (media.type !== 'VIDEO' || provenance.muxPlayback?.status === 'READY')
      ) {
        return res.status(HttpStatus.OK).json({
          success: true, code: HttpStatus.OK, message: 'Private media delivery already verified',
          data: { mediaId: media.id, privateDeliveryVerified: true }, trace_id: traceId,
        });
      }

      const storageProvider = this.storage.getProviderForStorageKey(media.storageKey);
      const checkpoint = async (nextProvenance: PrivateDeliveryProvenance) => {
        const checkpointed = await this.prisma.mediaAsset.updateMany({
          where: {
            id: media.id,
            storageKey: media.storageKey,
            status: 'UPLOADED',
            accessClass: { in: ['COURSE_CONTENT', 'PRIVATE_DRAFT'] },
            privateDeliveryProvenance: privateProvenanceEquals(expectedProvenance),
          },
          data: { privateDeliveryProvenance: nextProvenance },
        });
        if (checkpointed.count !== 1) throw new Error('Media asset changed before private provenance was saved');
        provenance = nextProvenance;
        expectedProvenance = nextProvenance;
      };
      const privateStorageKey = await storageProvider
        .ensurePrivateDelivery(media.storageKey, media.id, provenance, checkpoint);

      if (cloudinaryPrivate && !serverUploadMarker && (
        !provenance
        || provenance.targetStorageKey !== privateStorageKey
        || !provenance.sourceVersion
        || !provenance.uploadSignatureExpiresAt
        || !provenance.uploadSignatureExpiryBasis
        || provenance.urls.length === 0
      )) {
        return res.status(HttpStatus.SERVICE_UNAVAILABLE).json({
          success: false, code: HttpStatus.SERVICE_UNAVAILABLE,
          message: 'Provider-private conversion provenance is incomplete', data: null, trace_id: traceId,
        } satisfies ApiResponse<null>);
      }

      const verifiedProvenance: PrivateDeliveryProvenance = {
        ...(provenance || { sourceStorageKey: media.storageKey, urls: [] }),
        deliveryVerifiedAt: new Date().toISOString(),
      };
      provenance = verifiedProvenance;
      if (media.type === 'VIDEO') {
        const sourceProvider = this.storage.getProviderForStorageKey(privateStorageKey);
        const checkpointPlaybackState = async (muxPlayback: MuxPlaybackState) => {
          provenance = { ...verifiedProvenance, ...(provenance || {}), muxPlayback };
          const checkpointed = await this.prisma.mediaAsset.updateMany({
            where: { id: media.id, storageKey: media.storageKey, status: 'UPLOADED', privateDeliveryProvenance: privateProvenanceEquals(expectedProvenance) },
            data: { privateDeliveryProvenance: provenance },
          });
          if (checkpointed.count !== 1) throw new Error('Signed playback state could not be checkpointed');
          expectedProvenance = provenance;
        };
        await this.muxPlayback.provision({
          mediaId: media.id,
          source: async () => {
            const object = await sourceProvider.getPrivateFile(privateStorageKey);
            if (object.statusCode !== 200 || (object.contentLength !== undefined && object.contentLength !== media.size)) {
              object.body.destroy();
              throw new Error('Private source does not match its verified media');
            }
            return object.body;
          },
          size: media.size,
          mimeType: media.mimeType,
          state: provenance?.muxPlayback,
          checkpoint: checkpointPlaybackState,
        });
      }
      const updated = await this.prisma.mediaAsset.updateMany({
        where: {
          id: media.id,
          storageKey: media.storageKey,
          status: 'UPLOADED',
          accessClass: { in: ['COURSE_CONTENT', 'PRIVATE_DRAFT'] },
          privateDeliveryProvenance: privateProvenanceEquals(expectedProvenance),
        },
        data: {
          storageKey: privateStorageKey,
          url: null,
          ...(cloudinaryPrivate || media.type === 'VIDEO' ? { privateDeliveryProvenance: provenance || verifiedProvenance } : {}),
        },
      });
      if (updated.count !== 1) {
        return res.status(HttpStatus.CONFLICT).json({
          success: false, code: HttpStatus.CONFLICT,
          message: 'Media asset changed during private-delivery remediation; retry after reload', data: null, trace_id: traceId,
        } satisfies ApiResponse<null>);
      }
      return res.status(HttpStatus.OK).json({
        success: true, code: HttpStatus.OK, message: 'Private media delivery verified',
        data: { mediaId: media.id, privateDeliveryVerified: true, ...(media.type === 'VIDEO' ? { playbackStatus: provenance?.muxPlayback?.status || 'PROCESSING' } : {}) }, trace_id: traceId,
      });
    } catch {
      return res.status(HttpStatus.SERVICE_UNAVAILABLE).json({
        success: false, code: HttpStatus.SERVICE_UNAVAILABLE,
        message: 'Provider-private conversion or verification is unavailable', data: null, trace_id: traceId,
      } satisfies ApiResponse<null>);
    }
  }

  @Delete('api/media/:id')
  @Roles('creator', 'admin')
  @UseGuards(AuthGuard, RolesGuard)
  async deleteMediaAsset(@Req() req: Request, @Res() res: Response): Promise<Response | void> {
    const traceId = (req.headers['x-trace-id'] as string) || crypto.randomUUID();
    const userId = String(res.locals.userId || '');
    const userRole = String(res.locals.userRole || '');

    const account = await this.courseAuthorization.authorizeActiveAccount(userId, userRole, traceId);
    if (!account.allowed) {
      return res.status(account.status!).json({
        success: false, code: account.status!, message: account.message!, data: null, trace_id: traceId,
      } satisfies ApiResponse<null>);
    }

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
      if (media.accessClass === 'COMPANION_PRIVATE') {
        return res.status(404).json({ success: false, code: 404, message: 'Media asset not found', data: null, trace_id: traceId } satisfies ApiResponse<null>);
      }

      if (media.uploaderId !== userId && userRole.toUpperCase() !== 'ADMIN') {
        const forbidden: ApiResponse<null> = {
          success: false, code: 403,
          message: 'Forbidden - not your media asset',
          data: null, trace_id: traceId,
        };
        return res.status(403).json(forbidden);
      }

      if (userRole.toUpperCase() !== 'ADMIN') {
        const creator = await this.courseAuthorization.authorizePrivateCreatorUpload(userId, 'CREATOR', traceId);
        if (!creator.allowed) {
          return res.status(creator.status!).json({
            success: false, code: creator.status!, message: creator.message!, data: null, trace_id: traceId,
          } satisfies ApiResponse<null>);
        }
      }

      if (media.accessClass === 'COURSE_CONTENT' || media.courseId || media.lessonId) {
        return res.status(HttpStatus.CONFLICT).json({
          success: false,
          code: HttpStatus.CONFLICT,
          message: 'Course content media is retained to protect published course versions',
          data: null,
          trace_id: traceId,
        } satisfies ApiResponse<null>);
      }

      const storage = this.storage.getProviderForStorageKey(media.storageKey);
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
