/**
 * Storage factory chooses the provider configured for this service.
 */
import { LocalStorageProvider } from './local.storage.js';
import { S3StorageProvider } from './s3.storage.js';
import { CloudinaryStorageProvider } from './cloudinary-storage.provider.js';
import type { StorageProvider } from './storage.interface.js';
import { logger } from '@lms/logger';

export { CloudinaryStorageProvider };

type ActiveStorage = 'local' | 's3' | 'cloudinary';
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
