import { S3Client, PutObjectCommand, GetObjectCommand, DeleteObjectCommand, HeadObjectCommand } from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { v4 as uuidv4 } from 'uuid';
import path from 'path';
import { stat } from 'node:fs/promises';
import { createReadStream } from 'node:fs';
import mime from 'mime-types';
import { PrivateUploadConflictError, type PrivateObjectResponse, type PrivateUploadFile, type PrivateUploadTarget, type StorageProvider } from './storage.interface.js';
import { MAX_PRIVATE_MEDIA_BYTES } from './byte-range.js';

/**
 * AWS S3 storage provider cho moi truong production.
 * Dung presigned URLs de client upload truc tiep len S3
 * ma khong can truyen file bytes qua media-service.
 * Yeu cau env: AWS_ACCESS_KEY_ID, AWS_SECRET_ACCESS_KEY, AWS_REGION, S3_BUCKET
 */
export class S3StorageProvider implements StorageProvider {
  private client: S3Client;
  private bucket: string;
  private region: string;
  private presignedExpiry: number; // seconds

  constructor() {
    this.region = process.env.AWS_REGION || 'ap-southeast-1';
    this.bucket = process.env.S3_BUCKET || 'lms-media-bucket';
    this.presignedExpiry = Number(process.env.S3_PRESIGNED_EXPIRY) || 3600;

    this.client = new S3Client({
      region: this.region,
      credentials: {
        accessKeyId: process.env.AWS_ACCESS_KEY_ID || '',
        secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY || '',
      },
    });
  }

  async generateUploadUrl(params: {
    filename: string;
    mimeType: string;
    folder: string;
    accessIntent: 'PUBLIC' | 'PRIVATE';
  }): Promise<{ presignedUrl: string; storageKey: string; expiresAt: Date }> {
    if (params.accessIntent !== 'PUBLIC') throw new Error('Private media uploads must pass through Media Service');
    this.publicObjectUrl('s3-public/example');
    const ext = mime.extension(params.mimeType) || path.extname(params.filename).slice(1) || 'bin';
    const storageKey = `s3-public/${params.folder}/${uuidv4()}.${ext}`;

    const command = new PutObjectCommand({
      Bucket: this.bucket,
      Key: storageKey,
      ContentType: params.mimeType,
    });

    const presignedUrl = await getSignedUrl(this.client, command, {
      expiresIn: this.presignedExpiry,
    });

    const expiresAt = new Date(Date.now() + this.presignedExpiry * 1000);

    return { presignedUrl, storageKey, expiresAt };
  }

  async getFileUrl(storageKey: string): Promise<string> {
    if (storageKey.startsWith('s3-public/')) return this.publicObjectUrl(storageKey);
    throw new Error('Private S3 objects must be streamed through Media Service');
  }

  createPrivateStorageKey(target: PrivateUploadTarget): string {
    if (!/^[0-9a-f-]{36}$/i.test(target.mediaAssetId)) throw new Error('Invalid private media ID');
    const folder = target.folder.split('/');
    if (folder.some((segment) => !/^[A-Za-z0-9._-]+$/.test(segment) || segment === '.' || segment === '..')) {
      throw new Error('Invalid private media folder');
    }
    const extension = mime.extension(target.mimeType) || path.extname(target.filename).slice(1).toLowerCase();
    if (!extension) throw new Error('Private media file extension is missing');
    return `s3/${folder.join('/')}/nexedu-private/${target.mediaAssetId}.${extension}`;
  }

  async uploadPrivateFile(storageKey: string, upload: PrivateUploadFile): Promise<void> {
    if (process.env.S3_PRIVATE_BUCKET_CONFIRMED !== 'true') throw new Error('Private S3 origin is not confirmed');
    if (!Number.isSafeInteger(upload.size) || upload.size <= 0 || upload.size > MAX_PRIVATE_MEDIA_BYTES) {
      throw new Error('Private media size is invalid');
    }
    if (!/^[a-f0-9]{64}$/i.test(upload.sha256)) throw new Error('Private media checksum is invalid');
    const source = await stat(upload.filePath);
    if (!source.isFile() || source.size !== upload.size) throw new Error('Private upload spool size is invalid');

    try {
      await this.client.send(new PutObjectCommand({
        Bucket: this.bucket,
        Key: storageKey,
        Body: createReadStream(upload.filePath),
        ContentLength: upload.size,
        ContentType: upload.mimeType,
        Metadata: { 'nexedu-sha256': upload.sha256.toLowerCase() },
        IfNoneMatch: '*',
      }));
      return;
    } catch {
      // A retried request may find the first immutable write already committed.
      // Accept only the same declared size and MIME type; never overwrite it.
      const existing = await this.client.send(new HeadObjectCommand({ Bucket: this.bucket, Key: storageKey })).catch(() => null);
      if (!existing) throw new Error('Private S3 upload could not be verified');
      if (
        existing.ContentLength === upload.size
        && existing.ContentType?.toLowerCase() === upload.mimeType.toLowerCase()
        && existing.Metadata?.['nexedu-sha256']?.toLowerCase() === upload.sha256.toLowerCase()
      ) return;
      throw new PrivateUploadConflictError();
    }
  }

  private publicObjectUrl(storageKey: string): string {
    const baseUrl = (process.env.S3_PUBLIC_BASE_URL || '').trim();
    if (!baseUrl || !storageKey.startsWith('s3-public/')) {
      throw new Error('S3 public delivery is not configured');
    }
    let parsed: URL;
    try {
      parsed = new URL(baseUrl);
    } catch {
      throw new Error('S3_PUBLIC_BASE_URL is invalid');
    }
    if (parsed.protocol !== 'https:' || parsed.username || parsed.password || parsed.search || parsed.hash) {
      throw new Error('S3_PUBLIC_BASE_URL must be an HTTPS origin or path');
    }
    const objectPath = storageKey.slice('s3-public/'.length).split('/').map(encodeURIComponent).join('/');
    return `${parsed.toString().replace(/\/$/, '')}/${objectPath}`;
  }

  async getPrivateFile(storageKey: string, range?: string): Promise<PrivateObjectResponse> {
    if (storageKey.startsWith('s3-public/')) {
      throw new Error('Public S3 objects do not use the private Media stream');
    }
    if (process.env.S3_PRIVATE_BUCKET_CONFIRMED !== 'true') {
      throw new Error('Private S3 origin is not confirmed');
    }
    const response = await this.client.send(new GetObjectCommand({
      Bucket: this.bucket,
      Key: storageKey,
      ...(range ? { Range: range } : {}),
    }));
    if (!response.Body || (response.ContentLength ?? 0) > MAX_PRIVATE_MEDIA_BYTES) {
      throw new Error('Private S3 object is unavailable');
    }
    const statusCode = response.ContentRange ? 206 : 200;
    if ((range && statusCode !== 206) || (!range && statusCode !== 200)) {
      throw new Error('Private S3 range response is invalid');
    }
    return {
      statusCode,
      body: response.Body as unknown as import('node:stream').Readable,
      contentType: response.ContentType || undefined,
      contentLength: response.ContentLength,
      contentRange: response.ContentRange,
      etag: response.ETag,
      lastModified: response.LastModified,
    };
  }

  async ensurePrivateDelivery(storageKey: string): Promise<string> {
    if (storageKey.startsWith('s3-public/')) {
      throw new Error('Public S3 objects cannot be converted as private Media objects');
    }
    if (process.env.S3_PRIVATE_BUCKET_CONFIRMED !== 'true') {
      throw new Error('Private S3 origin is not confirmed');
    }
    if (!await this.fileExists(storageKey)) throw new Error('Private S3 object is unavailable');
    return storageKey;
  }

  async deleteFile(storageKey: string): Promise<void> {
    const command = new DeleteObjectCommand({
      Bucket: this.bucket,
      Key: storageKey,
    });
    await this.client.send(command);
  }

  async fileExists(storageKey: string): Promise<boolean> {
    try {
      const command = new HeadObjectCommand({
        Bucket: this.bucket,
        Key: storageKey,
      });
      await this.client.send(command);
      return true;
    } catch (error) {
      const details = error as { name?: string; $metadata?: { httpStatusCode?: number } };
      if (details.$metadata?.httpStatusCode === 404 || ['NotFound', 'NoSuchKey'].includes(details.name || '')) return false;
      throw new Error('S3 media verification is unavailable');
    }
  }
}
