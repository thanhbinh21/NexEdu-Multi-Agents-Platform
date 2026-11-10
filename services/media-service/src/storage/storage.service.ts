import { Injectable } from '@nestjs/common';
import { StorageProvider } from './storage.interface.js';
import { LocalStorageProvider } from './local.storage.js';
import { ActiveStorage, resolveStorageProvider } from './index.js';
import { CloudinaryStorageProvider } from './cloudinary-storage.provider.js';
import { S3StorageProvider } from './s3.storage.js';

@Injectable()
export class StorageService {
  private provider: StorageProvider;
  private activeStorage: ActiveStorage;
  private readonly providers = new Map<ActiveStorage, StorageProvider>();

  constructor() {
    const { provider, activeStorage } = resolveStorageProvider();
    this.provider = provider;
    this.activeStorage = activeStorage;
    this.providers.set(activeStorage, provider);
  }

  getProvider(): StorageProvider {
    return this.provider;
  }

  getProviderForStorageKey(storageKey: string): StorageProvider {
    if (storageKey.startsWith('external/')) {
      throw new Error('External media is not stored by Media Service');
    }
    const storage = storageKey.startsWith('cloudinary/')
      ? 'cloudinary'
      : storageKey.startsWith('local-public/') || storageKey.startsWith('local/')
        ? 'local'
        : storageKey.startsWith('s3-public/') || storageKey.startsWith('s3/')
          ? 's3'
          : this.activeStorage;
    const existing = this.providers.get(storage);
    if (existing) return existing;

    const provider = storage === 'cloudinary'
      ? new CloudinaryStorageProvider()
      : storage === 's3'
        ? new S3StorageProvider()
        : new LocalStorageProvider();
    this.providers.set(storage, provider);
    return provider;
  }

  getLocalAbsolutePath(storageKey: string): string {
    const provider = this.getProviderForStorageKey(storageKey);
    if (!(provider instanceof LocalStorageProvider)) throw new Error('Local media storage is unavailable');
    return provider.getAbsolutePath(storageKey);
  }

  getActiveProvider(): ActiveStorage {
    return this.activeStorage;
  }

  shouldEnableLocalRoutes(): boolean {
    return this.activeStorage === 'local';
  }

}
