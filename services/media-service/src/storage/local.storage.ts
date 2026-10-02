import path from 'path';
import fs from 'fs/promises';
import { createReadStream } from 'node:fs';
import { constants as fsConstants } from 'node:fs';
import { createHash } from 'node:crypto';
import { v4 as uuidv4 } from 'uuid';
import mime from 'mime-types';
import { PrivateUploadConflictError, type PrivateObjectResponse, type PrivateUploadFile, type PrivateUploadTarget, type StorageProvider } from './storage.interface.js';
import { MAX_PRIVATE_MEDIA_BYTES, normalizeByteRange } from './byte-range.js';

const DEFAULT_UPLOAD_DIR = './uploads';

export class InvalidLocalStorageKeyError extends Error {
  constructor() {
    super('Invalid local storage key');
    this.name = 'InvalidLocalStorageKeyError';
  }
}

/**
 * Resolve a storage key below the configured upload root.
 * Storage keys are URL-visible, so never trust them as filesystem paths.
 */
export function resolveLocalStoragePath(uploadDir: string, storageKey: string): string {
  if (!storageKey || storageKey.includes('\0')) {
    throw new InvalidLocalStorageKeyError();
  }

  const portableKey = storageKey.replace(/\\/g, '/');
  const segments = portableKey.split('/');
  if (
    path.posix.isAbsolute(portableKey)
    || path.win32.isAbsolute(storageKey)
    || segments.some((segment) => (
      !segment
      || segment === '.'
      || segment === '..'
      || !/^[A-Za-z0-9._-]+$/.test(segment)
    ))
  ) {
    throw new InvalidLocalStorageKeyError();
  }

  const uploadRoot = path.resolve(uploadDir);
  const resolvedPath = path.resolve(uploadRoot, ...segments);
  const relativePath = path.relative(uploadRoot, resolvedPath);
  if (!relativePath || relativePath.startsWith(`..${path.sep}`) || path.isAbsolute(relativePath)) {
    throw new InvalidLocalStorageKeyError();
  }

  return resolvedPath;
}

/**
 * Storage provider dung file system local cho moi truong dev.
 * Thay vi presigned URL cua S3, provider nay:
 * - Tao URL upload local (POST /api/upload/local/:storageKey)
 * - Luu file vao LOCAL_UPLOAD_DIR
 * - Phuc vu file qua GET /api/media/file/:storageKey
 */
export class LocalStorageProvider implements StorageProvider {
  private uploadDir: string;
  private baseUrl: string;

  constructor() {
    this.uploadDir = process.env.LOCAL_UPLOAD_DIR || DEFAULT_UPLOAD_DIR;
    // Tra URL qua Kong de frontend khong bi van de same-origin voi port service.
    this.baseUrl = (process.env.MEDIA_PUBLIC_BASE_URL || 'http://localhost:8000/media').replace(/\/$/, '');
  }

  async generateUploadUrl(params: {
    filename: string;
    mimeType: string;
    folder: string;
    accessIntent: 'PUBLIC' | 'PRIVATE';
  }): Promise<{ presignedUrl: string; storageKey: string; expiresAt: Date }> {
    if (params.accessIntent !== 'PUBLIC') throw new Error('Private media uploads must pass through Media Service');
    const ext = mime.extension(params.mimeType) || path.extname(params.filename).slice(1) || 'bin';
    const storageNamespace = 'local-public';
    const storageKey = `${storageNamespace}/${params.folder}/${uuidv4()}.${ext}`;

    // Resolve the complete generated key before touching the filesystem.
    const fullPath = this.getAbsolutePath(storageKey);
    await fs.mkdir(path.dirname(fullPath), { recursive: true });

    // Voi local dev, "presigned URL" la endpoint upload local
    const presignedUrl = `${this.baseUrl}/api/upload/local/${encodeURIComponent(storageKey)}`;
    const expiresAt = new Date(Date.now() + 3600 * 1000);

    return { presignedUrl, storageKey, expiresAt };
  }

  async getFileUrl(storageKey: string): Promise<string> {
    if (storageKey.startsWith('local-public/')) {
      return `${this.baseUrl}/public/media/file/${encodeURIComponent(storageKey)}`;
    }
    return `${this.baseUrl}/api/media/file/${encodeURIComponent(storageKey)}`;
  }

  createPrivateStorageKey(target: PrivateUploadTarget): string {
    if (!/^[0-9a-f-]{36}$/i.test(target.mediaAssetId)) throw new Error('Invalid private media ID');
    const folder = target.folder.split('/');
    if (folder.some((segment) => !/^[A-Za-z0-9._-]+$/.test(segment) || segment === '.' || segment === '..')) {
      throw new Error('Invalid private media folder');
    }
    const extension = mime.extension(target.mimeType) || path.extname(target.filename).slice(1).toLowerCase();
    if (!extension) throw new Error('Private media file extension is missing');
    return `local/${folder.join('/')}/nexedu-private/${target.mediaAssetId}.${extension}`;
  }

  async uploadPrivateFile(storageKey: string, upload: PrivateUploadFile): Promise<void> {
    if (!Number.isSafeInteger(upload.size) || upload.size <= 0 || upload.size > MAX_PRIVATE_MEDIA_BYTES) {
      throw new Error('Private media size is invalid');
    }
    if (!/^[a-f0-9]{64}$/i.test(upload.sha256)) throw new Error('Private media checksum is invalid');
    const source = await fs.stat(upload.filePath);
    if (!source.isFile() || source.size !== upload.size) throw new Error('Private upload spool size is invalid');
    const destination = this.getAbsolutePath(storageKey);
    await fs.mkdir(path.dirname(destination), { recursive: true });
    let created = false;
    try {
      await fs.copyFile(upload.filePath, destination, fsConstants.COPYFILE_EXCL);
      created = true;
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'EEXIST') throw new Error('Private local upload failed');
      const existing = await fs.stat(destination).catch(() => null);
      if (!existing?.isFile() || existing.size !== upload.size || await this.fileSha256(destination) !== upload.sha256.toLowerCase()) {
        throw new PrivateUploadConflictError();
      }
    }
    const written = await fs.stat(destination).catch(() => null);
    if (!written?.isFile() || written.size !== upload.size || await this.fileSha256(destination) !== upload.sha256.toLowerCase()) {
      if (created) await fs.unlink(destination).catch(() => undefined);
      throw new Error('Private local upload content verification failed');
    }
  }

  private async fileSha256(filePath: string): Promise<string> {
    const hash = createHash('sha256');
    for await (const chunk of createReadStream(filePath)) hash.update(chunk);
    return hash.digest('hex');
  }

  async getPrivateFile(storageKey: string, range?: string): Promise<PrivateObjectResponse> {
    const fullPath = this.getAbsolutePath(storageKey);
    const file = await fs.stat(fullPath);
    if (!file.isFile() || file.size > MAX_PRIVATE_MEDIA_BYTES) {
      throw new Error('Private media object is unavailable');
    }

    const normalizedRange = normalizeByteRange(range, file.size);
    const selectedRange = normalizedRange?.match(/^bytes=(\d+)-(\d+)$/);
    const start = selectedRange ? Number(selectedRange[1]) : 0;
    const end = selectedRange ? Number(selectedRange[2]) : file.size - 1;
    const contentLength = end - start + 1;
    return {
      statusCode: selectedRange ? 206 : 200,
      body: createReadStream(fullPath, selectedRange ? { start, end } : undefined),
      contentLength,
      contentRange: selectedRange ? `bytes ${start}-${end}/${file.size}` : undefined,
    };
  }

  async ensurePrivateDelivery(storageKey: string): Promise<string> {
    this.getAbsolutePath(storageKey);
    if (!await this.fileExists(storageKey)) throw new Error('Private local media object is unavailable');
    return storageKey;
  }

  async deleteFile(storageKey: string): Promise<void> {
    const fullPath = this.getAbsolutePath(storageKey);
    try {
      await fs.unlink(fullPath);
    } catch (err: unknown) {
      // Bo qua neu file khong ton tai
      if ((err as NodeJS.ErrnoException).code !== 'ENOENT') throw err;
    }
  }

  async fileExists(storageKey: string): Promise<boolean> {
    const fullPath = this.getAbsolutePath(storageKey);
    try {
      await fs.access(fullPath);
      return true;
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'ENOENT') return false;
      throw new Error('Local media verification is unavailable');
    }
  }

  /** Lay duong dan tuyet doi toi file (cho local serve) */
  getAbsolutePath(storageKey: string): string {
    const localKey = storageKey.startsWith('local-public/')
      ? storageKey.slice('local-public/'.length)
      : storageKey.startsWith('local/')
        ? storageKey.slice('local/'.length)
        : storageKey;
    return resolveLocalStoragePath(this.uploadDir, localKey);
  }
}
