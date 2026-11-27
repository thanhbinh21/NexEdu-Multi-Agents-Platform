import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { StorageService } from '../../src/storage/storage.service.js';
import { LocalStorageProvider } from '../../src/storage/local.storage.js';

// Mock resolveStorageProvider
vi.mock('../../src/storage/index.js', () => {
  return {
    CloudinaryStorageProvider: class { name = 'mock-cloudinary'; },
    resolveStorageProvider: vi.fn(() => ({
      provider: { name: 'mock-provider' },
      activeStorage: 's3',
    })),
  };
});

// Mock logger
vi.mock('@lms/logger', () => {
  return {
    logger: {
      warn: vi.fn(),
      info: vi.fn(),
      error: vi.fn(),
    },
  };
});

describe('StorageService', () => {
  let storageService: StorageService;
  let originalStorageProvider: string | undefined;
  let originalCloudinaryUrl: string | undefined;

  beforeEach(() => {
    originalStorageProvider = process.env.STORAGE_PROVIDER;
    originalCloudinaryUrl = process.env.CLOUDINARY_URL;
    vi.clearAllMocks();
    // Clear process.env settings we modify
    delete process.env.STORAGE_PROVIDER;
    delete process.env.CLOUDINARY_URL;
  });

  afterEach(() => {
    if (originalStorageProvider === undefined) delete process.env.STORAGE_PROVIDER;
    else process.env.STORAGE_PROVIDER = originalStorageProvider;
    if (originalCloudinaryUrl === undefined) delete process.env.CLOUDINARY_URL;
    else process.env.CLOUDINARY_URL = originalCloudinaryUrl;
    expect(process.env.STORAGE_PROVIDER === originalStorageProvider).toBe(true);
    expect(process.env.CLOUDINARY_URL === originalCloudinaryUrl).toBe(true);
  });

  it('should initialize with provider resolved from resolveStorageProvider', async () => {
    storageService = new StorageService();
    expect(storageService.getProvider()).toEqual({ name: 'mock-provider' });
    expect(storageService.getActiveProvider()).toBe('s3');
  });

  it('routes new local storage keys to the local provider without changing the configured provider', async () => {
    storageService = new StorageService();
    const localProvider = storageService.getProviderForStorageKey('local/courses/course-1/asset.mp4');

    expect(localProvider).toBeInstanceOf(LocalStorageProvider);
    expect(storageService.getActiveProvider()).toBe('s3');
    expect(storageService.getProvider()).toEqual({ name: 'mock-provider' });
  });

  describe('shouldEnableLocalRoutes', () => {
    it('should return false when the active provider is not local', () => {
      storageService = new StorageService();
      expect(storageService.shouldEnableLocalRoutes()).toBe(false);
    });

    it('should remain disabled when an old local key is addressed under another configured provider', () => {
      storageService = new StorageService();
      storageService.getProviderForStorageKey('local/courses/course-1/asset.mp4');
      expect(storageService.shouldEnableLocalRoutes()).toBe(false);
    });
  });
});
