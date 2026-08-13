import path from 'path';
import fs from 'fs/promises';
import { v4 as uuidv4 } from 'uuid';
import mime from 'mime-types';
import type { StorageProvider } from './storage.interface.js';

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
  }): Promise<{ presignedUrl: string; storageKey: string; expiresAt: Date }> {
    const ext = mime.extension(params.mimeType) || path.extname(params.filename).slice(1) || 'bin';
    const storageKey = `${params.folder}/${uuidv4()}.${ext}`;

    // Resolve the complete generated key before touching the filesystem.
    const fullPath = this.getAbsolutePath(storageKey);
    await fs.mkdir(path.dirname(fullPath), { recursive: true });

    // Voi local dev, "presigned URL" la endpoint upload local
    const presignedUrl = `${this.baseUrl}/api/upload/local/${encodeURIComponent(storageKey)}`;
    const expiresAt = new Date(Date.now() + 3600 * 1000);

    return { presignedUrl, storageKey, expiresAt };
  }

  async getFileUrl(storageKey: string): Promise<string> {
    return `${this.baseUrl}/api/media/file/${encodeURIComponent(storageKey)}`;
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
    } catch {
      return false;
    }
  }

  /** Lay duong dan tuyet doi toi file (cho local serve) */
  getAbsolutePath(storageKey: string): string {
    return resolveLocalStoragePath(this.uploadDir, storageKey);
  }
}
