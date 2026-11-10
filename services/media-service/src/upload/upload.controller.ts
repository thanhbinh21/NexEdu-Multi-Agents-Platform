import crypto from 'node:crypto';
import path from 'node:path';
import fs from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { Controller, Post, Put, Req, Res, UploadedFile, UseGuards, UseInterceptors } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import multer from 'multer';
import type { Request, Response } from 'express';
import { logger, safeLogTraceId } from '@lms/logger';
import { z } from 'zod';
import type { ApiResponse } from '@lms/types';
import { handlePrismaError } from '../lib/prisma-errors.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { StorageService } from '../storage/storage.service.js';
import { AuthGuard, Roles, RolesGuard } from '@lms/nestjs-common';
import { LocalUploadRoutesGuard } from '../common/guards/local-upload.guard.js';
import { UploadService } from './upload.service.js';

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
    private readonly uploadService: UploadService,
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

      const upload = await this.uploadService.requestPresignedUpload({
        upload: parsed.data,
        uploaderId,
        uploaderRole,
        traceId,
      });
      if (!upload.ok) {
        return res.status(upload.status).json({
          success: false, code: upload.status, message: upload.message, data: null, trace_id: traceId,
        } satisfies ApiResponse<null>);
      }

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
          mediaId: upload.mediaId,
          presignedUrl: upload.presignedUrl,
          expiresAt: upload.expiresAt.toISOString(),
          ...(upload.accessClass === 'PUBLIC_CATALOG' ? { storageKey: upload.storageKey } : {}),
          ...(upload.uploadMethod ? { uploadMethod: upload.uploadMethod } : {}),
          ...(upload.accessClass === 'PUBLIC_CATALOG' && upload.uploadFields ? { uploadFields: upload.uploadFields } : {}),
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
    const target = await this.uploadService.getPrivateUploadTarget(mediaId, actorId, actorRole, traceId);
    if (!target.ok) return respondAndCloseUnreadRequest(req, res, target.status, target.message);
    const { media } = target;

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
    const descriptor = this.uploadService.validatePrivateUploadDescriptor(media);
    if (!descriptor.ok) return respondAndCloseUnreadRequest(req, res, descriptor.status, descriptor.message);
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

    try {
      const result = await this.uploadService.persistPrivateUpload({
        media, actorId, tempPath, byteCount: spoolResult.byteCount, sha256: spoolResult.sha256!,
      });
      if (!result.ok) {
        return res.status(result.status).json({
          success: false, code: result.status, message: result.message, data: null, trace_id: traceId,
        } satisfies ApiResponse<null>);
      }
      return res.status(200).json({
        success: true, code: 200, message: 'Private upload bytes persisted',
        data: { mediaId, size: spoolResult.byteCount }, trace_id: traceId,
      } satisfies ApiResponse<{ mediaId: string; size: number }>);
    } catch {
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

      const registration = await this.uploadService.registerExternalMedia({
        ...parsed.data,
        uploaderId,
        uploaderRole,
        traceId,
      });
      if (!registration.ok) {
        return res.status(registration.status).json({
          success: false, code: registration.status, message: registration.message, data: null, trace_id: traceId,
        } satisfies ApiResponse<null>);
      }

      const response: ApiResponse<{
        id: string; filename: string; sourceType: 'YOUTUBE'; status: string; url: string | null; lessonId: string | null;
      }> = {
        success: true,
        code: 201,
        message: 'External media registered successfully',
        data: {
          id: registration.id,
          filename: registration.filename,
          sourceType: 'YOUTUBE',
          status: registration.status,
          url: registration.url,
          lessonId: registration.lessonId,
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
      const result = await this.uploadService.confirmUpload({
        mediaId: parsed.data.mediaId,
        uploaderId: res.locals.userId as string,
        uploaderRole: String(res.locals.userRole || ''),
        traceId,
      });
      return res.status(result.code).json(result);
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
      const targetPath = this.storage.getLocalAbsolutePath(storageKey);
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
    } catch {
      if (file?.path) await fs.unlink(file.path).catch(() => undefined);
      const logTraceId = safeLogTraceId(traceId);
      logger.error({ errorCode: 'MEDIA_LOCAL_UPLOAD_FAILED', ...(logTraceId ? { traceId: logTraceId } : {}) }, 'local upload error');
      const serverError: ApiResponse<null> = {
        success: false, code: 500,
        message: 'Failed to save file',
        data: null, trace_id: traceId,
      };
      return res.status(500).json(serverError);
    }
  }
}
