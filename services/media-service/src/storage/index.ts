/**
 * Storage factory — tra ve StorageProvider phu hop dua tren STORAGE_PROVIDER env.
 * - "local" (mac dinh) -> LocalStorageProvider (files tren disk, chi dev)
 * - "s3" -> S3StorageProvider (AWS S3 presigned URLs, production)
 * - Neu co CLOUDINARY_URL -> uu tien Cloudinary, fallback local neu khoi tao that bai.
 */
import { Readable } from 'node:stream';
import { createReadStream } from 'node:fs';
import { stat } from 'node:fs/promises';
import { PrivateUploadConflictError, type PrivateDeliveryProvenance, type PrivateObjectResponse, type PrivateUploadFile, type PrivateUploadTarget, type StorageProvider } from './storage.interface.js';
import { LocalStorageProvider } from './local.storage.js';
import { S3StorageProvider } from './s3.storage.js';
import path from 'node:path';
import mime from 'mime-types';
import { v2 as cloudinary } from 'cloudinary';
import { v4 as uuidv4 } from 'uuid';
import { logger } from '@lms/logger';
import { MAX_PRIVATE_MEDIA_BYTES } from './byte-range.js';

type ActiveStorage = 'local' | 's3' | 'cloudinary';

export class CloudinaryStorageProvider implements StorageProvider {
  private cloudName: string;
  private apiKey: string;
  private apiSecret: string;

  constructor() {
    const cloudinaryUrl = (process.env.CLOUDINARY_URL || '').trim();
    if (!cloudinaryUrl) {
      throw new Error('CLOUDINARY_URL is missing');
    }

    let parsedUrl: URL;
    try {
      parsedUrl = new URL(cloudinaryUrl);
    } catch {
      throw new Error('CLOUDINARY_URL is invalid');
    }

    if (parsedUrl.protocol !== 'cloudinary:') {
      throw new Error('CLOUDINARY_URL must use cloudinary:// scheme');
    }

    const apiKey = parsedUrl.username;
    const apiSecret = parsedUrl.password;
    const cloudName = parsedUrl.hostname;

    if (!apiKey || !apiSecret || !cloudName) {
      throw new Error('CLOUDINARY_URL is invalid');
    }

    this.cloudName = cloudName;
    this.apiKey = decodeURIComponent(apiKey);
    this.apiSecret = decodeURIComponent(apiSecret);

    cloudinary.config({
      cloud_name: this.cloudName,
      api_key: this.apiKey,
      api_secret: this.apiSecret,
      secure: true,
    });
  }

  private getResourceType(mimeType: string): 'image' | 'video' | 'raw' {
    if (mimeType.startsWith('image/')) return 'image';
    if (mimeType.startsWith('video/')) return 'video';
    return 'raw';
  }

  private parseStorageKey(storageKey: string): {
    resourceType: 'image' | 'video' | 'raw';
    deliveryType: 'upload' | 'authenticated';
    publicId: string;
  } {
    const typed = storageKey.match(/^cloudinary\/(image|video|raw)\/(upload|authenticated)\/(.+)$/);
    if (typed) {
      return {
        resourceType: typed[1] as 'image' | 'video' | 'raw',
        deliveryType: typed[2] as 'upload' | 'authenticated',
        publicId: typed[3],
      };
    }
    const matched = storageKey.match(/^cloudinary\/(image|video|raw)\/(.+)$/);
    if (!matched) {
      throw new Error('Invalid cloudinary storage key format');
    }
    return {
      resourceType: matched[1] as 'image' | 'video' | 'raw',
      deliveryType: 'upload',
      publicId: matched[2],
    };
  }

  private storageKey(resourceType: 'image' | 'video' | 'raw', deliveryType: 'upload' | 'authenticated', publicId: string): string {
    return `cloudinary/${resourceType}/${deliveryType}/${publicId}`;
  }

  private async cloudinaryResourceExists(
    resourceType: 'image' | 'video' | 'raw',
    deliveryType: 'upload' | 'authenticated',
    publicId: string,
  ): Promise<boolean> {
    return Boolean(await this.cloudinaryResource(resourceType, deliveryType, publicId));
  }

  private async cloudinaryResource(
    resourceType: 'image' | 'video' | 'raw',
    deliveryType: 'upload' | 'authenticated',
    publicId: string,
  ): Promise<{ secure_url?: string; version?: number; bytes?: number; type?: string; etag?: string; context?: unknown } | null> {
    try {
      const resource = await cloudinary.api.resource(publicId, { resource_type: resourceType, type: deliveryType, context: true });
      return resource?.type === deliveryType ? resource : null;
    } catch (error) {
      const providerError = error as {
        http_code?: number;
        statusCode?: number;
        error?: { http_code?: number; statusCode?: number };
      };
      const status = providerError?.error?.http_code
        ?? providerError?.error?.statusCode
        ?? providerError?.http_code
        ?? providerError?.statusCode;
      if (status === 404) return null;
      throw new Error('Cloudinary resource verification failed');
    }
  }

  private async verifyUrlDenied(url: string): Promise<void> {
    this.validatePrivateOriginUrl(url);
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 1_500);
    let response: globalThis.Response;
    try {
      response = await fetch(url, { method: 'GET', headers: { Range: 'bytes=0-0' }, signal: controller.signal });
    } catch {
      throw new Error('Legacy Cloudinary URL denial could not be verified');
    } finally {
      clearTimeout(timeout);
    }
    await response.body?.cancel().catch(() => undefined);
    if ([401, 403, 404, 410].includes(response.status)) return;
    if (response.status === 200 || response.status === 206) {
      throw new Error('Legacy Cloudinary URL remains publicly accessible');
    }
    throw new Error('Legacy Cloudinary URL denial could not be verified');
  }

  private validatePrivateOriginUrl(value: string): void {
    let candidate: URL;
    try {
      candidate = new URL(value);
    } catch {
      throw new Error('Legacy Cloudinary URL origin is not verified');
    }
    const queryIndex = value.indexOf('?');
    const hasOnlyProviderAnalytics = queryIndex === -1
      || /^\?_a=[A-Za-z0-9_-]{1,128}$/.test(value.slice(queryIndex));
    if (
      candidate.protocol !== 'https:'
      || candidate.hostname !== 'res.cloudinary.com'
      || candidate.port !== ''
      || candidate.username
      || candidate.password
      || !hasOnlyProviderAnalytics
      || candidate.hash
      || !candidate.pathname.startsWith(`/${this.cloudName}/`)
    ) {
      throw new Error('Legacy Cloudinary URL origin is not verified');
    }
  }

  private validateLegacyProvenanceBinding(
    provenance: PrivateDeliveryProvenance,
    targetStorageKey: string,
    targetVersion: number,
  ): void {
    const source = this.parseStorageKey(provenance.sourceStorageKey);
    const target = this.parseStorageKey(targetStorageKey);
    if (
      source.resourceType !== target.resourceType
      || provenance.sourceStorageKey === targetStorageKey
      || provenance.targetStorageKey !== targetStorageKey
      || provenance.sourceVersion !== targetVersion
      || !provenance.uploadSignatureExpiresAt
      || Date.parse(provenance.uploadSignatureExpiresAt) >= Date.now()
      || provenance.urls.length === 0
    ) throw new Error('Cloudinary private delivery provenance is incomplete');

    for (const oldUrl of provenance.urls) {
      this.validatePrivateOriginUrl(oldUrl);
      const url = new URL(oldUrl);
      const prefix = `/${this.cloudName}/${source.resourceType}/${source.deliveryType}/`;
      if (!url.pathname.startsWith(prefix)) throw new Error('Cloudinary URL does not match its retained source and version');
      const parts = url.pathname.slice(prefix.length).split('/');
      if (parts.some((part) => !part)) throw new Error('Cloudinary URL does not match its retained source and version');
      let versionIndex = 0;
      if (/^s--[A-Za-z0-9_-]+--$/.test(parts[0])) versionIndex = 1;
      if (parts[versionIndex] !== `v${provenance.sourceVersion}`) {
        throw new Error('Cloudinary URL does not match its retained source and version');
      }
      const urlPublicId = parts.slice(versionIndex + 1).join('/');
      const hasProviderFormatSuffix = source.resourceType !== 'raw'
        && urlPublicId.startsWith(`${source.publicId}.`)
        && /^[A-Za-z0-9]{1,12}$/.test(urlPublicId.slice(source.publicId.length + 1));
      if (urlPublicId !== source.publicId && !hasProviderFormatSuffix) {
        throw new Error('Cloudinary URL does not match its retained source and version');
      }
    }
  }

  async generateUploadUrl(params: {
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
  }> {
    if (params.accessIntent !== 'PUBLIC') {
      throw new Error('Private media uploads must pass through Media Service');
    }
    const resourceType = this.getResourceType(params.mimeType);
    const uploadPublicId = uuidv4();
    const rawExtension = resourceType === 'raw'
      ? (mime.extension(params.mimeType) || path.extname(params.filename).slice(1)).toLowerCase()
      : '';
    if (resourceType === 'raw' && !rawExtension) {
      throw new Error('Raw Cloudinary assets require a file extension');
    }
    const publicIdSuffix = uploadPublicId;
    const publicId = `${params.folder}/${uploadPublicId}${rawExtension ? `.${rawExtension}` : ''}`;
    const timestamp = Math.floor(Date.now() / 1000);
    const expiresAt = new Date((timestamp + 3600) * 1000);
    const deliveryType = 'upload';

    const signature = cloudinary.utils.api_sign_request(
      {
        folder: params.folder,
        public_id: publicIdSuffix,
        timestamp,
        type: deliveryType,
      },
      this.apiSecret,
    );

    return {
      presignedUrl: `https://api.cloudinary.com/v1_1/${this.cloudName}/${resourceType}/upload`,
      storageKey: this.storageKey(resourceType, deliveryType, publicId),
      expiresAt,
      uploadMethod: 'POST_FORM',
      uploadFields: {
        api_key: this.apiKey,
        folder: params.folder,
        public_id: publicIdSuffix,
        type: deliveryType,
        signature,
        timestamp: String(timestamp),
      },
    };
  }

  async getFileUrl(storageKey: string): Promise<string> {
    const { resourceType, deliveryType, publicId } = this.parseStorageKey(storageKey);
    if (deliveryType === 'authenticated') {
      throw new Error('Private Cloudinary assets must be streamed through Media Service');
    }
    return cloudinary.url(publicId, {
      secure: true,
      resource_type: resourceType,
      type: deliveryType,
    });
  }

  createPrivateStorageKey(target: PrivateUploadTarget): string {
    if (!/^[0-9a-f-]{36}$/i.test(target.mediaAssetId)) throw new Error('Invalid private media ID');
    const folder = target.folder.split('/');
    if (folder.some((segment) => !/^[A-Za-z0-9._-]+$/.test(segment) || segment === '.' || segment === '..')) {
      throw new Error('Invalid private media folder');
    }
    const detectedResourceType = this.getResourceType(target.mimeType);
    const resourceType = detectedResourceType === 'image' ? 'raw' : detectedResourceType;
    const extension = resourceType === 'raw'
      ? (mime.extension(target.mimeType) || path.extname(target.filename).slice(1)).toLowerCase()
      : '';
    if (resourceType === 'raw' && !extension) throw new Error('Raw private media requires a file extension');
    const publicId = `nexedu-private/${target.mediaAssetId}${extension ? `.${extension}` : ''}`;
    return this.storageKey(resourceType, 'authenticated', publicId);
  }

  async uploadPrivateFile(storageKey: string, upload: PrivateUploadFile): Promise<void> {
    const target = this.parseStorageKey(storageKey);
    if (target.deliveryType !== 'authenticated' || !target.publicId.startsWith('nexedu-private/')) {
      throw new Error('Private Cloudinary target is not canonical');
    }
    if (!Number.isSafeInteger(upload.size) || upload.size <= 0 || upload.size > MAX_PRIVATE_MEDIA_BYTES) {
      throw new Error('Private media size is invalid');
    }
    if (!/^[a-f0-9]{64}$/i.test(upload.sha256)) throw new Error('Private media checksum is invalid');
    const source = await stat(upload.filePath);
    if (!source.isFile() || source.size !== upload.size) throw new Error('Private upload spool size is invalid');
    const expectedSha256 = upload.sha256.toLowerCase();

    const existing = await this.cloudinaryResource(target.resourceType, 'authenticated', target.publicId);
    if (existing) {
      if (existing.bytes === upload.size && this.cloudinaryContextSha256(existing.context) === expectedSha256) return;
      throw new PrivateUploadConflictError();
    }

    let uploadFailed = false;
    try {
      await new Promise<void>((resolve, reject) => {
        const uploadStream = cloudinary.uploader.upload_stream({
          resource_type: target.resourceType,
          type: 'authenticated',
          public_id: target.publicId,
          overwrite: false,
          invalidate: false,
          context: { nexedu_sha256: expectedSha256 },
        }, (error) => {
          if (error) reject(error);
          else resolve();
        });
        createReadStream(upload.filePath)
          .on('error', reject)
          .pipe(uploadStream);
      });
    } catch {
      uploadFailed = true;
    }
    // Provider metadata, not an upload callback or equal length, proves that an
    // immutable retry is the exact object originally committed for this ID.
    const committed = await this.cloudinaryResource(target.resourceType, 'authenticated', target.publicId);
    if (!committed) {
      if (uploadFailed) throw new Error('Private Cloudinary upload could not be verified');
      throw new Error('Private Cloudinary upload returned no stored resource');
    }
    if (committed.bytes !== upload.size || this.cloudinaryContextSha256(committed.context) !== expectedSha256) {
      throw new PrivateUploadConflictError();
    }
  }

  private cloudinaryContextSha256(value: unknown): string | null {
    if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
    const context = value as Record<string, unknown>;
    const custom = context.custom && typeof context.custom === 'object' && !Array.isArray(context.custom)
      ? context.custom as Record<string, unknown>
      : context;
    const digest = custom.nexedu_sha256;
    return typeof digest === 'string' && /^[a-f0-9]{64}$/i.test(digest) ? digest.toLowerCase() : null;
  }

  async getPrivateFile(storageKey: string, range?: string): Promise<PrivateObjectResponse> {
    const { resourceType, deliveryType, publicId } = this.parseStorageKey(storageKey);
    if (deliveryType !== 'authenticated') {
      throw new Error('Cloudinary asset is not confirmed for private delivery');
    }
    const rawFormat = resourceType === 'raw' ? path.extname(publicId).slice(1).toLowerCase() : '';
    if (resourceType === 'raw' && !/^[a-z0-9]{1,12}$/.test(rawFormat)) {
      throw new Error('Raw Cloudinary asset extension is missing');
    }

    const url = resourceType === 'raw'
      ? cloudinary.utils.private_download_url(
        publicId,
        rawFormat,
        {
          resource_type: 'raw',
          type: 'authenticated',
          expires_at: Math.floor(Date.now() / 1000) + 300,
        },
      )
      : cloudinary.url(publicId, {
        secure: true,
        resource_type: resourceType,
        type: 'authenticated',
        sign_url: true,
      });
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 20_000);
    let response: globalThis.Response;
    try {
      response = await fetch(url, {
        headers: range ? { Range: range } : undefined,
        signal: controller.signal,
      });
    } catch {
      throw new Error('Private Cloudinary delivery is unavailable');
    } finally {
      clearTimeout(timeout);
    }

    if (
      !response.body
      || (response.status !== 200 && response.status !== 206)
      || (range && response.status !== 206)
      || (!range && response.status !== 200)
    ) {
      await response.body?.cancel().catch(() => undefined);
      throw new Error(`Private Cloudinary delivery returned HTTP ${response.status}`);
    }
    const contentLengthHeader = response.headers.get('content-length');
    const contentLength = contentLengthHeader ? Number(contentLengthHeader) : undefined;
    if (contentLength !== undefined && (!Number.isSafeInteger(contentLength) || contentLength > MAX_PRIVATE_MEDIA_BYTES)) {
      await response.body.cancel().catch(() => undefined);
      throw new Error('Private Cloudinary object exceeds the delivery limit');
    }
    return {
      statusCode: response.status,
      body: Readable.fromWeb(response.body as import('node:stream/web').ReadableStream<Uint8Array>),
      contentType: response.headers.get('content-type') || undefined,
      contentLength,
      contentRange: response.headers.get('content-range') || undefined,
      etag: response.headers.get('etag') || undefined,
      lastModified: response.headers.has('last-modified') ? new Date(response.headers.get('last-modified')!) : undefined,
    };
  }

  async ensurePrivateDelivery(
    storageKey: string,
    mediaAssetId: string,
    provenance?: PrivateDeliveryProvenance | null,
    checkpoint?: (provenance: PrivateDeliveryProvenance) => Promise<void>,
  ): Promise<string> {
    const source = this.parseStorageKey(storageKey);
    const rawExtension = source.resourceType === 'raw' ? source.publicId.match(/\.[^./]+$/)?.[0] || '' : '';
    if (source.resourceType === 'raw' && !rawExtension) {
      throw new Error('Raw Cloudinary asset extension is missing');
    }
    const targetPublicId = `nexedu-private/${mediaAssetId}${rawExtension}`;
    const targetStorageKey = this.storageKey(source.resourceType, 'authenticated', targetPublicId);
    const targetIsCurrent = source.publicId === targetPublicId && source.deliveryType === 'authenticated';
    const targetBeforeMove = await this.cloudinaryResource(source.resourceType, 'authenticated', targetPublicId);
    if (targetIsCurrent) {
      if (!targetBeforeMove) throw new Error('Cloudinary private conversion is not confirmed');
      if (!provenance) throw new Error('Cloudinary private delivery provenance is missing');
      if (provenance.targetStorageKey && provenance.targetStorageKey !== targetStorageKey) {
        throw new Error('Cloudinary private delivery target does not match its provenance');
      }
      const serverUploadMarker = provenance.sourceStorageKey === targetStorageKey && provenance.urls.length === 0;
      if (serverUploadMarker) {
        if (
          !provenance.contentSha256
          || !provenance.contentSize
          || targetBeforeMove.bytes !== provenance.contentSize
          || this.cloudinaryContextSha256(targetBeforeMove.context) !== provenance.contentSha256
        ) throw new Error('Cloudinary server-upload provenance does not match its stored object');
        return targetStorageKey;
      }
      if (provenance.urls.length === 0) throw new Error('Cloudinary private delivery provenance is incomplete');
      if (!provenance.sourceVersion || targetBeforeMove.version !== provenance.sourceVersion) {
        throw new Error('Cloudinary private delivery version does not match its provenance');
      }
      this.validateLegacyProvenanceBinding(provenance, targetStorageKey, targetBeforeMove.version);
      await Promise.all(provenance.urls.map((oldUrl) => this.verifyUrlDenied(oldUrl)));
      return targetStorageKey;
    }

    const sourceBeforeMove = await this.cloudinaryResource(source.resourceType, source.deliveryType, source.publicId);
    let checkpointed = provenance;
    if (checkpointed && checkpointed.sourceStorageKey !== storageKey) {
      throw new Error('Cloudinary private delivery provenance does not match its source');
    }
    if (checkpointed?.targetStorageKey && checkpointed.targetStorageKey !== targetStorageKey) {
      throw new Error('Cloudinary private delivery target does not match its provenance');
    }
    if (!checkpointed?.uploadSignatureExpiresAt || Date.parse(checkpointed.uploadSignatureExpiresAt) >= Date.now()) {
      throw new Error('Cloudinary upload signature is active or its expiry is unknown');
    }
    if (sourceBeforeMove) {
      if (checkpointed?.sourceVersion !== undefined && sourceBeforeMove.version !== checkpointed.sourceVersion) {
        throw new Error('Cloudinary source version changed after its provenance checkpoint');
      }
      const resourceVersion = sourceBeforeMove.version;
      if (!resourceVersion || !Number.isSafeInteger(resourceVersion)) {
        throw new Error('Cloudinary source version could not be captured');
      }
      const oldUrls = new Set(checkpointed?.urls || []);
      if (sourceBeforeMove.secure_url) oldUrls.add(sourceBeforeMove.secure_url);
      if (resourceVersion) {
        oldUrls.add(cloudinary.url(source.publicId, {
          secure: true,
          resource_type: source.resourceType,
          type: source.deliveryType,
          version: resourceVersion,
        }));
        oldUrls.add(cloudinary.url(source.publicId, {
          secure: true,
          resource_type: source.resourceType,
          type: source.deliveryType,
          sign_url: true,
          version: resourceVersion,
        }));
      }
      if (oldUrls.size === 0) throw new Error('Cloudinary source capability could not be captured');
      const nextProvenance: PrivateDeliveryProvenance = {
        sourceStorageKey: storageKey,
        targetStorageKey,
        urls: [...oldUrls],
        sourceVersion: resourceVersion,
        uploadSignatureExpiresAt: checkpointed.uploadSignatureExpiresAt,
        ...(checkpointed.uploadSignatureExpiryBasis ? { uploadSignatureExpiryBasis: checkpointed.uploadSignatureExpiryBasis } : {}),
      };
      const changed = !checkpointed
        || checkpointed.targetStorageKey !== nextProvenance.targetStorageKey
        || checkpointed.sourceVersion !== nextProvenance.sourceVersion
        || nextProvenance.urls.some((url) => !checkpointed!.urls.includes(url));
      this.validateLegacyProvenanceBinding(nextProvenance, targetStorageKey, resourceVersion);
      if (changed) {
        if (!checkpoint) throw new Error('Cloudinary private delivery provenance checkpoint is unavailable');
        await checkpoint(nextProvenance);
      }
      checkpointed = nextProvenance;

      if (!targetBeforeMove) {
        try {
          await cloudinary.uploader.rename(source.publicId, targetPublicId, {
            resource_type: source.resourceType,
            type: source.deliveryType,
            to_type: 'authenticated',
            overwrite: false,
            invalidate: true,
          });
        } catch {
          // A previous request may have moved the object before its response was lost.
          if (!await this.cloudinaryResourceExists(source.resourceType, 'authenticated', targetPublicId)) {
            throw new Error('Cloudinary private conversion failed');
          }
        }
      } else if (
        !sourceBeforeMove.etag
        || !targetBeforeMove?.etag
        || sourceBeforeMove.etag !== targetBeforeMove.etag
        || sourceBeforeMove.bytes !== targetBeforeMove.bytes
      ) {
        throw new Error('Cloudinary private target conflicts with the source object');
      }
    } else if (
      !checkpointed
      || checkpointed.sourceStorageKey !== storageKey
      || checkpointed.targetStorageKey !== targetStorageKey
      || !checkpointed.sourceVersion
      || !checkpointed.uploadSignatureExpiresAt
      || Date.parse(checkpointed.uploadSignatureExpiresAt) >= Date.now()
      || checkpointed.urls.length === 0
    ) {
      throw new Error('Cloudinary source is missing and trusted provenance is unavailable');
    }

    const target = await this.cloudinaryResource(source.resourceType, 'authenticated', targetPublicId);
    if (!target) {
      throw new Error('Cloudinary private conversion is not confirmed');
    }
    if (checkpointed?.sourceVersion !== undefined && target.version !== checkpointed.sourceVersion) {
      throw new Error('Cloudinary private target version does not match its source');
    }
    if (!checkpointed || checkpointed.targetStorageKey !== targetStorageKey || checkpointed.urls.length === 0 || !checkpointed.uploadSignatureExpiresAt) {
      throw new Error('Cloudinary private delivery provenance is incomplete');
    }
    this.validateLegacyProvenanceBinding(checkpointed, targetStorageKey, target.version!);
    await Promise.all(checkpointed.urls.map((oldUrl) => this.verifyUrlDenied(oldUrl)));
    return targetStorageKey;
  }

  async deleteFile(storageKey: string): Promise<void> {
    const { resourceType, deliveryType, publicId } = this.parseStorageKey(storageKey);

    await cloudinary.uploader.destroy(publicId, {
      resource_type: resourceType,
      type: deliveryType,
      invalidate: true,
    });
  }

  async fileExists(storageKey: string): Promise<boolean> {
    const { resourceType, deliveryType, publicId } = this.parseStorageKey(storageKey);
    return this.cloudinaryResourceExists(resourceType, deliveryType, publicId);
  }
}

export function resolveStorageProvider(): { provider: StorageProvider; activeStorage: ActiveStorage } {
  const cloudinaryUrl = (process.env.CLOUDINARY_URL || '').trim();
  if (cloudinaryUrl) {
    try {
      logger.info('Media storage provider: cloudinary (CLOUDINARY_URL)');
      return {
        provider: new CloudinaryStorageProvider(),
        activeStorage: 'cloudinary',
      };
    } catch {
      logger.error('Cloudinary storage configuration is invalid');
      throw new Error('Cloudinary storage configuration is invalid');
    }
  }

  const provider = (process.env.STORAGE_PROVIDER || 'local').toLowerCase();

  switch (provider) {
    case 's3':
      return {
        provider: new S3StorageProvider(),
        activeStorage: 's3',
      };
    case 'cloudinary':
      throw new Error('STORAGE_PROVIDER=cloudinary requires CLOUDINARY_URL');
    case 'local':
    default:
      return {
        provider: new LocalStorageProvider(),
        activeStorage: 'local',
      };
  }
}

export type { StorageProvider, ActiveStorage };
