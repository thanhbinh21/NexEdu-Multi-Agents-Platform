import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const {
  cloudinary,
  apiResource,
  rename,
  sourceSecureUrl,
  setTargetExists,
} = vi.hoisted(() => {
  let targetExists = false;
  const sourceSecureUrl = 'https://res.cloudinary.com/test-cloud/video/authenticated/s--provider-token--/v41/courses/c1/lesson.mp4';
  const targetSecureUrl = 'https://res.cloudinary.com/test-cloud/video/authenticated/s--target-token--/v41/nexedu-private/media-1';
  const apiResource = vi.fn(async (publicId: string, options: { resource_type: string; type: string }) => {
    if (publicId === 'nexedu-private/media-1' && options.type === 'authenticated' && targetExists) {
      return { public_id: publicId, resource_type: options.resource_type, type: options.type, version: 41, secure_url: targetSecureUrl };
    }
    if (publicId === 'courses/c1/lesson.mp4' && options.type === 'authenticated') {
      return { public_id: publicId, resource_type: options.resource_type, type: options.type, version: 41, secure_url: sourceSecureUrl };
    }
    const error = new Error('not found') as Error & { error: { http_code: number } };
    error.error = { http_code: 404 };
    throw error;
  });
  const rename = vi.fn(async () => {
    targetExists = true;
    return { public_id: 'nexedu-private/media-1', type: 'authenticated' };
  });
  const url = vi.fn((publicId: string, options: { resource_type: string; type: string; sign_url?: boolean; version?: number }) => {
    const signature = options.sign_url ? 's--generated-signature--/' : '';
    const version = options.version ? `v${options.version}/` : '';
    return `https://res.cloudinary.com/test-cloud/${options.resource_type}/${options.type}/${signature}${version}${publicId}`;
  });
  return {
    sourceSecureUrl,
    setTargetExists(value: boolean) { targetExists = value; },
    cloudinary: {
      config: vi.fn(),
      api: { resource: apiResource },
      uploader: { rename },
      utils: { api_sign_request: vi.fn(() => 'upload-signature') },
      url,
    },
    apiResource,
    rename,
  };
});

vi.mock('cloudinary', () => ({ v2: cloudinary }));
vi.mock('@lms/logger', () => ({ logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn() } }));

import { CloudinaryStorageProvider } from '../../src/storage/index.js';

describe('CloudinaryStorageProvider private upload finalization', () => {
  const priorCloudinaryUrl = process.env.CLOUDINARY_URL;

  beforeEach(() => {
    process.env.CLOUDINARY_URL = 'cloudinary://test-key:test-secret@test-cloud';
    vi.clearAllMocks();
    setTargetExists(false);
    vi.stubGlobal('fetch', vi.fn(async () => new Response(null, { status: 404 })));
  });

  afterEach(() => {
    if (priorCloudinaryUrl === undefined) delete process.env.CLOUDINARY_URL;
    else process.env.CLOUDINARY_URL = priorCloudinaryUrl;
    vi.unstubAllGlobals();
  });

  it('moves an authenticated direct-upload URL to the MediaAsset ID and verifies the exact provider-returned URL is denied', async () => {
    const provider = new CloudinaryStorageProvider();
    const sourceStorageKey = 'cloudinary/video/authenticated/courses/c1/lesson.mp4';
    const checkpoint = vi.fn().mockResolvedValue(undefined);
    const finalStorageKey = await provider.ensurePrivateDelivery(
      sourceStorageKey,
      'media-1',
      {
        sourceStorageKey,
        urls: [],
        uploadSignatureExpiresAt: new Date(Date.now() - 60_000).toISOString(),
        uploadSignatureExpiryBasis: 'OPERATOR_RETAINED_EVIDENCE',
      },
      checkpoint,
    );

    expect(finalStorageKey).toBe('cloudinary/video/authenticated/nexedu-private/media-1');
    expect(rename).toHaveBeenCalledWith(
      'courses/c1/lesson.mp4',
      'nexedu-private/media-1',
      expect.objectContaining({ resource_type: 'video', type: 'authenticated', to_type: 'authenticated', invalidate: true }),
    );
    expect(fetch).toHaveBeenCalledWith(
      sourceSecureUrl,
      expect.objectContaining({ method: 'GET', headers: { Range: 'bytes=0-0' } }),
    );
    expect(checkpoint).toHaveBeenCalledWith(expect.objectContaining({
      sourceStorageKey,
      targetStorageKey: finalStorageKey,
      sourceVersion: 41,
      urls: expect.arrayContaining([sourceSecureUrl]),
    }));
  });

  it('fails closed promptly when any old capability still returns media bytes', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response(new Uint8Array([1]), { status: 206 })));
    const provider = new CloudinaryStorageProvider();

    const sourceStorageKey = 'cloudinary/video/authenticated/courses/c1/lesson.mp4';
    await expect(provider.ensurePrivateDelivery(
      sourceStorageKey,
      'media-1',
      {
        sourceStorageKey,
        urls: [],
        uploadSignatureExpiresAt: new Date(Date.now() - 60_000).toISOString(),
        uploadSignatureExpiryBasis: 'OPERATOR_RETAINED_EVIDENCE',
      },
      vi.fn().mockResolvedValue(undefined),
    )).rejects.toThrow('Legacy Cloudinary URL remains publicly accessible');

    expect(fetch).toHaveBeenCalledTimes(3);
    expect(fetch).toHaveBeenCalledWith(
      sourceSecureUrl,
      expect.objectContaining({ method: 'GET', headers: { Range: 'bytes=0-0' } }),
    );
  });

  it.each([
    ['wrong version', 'https://res.cloudinary.com/test-cloud/video/authenticated/v42/courses/c1/lesson.mp4'],
    ['wrong source', 'https://res.cloudinary.com/test-cloud/video/authenticated/v41/courses/c2/lesson.mp4'],
    ['wrong resource type', 'https://res.cloudinary.com/test-cloud/image/authenticated/v41/courses/c1/lesson.mp4'],
  ])('rejects a retained URL with %s before testing delivery denial', async (_case, oldUrl) => {
    setTargetExists(true);
    const provider = new CloudinaryStorageProvider();
    const sourceStorageKey = 'cloudinary/video/authenticated/courses/c1/lesson.mp4';
    const targetStorageKey = 'cloudinary/video/authenticated/nexedu-private/media-1';

    await expect(provider.ensurePrivateDelivery(targetStorageKey, 'media-1', {
      sourceStorageKey,
      targetStorageKey,
      sourceVersion: 41,
      urls: [oldUrl],
      uploadSignatureExpiresAt: new Date(Date.now() - 60_000).toISOString(),
      uploadSignatureExpiryBasis: 'OPERATOR_RETAINED_EVIDENCE',
    })).rejects.toThrow('Cloudinary URL does not match its retained source and version');
    expect(fetch).not.toHaveBeenCalled();
  });

  it('retains the provider analytics query while verifying the canonical legacy capability', async () => {
    setTargetExists(true);
    const provider = new CloudinaryStorageProvider();
    const sourceStorageKey = 'cloudinary/video/authenticated/courses/c1/lesson.mp4';
    const targetStorageKey = 'cloudinary/video/authenticated/nexedu-private/media-1';
    const oldUrl = 'https://res.cloudinary.com/test-cloud/video/authenticated/v41/courses/c1/lesson.mp4?_a=ABC_1-2';

    await expect(provider.ensurePrivateDelivery(targetStorageKey, 'media-1', {
      sourceStorageKey,
      targetStorageKey,
      sourceVersion: 41,
      urls: [oldUrl],
      uploadSignatureExpiresAt: new Date(Date.now() - 60_000).toISOString(),
      uploadSignatureExpiryBasis: 'OPERATOR_RETAINED_EVIDENCE',
    })).resolves.toBe(targetStorageKey);

    expect(fetch).toHaveBeenCalledWith(oldUrl, expect.objectContaining({ method: 'GET' }));
  });

  it.each([
    ['an unknown parameter', '?token=invalid'],
    ['duplicate analytics parameters', '?_a=ABC&_a=DEF'],
    ['an encoded analytics value', '?_a=%41BC'],
    ['an empty trailing query segment', '?_a=ABC&'],
  ])('rejects a legacy provider URL with %s', async (_case, search) => {
    setTargetExists(true);
    const provider = new CloudinaryStorageProvider();
    const sourceStorageKey = 'cloudinary/video/authenticated/courses/c1/lesson.mp4';
    const targetStorageKey = 'cloudinary/video/authenticated/nexedu-private/media-1';
    const oldUrl = `https://res.cloudinary.com/test-cloud/video/authenticated/v41/courses/c1/lesson.mp4${search}`;

    await expect(provider.ensurePrivateDelivery(targetStorageKey, 'media-1', {
      sourceStorageKey,
      targetStorageKey,
      sourceVersion: 41,
      urls: [oldUrl],
      uploadSignatureExpiresAt: new Date(Date.now() - 60_000).toISOString(),
      uploadSignatureExpiryBasis: 'OPERATOR_RETAINED_EVIDENCE',
    })).rejects.toThrow('Legacy Cloudinary URL origin is not verified');
    expect(fetch).not.toHaveBeenCalled();
  });
});
