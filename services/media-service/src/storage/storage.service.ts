import { Injectable } from '@nestjs/common';
import { logger } from '@lms/logger';
import { StorageProvider } from './storage.interface.js';
import { LocalStorageProvider } from './local.storage.js';
import { ActiveStorage, resolveStorageProvider } from './index.js';

@Injectable()
export class StorageService {
  private provider: StorageProvider;
  private activeStorage: ActiveStorage;

  constructor() {
    const { provider, activeStorage } = resolveStorageProvider();
    this.provider = provider;
    this.activeStorage = activeStorage;
  }

  getProvider(): StorageProvider {
    return this.provider;
  }

  getActiveProvider(): ActiveStorage {
    return this.activeStorage;
  }

  shouldEnableLocalRoutes(): boolean {
    const configuredProvider = (process.env.STORAGE_PROVIDER || 'local').toLowerCase();
    const hasCloudinaryUrl = Boolean((process.env.CLOUDINARY_URL || '').trim());
    return configuredProvider === 'local' || configuredProvider === 'cloudinary' || hasCloudinaryUrl;
  }

  forceLocalFallback(err: unknown): StorageProvider {
    this.activeStorage = 'local';
    this.provider = new LocalStorageProvider();
    logger.warn({ err }, 'Media storage switched to local fallback');
    return this.provider;
  }
}
