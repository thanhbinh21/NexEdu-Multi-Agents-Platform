import { generateKeyPairSync, verify } from 'node:crypto';
import { Readable } from 'node:stream';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { MuxPlaybackService, signMuxToken } from '../../src/media/mux-playback.service.js';
import { parsePrivateDeliveryProvenance } from '../../src/storage/storage.interface.js';

function decodePart(value: string) {
  return JSON.parse(Buffer.from(value, 'base64url').toString('utf8')) as Record<string, unknown>;
}

describe('Mux signed playback', () => {
  afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); vi.unstubAllEnvs(); });
  it('bounds video provisioning and playback lookups independently and releases slots after provider failure', async () => {
    const service = new MuxPlaybackService();
    vi.spyOn(service as any, 'config').mockReturnValue({ tokenId: 'test', tokenSecret: 'test' });
    let release!: () => void;
    const blocked = new Promise<void>(resolve => { release = resolve; });
    vi.stubGlobal('fetch', async () => { await blocked; throw new Error('Synthetic provider failure'); });
    const resolveInput = { mediaId: 'media-1', state: { status: 'PROCESSING' as const, assetId: 'asset_id_12345678' }, checkpoint: async () => {} };
    const lookups = Array.from({ length: 2 }, () => service.resolveReady(resolveInput).catch(() => null));
    const provisionInput = { mediaId: 'media-1', source: async () => Readable.from(['video']), size: 5, mimeType: 'video/mp4', checkpoint: async () => { await blocked; } };
    const provision = service.provision(provisionInput).catch(() => null);
    const extraLookup = service.resolveReady(resolveInput).catch(error => error.message);
    const extraProvision = service.provision(provisionInput).catch(error => error.message);
    try {
      const probe = (work: Promise<unknown>) => Promise.race([work, new Promise(resolve => setTimeout(() => resolve('NOT_REJECTED'), 50))]);
      expect(await probe(extraLookup)).toBe('Signed playback is busy');
      expect(await probe(extraProvision)).toBe('Signed playback is busy');
    } finally {
      release(); await Promise.allSettled([...lookups, provision, extraLookup, extraProvision]);
    }
    await expect(service.resolveReady({ ...resolveInput, state: undefined })).resolves.toBeNull();
    await expect(service.provision({ ...provisionInput, state: { status: 'READY' } })).resolves.toEqual({ status: 'READY' });
  });
  it('signs JWT claims for one playback ID without embedding account identity', () => {
    const { privateKey, publicKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
    const privatePem = privateKey.export({ type: 'pkcs8', format: 'pem' }).toString();
    const token = signMuxToken({
      playbackId: 'playback_id_12345678', audience: 'v', expiresAt: 1_900_000_000,
      keyId: 'signing_key_12345678', privateKey: privatePem,
      playbackRestrictionId: 'restriction_id_12345678',
    });
    const [header, payload, signature] = token.split('.');

    expect(decodePart(header)).toEqual({ alg: 'RS256', typ: 'JWT', kid: 'signing_key_12345678' });
    expect(decodePart(payload)).toEqual({
      sub: 'playback_id_12345678', aud: 'v', exp: 1_900_000_000,
      playback_restriction_id: 'restriction_id_12345678',
    });
    expect(verify('RSA-SHA256', Buffer.from(`${header}.${payload}`), publicKey, Buffer.from(signature, 'base64url'))).toBe(true);
    expect(token).not.toContain('learner@example.test');
  });

  it('issues signed-only asset policy and uses a stable non-PII account watermark', async () => {
    const { privateKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
    vi.stubEnv('MUX_TOKEN_ID', 'mux-test-id');
    vi.stubEnv('MUX_TOKEN_SECRET', 'mux-test-secret');
    vi.stubEnv('MUX_PLAYBACK_RESTRICTION_ID', 'restriction_id_12345678');
    vi.stubEnv('MUX_SIGNING_KEY_ID', 'signing_key_12345678');
    vi.stubEnv('MUX_SIGNING_PRIVATE_KEY_BASE64', Buffer.from(privateKey.export({ type: 'pkcs8', format: 'pem' }).toString()).toString('base64'));
    vi.stubEnv('MEDIA_WATERMARK_SECRET_BASE64', Buffer.alloc(32, 7).toString('base64'));
    vi.stubEnv('MUX_UPLOAD_URL_ENCRYPTION_KEY_BASE64', Buffer.alloc(32, 9).toString('base64'));

    const fetchMock = vi.fn()
      .mockResolvedValueOnce(new Response(JSON.stringify({ data: {
        id: 'upload_id_12345678',
        url: 'https://upload.storage.googleapis.com/signed/upload',
      } }), { status: 201 }))
      .mockResolvedValueOnce(new Response('', { status: 200 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ data: { status: 'asset_created', asset_id: 'asset_id_12345678' } }), { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);
    const service = new MuxPlaybackService();
    const checkpoints: unknown[] = [];
    const readyState = await service.provision({
      mediaId: 'media-1', source: async () => Readable.from([Buffer.from('video')]), size: 5, mimeType: 'video/mp4',
      checkpoint: async (state) => { checkpoints.push(state); },
    });
    const credentials = service.issueCredentials({
      playbackId: 'playback_id_12345678', durationSeconds: 60, viewerId: 'learner-123',
    });

    expect(fetchMock).toHaveBeenCalledTimes(3);
    expect(JSON.parse(String(fetchMock.mock.calls[0][1].body))).toEqual({
      timeout: 3600,
      new_asset_settings: {
        playback_policies: ['signed'],
        video_quality: 'plus',
        passthrough: 'media-1',
        master_access: 'none',
      },
    });
    expect(readyState).toEqual({ status: 'PROCESSING', uploadId: 'upload_id_12345678', assetId: 'asset_id_12345678' });
    expect(checkpoints).toHaveLength(3);
    expect(JSON.stringify(checkpoints)).not.toContain('https://upload.storage.googleapis.com');
    expect((checkpoints[1] as any).uploadUrlEncrypted).toMatch(/^v1\./);
    expect((checkpoints[1] as any)).not.toHaveProperty('uploadUrl');
    expect(credentials.watermarkLabel).toMatch(/^NX-[A-F0-9]{16}$/);
    expect(credentials.watermarkLabel).not.toContain('learner-123');
    expect(service.issueCredentials({ playbackId: 'playback_id_12345678', durationSeconds: 60, viewerId: 'learner-123' }).watermarkLabel)
      .toBe(credentials.watermarkLabel);
    expect(service.issueCredentials({ playbackId: 'playback_id_12345678', durationSeconds: 60, viewerId: 'learner-456' }).watermarkLabel)
      .not.toBe(credentials.watermarkLabel);
    expect(decodePart(credentials.playbackToken.split('.')[1]).aud).toBe('v');
    expect(decodePart(credentials.thumbnailToken.split('.')[1]).aud).toBe('t');
    expect(decodePart(credentials.storyboardToken.split('.')[1]).aud).toBe('s');
    expect(decodePart(credentials.playbackToken.split('.')[1]).playback_restriction_id).toBe('restriction_id_12345678');
    expect(credentials).not.toHaveProperty('drmToken');
    expect(JSON.stringify(credentials)).not.toContain('mux-test-secret');
  });

  it('retries provisioning from a failed provider asset instead of reusing the failed asset', async () => {
    const { privateKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
    vi.stubEnv('MUX_TOKEN_ID', 'mux-test-id');
    vi.stubEnv('MUX_TOKEN_SECRET', 'mux-test-secret');
    vi.stubEnv('MUX_SIGNING_KEY_ID', 'signing_key_12345678');
    vi.stubEnv('MUX_SIGNING_PRIVATE_KEY_BASE64', Buffer.from(privateKey.export({ type: 'pkcs8', format: 'pem' }).toString()).toString('base64'));
    vi.stubEnv('MEDIA_WATERMARK_SECRET_BASE64', Buffer.alloc(32, 7).toString('base64'));
    vi.stubEnv('MUX_UPLOAD_URL_ENCRYPTION_KEY_BASE64', Buffer.alloc(32, 9).toString('base64'));

    const fetchMock = vi.fn()
      .mockResolvedValueOnce(new Response(JSON.stringify({ data: { id: 'retry_upload_12345678', url: 'https://upload.storage.googleapis.com/signed/retry' } }), { status: 201 }))
      .mockResolvedValueOnce(new Response('', { status: 200 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ data: { status: 'asset_created', asset_id: 'retry_asset_12345678' } }), { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);

    const state = await new MuxPlaybackService().provision({
      mediaId: 'media-1', source: async () => Readable.from([Buffer.from('video')]), size: 5, mimeType: 'video/mp4',
      state: { status: 'FAILED', uploadId: 'failed_upload_12345678', assetId: 'failed_asset_12345678' },
      checkpoint: async () => undefined,
    });

    expect(fetchMock).toHaveBeenCalledTimes(3);
    expect(String(fetchMock.mock.calls[0][0])).toBe('https://api.mux.com/video/v1/uploads');
    expect(state).toEqual({ status: 'PROCESSING', uploadId: 'retry_upload_12345678', assetId: 'retry_asset_12345678' });
  });

  it.each([
    'upload.storage.googleapis.com',
    'direct-uploads-oci-us-ashburn-1-vop1.mux.com',
  ])('stores encrypted upload capabilities and retries uploads to %s', async (hostname) => {
    const { privateKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
    vi.stubEnv('MUX_TOKEN_ID', 'mux-test-id');
    vi.stubEnv('MUX_TOKEN_SECRET', 'mux-test-secret');
    vi.stubEnv('MUX_SIGNING_KEY_ID', 'signing_key_12345678');
    vi.stubEnv('MUX_SIGNING_PRIVATE_KEY_BASE64', Buffer.from(privateKey.export({ type: 'pkcs8', format: 'pem' }).toString()).toString('base64'));
    vi.stubEnv('MEDIA_WATERMARK_SECRET_BASE64', Buffer.alloc(32, 7).toString('base64'));
    vi.stubEnv('MUX_UPLOAD_URL_ENCRYPTION_KEY_BASE64', Buffer.alloc(32, 9).toString('base64'));

    const uploadUrl = `https://${hostname}/signed/resume`;
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(new Response(JSON.stringify({ data: { id: 'resume_upload_12345678', url: uploadUrl } }), { status: 201 }))
      .mockResolvedValueOnce(new Response('', { status: 503 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ data: { status: 'waiting' } }), { status: 200 }))
      .mockResolvedValueOnce(new Response('', { status: 200 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ data: { status: 'asset_created', asset_id: 'resume_asset_12345678' } }), { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);
    const service = new MuxPlaybackService();
    const checkpoints: any[] = [];
    const input = {
      mediaId: 'media-1', source: async () => Readable.from([Buffer.from('video')]), size: 5, mimeType: 'video/mp4',
      checkpoint: async (state: any) => { checkpoints.push(state); },
    };

    await expect(service.provision(input)).rejects.toThrow('Mux upload failed');
    const resumableState = checkpoints.at(-1);
    expect(resumableState.uploadUrlEncrypted).toMatch(/^v1\./);
    expect(resumableState).not.toHaveProperty('uploadUrl');
    expect(JSON.stringify(checkpoints)).not.toContain(uploadUrl);

    await expect(service.provision({ ...input, state: resumableState })).resolves.toMatchObject({
      status: 'PROCESSING', uploadId: 'resume_upload_12345678', assetId: 'resume_asset_12345678',
    });
    expect(fetchMock.mock.calls[3][0]).toBe(uploadUrl);
  });

  it('does not provision a second Mux upload while a persisted lease is active', async () => {
    const { privateKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
    vi.stubEnv('MUX_TOKEN_ID', 'mux-test-id');
    vi.stubEnv('MUX_TOKEN_SECRET', 'mux-test-secret');
    vi.stubEnv('MUX_SIGNING_KEY_ID', 'signing_key_12345678');
    vi.stubEnv('MUX_SIGNING_PRIVATE_KEY_BASE64', Buffer.from(privateKey.export({ type: 'pkcs8', format: 'pem' }).toString()).toString('base64'));
    vi.stubEnv('MEDIA_WATERMARK_SECRET_BASE64', Buffer.alloc(32, 7).toString('base64'));
    vi.stubEnv('MUX_UPLOAD_URL_ENCRYPTION_KEY_BASE64', Buffer.alloc(32, 9).toString('base64'));
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    const checkpoint = vi.fn();

    await expect(new MuxPlaybackService().provision({
      mediaId: 'media-1', source: async () => Readable.from([Buffer.from('video')]), size: 5, mimeType: 'video/mp4',
      state: {
        status: 'UPLOADING', uploadId: 'active_upload_12345678', attemptId: '11111111-1111-4111-8111-111111111111',
        leaseExpiresAt: new Date(Date.now() + 60_000).toISOString(),
      },
      checkpoint,
    })).rejects.toThrow('Signed playback provisioning is already active');

    expect(fetchMock).not.toHaveBeenCalled();
    expect(checkpoint).not.toHaveBeenCalled();
  });

  it('rejects oversized provider JSON responses before parsing them', async () => {
    const { privateKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
    vi.stubEnv('MUX_TOKEN_ID', 'mux-test-id');
    vi.stubEnv('MUX_TOKEN_SECRET', 'mux-test-secret');
    vi.stubEnv('MUX_SIGNING_KEY_ID', 'signing_key_12345678');
    vi.stubEnv('MUX_SIGNING_PRIVATE_KEY_BASE64', Buffer.from(privateKey.export({ type: 'pkcs8', format: 'pem' }).toString()).toString('base64'));
    vi.stubEnv('MEDIA_WATERMARK_SECRET_BASE64', Buffer.alloc(32, 7).toString('base64'));
    vi.stubEnv('MUX_UPLOAD_URL_ENCRYPTION_KEY_BASE64', Buffer.alloc(32, 9).toString('base64'));
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify({ data: {}, padding: 'x'.repeat(70 * 1024) }), { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);
    const service = new MuxPlaybackService();

    await expect((service as any).apiRequest((service as any).config(), '/uploads/upload_id_12345678')).rejects.toThrow('Mux is unavailable');
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('fails closed without signing configuration and rejects malformed private provider URLs', () => {
    vi.stubEnv('MUX_TOKEN_ID', '');
    const service = new MuxPlaybackService();
    expect(() => service.issueCredentials({ playbackId: 'playback_id_12345678', durationSeconds: 60, viewerId: 'learner-1' })).toThrow('Signed playback is unavailable');
    expect(service.issueThumbnailUrl({ playbackId: 'playback_id_12345678' })).toBeNull();
    expect(service.issueThumbnailUrl({ playbackId: 'bad!' })).toBeNull();
    expect(parsePrivateDeliveryProvenance({
      sourceStorageKey: 'private/key.mp4', urls: [],
      muxPlayback: { status: 'UPLOADING', uploadId: 'upload_id_12345678', uploadUrl: 'https://attacker.example/steal' },
    })).toBeNull();
    expect(parsePrivateDeliveryProvenance({
      sourceStorageKey: 'private/key.mp4', urls: [],
      muxPlayback: { status: 'UPLOADING', uploadId: 'upload_id_12345678', uploadUrlEncrypted: `v1.${Buffer.alloc(12).toString('base64url')}.${Buffer.alloc(16).toString('base64url')}.YWJj` },
    })?.muxPlayback?.uploadUrlEncrypted).toMatch(/^v1\./);
    expect(parsePrivateDeliveryProvenance({
      sourceStorageKey: 'private/key.mp4', urls: [],
      muxPlayback: { status: 'UPLOADING', uploadId: 'upload_id_12345678', uploadUrlEncrypted: 'v1.invalid.invalid.invalid' },
    })).toBeNull();
  });

  it('issues signed Mux thumbnail URLs with aud=t JWT for valid playback IDs', () => {
    const { privateKey, publicKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
    vi.stubEnv('MUX_TOKEN_ID', 'mux-test-id');
    vi.stubEnv('MUX_TOKEN_SECRET', 'mux-test-secret');
    vi.stubEnv('MUX_PLAYBACK_RESTRICTION_ID', 'restriction_id_12345678');
    vi.stubEnv('MUX_SIGNING_KEY_ID', 'signing_key_12345678');
    vi.stubEnv('MUX_SIGNING_PRIVATE_KEY_BASE64', Buffer.from(privateKey.export({ type: 'pkcs8', format: 'pem' }).toString()).toString('base64'));
    vi.stubEnv('MEDIA_WATERMARK_SECRET_BASE64', Buffer.alloc(32, 7).toString('base64'));
    vi.stubEnv('MUX_UPLOAD_URL_ENCRYPTION_KEY_BASE64', Buffer.alloc(32, 9).toString('base64'));

    const service = new MuxPlaybackService();
    const url = service.issueThumbnailUrl({ playbackId: 'playback_id_12345678', ttlSeconds: 300 });
    expect(url).toBeTruthy();
    const parsed = new URL(url!);
    expect(parsed.origin).toBe('https://image.mux.com');
    expect(parsed.pathname).toBe('/playback_id_12345678/thumbnail.jpg');
    expect(parsed.searchParams.get('fit_mode')).toBe('smartcrop');
    const token = parsed.searchParams.get('token')!;
    const [header, payload, signature] = token.split('.');
    expect(decodePart(payload)).toMatchObject({
      sub: 'playback_id_12345678',
      aud: 't',
      playback_restriction_id: 'restriction_id_12345678',
    });
    expect(verify('RSA-SHA256', Buffer.from(`${header}.${payload}`), publicKey, Buffer.from(signature, 'base64url'))).toBe(true);
  });
});
