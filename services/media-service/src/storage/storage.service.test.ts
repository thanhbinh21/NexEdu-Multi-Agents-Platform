import { beforeEach, describe, expect, it, vi } from 'vitest';
import { StorageService } from './storage.service.js';
import { LocalStorageProvider } from './local.storage.js';

// Mock resolveStorageProvider
vi.mock('./index.js', () => {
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
    it('should return true if STORAGE_PROVIDER is local', () => {
      process.env.STORAGE_PROVIDER = 'local';
      storageService = new StorageService();
      expect(storageService.shouldEnableLocalRoutes()).toBe(true);
    });

    it('should return true if STORAGE_PROVIDER is cloudinary', () => {
      process.env.STORAGE_PROVIDER = 'cloudinary';
      storageService = new StorageService();
      expect(storageService.shouldEnableLocalRoutes()).toBe(true);
    });

    it('should return true if CLOUDINARY_URL is present', () => {
      process.env.CLOUDINARY_URL = 'cloudinary://1234:5678@cloudname';
      storageService = new StorageService();
      expect(storageService.shouldEnableLocalRoutes()).toBe(true);
    });

    it('should return false if STORAGE_PROVIDER is s3 and no CLOUDINARY_URL is present', () => {
      process.env.STORAGE_PROVIDER = 's3';
      storageService = new StorageService();
      expect(storageService.shouldEnableLocalRoutes()).toBe(false);
    });
  });
});
