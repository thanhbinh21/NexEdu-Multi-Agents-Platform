import crypto from 'node:crypto';
import path from 'node:path';
import fs from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { Controller, Post, Put, Req, Res, UploadedFile, UseGuards, UseInterceptors } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import multer from 'multer';
import type { Request, Response } from 'express';
import { z } from 'zod';
import type { ApiResponse } from '@lms/types';
import { Prisma } from '../generated/prisma/index.js';
import { handlePrismaError } from '../lib/prisma-errors.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { StorageService } from '../storage/storage.service.js';
import { LocalStorageProvider } from '../storage/local.storage.js';
import { AuthGuard, Roles, RolesGuard } from '@lms/nestjs-common';
import { LocalUploadRoutesGuard } from '../common/guards/local-upload.guard.js';
import { CourseAttachmentAuthorizationService } from '../media/course-attachment-authorization.service.js';
import { MuxPlaybackService, type MuxPlaybackState } from '../media/mux-playback.service.js';
import { isAllowlistedYoutubeUrl } from '../media/external-reference.js';
import { parsePrivateDeliveryProvenance, resolveLegacyCloudinaryUploadExpiry, PrivateUploadConflictError, type PrivateDeliveryProvenance } from '../storage/storage.interface.js';
import { hasPdfSignature, isSupportedCreatorEvidenceDescriptor, matchesCreatorEvidenceFileSignature, MAX_CREATOR_APPLICATION_EVIDENCE_BYTES } from './creator-evidence-file.js';

type PrivateUploadSpoolFailure = 'too-large' | 'size-mismatch' | 'staging-unavailable';

type PrivateUploadSpoolResult = {
  byteCount: number;
  sha256: string | null;
  failure: PrivateUploadSpoolFailure | null;
};

function respondAndCloseUnreadRequest(req: Request, res: Response, status: number, message: string): Response {
  req.pause?.();
  res.setHeader?.('Connection', 'close');
  res.once?.('finish', () => req.destroy?.());
  return res.status(status).json({
    success: false, code: status, message, data: null,
    trace_id: (req.headers['x-trace-id'] as string) || '',
  } satisfies ApiResponse<null>);
}

function privateProvenanceEquals(value: unknown) {
  return { equals: value === null || value === undefined ? Prisma.DbNull : value as Prisma.InputJsonValue };
}

async function spoolPrivateUploadBody(
  req: Request,
  tempPath: string,
  expectedSize: number,
): Promise<PrivateUploadSpoolResult> {
  const handle = await fs.open(tempPath, 'wx', 0o600);
  const hash = crypto.createHash('sha256');
  let byteCount = 0;
  let done = false;
  let writeTail = Promise.resolve();

  return new Promise((resolve) => {
    const finish = (result: PrivateUploadSpoolFailure | null, sha256: string | null = null) => {
      if (done) return;
      done = true;
      req.pause();
      req.off('data', onData);
      req.off('end', onEnd);
      req.off('error', onStreamError);
      req.off('aborted', onStreamError);
      void writeTail.catch(() => undefined).then(async () => {
        await handle.close().catch(() => undefined);
        if (result) await fs.unlink(tempPath).catch(() => undefined);
        resolve({ byteCount, sha256: result ? null : sha256, failure: result });
      });
    };

    const onData = (chunk: Buffer | Uint8Array | string) => {
      if (done) return;
      const buffer = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
      byteCount += buffer.length;
      if (byteCount > MAX_PRIVATE_UPLOAD_BYTES) {
        finish('too-large');
        return;
      }
      if (byteCount > expectedSize) {
        finish('size-mismatch');
        return;
      }

      hash.update(buffer);
      req.pause();
      writeTail = writeTail.then(() => handle.write(buffer)).then(() => {
        if (!done) req.resume();
      }).catch(() => {
        if (!done) finish('staging-unavailable');
      });
    };

    const onEnd = () => {
      if (byteCount !== expectedSize) {
        finish('size-mismatch');
        return;
      }
      void writeTail.then(() => {
        if (!done) finish(null, hash.digest('hex'));
      });
    };

    const onStreamError = () => finish('staging-unavailable');

    req.on('data', onData);
    req.once('end', onEnd);
    req.once('error', onStreamError);
    req.once('aborted', onStreamError);
    req.resume();
  });
}

function isTrustedCloudinaryPrivateUpload(media: {
  id: string;
  storageKey: string;
  size: number;
  mimeType: string;
  privateDeliveryProvenance: unknown;
}): boolean {
  if (!media.storageKey.startsWith('cloudinary/')) return true;
  const canonical = media.storageKey.match(/^cloudinary\/(image|video|raw)\/authenticated\/nexedu-private\/([a-f0-9-]{36})(?:\.[a-z0-9]+)?$/i);
  if (!canonical || canonical[2].toLowerCase() !== media.id.toLowerCase()) return false;
  const provenance = parsePrivateDeliveryProvenance(media.privateDeliveryProvenance);
  if (!provenance) return false;
  if (!provenance.deliveryVerifiedAt) return false;
  if (provenance.sourceStorageKey === media.storageKey && provenance.urls.length === 0) {
    return Boolean(
      provenance.contentSha256
      && provenance.contentSize === media.size
      && provenance.contentMimeType?.toLowerCase() === media.mimeType.toLowerCase(),
    );
  }
  return Boolean(
    provenance.sourceStorageKey !== media.storageKey
    && provenance.targetStorageKey === media.storageKey
    && provenance.sourceVersion
    && provenance.urls.length > 0,
  );
}

function hasPrivateUploadDigestMarker(media: {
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

function mediaUploadResponseData(media: {
  id: string;
  filename: string;
  status: string;
  type?: string;
  url?: string | null;
  lessonId?: string | null;
  accessClass?: string;
}) {
  return {
    id: media.id,
    filename: media.filename,
    sourceType: 'UPLOAD' as const,
    status: media.status,
    url: media.accessClass === 'PUBLIC_CATALOG' && media.type !== 'VIDEO' ? media.url ?? null : null,
    lessonId: media.lessonId ?? null,
  };
}

const presignedUploadSchema = z.object({
  filename: z.string().min(1, 'Ten file la bat buoc'),
  mimeType: z.string().min(1, 'MIME type la bat buoc'),
  size: z.number().int().min(1, 'Kich thuoc file phai > 0').max(100 * 1024 * 1024, 'File vuot qua 100MB'),
  type: z.enum(['VIDEO', 'IMAGE', 'DOCUMENT']).default('VIDEO'),
  accessClass: z.enum(['PUBLIC_CATALOG', 'CREATOR_APPLICATION_EVIDENCE']).optional(),
  courseId: z.string().uuid('Course ID khong hop le').optional(),
  lessonId: z.string().uuid('Lesson ID khong hop le').optional(),
});

const confirmUploadSchema = z.object({
  mediaId: z.string().uuid('Media ID khong hop le'),
});

const externalMediaSchema = z.object({
  filename: z.string().min(1, 'Ten file la bat buoc'),
  sourceType: z.enum(['YOUTUBE']),
  externalUrl: z.string().url('External URL khong hop le'),
  courseId: z.string().uuid('Course ID khong hop le').optional(),
  lessonId: z.string().uuid('Lesson ID khong hop le').optional(),
});

const ALLOWED_MIME_TYPES: Record<string, string[]> = {
  VIDEO: ['video/mp4', 'video/webm', 'video/quicktime', 'video/x-msvideo'],
  IMAGE: ['image/jpeg', 'image/png', 'image/webp', 'image/gif'],
  DOCUMENT: ['application/pdf', 'application/msword', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'],
};

const MAX_LOCAL_UPLOAD_BYTES = 100 * 1024 * 1024;
const MAX_PRIVATE_UPLOAD_BYTES = 100 * 1024 * 1024;

const uploadInterceptor = FileInterceptor('file', {
  limits: { fileSize: 100 * 1024 * 1024 },
  storage: multer.diskStorage({
    destination: (_req, _file, cb) => {
      const uploadDir = process.env.LOCAL_UPLOAD_DIR || './uploads';
      cb(null, uploadDir);
    },
    filename: (_req, _file, cb) => {
      cb(null, `temp-${Date.now()}`);
    },
  }),
});

@Controller()
export class UploadController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: StorageService,
    private readonly courseAuthorization: CourseAttachmentAuthorizationService,
    private readonly muxPlayback: MuxPlaybackService,
  ) {}
  @Post('api/upload/presigned')
  @UseGuards(AuthGuard)
  async requestPresignedUpload(@Req() req: Request, @Res() res: Response): Promise<Response | void> {
    const traceId = (req.headers['x-trace-id'] as string) || crypto.randomUUID();
    const uploaderId = res.locals.userId as string;
    const uploaderRole = String(res.locals.userRole || '');

    try {
      const parsed = presignedUploadSchema.safeParse(req.body);
      if (!parsed.success) {
        const bad: ApiResponse<null> = {
          success: false, code: 400,
          message: parsed.error.errors[0].message,
          data: null, trace_id: traceId,
        };
        return res.status(400).json(bad);
      }

      const { filename, mimeType, size, type, courseId, lessonId } = parsed.data;
      const accessClass = parsed.data.accessClass || (courseId ? 'COURSE_CONTENT' : 'PRIVATE_DRAFT');
      const allowedTypes = ALLOWED_MIME_TYPES[type];
      if (!allowedTypes || !allowedTypes.includes(mimeType)) {
        const bad: ApiResponse<null> = {
          success: false, code: 400,
          message: `Invalid MIME type "${mimeType}" for ${type}. Allowed: ${allowedTypes?.join(', ') ?? 'none'}`,
          data: null, trace_id: traceId,
        };
        return res.status(400).json(bad);
      }

      if (accessClass === 'CREATOR_APPLICATION_EVIDENCE'
        && (type !== 'DOCUMENT' || courseId || lessonId || !isSupportedCreatorEvidenceDescriptor(filename, mimeType, size))) {
        return res.status(400).json({
          success: false, code: 400,
          message: 'Creator evidence must be an unlinked PDF, DOC or DOCX document up to 10 MiB',
          data: null, trace_id: traceId,
        } satisfies ApiResponse<null>);
      }

      if (accessClass === 'PUBLIC_CATALOG' && (type !== 'IMAGE' || lessonId)) {
        const bad: ApiResponse<null> = {
          success: false, code: 400,
          message: 'Public catalog media must be an image and cannot be attached to a lesson',
          data: null, trace_id: traceId,
        };
        return res.status(400).json(bad);
      }

      const account = await this.courseAuthorization.authorizeActiveAccount(uploaderId, uploaderRole, traceId);
      if (!account.allowed) {
        return res.status(account.status!).json({
          success: false, code: account.status!, message: account.message!, data: null, trace_id: traceId,
        } satisfies ApiResponse<null>);
      }
      if (accessClass === 'CREATOR_APPLICATION_EVIDENCE') {
        const evidenceAccess = await this.courseAuthorization.authorizeCreatorApplicationEvidence(uploaderId, uploaderRole, traceId);
        if (!evidenceAccess.allowed) {
          return res.status(evidenceAccess.status!).json({
            success: false, code: evidenceAccess.status!, message: evidenceAccess.message!, data: null, trace_id: traceId,
          } satisfies ApiResponse<null>);
        }
      } else if (accessClass !== 'PUBLIC_CATALOG') {
        const creator = await this.courseAuthorization.authorizePrivateCreatorUpload(uploaderId, uploaderRole, traceId);
        if (!creator.allowed) {
          return res.status(creator.status!).json({
            success: false, code: creator.status!, message: creator.message!, data: null, trace_id: traceId,
          } satisfies ApiResponse<null>);
        }
      }

      const attachment = await this.courseAuthorization.authorizeAttachment({
        actorId: uploaderId, actorRole: uploaderRole, courseId, lessonId, traceId,
      });
      if (!attachment.allowed) {
        const denied: ApiResponse<null> = {
          success: false, code: attachment.status!, message: attachment.message!, data: null, trace_id: traceId,
        };
        return res.status(attachment.status!).json(denied);
      }

      const folder = courseId
        ? `courses/${courseId}${lessonId ? `/lessons/${lessonId}` : ''}`
        : `uploads/${uploaderId}`;

      const storage = this.storage.getProvider();
      const mediaId = crypto.randomUUID();
      let uploadPayload: {
        presignedUrl: string;
        storageKey: string;
        expiresAt: Date;
        uploadMethod?: 'POST_FORM' | 'PUT';
        uploadFields?: Record<string, string>;
      };
      try {
        if (accessClass === 'PUBLIC_CATALOG') {
          uploadPayload = await storage.generateUploadUrl({ filename, mimeType, folder, accessIntent: 'PUBLIC' });
        } else {
          const storageKey = storage.createPrivateStorageKey({ mediaAssetId: mediaId, filename, mimeType, folder });
          uploadPayload = {
            presignedUrl: `/api/media/${encodeURIComponent(mediaId)}/upload`,
            storageKey,
            expiresAt: new Date(Date.now() + 60 * 60 * 1000),
            uploadMethod: 'PUT',
          };
        }
      } catch {
        return res.status(503).json({
          success: false,
          code: 503,
          message: 'Configured media provider is unavailable',
          data: null,
          trace_id: traceId,
        } satisfies ApiResponse<null>);
      }

      const { presignedUrl, storageKey, expiresAt, uploadMethod, uploadFields } = uploadPayload;
      const media = await this.prisma.mediaAsset.create({
        data: {
          id: mediaId,
          filename,
          storageKey,
          mimeType,
          size,
          type,
          status: 'PENDING',
          uploaderId,
          courseId: courseId ?? null,
          lessonId: lessonId ?? null,
          accessClass,
          presignedUrl,
          presignedExp: expiresAt,
          ...(accessClass !== 'PUBLIC_CATALOG'
            ? { privateDeliveryProvenance: { sourceStorageKey: storageKey, urls: [] } }
            : {}),
        },
      });

      const response: ApiResponse<{
        mediaId: string;
        presignedUrl: string;
        storageKey?: string;
        expiresAt: string;
        uploadMethod?: 'POST_FORM' | 'PUT';
        uploadFields?: Record<string, string>;
      }> = {
        success: true, code: 201,
        message: 'Presigned upload URL generated',
        data: {
          mediaId: media.id,
          presignedUrl,
          expiresAt: expiresAt.toISOString(),
          ...(accessClass === 'PUBLIC_CATALOG' ? { storageKey } : {}),
          ...(uploadMethod ? { uploadMethod } : {}),
          ...(accessClass === 'PUBLIC_CATALOG' && uploadFields ? { uploadFields } : {}),
        },
        trace_id: traceId,
      };
      return res.status(201).json(response);
    } catch (err) {
      if (err instanceof z.ZodError) {
        const bad: ApiResponse<null> = {
          success: false, code: 400,
          message: err.errors[0].message,
          data: null, trace_id: traceId,
        };
        return res.status(400).json(bad);
      }
      return handlePrismaError(err, res, traceId, 'requestPresignedUpload');
    }
  }

  @Put('api/upload/private/:mediaId')
  @UseGuards(AuthGuard)
  async uploadPrivateFile(@Req() req: Request, @Res() res: Response): Promise<Response> {
    const traceId = (req.headers['x-trace-id'] as string) || crypto.randomUUID();
    const actorId = String(res.locals.userId || '');
    const actorRole = String(res.locals.userRole || '');
    const mediaId = String(req.params.mediaId || '');
    const media = await this.prisma.mediaAsset.findUnique({ where: { id: mediaId } });
    if (!media || media.presignedUrl !== `/api/media/${encodeURIComponent(mediaId)}/upload`) {
      return respondAndCloseUnreadRequest(req, res, 404, 'Private upload target not found');
    }
    if (media.accessClass === 'COMPANION_PRIVATE') {
      return respondAndCloseUnreadRequest(req, res, 404, 'Private upload target not found');
    }
    if (media.uploaderId !== actorId) {
      return respondAndCloseUnreadRequest(req, res, 403, 'Forbidden - not your upload');
    }
    if (media.accessClass === 'PUBLIC_CATALOG') {
      return respondAndCloseUnreadRequest(req, res, 409, 'Public catalog media uses provider-managed upload');
    }
    const provenance = parsePrivateDeliveryProvenance(media.privateDeliveryProvenance);
    if (!provenance || provenance.sourceStorageKey !== media.storageKey || provenance.urls.length !== 0) {
      return respondAndCloseUnreadRequest(req, res, 409, 'Private upload target provenance is invalid');
    }
    if (media.status !== 'PENDING') {
      return respondAndCloseUnreadRequest(req, res, 409, `Upload already ${media.status.toLowerCase()}`);
    }
    if (!media.presignedExp || media.presignedExp < new Date()) {
      return respondAndCloseUnreadRequest(req, res, 410, 'Private upload URL has expired');
    }
    const account = await this.courseAuthorization.authorizeActiveAccount(actorId, actorRole, traceId);
    if (!account.allowed) {
      return respondAndCloseUnreadRequest(req, res, account.status!, account.message!);
    }
    const creator = media.accessClass === 'CREATOR_APPLICATION_EVIDENCE'
      ? await this.courseAuthorization.authorizeCreatorApplicationEvidence(actorId, actorRole, traceId)
      : await this.courseAuthorization.authorizePrivateCreatorUpload(actorId, actorRole, traceId);
    if (!creator.allowed) {
      return respondAndCloseUnreadRequest(req, res, creator.status!, creator.message!);
    }
    const attachment = await this.courseAuthorization.authorizeAttachment({
      actorId, actorRole, courseId: media.courseId ?? undefined, lessonId: media.lessonId ?? undefined, traceId,
    });
    if (!attachment.allowed) {
      return respondAndCloseUnreadRequest(req, res, attachment.status!, attachment.message!);
    }

    const contentType = String(req.headers['content-type'] || '').split(';', 1)[0].trim().toLowerCase();
    if (contentType !== media.mimeType.toLowerCase()) {
      return respondAndCloseUnreadRequest(req, res, 415, 'Uploaded MIME type does not match the declared media type');
    }
    const contentLengthHeader = req.headers['content-length'];
    const declaredLength = contentLengthHeader === undefined ? null : Number(contentLengthHeader);
    if (declaredLength !== null && (!Number.isSafeInteger(declaredLength) || declaredLength < 1 || declaredLength !== media.size)) {
      return respondAndCloseUnreadRequest(
        req,
        res,
        declaredLength !== null && declaredLength > MAX_PRIVATE_UPLOAD_BYTES ? 413 : 400,
        declaredLength !== null && declaredLength > MAX_PRIVATE_UPLOAD_BYTES
          ? 'File exceeds the 100MB upload limit'
          : 'Uploaded size does not match the declared media size',
      );
    }
    if (!Number.isSafeInteger(media.size) || media.size < 1 || media.size > MAX_PRIVATE_UPLOAD_BYTES) {
      return respondAndCloseUnreadRequest(
        req,
        res,
        media.size > MAX_PRIVATE_UPLOAD_BYTES ? 413 : 400,
        media.size > MAX_PRIVATE_UPLOAD_BYTES ? 'File exceeds the 100MB upload limit' : 'Declared media size is invalid',
      );
    }
    if (media.accessClass === 'CREATOR_APPLICATION_EVIDENCE'
      && (media.type !== 'DOCUMENT' || media.courseId || media.lessonId
        || !isSupportedCreatorEvidenceDescriptor(media.filename, media.mimeType, media.size)
        || media.size > MAX_CREATOR_APPLICATION_EVIDENCE_BYTES)) {
      return respondAndCloseUnreadRequest(req, res, 400, 'Creator evidence must be an unlinked PDF, DOC or DOCX document up to 10 MiB');
    }

    const tempPath = path.join(tmpdir(), `nexedu-private-upload-${crypto.randomUUID()}.tmp`);
    let spoolResult: PrivateUploadSpoolResult;
    try {
      spoolResult = await spoolPrivateUploadBody(req, tempPath, media.size);
    } catch {
      spoolResult = { byteCount: 0, sha256: null, failure: 'staging-unavailable' };
    }
    if (spoolResult.failure) {
      const status = spoolResult.failure === 'too-large' ? 413 : spoolResult.failure === 'size-mismatch' ? 400 : 503;
      const message = spoolResult.failure === 'too-large'
          ? 'File exceeds the 100MB upload limit'
          : spoolResult.failure === 'size-mismatch'
            ? 'Uploaded size does not match the declared media size'
            : 'Private upload staging is unavailable';
      return respondAndCloseUnreadRequest(req, res, status, message);
    }

    if (media.accessClass === 'CREATOR_APPLICATION_EVIDENCE') {
      try {
        const bytes = await fs.readFile(tempPath);
        if (!matchesCreatorEvidenceFileSignature(media.filename, media.mimeType, bytes)) {
          await fs.unlink(tempPath).catch(() => undefined);
          return respondAndCloseUnreadRequest(req, res, 415, 'File content does not match the selected PDF, DOC or DOCX type');
        }
      } catch {
        await fs.unlink(tempPath).catch(() => undefined);
        return respondAndCloseUnreadRequest(req, res, 503, 'Creator evidence could not be validated');
      }
    }

    if (media.type === 'DOCUMENT' && media.mimeType.toLowerCase() === 'application/pdf') {
      try {
        const bytes = await fs.readFile(tempPath);
        if (!hasPdfSignature(bytes)) {
          await fs.unlink(tempPath).catch(() => undefined);
          return respondAndCloseUnreadRequest(req, res, 415, 'Uploaded file does not contain a valid PDF signature');
        }
      } catch {
        await fs.unlink(tempPath).catch(() => undefined);
        return respondAndCloseUnreadRequest(req, res, 503, 'PDF file could not be validated');
      }
    }

    try {
      await this.storage.getProviderForStorageKey(media.storageKey).uploadPrivateFile(media.storageKey, {
        filePath: tempPath, mimeType: media.mimeType, size: spoolResult.byteCount, sha256: spoolResult.sha256!,
      });
      const storedMarker = await this.prisma.mediaAsset.updateMany({
        where: {
          id: media.id,
          storageKey: media.storageKey,
          uploaderId: actorId,
          status: 'PENDING',
        },
        data: {
          privateDeliveryProvenance: {
            sourceStorageKey: media.storageKey,
            urls: [],
            contentSha256: spoolResult.sha256,
            contentSize: spoolResult.byteCount,
            contentMimeType: media.mimeType,
          },
        },
      });
      if (storedMarker.count !== 1) {
        return res.status(409).json({
          success: false, code: 409, message: 'Private upload target changed during upload', data: null, trace_id: traceId,
        } satisfies ApiResponse<null>);
      }
      return res.status(200).json({
        success: true, code: 200, message: 'Private upload bytes persisted',
        data: { mediaId, size: spoolResult.byteCount }, trace_id: traceId,
      } satisfies ApiResponse<{ mediaId: string; size: number }>);
    } catch (error) {
      if (error instanceof PrivateUploadConflictError) {
        return res.status(409).json({
          success: false, code: 409, message: 'Private upload ID already contains different bytes', data: null, trace_id: traceId,
        } satisfies ApiResponse<null>);
      }
      return res.status(503).json({
        success: false, code: 503, message: 'Configured media provider could not verify the private upload',
        data: null, trace_id: traceId,
      } satisfies ApiResponse<null>);
    } finally {
      await fs.unlink(tempPath).catch(() => undefined);
    }
  }

  @Post('api/upload/external')
  @Roles('creator', 'admin')
  @UseGuards(AuthGuard, RolesGuard)
  async registerExternalMedia(@Req() req: Request, @Res() res: Response): Promise<Response | void> {
    const traceId = (req.headers['x-trace-id'] as string) || crypto.randomUUID();
    const uploaderId = res.locals.userId as string;
    const uploaderRole = String(res.locals.userRole || '');

    try {
      const parsed = externalMediaSchema.safeParse(req.body);
      if (!parsed.success) {
        const bad: ApiResponse<null> = {
          success: false,
          code: 400,
          message: parsed.error.errors[0].message,
          data: null,
          trace_id: traceId,
        };
        return res.status(400).json(bad);
      }

      const { filename, sourceType, externalUrl, courseId, lessonId } = parsed.data;

      if (sourceType === 'YOUTUBE' && !isAllowlistedYoutubeUrl(externalUrl)) {
        const bad: ApiResponse<null> = {
          success: false,
          code: 400,
          message: 'YouTube URL khong hop le',
          data: null,
          trace_id: traceId,
        };
        return res.status(400).json(bad);
      }

      const account = await this.courseAuthorization.authorizeActiveAccount(uploaderId, uploaderRole, traceId);
      if (!account.allowed) {
        return res.status(account.status!).json({
          success: false, code: account.status!, message: account.message!, data: null, trace_id: traceId,
        } satisfies ApiResponse<null>);
      }
      const creator = await this.courseAuthorization.authorizePrivateCreatorUpload(uploaderId, uploaderRole, traceId);
      if (!creator.allowed) {
        return res.status(creator.status!).json({
          success: false, code: creator.status!, message: creator.message!, data: null, trace_id: traceId,
        } satisfies ApiResponse<null>);
      }

      const attachment = await this.courseAuthorization.authorizeAttachment({
        actorId: uploaderId, actorRole: uploaderRole, courseId, lessonId, traceId,
      });
      if (!attachment.allowed) {
        const denied: ApiResponse<null> = {
          success: false, code: attachment.status!, message: attachment.message!, data: null, trace_id: traceId,
        };
        return res.status(attachment.status!).json(denied);
      }

      const media = await this.prisma.mediaAsset.create({
        data: {
          filename,
          storageKey: `external/${uploaderId}/${crypto.randomUUID()}`,
          mimeType: 'text/uri-list',
          size: 0,
          type: 'VIDEO',
          status: 'UPLOADED',
          uploaderId,
          courseId: courseId ?? null,
          lessonId: lessonId ?? null,
          accessClass: courseId ? 'COURSE_CONTENT' : 'PRIVATE_DRAFT',
          url: externalUrl,
        },
      });

      const response: ApiResponse<{
        id: string; filename: string; sourceType: 'YOUTUBE'; status: string; url: string | null; lessonId: string | null;
      }> = {
        success: true,
        code: 201,
        message: 'External media registered successfully',
        data: {
          id: media.id,
          filename: media.filename,
          sourceType: 'YOUTUBE',
          status: media.status,
          url: externalUrl,
          lessonId: media.lessonId,
        },
        trace_id: traceId,
      };
      return res.status(201).json(response);
    } catch (err) {
      return handlePrismaError(err, res, traceId, 'registerExternalMedia');
    }
  }

  @Post('api/upload/complete')
  @UseGuards(AuthGuard)
  async confirmUpload(@Req() req: Request, @Res() res: Response): Promise<Response | void> {
    const traceId = (req.headers['x-trace-id'] as string) || crypto.randomUUID();
    const uploaderId = res.locals.userId as string;

    try {
      const parsed = confirmUploadSchema.safeParse(req.body);
      if (!parsed.success) {
        const bad: ApiResponse<null> = {
          success: false, code: 400,
          message: parsed.error.errors[0].message,
          data: null, trace_id: traceId,
        };
        return res.status(400).json(bad);
      }

      const { mediaId } = parsed.data;
      const media = await this.prisma.mediaAsset.findUnique({ where: { id: mediaId } });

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

      if (media.uploaderId !== uploaderId) {
        const forbidden: ApiResponse<null> = {
          success: false, code: 403,
          message: 'Forbidden - not your upload',
          data: null, trace_id: traceId,
        };
        return res.status(403).json(forbidden);
      }

      const uploaderRole = String(res.locals.userRole || '');
      const account = await this.courseAuthorization.authorizeActiveAccount(uploaderId, uploaderRole, traceId);
      if (!account.allowed) {
        return res.status(account.status!).json({
          success: false, code: account.status!, message: account.message!, data: null, trace_id: traceId,
        } satisfies ApiResponse<null>);
      }
      if (media.accessClass !== 'PUBLIC_CATALOG') {
        const creator = media.accessClass === 'CREATOR_APPLICATION_EVIDENCE'
          ? await this.courseAuthorization.authorizeCreatorApplicationEvidence(uploaderId, uploaderRole, traceId)
          : await this.courseAuthorization.authorizePrivateCreatorUpload(uploaderId, uploaderRole, traceId);
        if (!creator.allowed) {
          return res.status(creator.status!).json({
            success: false, code: creator.status!, message: creator.message!, data: null, trace_id: traceId,
          } satisfies ApiResponse<null>);
        }
      }

      if (media.status !== 'PENDING') {
        if (['UPLOADED', 'PROCESSED'].includes(media.status)) {
          if (!isTrustedCloudinaryPrivateUpload(media)) {
            return res.status(503).json({
              success: false, code: 503, message: 'Private media delivery provenance is not verified', data: null, trace_id: traceId,
            } satisfies ApiResponse<null>);
          }
          try {
            if (await this.storage.getProviderForStorageKey(media.storageKey).fileExists(media.storageKey)) {
              return res.status(200).json({
                success: true, code: 200, message: 'Upload already confirmed',
                data: mediaUploadResponseData(media), trace_id: traceId,
              } satisfies ApiResponse<ReturnType<typeof mediaUploadResponseData>>);
            }
          } catch {
            // A missing provider confirmation must not turn an uploaded row into a success.
          }
          return res.status(503).json({
            success: false, code: 503, message: 'Configured media provider could not verify the uploaded object', data: null, trace_id: traceId,
          } satisfies ApiResponse<null>);
        }
        return res.status(409).json({
          success: false, code: 409, message: `Upload already ${media.status.toLowerCase()}`,
          data: null, trace_id: traceId,
        } satisfies ApiResponse<null>);
      }

      const serverUploadMarker = media.accessClass !== 'PUBLIC_CATALOG' && hasPrivateUploadDigestMarker(media);
      const cloudinaryLegacyUpload = media.accessClass !== 'PUBLIC_CATALOG'
        && media.storageKey.startsWith('cloudinary/')
        && !serverUploadMarker;
      if (media.presignedExp && media.presignedExp <= new Date() && !serverUploadMarker && !cloudinaryLegacyUpload) {
        await this.prisma.mediaAsset.updateMany({
          where: { id: mediaId, storageKey: media.storageKey, status: 'PENDING', uploaderId },
          data: { status: 'FAILED' },
        });
        const expired: ApiResponse<null> = {
          success: false, code: 410,
          message: 'Upload URL has expired. Please request a new one.',
          data: null, trace_id: traceId,
        };
        return res.status(410).json(expired);
      }

      let provenance = parsePrivateDeliveryProvenance(media.privateDeliveryProvenance);
      let expectedProvenance = media.privateDeliveryProvenance;
      if (media.accessClass !== 'PUBLIC_CATALOG' && media.storageKey.startsWith('cloudinary/')) {
        if (!serverUploadMarker) {
          const now = Date.now();
          const persistedExpiry = provenance?.uploadSignatureExpiresAt && provenance.uploadSignatureExpiryBasis
            ? { expiresAt: new Date(provenance.uploadSignatureExpiresAt), basis: provenance.uploadSignatureExpiryBasis }
            : null;
          const expiryEvidence = media.presignedExp
            ? resolveLegacyCloudinaryUploadExpiry({ storageKey: media.storageKey, createdAt: media.createdAt, presignedExp: media.presignedExp })
            : persistedExpiry ?? resolveLegacyCloudinaryUploadExpiry({ storageKey: media.storageKey, createdAt: media.createdAt });
          const hasActiveRecordedExpiry = Boolean(
            (media.presignedExp && media.presignedExp.getTime() >= now)
            || (persistedExpiry && persistedExpiry.expiresAt.getTime() >= now),
          );
          if (!expiryEvidence || Number.isNaN(expiryEvidence.expiresAt.getTime()) || expiryEvidence.expiresAt.getTime() >= now || hasActiveRecordedExpiry) {
            return res.status(409).json({
              success: false, code: 409,
              message: 'Legacy provider upload signature is active or its expiry is unknown', data: null, trace_id: traceId,
            } satisfies ApiResponse<null>);
          }
          if (provenance && provenance.sourceStorageKey !== media.storageKey) {
            return res.status(409).json({
              success: false, code: 409,
              message: 'Legacy provider source changed during confirmation', data: null, trace_id: traceId,
            } satisfies ApiResponse<null>);
          }
          provenance = {
            ...(provenance || { sourceStorageKey: media.storageKey, urls: [] }),
            sourceStorageKey: media.storageKey,
            uploadSignatureExpiresAt: expiryEvidence.expiresAt.toISOString(),
            uploadSignatureExpiryBasis: expiryEvidence.basis,
          };
        }
        if (media.url) {
          const sourceStorageKey = provenance?.sourceStorageKey || media.storageKey;
          const urls = [...(provenance?.urls || [])];
          if (!urls.includes(media.url)) urls.push(media.url);
          provenance = { ...(provenance || { sourceStorageKey, urls: [] }), urls };
        }
      }

      const storage = this.storage.getProviderForStorageKey(media.storageKey);
      let confirmedStorageKey = media.storageKey;
      let exists: boolean;
      try {
        // Private provider uploads must be finalized before they become visible
        // as UPLOADED. For Cloudinary this moves the direct-upload object to a
        // canonical private ID and verifies that the exact old provider URLs
        // are denied. Keep this ahead of the existence check so a retry can
        // recover if the provider move succeeded but denial verification did not.
        if (media.accessClass !== 'PUBLIC_CATALOG') {
          const checkpoint = async (nextProvenance: PrivateDeliveryProvenance) => {
            const result = await this.prisma.mediaAsset.updateMany({
              where: {
                id: media.id, storageKey: media.storageKey, uploaderId, status: 'PENDING',
                privateDeliveryProvenance: privateProvenanceEquals(expectedProvenance),
              },
              data: { privateDeliveryProvenance: nextProvenance },
            });
            if (result.count !== 1) throw new Error('Media asset changed before private provenance was saved');
            provenance = nextProvenance;
            expectedProvenance = nextProvenance;
          };
          confirmedStorageKey = await storage.ensurePrivateDelivery(media.storageKey, media.id, provenance, checkpoint);
        }
        exists = await storage.fileExists(confirmedStorageKey);
      } catch {
        return res.status(503).json({
          success: false, code: 503,
          message: 'Configured media provider could not verify the uploaded object',
          data: null, trace_id: traceId,
        } satisfies ApiResponse<null>);
      }
      if (!exists) {
        const missing: ApiResponse<null> = {
          success: false, code: 400,
          message: 'File not found in storage. Upload may have failed.',
          data: null, trace_id: traceId,
        };
        return res.status(400).json(missing);
      }

      let publicUrl: string | null = null;
      if (media.accessClass === 'PUBLIC_CATALOG') {
        try {
          publicUrl = await storage.getFileUrl(media.storageKey);
        } catch {
          return res.status(503).json({
            success: false, code: 503,
            message: 'Configured media provider cannot deliver this public catalog asset',
            data: null, trace_id: traceId,
          } satisfies ApiResponse<null>);
        }
      }

      if (media.accessClass !== 'PUBLIC_CATALOG' && confirmedStorageKey.startsWith('cloudinary/')) {
        if (!provenance) {
          return res.status(503).json({
            success: false, code: 503, message: 'Private media delivery provenance is unavailable', data: null, trace_id: traceId,
          } satisfies ApiResponse<null>);
        }
        provenance = { ...provenance, deliveryVerifiedAt: new Date().toISOString() };
        if (!isTrustedCloudinaryPrivateUpload({
          id: media.id,
          storageKey: confirmedStorageKey,
          size: media.size,
          mimeType: media.mimeType,
          privateDeliveryProvenance: provenance,
        })) {
          return res.status(503).json({
            success: false, code: 503, message: 'Private media delivery provenance could not be verified', data: null, trace_id: traceId,
          } satisfies ApiResponse<null>);
        }
      }

      const requiresSignedPlayback = media.type === 'VIDEO' && ['COURSE_CONTENT', 'PRIVATE_DRAFT'].includes(media.accessClass);
      if (requiresSignedPlayback) {
        const sourceProvider = this.storage.getProviderForStorageKey(confirmedStorageKey);
        const checkpointPlaybackState = async (muxPlayback: MuxPlaybackState) => {
          provenance = { ...(provenance || { sourceStorageKey: confirmedStorageKey, urls: [] }), muxPlayback };
          const checkpointed = await this.prisma.mediaAsset.updateMany({
            where: {
              id: media.id, storageKey: media.storageKey, uploaderId, status: 'PENDING',
              privateDeliveryProvenance: privateProvenanceEquals(expectedProvenance),
            },
            data: { privateDeliveryProvenance: provenance },
          });
          if (checkpointed.count !== 1) throw new Error('Signed playback state could not be checkpointed');
          expectedProvenance = provenance;
        };
        try {
          await this.muxPlayback.provision({
            mediaId: media.id,
            size: media.size,
            mimeType: media.mimeType,
            state: provenance?.muxPlayback,
            source: async () => {
              const object = await sourceProvider.getPrivateFile(confirmedStorageKey);
              if (object.statusCode !== 200 || (object.contentLength !== undefined && object.contentLength !== media.size)) {
                object.body.destroy();
                throw new Error('Private source does not match the confirmed media');
              }
              return object.body;
            },
            checkpoint: checkpointPlaybackState,
          });
        } catch {
          return res.status(503).json({
            success: false, code: 503,
            message: 'Video chưa thể hoàn tất xử lý bảo vệ. Vui lòng thử lại sau.',
            data: null, trace_id: traceId,
          } satisfies ApiResponse<null>);
        }
      }

      const updated = await this.prisma.mediaAsset.updateMany({
        where: {
          id: mediaId, storageKey: media.storageKey, status: 'PENDING', uploaderId,
          ...(requiresSignedPlayback || (media.accessClass !== 'PUBLIC_CATALOG' && confirmedStorageKey.startsWith('cloudinary/'))
            ? { privateDeliveryProvenance: privateProvenanceEquals(expectedProvenance) }
            : {}),
        },
        data: {
          status: 'UPLOADED',
          ...(confirmedStorageKey !== media.storageKey ? { storageKey: confirmedStorageKey } : {}),
          url: publicUrl,
          presignedUrl: null,
          presignedExp: null,
          ...(media.accessClass !== 'PUBLIC_CATALOG' && confirmedStorageKey.startsWith('cloudinary/')
            ? { privateDeliveryProvenance: provenance! }
            : {}),
          ...(requiresSignedPlayback && provenance ? { privateDeliveryProvenance: provenance } : {}),
        },
      });
      if (updated.count !== 1) {
        return res.status(409).json({
          success: false, code: 409, message: 'Upload changed during confirmation; retry to read its final state', data: null, trace_id: traceId,
        } satisfies ApiResponse<null>);
      }

      const response: ApiResponse<ReturnType<typeof mediaUploadResponseData>> = {
        success: true, code: 200,
        message: 'Upload confirmed successfully',
        data: mediaUploadResponseData({
          id: media.id,
          filename: media.filename,
          status: 'UPLOADED',
          type: media.type,
          url: publicUrl,
          lessonId: media.lessonId,
          accessClass: media.accessClass,
        }),
        trace_id: traceId,
      };
      return res.status(200).json(response);
    } catch (err) {
      return handlePrismaError(err, res, traceId, 'confirmUpload');
    }
  }

  @Put('api/upload/local/*storageKey')
  @UseGuards(LocalUploadRoutesGuard)
  @UseInterceptors(uploadInterceptor)
  async uploadLocalFile(
    @Req() req: Request,
    @Res() res: Response,
    @UploadedFile() file?: Express.Multer.File,
  ): Promise<Response> {
    const traceId = (req.headers['x-trace-id'] as string) || '';

    try {
      const storageKey = decodeURIComponent(req.params.storageKey);
      const localStorage = new LocalStorageProvider();
      const asset = await this.prisma.mediaAsset.findUnique({
        where: { storageKey },
        select: { status: true, presignedExp: true, presignedUrl: true },
      });
      if (
        !asset
        || asset.status !== 'PENDING'
        || !asset.presignedUrl?.includes('/api/upload/local/')
      ) {
        if (file?.path) await fs.unlink(file.path).catch(() => undefined);
        const notFound: ApiResponse<null> = {
          success: false, code: 404,
          message: 'Upload target not found',
          data: null, trace_id: traceId,
        };
        return res.status(404).json(notFound);
      }
      if (!asset.presignedExp || asset.presignedExp < new Date()) {
        if (file?.path) await fs.unlink(file.path).catch(() => undefined);
        const expired: ApiResponse<null> = {
          success: false, code: 410,
          message: 'Upload URL has expired',
          data: null, trace_id: traceId,
        };
        return res.status(410).json(expired);
      }

      let fileSize = 0;
      const targetPath = localStorage.getAbsolutePath(storageKey);
      const targetDir = path.dirname(targetPath);
      await fs.mkdir(targetDir, { recursive: true });

      const contentType = req.headers['content-type'] || '';
      if (contentType.startsWith('multipart/form-data')) {
        if (!file) {
          const bad: ApiResponse<null> = {
            success: false, code: 400,
            message: 'No file provided in multipart form',
            data: null, trace_id: traceId,
          };
          return res.status(400).json(bad);
        }
        if (file.size > MAX_LOCAL_UPLOAD_BYTES) {
          await fs.unlink(file.path).catch(() => undefined);
          const tooLarge: ApiResponse<null> = {
            success: false, code: 413,
            message: 'File exceeds the 100MB upload limit',
            data: null, trace_id: traceId,
          };
          return res.status(413).json(tooLarge);
        }
        await fs.rename(file.path, targetPath);
        fileSize = file.size;
      } else {
        const declaredLength = Number(req.headers['content-length']);
        if (Number.isFinite(declaredLength) && declaredLength > MAX_LOCAL_UPLOAD_BYTES) {
          const tooLarge: ApiResponse<null> = {
            success: false, code: 413,
            message: 'File exceeds the 100MB upload limit',
            data: null, trace_id: traceId,
          };
          return res.status(413).json(tooLarge);
        }

        const targetFile = await fs.open(targetPath, 'w');
        let keepTarget = false;
        try {
          for await (const chunk of req) {
            const buffer = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk as Uint8Array);
            fileSize += buffer.length;
            if (fileSize > MAX_LOCAL_UPLOAD_BYTES) {
              const tooLarge: ApiResponse<null> = {
                success: false, code: 413,
                message: 'File exceeds the 100MB upload limit',
                data: null, trace_id: traceId,
              };
              return res.status(413).json(tooLarge);
            }
            await targetFile.write(buffer);
          }
          if (fileSize === 0) {
            const bad: ApiResponse<null> = {
              success: false, code: 400,
              message: 'Empty file body provided',
              data: null, trace_id: traceId,
            };
            return res.status(400).json(bad);
          }
          keepTarget = true;
        } finally {
          await targetFile.close();
          if (!keepTarget) await fs.unlink(targetPath).catch(() => undefined);
        }
      }

      await this.prisma.mediaAsset.updateMany({
        where: { storageKey },
        data: { size: fileSize },
      });

      const response: ApiResponse<{ storageKey: string; size: number }> = {
        success: true, code: 200,
        message: 'File uploaded successfully',
        data: { storageKey, size: fileSize },
        trace_id: traceId,
      };
      return res.status(200).json(response);
    } catch (err) {
      if (file?.path) await fs.unlink(file.path).catch(() => undefined);
      const { logger } = await import('@lms/logger');
      logger.error({ err }, 'local upload error');
      const serverError: ApiResponse<null> = {
        success: false, code: 500,
        message: 'Failed to save file',
        data: null, trace_id: traceId,
      };
      return res.status(500).json(serverError);
    }
  }
}
