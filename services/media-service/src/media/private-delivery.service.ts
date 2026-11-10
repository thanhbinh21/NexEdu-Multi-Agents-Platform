import { HttpStatus, Injectable } from '@nestjs/common';
import type { ApiResponse } from '@lms/types';
import { Prisma } from '../generated/prisma/index.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { StorageService } from '../storage/storage.service.js';
import { hasExternalStorageKey } from './external-reference.js';
import { isSupportedLegacyCloudinaryStorageKey, parsePrivateDeliveryProvenance, resolveLegacyCloudinaryUploadExpiry, type PrivateDeliveryProvenance } from '../storage/storage.interface.js';
import { MuxPlaybackService, type MuxPlaybackState } from './mux-playback.service.js';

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

export function privateProvenanceEquals(value: unknown) {
  return { equals: value === null || value === undefined ? Prisma.DbNull : value as Prisma.InputJsonValue };
}

@Injectable()
export class PrivateDeliveryService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly muxPlayback: MuxPlaybackService,
    private readonly storage: StorageService,
  ) {}

  async remediate(mediaId: string, legacyProof: { sourceStorageKey: string; sourceVersion: number; urls: string[]; signatureExpiredAt?: string } | undefined, traceId: string): Promise<ApiResponse<any>> {
    try {
      const media = await this.prisma.mediaAsset.findUnique({
        where: { id: mediaId },
        select: {
          id: true, storageKey: true, url: true, status: true, type: true, accessClass: true, size: true, mimeType: true,
          uploaderId: true, courseId: true, lessonId: true,
          presignedExp: true, createdAt: true, privateDeliveryProvenance: true,
        },
      });
      if (!media || media.status !== 'UPLOADED') {
        return {
          success: false, code: HttpStatus.NOT_FOUND, message: 'Media asset is not ready', data: null, trace_id: traceId,
        } as ApiResponse<any>;
      }
      if (!['COURSE_CONTENT', 'PRIVATE_DRAFT'].includes(media.accessClass)) {
        return {
          success: false, code: HttpStatus.CONFLICT,
          message: 'Only private media assets can be converted to private delivery', data: null, trace_id: traceId,
        } as ApiResponse<any>;
      }
      if (hasExternalStorageKey(media.storageKey)) {
        return {
          success: false, code: HttpStatus.CONFLICT,
          message: 'Public external references cannot be converted to private Media delivery', data: null, trace_id: traceId,
        } as ApiResponse<any>;
      }

      let provenance = parsePrivateDeliveryProvenance(media.privateDeliveryProvenance);
      let expectedProvenance = media.privateDeliveryProvenance;
      const cloudinaryPrivate = media.storageKey.startsWith('cloudinary/');
      const serverUploadMarker = isPrivateUploadDigestMarker(media);
      if (legacyProof && !cloudinaryPrivate) {
        return {
          success: false, code: HttpStatus.CONFLICT,
          message: 'Legacy Cloudinary provenance cannot be applied to this storage provider', data: null, trace_id: traceId,
        } as ApiResponse<any>;
      }
      if (serverUploadMarker && legacyProof) {
        return {
          success: false, code: HttpStatus.CONFLICT,
          message: 'Server-uploaded private media does not accept legacy provider proof', data: null, trace_id: traceId,
        } as ApiResponse<any>;
      }
      if (cloudinaryPrivate && !serverUploadMarker) {
        const completeCheckpoint = isCompleteLegacyCheckpoint(provenance, media.storageKey);
        if (media.presignedExp && media.presignedExp.getTime() >= Date.now()) {
          return {
            success: false, code: HttpStatus.CONFLICT,
            message: 'Legacy provider upload signature is still active', data: null, trace_id: traceId,
          } as ApiResponse<any>;
        }
        if (provenance?.uploadSignatureExpiresAt && Date.parse(provenance.uploadSignatureExpiresAt) >= Date.now()) {
          return {
            success: false, code: HttpStatus.CONFLICT,
            message: 'Legacy provider upload signature is still active', data: null, trace_id: traceId,
          } as ApiResponse<any>;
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
            return {
              success: false, code: HttpStatus.CONFLICT,
              message: 'Legacy provenance does not match this Media asset', data: null, trace_id: traceId,
            } as ApiResponse<any>;
          }
          if (completeCheckpoint && (
            provenance!.sourceStorageKey !== legacyProof.sourceStorageKey
            || provenance!.sourceVersion !== legacyProof.sourceVersion
            || legacyProof.urls.some((url) => !provenance!.urls.includes(url))
            || (legacyProof.signatureExpiredAt && Date.parse(legacyProof.signatureExpiredAt) !== Date.parse(provenance!.uploadSignatureExpiresAt!))
          )) {
            return {
              success: false, code: HttpStatus.CONFLICT,
              message: 'Legacy provenance conflicts with the saved provider checkpoint', data: null, trace_id: traceId,
            } as ApiResponse<any>;
          }
          const expiry = legacyProofExpiry({
            sourceStorageKey: legacyProof.sourceStorageKey,
            signatureExpiredAt: legacyProof.signatureExpiredAt,
            createdAt: media.createdAt,
            presignedExp: media.presignedExp,
          });
          if (!expiry || expiry.expiresAt.getTime() >= Date.now()) {
            return {
              success: false, code: HttpStatus.CONFLICT,
              message: 'Legacy provider signature expiry is not verified', data: null, trace_id: traceId,
            } as ApiResponse<any>;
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
          return {
            success: false, code: HttpStatus.CONFLICT,
            message: 'Typed legacy provider provenance is required', data: null, trace_id: traceId,
          } as ApiResponse<any>;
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
        return {
          success: true, code: HttpStatus.OK, message: 'Private media delivery already verified',
          data: { mediaId: media.id, privateDeliveryVerified: true }, trace_id: traceId,
        };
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
        return {
          success: false, code: HttpStatus.SERVICE_UNAVAILABLE,
          message: 'Provider-private conversion provenance is incomplete', data: null, trace_id: traceId,
        } as ApiResponse<any>;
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
        return {
          success: false, code: HttpStatus.CONFLICT,
          message: 'Media asset changed during private-delivery remediation; retry after reload', data: null, trace_id: traceId,
        } as ApiResponse<any>;
      }
      return {
        success: true, code: HttpStatus.OK, message: 'Private media delivery verified',
        data: { mediaId: media.id, privateDeliveryVerified: true, ...(media.type === 'VIDEO' ? { playbackStatus: provenance?.muxPlayback?.status || 'PROCESSING' } : {}) }, trace_id: traceId,
      };
    } catch {
      return { success: false, code: HttpStatus.SERVICE_UNAVAILABLE, message: 'Provider-private conversion or verification is unavailable', data: null, trace_id: traceId };
    }
  }

  async resolveMuxSignedPlayback(media: {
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

  hasTrustedCloudinaryPrivateDelivery(asset: {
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

  localDeliverySecret(): string {
    return process.env.MEDIA_DELIVERY_SECRET || process.env.INTERNAL_SERVICE_SECRET || '';
  }}
