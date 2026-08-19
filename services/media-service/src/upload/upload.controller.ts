import crypto from 'node:crypto';
import path from 'node:path';
import fs from 'node:fs/promises';
import { Controller, Post, Put, Req, Res, UploadedFile, UseGuards, UseInterceptors } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import multer from 'multer';
import type { Request, Response } from 'express';
import { z } from 'zod';
import type { ApiResponse } from '@lms/types';
import { handlePrismaError } from '../lib/prisma-errors.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { StorageService } from '../storage/storage.service.js';
import { LocalStorageProvider } from '../storage/local.storage.js';
import { AuthGuard, Roles, RolesGuard } from '@lms/nestjs-common';
import { LocalUploadRoutesGuard } from '../common/guards/local-upload.guard.js';
import { CourseAttachmentAuthorizationService } from '../media/course-attachment-authorization.service.js';

const presignedUploadSchema = z.object({
  filename: z.string().min(1, 'Ten file la bat buoc'),
  mimeType: z.string().min(1, 'MIME type la bat buoc'),
  size: z.number().int().min(1, 'Kich thuoc file phai > 0').max(100 * 1024 * 1024, 'File vuot qua 100MB'),
  type: z.enum(['VIDEO', 'IMAGE', 'DOCUMENT']).default('VIDEO'),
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

function isYoutubeUrl(url: string): boolean {
  try {
    const parsed = new URL(url);
    return parsed.hostname.includes('youtube.com') || parsed.hostname.includes('youtu.be');
  } catch {
    return false;
  }
}

@Controller()
export class UploadController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: StorageService,
    private readonly courseAuthorization: CourseAttachmentAuthorizationService,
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
      const allowedTypes = ALLOWED_MIME_TYPES[type];
      if (!allowedTypes || !allowedTypes.includes(mimeType)) {
        const bad: ApiResponse<null> = {
          success: false, code: 400,
          message: `Invalid MIME type "${mimeType}" for ${type}. Allowed: ${allowedTypes?.join(', ') ?? 'none'}`,
          data: null, trace_id: traceId,
        };
        return res.status(400).json(bad);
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
      let uploadPayload: {
        presignedUrl: string;
        storageKey: string;
        expiresAt: Date;
        uploadMethod?: 'POST_FORM';
        uploadFields?: Record<string, string>;
      };

      try {
        uploadPayload = await storage.generateUploadUrl({
          filename,
          mimeType,
          folder,
        });
      } catch (err) {
        if (this.storage.getActiveProvider() === 'cloudinary') {
          const fallback = this.storage.forceLocalFallback(err);
          uploadPayload = await fallback.generateUploadUrl({
            filename,
            mimeType,
            folder,
          });
        } else {
          throw err;
        }
      }

      const { presignedUrl, storageKey, expiresAt, uploadMethod, uploadFields } = uploadPayload;
      const media = await this.prisma.mediaAsset.create({
        data: {
          filename,
          storageKey,
          mimeType,
          size,
          type,
          status: 'PENDING',
          uploaderId,
          courseId: courseId ?? null,
          lessonId: lessonId ?? null,
          accessClass: courseId ? 'COURSE_CONTENT' : 'PRIVATE_DRAFT',
          presignedUrl,
          presignedExp: expiresAt,
        },
      });

      const response: ApiResponse<{
        mediaId: string;
        presignedUrl: string;
        storageKey: string;
        expiresAt: string;
        uploadMethod?: 'POST_FORM';
        uploadFields?: Record<string, string>;
      }> = {
        success: true, code: 201,
        message: 'Presigned upload URL generated',
        data: {
          mediaId: media.id,
          presignedUrl,
          storageKey,
          expiresAt: expiresAt.toISOString(),
          uploadMethod,
          uploadFields,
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

  @Post('api/upload/external')
  @Roles('instructor', 'admin')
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

      if (sourceType === 'YOUTUBE' && !isYoutubeUrl(externalUrl)) {
        const bad: ApiResponse<null> = {
          success: false,
          code: 400,
          message: 'YouTube URL khong hop le',
          data: null,
          trace_id: traceId,
        };
        return res.status(400).json(bad);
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

      const response: ApiResponse<typeof media> = {
        success: true,
        code: 201,
        message: 'External media registered successfully',
        data: media,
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

      if (media.uploaderId !== uploaderId) {
        const forbidden: ApiResponse<null> = {
          success: false, code: 403,
          message: 'Forbidden - not your upload',
          data: null, trace_id: traceId,
        };
        return res.status(403).json(forbidden);
      }

      if (media.status !== 'PENDING') {
        const conflict: ApiResponse<null> = {
          success: false, code: 409,
          message: `Upload already ${media.status.toLowerCase()}`,
          data: null, trace_id: traceId,
        };
        return res.status(409).json(conflict);
      }

      if (media.presignedExp && media.presignedExp < new Date()) {
        await this.prisma.mediaAsset.update({
          where: { id: mediaId },
          data: { status: 'FAILED' },
        });
        const expired: ApiResponse<null> = {
          success: false, code: 410,
          message: 'Upload URL has expired. Please request a new one.',
          data: null, trace_id: traceId,
        };
        return res.status(410).json(expired);
      }

      const storage = this.storage.getProvider();
      const exists = await storage.fileExists(media.storageKey);
      const isLocalUpload = media.presignedUrl?.includes('/api/upload/local/') ?? false;
      if (isLocalUpload && !exists) {
        const missing: ApiResponse<null> = {
          success: false, code: 400,
          message: 'File not found in storage. Upload may have failed.',
          data: null, trace_id: traceId,
        };
        return res.status(400).json(missing);
      }

      const url = await storage.getFileUrl(media.storageKey);
      const updated = await this.prisma.mediaAsset.update({
        where: { id: mediaId },
        data: {
          status: 'UPLOADED',
          url,
          presignedUrl: null,
          presignedExp: null,
        },
      });

      const response: ApiResponse<typeof updated> = {
        success: true, code: 200,
        message: 'Upload confirmed successfully',
        data: updated,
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
