import { beforeEach, describe, expect, it, vi } from 'vitest';
import { StorageService } from '../../src/storage/storage.service.js';
import { LocalStorageProvider } from '../../src/storage/local.storage.js';

// Mock resolveStorageProvider
vi.mock('../../src/storage/index.js', () => {
  return {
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

  beforeEach(() => {
    vi.clearAllMocks();
    // Clear process.env settings we modify
    delete process.env.STORAGE_PROVIDER;
    delete process.env.CLOUDINARY_URL;
  });

  it('should initialize with provider resolved from resolveStorageProvider', async () => {
    storageService = new StorageService();
    expect(storageService.getProvider()).toEqual({ name: 'mock-provider' });
    expect(storageService.getActiveProvider()).toBe('s3');
  });

  it('should fallback to local provider on forceLocalFallback', async () => {
    storageService = new StorageService();
    const fallbackProvider = storageService.forceLocalFallback(new Error('S3 fail'));

    expect(fallbackProvider).toBeInstanceOf(LocalStorageProvider);
    expect(storageService.getActiveProvider()).toBe('local');
    expect(storageService.getProvider()).toBeInstanceOf(LocalStorageProvider);
  });

  describe('shouldEnableLocalRoutes', () => {
    it('should return false when the active provider is not local', () => {
      storageService = new StorageService();
      expect(storageService.shouldEnableLocalRoutes()).toBe(false);
    });

    it('should return true after switching to the local fallback', () => {
      storageService = new StorageService();
      storageService.forceLocalFallback(new Error('remote storage unavailable'));
      expect(storageService.shouldEnableLocalRoutes()).toBe(true);
    });
  });
});
