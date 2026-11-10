import { Injectable } from '@nestjs/common';
import crypto from 'node:crypto';
import { PrismaService } from '../prisma/prisma.service.js';
import { StorageService } from '../storage/storage.service.js';
import { CourseAttachmentAuthorizationService } from '../media/course-attachment-authorization.service.js';
import { isSupportedCreatorEvidenceDescriptor } from './creator-evidence-file.js';
import { isAllowlistedYoutubeUrl } from '../media/external-reference.js';

const ALLOWED_MIME_TYPES: Record<string, string[]> = {
  VIDEO: ['video/mp4', 'video/webm', 'video/quicktime', 'video/x-msvideo'],
  IMAGE: ['image/jpeg', 'image/png', 'image/webp', 'image/gif'],
  DOCUMENT: ['application/pdf', 'application/msword', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'],
};

export type PresignedUploadInput = {
  filename: string;
  mimeType: string;
  size: number;
  type: 'VIDEO' | 'IMAGE' | 'DOCUMENT';
  accessClass?: 'PUBLIC_CATALOG' | 'CREATOR_APPLICATION_EVIDENCE';
  courseId?: string;
  lessonId?: string;
};

export type PresignedUploadResult =
  | { ok: false; status: number; message: string }
  | {
    ok: true;
    mediaId: string;
    presignedUrl: string;
    storageKey: string;
    expiresAt: Date;
    uploadMethod?: 'POST_FORM' | 'PUT';
    uploadFields?: Record<string, string>;
    accessClass: string;
  };

export type ExternalMediaResult =
  | { ok: false; status: number; message: string }
  | { ok: true; id: string; filename: string; status: string; url: string; lessonId: string | null };

@Injectable()
export class UploadService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: StorageService,
    private readonly courseAuthorization: CourseAttachmentAuthorizationService,
  ) {}

  async requestPresignedUpload(input: {
    upload: PresignedUploadInput;
    uploaderId: string;
    uploaderRole: string;
    traceId: string;
  }): Promise<PresignedUploadResult> {
    const { filename, mimeType, size, type, courseId, lessonId } = input.upload;
    const accessClass = input.upload.accessClass || (courseId ? 'COURSE_CONTENT' : 'PRIVATE_DRAFT');
    const allowedTypes = ALLOWED_MIME_TYPES[type];
    if (!allowedTypes?.includes(mimeType)) {
      return {
        ok: false,
        status: 400,
        message: `Invalid MIME type "${mimeType}" for ${type}. Allowed: ${allowedTypes?.join(', ') ?? 'none'}`,
      };
    }

    if (accessClass === 'CREATOR_APPLICATION_EVIDENCE'
      && (type !== 'DOCUMENT' || courseId || lessonId || !isSupportedCreatorEvidenceDescriptor(filename, mimeType, size))) {
      return { ok: false, status: 400, message: 'Creator evidence must be an unlinked PDF, DOC or DOCX document up to 10 MiB' };
    }

    if (accessClass === 'PUBLIC_CATALOG' && (type !== 'IMAGE' || lessonId)) {
      return { ok: false, status: 400, message: 'Public catalog media must be an image and cannot be attached to a lesson' };
    }

    const account = await this.courseAuthorization.authorizeActiveAccount(input.uploaderId, input.uploaderRole, input.traceId);
    if (!account.allowed) return { ok: false, status: account.status!, message: account.message! };

    if (accessClass === 'CREATOR_APPLICATION_EVIDENCE') {
      const evidenceAccess = await this.courseAuthorization.authorizeCreatorApplicationEvidence(input.uploaderId, input.uploaderRole, input.traceId);
      if (!evidenceAccess.allowed) return { ok: false, status: evidenceAccess.status!, message: evidenceAccess.message! };
    } else if (accessClass !== 'PUBLIC_CATALOG') {
      const creator = await this.courseAuthorization.authorizePrivateCreatorUpload(input.uploaderId, input.uploaderRole, input.traceId);
      if (!creator.allowed) return { ok: false, status: creator.status!, message: creator.message! };
    }

    const attachment = await this.courseAuthorization.authorizeAttachment({
      actorId: input.uploaderId,
      actorRole: input.uploaderRole,
      courseId,
      lessonId,
      traceId: input.traceId,
    });
    if (!attachment.allowed) return { ok: false, status: attachment.status!, message: attachment.message! };

    const folder = courseId
      ? `courses/${courseId}${lessonId ? `/lessons/${lessonId}` : ''}`
      : `uploads/${input.uploaderId}`;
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
      return { ok: false, status: 503, message: 'Configured media provider is unavailable' };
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
        uploaderId: input.uploaderId,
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

    return {
      ok: true,
      mediaId: media.id,
      presignedUrl,
      storageKey,
      expiresAt,
      uploadMethod,
      uploadFields,
      accessClass,
    };
  }

  async registerExternalMedia(input: {
    filename: string;
    sourceType: 'YOUTUBE';
    externalUrl: string;
    courseId?: string;
    lessonId?: string;
    uploaderId: string;
    uploaderRole: string;
    traceId: string;
  }): Promise<ExternalMediaResult> {
    if (!isAllowlistedYoutubeUrl(input.externalUrl)) {
      return { ok: false, status: 400, message: 'YouTube URL khong hop le' };
    }

    const account = await this.courseAuthorization.authorizeActiveAccount(input.uploaderId, input.uploaderRole, input.traceId);
    if (!account.allowed) return { ok: false, status: account.status!, message: account.message! };

    const creator = await this.courseAuthorization.authorizePrivateCreatorUpload(input.uploaderId, input.uploaderRole, input.traceId);
    if (!creator.allowed) return { ok: false, status: creator.status!, message: creator.message! };

    const attachment = await this.courseAuthorization.authorizeAttachment({
      actorId: input.uploaderId,
      actorRole: input.uploaderRole,
      courseId: input.courseId,
      lessonId: input.lessonId,
      traceId: input.traceId,
    });
    if (!attachment.allowed) return { ok: false, status: attachment.status!, message: attachment.message! };

    const media = await this.prisma.mediaAsset.create({
      data: {
        filename: input.filename,
        storageKey: `external/${input.uploaderId}/${crypto.randomUUID()}`,
        mimeType: 'text/uri-list',
        size: 0,
        type: 'VIDEO',
        status: 'UPLOADED',
        uploaderId: input.uploaderId,
        courseId: input.courseId ?? null,
        lessonId: input.lessonId ?? null,
        accessClass: input.courseId ? 'COURSE_CONTENT' : 'PRIVATE_DRAFT',
        url: input.externalUrl,
      },
    });

    return { ok: true, id: media.id, filename: media.filename, status: media.status, url: input.externalUrl, lessonId: media.lessonId };
  }
}
