import { Injectable } from '@nestjs/common';
import crypto from 'node:crypto';
import { readFile } from 'node:fs/promises';
import type { ApiResponse } from '@lms/types';
import { PrismaService } from '../prisma/prisma.service.js';
import { StorageService } from '../storage/storage.service.js';
import { CourseAttachmentAuthorizationService } from '../media/course-attachment-authorization.service.js';
import { MuxPlaybackService, type MuxPlaybackState } from '../media/mux-playback.service.js';
import { Prisma } from '../generated/prisma/index.js';
import { parsePrivateDeliveryProvenance, PrivateUploadConflictError, resolveLegacyCloudinaryUploadExpiry, type PrivateDeliveryProvenance } from '../storage/storage.interface.js';
import { hasPdfSignature, isSupportedCreatorEvidenceDescriptor, matchesCreatorEvidenceFileSignature, MAX_CREATOR_APPLICATION_EVIDENCE_BYTES } from './creator-evidence-file.js';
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
  creatorPathId?: string;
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

function privateProvenanceEquals(value: unknown) {
  return { equals: value === null || value === undefined ? Prisma.DbNull : value as Prisma.InputJsonValue };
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
  if (!provenance?.deliveryVerifiedAt) return false;
  if (provenance.sourceStorageKey === media.storageKey && provenance.urls.length === 0) {
    return Boolean(provenance.contentSha256
      && provenance.contentSize === media.size
      && provenance.contentMimeType?.toLowerCase() === media.mimeType.toLowerCase());
  }
  return Boolean(provenance.sourceStorageKey !== media.storageKey
    && provenance.targetStorageKey === media.storageKey
    && provenance.sourceVersion
    && provenance.urls.length > 0);
}

function hasPrivateUploadDigestMarker(media: {
  storageKey: string;
  size: number;
  mimeType: string;
  privateDeliveryProvenance: unknown;
}): boolean {
  const provenance = parsePrivateDeliveryProvenance(media.privateDeliveryProvenance);
  return Boolean(provenance
    && provenance.sourceStorageKey === media.storageKey
    && provenance.urls.length === 0
    && provenance.contentSha256
    && provenance.contentSize === media.size
    && provenance.contentMimeType?.toLowerCase() === media.mimeType.toLowerCase());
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

function uploadFailure(status: number, message: string, traceId: string): ApiResponse<null> {
  return { success: false, code: status, message, data: null, trace_id: traceId };
}

function uploadSuccess<T>(status: number, message: string, data: T, traceId: string): ApiResponse<T> {
  return { success: true, code: status, message, data, trace_id: traceId };
}

@Injectable()
export class UploadService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: StorageService,
    private readonly courseAuthorization: CourseAttachmentAuthorizationService,
    private readonly muxPlayback: MuxPlaybackService,
  ) {}

  async confirmUpload(input: { mediaId: string; uploaderId: string; uploaderRole: string; traceId: string }): Promise<ApiResponse<unknown>> {
    const { mediaId, uploaderId, uploaderRole, traceId } = input;
    const media = await this.prisma.mediaAsset.findUnique({ where: { id: mediaId } });
    if (!media) return uploadFailure(404, 'Media asset not found', traceId);
    if (media.accessClass === 'COMPANION_PRIVATE') return uploadFailure(404, 'Media asset not found', traceId);
    if (media.uploaderId !== uploaderId) return uploadFailure(403, 'Forbidden - not your upload', traceId);

    const account = await this.courseAuthorization.authorizeActiveAccount(uploaderId, uploaderRole, traceId);
    if (!account.allowed) return uploadFailure(account.status!, account.message!, traceId);
    if (media.accessClass !== 'PUBLIC_CATALOG') {
      const creator = media.accessClass === 'CREATOR_APPLICATION_EVIDENCE'
        ? await this.courseAuthorization.authorizeCreatorApplicationEvidence(uploaderId, uploaderRole, traceId)
        : await this.courseAuthorization.authorizePrivateCreatorUpload(uploaderId, uploaderRole, traceId);
      if (!creator.allowed) return uploadFailure(creator.status!, creator.message!, traceId);
    }
    if (media.creatorPathId) {
      const creator = await this.courseAuthorization.authorizePrivateCreatorUpload(uploaderId, uploaderRole, traceId);
      if (!creator.allowed) return uploadFailure(creator.status!, creator.message!, traceId);
      const pathAccess = await this.courseAuthorization.authorizeCreatorPathUpload(uploaderId, media.creatorPathId, traceId);
      if (!pathAccess.allowed) return uploadFailure(pathAccess.status!, pathAccess.message!, traceId);
    }

    if (media.status !== 'PENDING') {
      if (['UPLOADED', 'PROCESSED'].includes(media.status)) {
        if (!isTrustedCloudinaryPrivateUpload(media)) return uploadFailure(503, 'Private media delivery provenance is not verified', traceId);
        try {
          if (await this.storage.getProviderForStorageKey(media.storageKey).fileExists(media.storageKey)) {
            return uploadSuccess(200, 'Upload already confirmed', mediaUploadResponseData(media), traceId);
          }
        } catch {
          // A missing provider confirmation must not turn an uploaded row into a success.
        }
        return uploadFailure(503, 'Configured media provider could not verify the uploaded object', traceId);
      }
      return uploadFailure(409, `Upload already ${media.status.toLowerCase()}`, traceId);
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
      return uploadFailure(410, 'Upload URL has expired. Please request a new one.', traceId);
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
          return uploadFailure(409, 'Legacy provider upload signature is active or its expiry is unknown', traceId);
        }
        if (provenance && provenance.sourceStorageKey !== media.storageKey) {
          return uploadFailure(409, 'Legacy provider source changed during confirmation', traceId);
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
      return uploadFailure(503, 'Configured media provider could not verify the uploaded object', traceId);
    }
    if (!exists) return uploadFailure(400, 'File not found in storage. Upload may have failed.', traceId);

    let publicUrl: string | null = null;
    if (media.accessClass === 'PUBLIC_CATALOG') {
      try {
        publicUrl = await storage.getFileUrl(media.storageKey);
      } catch {
        return uploadFailure(503, 'Configured media provider cannot deliver this public catalog asset', traceId);
      }
    }

    if (media.accessClass !== 'PUBLIC_CATALOG' && confirmedStorageKey.startsWith('cloudinary/')) {
      if (!provenance) return uploadFailure(503, 'Private media delivery provenance is unavailable', traceId);
      provenance = { ...provenance, deliveryVerifiedAt: new Date().toISOString() };
      if (!isTrustedCloudinaryPrivateUpload({
        id: media.id, storageKey: confirmedStorageKey, size: media.size, mimeType: media.mimeType,
        privateDeliveryProvenance: provenance,
      })) return uploadFailure(503, 'Private media delivery provenance could not be verified', traceId);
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
        return uploadFailure(503, 'Video chưa thể hoàn tất xử lý bảo vệ. Vui lòng thử lại sau.', traceId);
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
    if (updated.count !== 1) return uploadFailure(409, 'Upload changed during confirmation; retry to read its final state', traceId);

    return uploadSuccess(200, 'Upload confirmed successfully', mediaUploadResponseData({
      id: media.id, filename: media.filename, status: 'UPLOADED', type: media.type,
      url: publicUrl, lessonId: media.lessonId, accessClass: media.accessClass,
    }), traceId);
  }

  async getLocalUploadTarget(storageKey: string) {
    const asset = await this.prisma.mediaAsset.findUnique({
      where: { storageKey },
      select: { status: true, presignedExp: true, presignedUrl: true },
    });
    if (!asset || asset.status !== 'PENDING' || !asset.presignedUrl?.includes('/api/upload/local/')) {
      return { ok: false as const, status: 404, message: 'Upload target not found' };
    }
    if (!asset.presignedExp || asset.presignedExp < new Date()) {
      return { ok: false as const, status: 410, message: 'Upload URL has expired' };
    }
    return { ok: true as const };
  }

  completeLocalUpload(storageKey: string, size: number) {
    return this.prisma.mediaAsset.updateMany({ where: { storageKey }, data: { size } });
  }

  async requestPresignedUpload(input: {
    upload: PresignedUploadInput;
    uploaderId: string;
    uploaderRole: string;
    traceId: string;
  }): Promise<PresignedUploadResult> {
    const { filename, mimeType, size, type, courseId, lessonId, creatorPathId } = input.upload;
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
    if (creatorPathId && (accessClass !== 'PUBLIC_CATALOG' || type !== 'IMAGE' || courseId || lessonId)) {
      return { ok: false, status: 400, message: 'Creator Path thumbnails must be unlinked public catalog images' };
    }
    if (creatorPathId && size > 10 * 1024 * 1024) {
      return { ok: false, status: 400, message: 'Creator Path thumbnails must not exceed 10 MiB' };
    }

    const account = await this.courseAuthorization.authorizeActiveAccount(input.uploaderId, input.uploaderRole, input.traceId);
    if (!account.allowed) return { ok: false, status: account.status!, message: account.message! };

    if (accessClass === 'CREATOR_APPLICATION_EVIDENCE') {
      const evidenceAccess = await this.courseAuthorization.authorizeCreatorApplicationEvidence(input.uploaderId, input.uploaderRole, input.traceId);
      if (!evidenceAccess.allowed) return { ok: false, status: evidenceAccess.status!, message: evidenceAccess.message! };
    } else if (creatorPathId) {
      const creator = await this.courseAuthorization.authorizePrivateCreatorUpload(input.uploaderId, input.uploaderRole, input.traceId);
      if (!creator.allowed) return { ok: false, status: creator.status!, message: creator.message! };
      const pathAccess = await this.courseAuthorization.authorizeCreatorPathUpload(input.uploaderId, creatorPathId, input.traceId);
      if (!pathAccess.allowed) return { ok: false, status: pathAccess.status!, message: pathAccess.message! };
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

    const folder = creatorPathId
      ? `creator-paths/${creatorPathId}`
      : courseId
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
        creatorPathId: creatorPathId ?? null,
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

  async getPrivateUploadTarget(mediaId: string, actorId: string, actorRole: string, traceId: string) {
    const media = await this.prisma.mediaAsset.findUnique({ where: { id: mediaId } });
    if (!media || media.presignedUrl !== `/api/media/${encodeURIComponent(mediaId)}/upload` || media.accessClass === 'COMPANION_PRIVATE') {
      return { ok: false as const, status: 404, message: 'Private upload target not found' };
    }
    if (media.uploaderId !== actorId) return { ok: false as const, status: 403, message: 'Forbidden - not your upload' };
    if (media.accessClass === 'PUBLIC_CATALOG') return { ok: false as const, status: 409, message: 'Public catalog media uses provider-managed upload' };
    const provenance = parsePrivateDeliveryProvenance(media.privateDeliveryProvenance);
    if (!provenance || provenance.sourceStorageKey !== media.storageKey || provenance.urls.length !== 0) {
      return { ok: false as const, status: 409, message: 'Private upload target provenance is invalid' };
    }
    if (media.status !== 'PENDING') return { ok: false as const, status: 409, message: `Upload already ${media.status.toLowerCase()}` };
    if (!media.presignedExp || media.presignedExp < new Date()) return { ok: false as const, status: 410, message: 'Private upload URL has expired' };

    const account = await this.courseAuthorization.authorizeActiveAccount(actorId, actorRole, traceId);
    if (!account.allowed) return { ok: false as const, status: account.status!, message: account.message! };
    const creator = media.accessClass === 'CREATOR_APPLICATION_EVIDENCE'
      ? await this.courseAuthorization.authorizeCreatorApplicationEvidence(actorId, actorRole, traceId)
      : await this.courseAuthorization.authorizePrivateCreatorUpload(actorId, actorRole, traceId);
    if (!creator.allowed) return { ok: false as const, status: creator.status!, message: creator.message! };
    const attachment = await this.courseAuthorization.authorizeAttachment({
      actorId, actorRole, courseId: media.courseId ?? undefined, lessonId: media.lessonId ?? undefined, traceId,
    });
    if (!attachment.allowed) return { ok: false as const, status: attachment.status!, message: attachment.message! };
    return { ok: true as const, media };
  }

  validatePrivateUploadDescriptor(media: NonNullable<Awaited<ReturnType<PrismaService['mediaAsset']['findUnique']>>>) {
    if (media.accessClass === 'CREATOR_APPLICATION_EVIDENCE'
      && (media.type !== 'DOCUMENT' || media.courseId || media.lessonId
        || !isSupportedCreatorEvidenceDescriptor(media.filename, media.mimeType, media.size)
        || media.size > MAX_CREATOR_APPLICATION_EVIDENCE_BYTES)) {
      return { ok: false as const, status: 400, message: 'Creator evidence must be an unlinked PDF, DOC or DOCX document up to 10 MiB' };
    }
    return { ok: true as const };
  }

  async persistPrivateUpload(input: {
    media: NonNullable<Awaited<ReturnType<PrismaService['mediaAsset']['findUnique']>>>;
    actorId: string;
    tempPath: string;
    byteCount: number;
    sha256: string;
  }): Promise<{ ok: true } | { ok: false; status: number; message: string }> {
    const { media, actorId, tempPath, byteCount, sha256 } = input;
    if (media.accessClass === 'CREATOR_APPLICATION_EVIDENCE') {
      try {
        if (!matchesCreatorEvidenceFileSignature(media.filename, media.mimeType, await readFile(tempPath))) {
          return { ok: false, status: 415, message: 'File content does not match the selected PDF, DOC or DOCX type' };
        }
      } catch {
        return { ok: false, status: 503, message: 'Creator evidence could not be validated' };
      }
    }
    if (media.type === 'DOCUMENT' && media.mimeType.toLowerCase() === 'application/pdf') {
      try {
        if (!hasPdfSignature(await readFile(tempPath))) {
          return { ok: false, status: 415, message: 'Uploaded file does not contain a valid PDF signature' };
        }
      } catch {
        return { ok: false, status: 503, message: 'PDF file could not be validated' };
      }
    }

    try {
      await this.storage.getProviderForStorageKey(media.storageKey).uploadPrivateFile(media.storageKey, {
        filePath: tempPath, mimeType: media.mimeType, size: byteCount, sha256,
      });
      const storedMarker = await this.prisma.mediaAsset.updateMany({
        where: { id: media.id, storageKey: media.storageKey, uploaderId: actorId, status: 'PENDING' },
        data: {
          privateDeliveryProvenance: {
            sourceStorageKey: media.storageKey,
            urls: [],
            contentSha256: sha256,
            contentSize: byteCount,
            contentMimeType: media.mimeType,
          },
        },
      });
      if (storedMarker.count !== 1) return { ok: false, status: 409, message: 'Private upload target changed during upload' };
      return { ok: true };
    } catch (error) {
      if (error instanceof PrivateUploadConflictError) return { ok: false, status: 409, message: 'Private upload ID already contains different bytes' };
      return { ok: false, status: 503, message: 'Configured media provider could not verify the private upload' };
    }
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
