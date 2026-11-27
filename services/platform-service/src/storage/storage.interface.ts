import type { Readable } from 'node:stream';

export type PrivateObjectResponse = {
  statusCode: 200 | 206;
  body: Readable;
  contentType?: string;
  contentLength?: number;
  contentRange?: string;
  etag?: string;
  lastModified?: Date;
};

export type PrivateDeliveryProvenance = {
  sourceStorageKey: string;
  targetStorageKey?: string;
  urls: string[];
  sourceVersion?: number;
  contentSha256?: string;
  contentSize?: number;
  contentMimeType?: string;
  uploadSignatureExpiresAt?: string;
  uploadSignatureExpiryBasis?: 'PRESIGNED_EXP' | 'MEDIA_CREATED_AT_PLUS_ONE_HOUR' | 'OPERATOR_RETAINED_EVIDENCE';
  deliveryVerifiedAt?: string;
  muxPlayback?: {
    status: 'UPLOADING' | 'PROCESSING' | 'READY' | 'FAILED';
    uploadId?: string;
    uploadUrlEncrypted?: string;
    assetId?: string;
    playbackId?: string;
    durationSeconds?: number;
    attemptId?: string;
    leaseExpiresAt?: string;
  };
};

export function deriveLegacyCloudinaryUploadExpiry(input: {
  storageKey: string;
  createdAt: Date;
  presignedExp?: Date | null;
}): Date | null {
  if (input.presignedExp) return input.presignedExp;
  if (!isSupportedLegacyCloudinaryStorageKey(input.storageKey) || Number.isNaN(input.createdAt.getTime())) return null;
  // The legacy Cloudinary signer uses floor(now / 1s) + 3600. Add two minutes
  // beyond the row-based hour to cover provider/database clock skew.
  return new Date(input.createdAt.getTime() + 3_720_000);
}

export function isSupportedLegacyCloudinaryStorageKey(storageKey: string): boolean {
  const legacy = storageKey.match(/^cloudinary\/(?:image|video|raw)\/(?:(?:upload|authenticated)\/)?(.+)$/);
  const publicId = legacy?.[1];
  return Boolean(publicId && (
    /^courses\/[a-f0-9-]{36}(?:\/lessons\/[a-f0-9-]{36})?\/[a-f0-9-]{36}(?:\.[a-z0-9]+)?$/i.test(publicId)
    || /^uploads\/[a-z0-9_-]{1,128}\/[a-f0-9-]{36}(?:\.[a-z0-9]+)?$/i.test(publicId)
  ));
}

export function resolveLegacyCloudinaryUploadExpiry(input: {
  storageKey: string;
  createdAt: Date;
  presignedExp?: Date | null;
}): { expiresAt: Date; basis: NonNullable<PrivateDeliveryProvenance['uploadSignatureExpiryBasis']> } | null {
  if (input.presignedExp) {
    if (Number.isNaN(input.presignedExp.getTime())) return null;
    return { expiresAt: input.presignedExp, basis: 'PRESIGNED_EXP' };
  }
  const expiresAt = deriveLegacyCloudinaryUploadExpiry(input);
  return expiresAt
    ? { expiresAt, basis: 'MEDIA_CREATED_AT_PLUS_ONE_HOUR' }
    : null;
}

export function parsePrivateDeliveryProvenance(value: unknown): PrivateDeliveryProvenance | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  const row = value as Record<string, unknown>;
  if (typeof row.sourceStorageKey !== 'string' || !row.sourceStorageKey) return null;
  if (row.targetStorageKey !== undefined && (typeof row.targetStorageKey !== 'string' || !row.targetStorageKey)) return null;
  if (!Array.isArray(row.urls) || !row.urls.every((url) => typeof url === 'string' && url.length > 0)) return null;
  if (row.sourceVersion !== undefined && (!Number.isSafeInteger(row.sourceVersion) || Number(row.sourceVersion) <= 0)) return null;
  if (row.contentSha256 !== undefined && (typeof row.contentSha256 !== 'string' || !/^[a-f0-9]{64}$/i.test(row.contentSha256))) return null;
  if (row.contentSize !== undefined && (!Number.isSafeInteger(row.contentSize) || Number(row.contentSize) <= 0)) return null;
  if (row.contentMimeType !== undefined && (typeof row.contentMimeType !== 'string' || !row.contentMimeType)) return null;
  if (row.uploadSignatureExpiresAt !== undefined && (
    typeof row.uploadSignatureExpiresAt !== 'string' || Number.isNaN(Date.parse(row.uploadSignatureExpiresAt))
  )) return null;
  if (row.uploadSignatureExpiryBasis !== undefined && !['PRESIGNED_EXP', 'MEDIA_CREATED_AT_PLUS_ONE_HOUR', 'OPERATOR_RETAINED_EVIDENCE'].includes(String(row.uploadSignatureExpiryBasis))) return null;
  if (row.deliveryVerifiedAt !== undefined && (typeof row.deliveryVerifiedAt !== 'string' || Number.isNaN(Date.parse(row.deliveryVerifiedAt)))) return null;
  let muxPlayback: PrivateDeliveryProvenance['muxPlayback'];
  if (row.muxPlayback !== undefined) {
    if (!row.muxPlayback || typeof row.muxPlayback !== 'object' || Array.isArray(row.muxPlayback)) return null;
    const mux = row.muxPlayback as Record<string, unknown>;
    if (!['UPLOADING', 'PROCESSING', 'READY', 'FAILED'].includes(String(mux.status))) return null;
    if (mux.uploadId !== undefined && (typeof mux.uploadId !== 'string' || !/^[A-Za-z0-9_-]{8,128}$/.test(mux.uploadId))) return null;
    if (mux.uploadUrl !== undefined) return null;
    if (mux.uploadUrlEncrypted !== undefined && (
      typeof mux.uploadUrlEncrypted !== 'string'
      || mux.uploadUrlEncrypted.length > 12000
      || !/^v1\.[A-Za-z0-9_-]{16}\.[A-Za-z0-9_-]{22}\.[A-Za-z0-9_-]{1,11000}$/.test(mux.uploadUrlEncrypted)
    )) return null;
    if (mux.assetId !== undefined && (typeof mux.assetId !== 'string' || !/^[A-Za-z0-9_-]{8,128}$/.test(mux.assetId))) return null;
    if (mux.playbackId !== undefined && (typeof mux.playbackId !== 'string' || !/^[A-Za-z0-9_-]{8,128}$/.test(mux.playbackId))) return null;
    if (mux.durationSeconds !== undefined && (typeof mux.durationSeconds !== 'number' || !Number.isFinite(mux.durationSeconds) || mux.durationSeconds <= 0 || mux.durationSeconds > 604800)) return null;
    if (mux.attemptId !== undefined && (typeof mux.attemptId !== 'string' || !/^[a-f0-9-]{36}$/i.test(mux.attemptId))) return null;
    if (mux.leaseExpiresAt !== undefined && (typeof mux.leaseExpiresAt !== 'string' || Number.isNaN(Date.parse(mux.leaseExpiresAt)))) return null;
    muxPlayback = {
      status: mux.status as NonNullable<PrivateDeliveryProvenance['muxPlayback']>['status'],
      ...(typeof mux.uploadId === 'string' ? { uploadId: mux.uploadId } : {}),
      ...(typeof mux.uploadUrlEncrypted === 'string' ? { uploadUrlEncrypted: mux.uploadUrlEncrypted } : {}),
      ...(typeof mux.assetId === 'string' ? { assetId: mux.assetId } : {}),
      ...(typeof mux.playbackId === 'string' ? { playbackId: mux.playbackId } : {}),
      ...(typeof mux.durationSeconds === 'number' ? { durationSeconds: mux.durationSeconds } : {}),
      ...(typeof mux.attemptId === 'string' ? { attemptId: mux.attemptId } : {}),
      ...(typeof mux.leaseExpiresAt === 'string' ? { leaseExpiresAt: mux.leaseExpiresAt } : {}),
    };
  }
  return {
    sourceStorageKey: row.sourceStorageKey,
    ...(typeof row.targetStorageKey === 'string' ? { targetStorageKey: row.targetStorageKey } : {}),
    urls: [...row.urls] as string[],
    ...(typeof row.sourceVersion === 'number' ? { sourceVersion: row.sourceVersion } : {}),
    ...(typeof row.contentSha256 === 'string' ? { contentSha256: row.contentSha256.toLowerCase() } : {}),
    ...(typeof row.contentSize === 'number' ? { contentSize: row.contentSize } : {}),
    ...(typeof row.contentMimeType === 'string' ? { contentMimeType: row.contentMimeType } : {}),
    ...(typeof row.uploadSignatureExpiresAt === 'string' ? { uploadSignatureExpiresAt: row.uploadSignatureExpiresAt } : {}),
    ...(row.uploadSignatureExpiryBasis === 'PRESIGNED_EXP' || row.uploadSignatureExpiryBasis === 'MEDIA_CREATED_AT_PLUS_ONE_HOUR' || row.uploadSignatureExpiryBasis === 'OPERATOR_RETAINED_EVIDENCE'
      ? { uploadSignatureExpiryBasis: row.uploadSignatureExpiryBasis }
      : {}),
    ...(typeof row.deliveryVerifiedAt === 'string' ? { deliveryVerifiedAt: row.deliveryVerifiedAt } : {}),
    ...(muxPlayback ? { muxPlayback } : {}),
  };
}

export type PrivateUploadTarget = {
  mediaAssetId: string;
  filename: string;
  mimeType: string;
  folder: string;
};

export type PrivateUploadFile = {
  filePath: string;
  mimeType: string;
  size: number;
  sha256: string;
};

export class PrivateUploadConflictError extends Error {
  constructor() {
    super('Private upload target already contains different bytes');
    this.name = 'PrivateUploadConflictError';
  }
}

/**
 * Interface storage abstraction.
 * Cai dat: LocalStorageProvider (dev), S3StorageProvider (prod)
 * Cho phep doi storage ma khong sua logic controller.
 */
export interface StorageProvider {
  /** Tao presigned URL de upload (S3) hoac tra endpoint path (local) */
  generateUploadUrl(params: {
    filename: string;
    mimeType: string;
    folder: string;
    accessIntent: 'PUBLIC' | 'PRIVATE';
  }): Promise<{
    presignedUrl: string;
    storageKey: string;
    expiresAt: Date;
    uploadMethod?: 'POST_FORM';
    uploadFields?: Record<string, string>;
  }>;

  /** Lay URL cong khai de truy cap file */
  getFileUrl(storageKey: string): Promise<string>;

  /** Allocate an immutable private object key without exposing provider credentials. */
  createPrivateStorageKey(target: PrivateUploadTarget): string;

  /** Persist private bytes through the configured provider without returning provider capabilities. */
  uploadPrivateFile(storageKey: string, upload: PrivateUploadFile): Promise<void>;

  /** Read a private object for an already-authorized Media request. */
  getPrivateFile(storageKey: string, range?: string): Promise<PrivateObjectResponse>;

  /** Move a legacy provider object only after its exact capability provenance is checkpointed and denied. */
  ensurePrivateDelivery(
    storageKey: string,
    mediaAssetId: string,
    provenance?: PrivateDeliveryProvenance | null,
    checkpoint?: (provenance: PrivateDeliveryProvenance) => Promise<void>,
  ): Promise<string>;

  /** Xoa file khoi storage */
  deleteFile(storageKey: string): Promise<void>;

  /** Kiem tra file ton tai trong storage */
  fileExists(storageKey: string): Promise<boolean>;
}
