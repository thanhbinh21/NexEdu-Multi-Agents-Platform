import crypto from 'node:crypto';
import { Body, Controller, Delete, Get, HttpStatus, Post, Req, Res, UseGuards } from '@nestjs/common';
import type { Request, Response } from 'express';
import { Transform } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import type { ApiResponse } from '@lms/types';
import { handlePrismaError } from '../lib/prisma-errors.js';
import { StorageService } from '../storage/storage.service.js';
import { AuthGuard, InternalGuard, InternalScopes, Roles, RolesGuard, recordServiceReadiness } from '@lms/nestjs-common';
import { CourseAttachmentAuthorizationService } from './course-attachment-authorization.service.js';
import { MuxPlaybackService } from './mux-playback.service.js';
import { MediaService } from './media.service.js';
import { PrivateDeliveryService } from './private-delivery.service.js';
import { hasExternalStorageKey, isAllowlistedYoutubeUrl, isPublicExternalReference, PUBLIC_EXTERNAL_REFERENCE } from './external-reference.js';
import { verifyLocalDelivery } from './delivery-signature.js';
import { InvalidByteRangeError, MAX_PRIVATE_MEDIA_BYTES, normalizeByteRange } from '../storage/byte-range.js';
import { parsePrivateDeliveryProvenance } from '../storage/storage.interface.js';
import { z } from 'zod';
import { ConcurrencyGate } from '../lib/concurrency-gate.js';
import { validatePlatformMediaEnv } from '@lms/env-validator';

const MEDIA_READ_CONCURRENCY = 4;

const mediaReadinessSchema = z.object({
  mediaAssetIds: z.array(z.guid()).min(1).max(500),
});

const privateDeliveryRemediationSchema = z.object({
  legacyProvenance: z.object({
    sourceStorageKey: z.string().min(1).max(1024),
    sourceVersion: z.number().int().positive(),
    urls: z.array(z.string().url()).min(1).max(12),
    signatureExpiredAt: z.string().datetime().optional(),
  }).strict().optional(),
}).strict();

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
  private readonly mediaReads = new ConcurrencyGate(MEDIA_READ_CONCURRENCY);
  private readonly mediaRequests = new ConcurrencyGate(MEDIA_READ_CONCURRENCY);

  constructor(
    private readonly storage: StorageService,
    private readonly courseAuthorization: CourseAttachmentAuthorizationService,
    private readonly mediaService: MediaService,
    private readonly privateDelivery: PrivateDeliveryService,
  ) {}

  private async withMediaAdmission(req: Request, res: Response, work: () => Promise<Response | void>): Promise<Response | void> {
    const release = this.mediaRequests.tryAcquire();
    if (!release) return this.respondMediaReadBusy(res, (req.headers['x-trace-id'] as string) || crypto.randomUUID());
    try { return await work(); } finally { release(); }
  }

  private async canReadAsset(asset: { id: string; type: string; uploaderId: string; courseId?: string | null; accessClass?: string | null }, res: Response, traceId: string) {
    return this.courseAuthorization.authorizeRead({
      actorId: String(res.locals?.userId || ''), actorRole: String(res.locals?.userRole || ''),
      uploaderId: asset.uploaderId, mediaAssetId: asset.id, mediaType: asset.type,
      courseId: asset.courseId, accessClass: asset.accessClass, traceId,
    });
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
    const release = this.mediaReads.tryAcquire();
    if (!release) return this.respondMediaReadBusy(input.response, input.traceId);
    try {
      return await this.streamPrivateObjectWithSlot(input);
    } finally {
      release();
    }
  }

  private async streamPrivateObjectWithSlot(input: {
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

  private respondMediaReadBusy(response: Response, traceId: string): Response {
    response.setHeader('Retry-After', '1');
    return response.status(HttpStatus.SERVICE_UNAVAILABLE).json({
      success: false,
      code: HttpStatus.SERVICE_UNAVAILABLE,
      message: privateContentErrorMessage(HttpStatus.SERVICE_UNAVAILABLE),
      data: null,
      trace_id: traceId,
    } satisfies ApiResponse<null>);
  }

  private sendLocalFileWithSlot(filePath: string, response: Response, traceId: string): Response {
    const release = this.mediaReads.tryAcquire();
    if (!release) return this.respondMediaReadBusy(response, traceId);
    let released = false;
    const releaseOnResponseClose = () => {
      if (released) return;
      released = true;
      response.removeListener('finish', releaseOnResponseClose);
      response.removeListener('close', releaseOnResponseClose);
      release();
    };
    response.once('finish', releaseOnResponseClose);
    response.once('close', releaseOnResponseClose);
    try {
      response.sendFile(filePath);
      return response;
    } catch (error) {
      releaseOnResponseClose();
      throw error;
    }
  }
  @Get(['media/health', 'media/livez'])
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

  @Post('internal/media/media-assets/readiness')
  @UseGuards(InternalGuard)
  @InternalScopes('media:readiness:read')
  async getMediaReadiness(@Req() req: Request, @Res() res: Response, @Body() body: unknown): Promise<Response> {
    const traceId = (req.headers['x-trace-id'] as string) || crypto.randomUUID();
    const parsed = mediaReadinessSchema.safeParse(body);
    if (!parsed.success) {
      return res.status(400).json({
        success: false, code: 400, message: parsed.error.issues[0]?.message || 'Invalid media asset IDs',
        data: null, trace_id: traceId,
      } satisfies ApiResponse<null>);
    }

    const data = await this.mediaService.getReadiness(parsed.data.mediaAssetIds);
    const response: ApiResponse<typeof data> = {
      success: true, code: 200, message: 'Media readiness fetched', data, trace_id: traceId,
    };
    return res.status(200).json(response);
  }

  @Post('internal/media/media-assets/:id/transcription-source')
  @UseGuards(InternalGuard)
  @InternalScopes('media:transcription:read')
  async transcriptionSource(@Req() req: Request, @Res() res: Response): Promise<Response | void> {
    return this.withMediaAdmission(req, res, () => this.transcriptionSourceAdmitted(req, res));
  }

  private async transcriptionSourceAdmitted(req: Request, res: Response): Promise<Response | void> {
    const traceId = String(req.headers['x-trace-id'] || crypto.randomUUID());
    const input = z.object({ actorId: z.string().trim().min(1).max(255), courseId: z.string().uuid(), lessonId: z.string().uuid() }).strict().safeParse(req.body);
    if (!input.success) return res.status(400).json({ success: false, code: 400, message: 'Invalid transcription binding', data: null, trace_id: traceId });
    const asset = await this.mediaService.findTranscriptionSource(req.params.id);
    if (!asset || asset.uploaderId !== input.data.actorId || asset.courseId !== input.data.courseId || asset.lessonId !== input.data.lessonId
      || asset.type !== 'VIDEO' || !['UPLOADED', 'PROCESSED'].includes(asset.status)
      || !['PRIVATE_DRAFT', 'COURSE_CONTENT'].includes(asset.accessClass) || !this.privateDelivery.hasTrustedCloudinaryPrivateDelivery(asset)
      || !parsePrivateDeliveryProvenance(asset.privateDeliveryProvenance)?.contentSha256) {
      return res.status(404).json({ success: false, code: 404, message: 'Transcription source unavailable', data: null, trace_id: traceId });
    }
    const decision = await this.courseAuthorization.authorizeRead({ actorId: input.data.actorId, actorRole: 'CREATOR', uploaderId: asset.uploaderId,
      mediaAssetId: asset.id, mediaType: asset.type, courseId: asset.courseId, accessClass: asset.accessClass, traceId });
    if (!decision.allowed) return res.status(decision.status || 403).json({ success: false, code: decision.status || 403, message: 'Transcription source authorization unavailable', data: null, trace_id: traceId });
    return this.streamPrivateObject({ storageKey: asset.storageKey, size: asset.size, mimeType: asset.mimeType, request: req, response: res, traceId });
  }

  @Get('media/readyz')
  async ready(@Req() req: Request, @Res() res: Response): Promise<Response> {
    const traceId = (req.headers['x-trace-id'] as string) || 'health-check';
    try {
      await this.mediaService.checkDatabase();
      validatePlatformMediaEnv();
      this.storage.getProvider();
      recordServiceReadiness(true, 'media');
      return res.status(HttpStatus.OK).json({
        success: true,
        code: HttpStatus.OK,
        message: 'Ready',
        data: { service: 'media-service', ready: true },
        trace_id: traceId,
      } satisfies ApiResponse<{ service: string; ready: boolean }>);
    } catch {
      recordServiceReadiness(false, 'media');
      return res.status(HttpStatus.SERVICE_UNAVAILABLE).json({
        success: false,
        code: HttpStatus.SERVICE_UNAVAILABLE,
        message: 'Media service is not ready',
        data: { service: 'media-service', ready: false },
        trace_id: traceId,
      } satisfies ApiResponse<{ service: string; ready: boolean }>);
    }
  }

  @Get('media/api/media/file/*storageKey')
  @UseGuards(AuthGuard)
  async getLocalFile(@Req() req: Request, @Res() res: Response): Promise<Response | void> {
    return this.withMediaAdmission(req, res, () => this.getLocalFileAdmitted(req, res));
  }

  private async getLocalFileAdmitted(req: Request, res: Response): Promise<Response | void> {
    this.setPrivateNoStore(res);
    try {
      const traceId = (req.headers['x-trace-id'] as string) || crypto.randomUUID();
      const storageKey = decodeURIComponent(req.params.storageKey);
      const asset = await this.mediaService.findLocalFileAsset(storageKey);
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

      const filePath = this.storage.getLocalAbsolutePath(storageKey);
      await import('node:fs/promises').then((fs) => fs.access(filePath));
      return this.sendLocalFileWithSlot(filePath, res, traceId);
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

  @Get('media/public/media/file/*storageKey')
  async getSignedLocalFile(@Req() req: Request, @Res() res: Response): Promise<Response | void> {
    return this.withMediaAdmission(req, res, () => this.getSignedLocalFileAdmitted(req, res));
  }

  private async getSignedLocalFileAdmitted(req: Request, res: Response): Promise<Response | void> {
    this.setPrivateNoStore(res);
    const traceId = (req.headers['x-trace-id'] as string) || crypto.randomUUID();
    try {
      if (!this.storage.shouldEnableLocalRoutes()) {
        return res.status(404).json({ success: false, code: 404, message: 'Route not available', data: null, trace_id: traceId } as ApiResponse<null>);
      }
      const storageKey = decodeURIComponent(req.params.storageKey);
      const expiresAtEpochSec = Number(req.query.expires);
      const signature = String(req.query.signature || '');
      const asset = await this.mediaService.findSignedLocalFileAsset(storageKey);
      if (!asset || asset.status !== 'UPLOADED') {
        return res.status(404).json({ success: false, code: 404, message: 'File not found', data: null, trace_id: traceId } as ApiResponse<null>);
      }
      if (
        asset.accessClass !== 'PUBLIC_CATALOG'
        && !verifyLocalDelivery({ storageKey, expiresAtEpochSec, signature, secret: this.privateDelivery.localDeliverySecret() })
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
      const filePath = this.storage.getLocalAbsolutePath(storageKey);
      await import('node:fs/promises').then((fs) => fs.access(filePath));
      return this.sendLocalFileWithSlot(filePath, res, traceId);
    } catch {
      return res.status(404).json({ success: false, code: 404, message: 'File not found', data: null, trace_id: traceId } as ApiResponse<null>);
    }
  }

  @Get('media/api/public/preview/course-versions/:courseVersionId/resources/:key')
  async getPublicResourcePreview(@Req() req: Request, @Res() res: Response): Promise<Response | void> {
    return this.withMediaAdmission(req, res, () => this.getPublicResourcePreviewAdmitted(req, res));
  }

  private async getPublicResourcePreviewAdmitted(req: Request, res: Response): Promise<Response | void> {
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
      const media = await this.mediaService.findPreviewAsset(decision.mediaAssetId);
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

  @Get('media/api/public/preview/course-versions/:courseVersionId/lessons/:lessonId/captions/:language')
  async getPublicLessonPreviewCaptions(@Req() req: Request, @Res() res: Response): Promise<Response | void> {
    return this.withMediaAdmission(req, res, () => this.getPublicLessonPreviewCaptionsAdmitted(req, res));
  }

  private async getPublicLessonPreviewCaptionsAdmitted(req: Request, res: Response): Promise<Response | void> {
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

  @Get('media/api/public/preview/course-versions/:courseVersionId/lessons/:lessonId')
  async getPublicLessonPreview(@Req() req: Request, @Res() res: Response): Promise<Response | void> {
    return this.withMediaAdmission(req, res, () => this.getPublicLessonPreviewAdmitted(req, res));
  }

  private async getPublicLessonPreviewAdmitted(req: Request, res: Response): Promise<Response | void> {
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
      const media = await this.mediaService.findPreviewAsset(mediaAssetId);
      if (!media || media.status !== 'UPLOADED' || media.type !== 'VIDEO' || decision.type !== 'VIDEO') {
        return res.status(HttpStatus.NOT_FOUND).json({
          success: false,
          code: HttpStatus.NOT_FOUND,
          message: 'Video xem thử hiện không khả dụng.',
          data: null,
          trace_id: traceId,
        } satisfies ApiResponse<null>);
      }
      const playback = await this.privateDelivery.resolveMuxSignedPlayback(media, null);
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

  @Get('media/api/media/:id/content')
  @UseGuards(AuthGuard)
  async getMediaContent(@Req() req: Request, @Res() res: Response): Promise<Response | void> {
    return this.withMediaAdmission(req, res, () => this.getMediaContentAdmitted(req, res));
  }

  private async getMediaContentAdmitted(req: Request, res: Response): Promise<Response | void> {
    const traceId = (req.headers['x-trace-id'] as string) || crypto.randomUUID();
    this.setPrivateNoStore(res);
    try {
      const media = await this.mediaService.findForDelivery(req.params.id);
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
      if (!this.privateDelivery.hasTrustedCloudinaryPrivateDelivery(media)) {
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

  @Get('media/api/media/lesson/:lessonId')
  @UseGuards(AuthGuard)
  async getMediaByLesson(@Req() req: Request, @Res() res: Response): Promise<Response | void> {
    return this.withMediaAdmission(req, res, () => this.getMediaByLessonAdmitted(req, res));
  }

  private async getMediaByLessonAdmitted(req: Request, res: Response): Promise<Response | void> {
    const traceId = (req.headers['x-trace-id'] as string) || crypto.randomUUID();

    try {
      const assets = await this.mediaService.listByLesson(req.params.lessonId);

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

  @Get('media/api/media/course/:courseId')
  @UseGuards(AuthGuard)
  async getMediaByCourse(@Req() req: Request, @Res() res: Response): Promise<Response | void> {
    return this.withMediaAdmission(req, res, () => this.getMediaByCourseAdmitted(req, res));
  }

  private async getMediaByCourseAdmitted(req: Request, res: Response): Promise<Response | void> {
    const traceId = (req.headers['x-trace-id'] as string) || crypto.randomUUID();
    const userId = res.locals.userId as string;

    const account = await this.courseAuthorization.authorizeActiveAccount(userId, String(res.locals.userRole || ''), traceId);
    if (!account.allowed) {
      return res.status(account.status!).json({ success: false, code: account.status!, message: account.message!, data: null, trace_id: traceId } as ApiResponse<null>);
    }

    try {
      const assets = await this.mediaService.listByCourse(req.params.courseId, userId);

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

  @Get('media/api/media/:id')
  @UseGuards(AuthGuard)
  async getMediaAsset(@Req() req: Request, @Res() res: Response): Promise<Response | void> {
    return this.withMediaAdmission(req, res, () => this.getMediaAssetAdmitted(req, res));
  }

  private async getMediaAssetAdmitted(req: Request, res: Response): Promise<Response | void> {
    const traceId = (req.headers['x-trace-id'] as string) || crypto.randomUUID();

    try {
      const media = await this.mediaService.findForRead(req.params.id);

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

  @Get('media/api/media/:id/delivery')
  @UseGuards(AuthGuard)
  async getMediaDelivery(@Req() req: Request, @Res() res: Response): Promise<Response | void> {
    return this.withMediaAdmission(req, res, () => this.getMediaDeliveryAdmitted(req, res));
  }

  private async getMediaDeliveryAdmitted(req: Request, res: Response): Promise<Response | void> {
    const traceId = (req.headers['x-trace-id'] as string) || crypto.randomUUID();
    this.setPrivateNoStore(res);
    try {
      const media = await this.mediaService.findForDelivery(req.params.id);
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
      if (!hasExternalStorageKey(media.storageKey) && !this.privateDelivery.hasTrustedCloudinaryPrivateDelivery(media)) {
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
          playback = await this.privateDelivery.resolveMuxSignedPlayback(media, String(res.locals?.userId || ''));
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

  @Post('media/api/media/:id/private-delivery')
  @Roles('admin')
  @UseGuards(AuthGuard, RolesGuard)
  async remediatePrivateDelivery(@Req() req: Request, @Res() res: Response): Promise<Response | void> {
    const traceId = (req.headers['x-trace-id'] as string) || crypto.randomUUID();
    this.setPrivateNoStore(res);
    const account = await this.courseAuthorization.authorizeActiveAccount(String(res.locals.userId || ''), String(res.locals.userRole || ''), traceId);
    if (!account.allowed) {
      return res.status(account.status!).json({ success: false, code: account.status!, message: account.message!, data: null, trace_id: traceId } satisfies ApiResponse<null>);
    }
    const parsedBody = privateDeliveryRemediationSchema.safeParse(req.body ?? {});
    if (!parsedBody.success) {
      return res.status(HttpStatus.BAD_REQUEST).json({ success: false, code: HttpStatus.BAD_REQUEST, message: 'Legacy private-delivery provenance is invalid', data: null, trace_id: traceId } satisfies ApiResponse<null>);
    }
    const result = await this.privateDelivery.remediate(req.params.id, parsedBody.data.legacyProvenance, traceId);
    return res.status(result.code).json(result);
  }

  @Get('media/api/admin/assets')
  @Roles('admin')
  @UseGuards(AuthGuard, RolesGuard)
  async listAdminAssets(@Req() req: Request, @Res() res: Response): Promise<Response> {
    const traceId = (req.headers['x-trace-id'] as string) || crypto.randomUUID();
    this.setPrivateNoStore(res);
    const account = await this.courseAuthorization.authorizeActiveAccount(
      String(res.locals.userId || ''),
      String(res.locals.userRole || ''),
      traceId,
    );
    if (!account.allowed) {
      return res.status(account.status!).json({
        success: false,
        code: account.status!,
        message: account.message!,
        data: null,
        trace_id: traceId,
      } satisfies ApiResponse<null>);
    }

    const page = Math.max(1, Number(req.query.page) || 1);
    const limit = Math.min(50, Math.max(1, Number(req.query.limit) || 20));
    const type = typeof req.query.type === 'string' && ['VIDEO', 'IMAGE', 'DOCUMENT'].includes(req.query.type)
      ? (req.query.type as 'VIDEO' | 'IMAGE' | 'DOCUMENT')
      : undefined;
    const accessClass =
      typeof req.query.accessClass === 'string' &&
      ['PUBLIC_CATALOG', 'COURSE_CONTENT', 'PRIVATE_DRAFT', 'CREATOR_APPLICATION_EVIDENCE', 'COMPANION_PRIVATE'].includes(req.query.accessClass)
        ? (req.query.accessClass as 'PUBLIC_CATALOG' | 'COURSE_CONTENT' | 'PRIVATE_DRAFT' | 'CREATOR_APPLICATION_EVIDENCE' | 'COMPANION_PRIVATE')
        : undefined;
    const status =
      typeof req.query.status === 'string' && ['PENDING', 'UPLOADED', 'PROCESSED', 'FAILED'].includes(req.query.status)
        ? (req.query.status as 'PENDING' | 'UPLOADED' | 'PROCESSED' | 'FAILED')
        : undefined;
    const search = typeof req.query.search === 'string' ? req.query.search.trim().slice(0, 120) : '';

    try {
      const data = await this.mediaService.listAdminAssets({
        page,
        limit,
        type,
        accessClass,
        status,
        ...(search ? { search } : {}),
      });
      return res.status(200).json({
        success: true,
        code: 200,
        message: 'Đã tải danh sách tài sản Media.',
        data,
        trace_id: traceId,
      });
    } catch (err) {
      return handlePrismaError(err, res, traceId, 'listAdminAssets');
    }
  }

  @Delete('media/api/media/:id')
  @Roles('creator', 'admin')
  @UseGuards(AuthGuard, RolesGuard)
  async deleteMediaAsset(@Req() req: Request, @Res() res: Response): Promise<Response | void> {
    const traceId = (req.headers['x-trace-id'] as string) || crypto.randomUUID();
    const userId = String(res.locals.userId || '');
    const userRole = String(res.locals.userRole || '');
    try {
      const result = await this.mediaService.deleteAsset(req.params.id, userId, userRole, traceId);
      if (result.code !== 200) {
        return res.status(result.code).json({
          success: false, code: result.code, message: result.message, data: null, trace_id: traceId,
        } satisfies ApiResponse<null>);
      }
      const response: ApiResponse<null> = {
        success: true, code: 200,
        message: result.message,
        data: null, trace_id: traceId,
      };
      return res.status(200).json(response);
    } catch (err) {
      return handlePrismaError(err, res, traceId, 'deleteMediaAsset');
    }
  }
}
