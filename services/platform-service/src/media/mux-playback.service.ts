import { createCipheriv, createDecipheriv, createHmac, createPrivateKey, randomBytes, randomUUID, sign } from 'node:crypto';
import { Readable } from 'node:stream';
import { Injectable } from '@nestjs/common';
import { fetchBounded } from '@lms/nestjs-common';
import type { PrivateDeliveryProvenance } from '../storage/storage.interface.js';
import { ConcurrencyGate } from '../lib/concurrency-gate.js';

const MUX_API = 'https://api.mux.com/video/v1';
const MAX_SOURCE_BYTES = 100 * 1024 * 1024;
const API_TIMEOUT_MS = 30_000;
const MAX_API_RESPONSE_BYTES = 64 * 1024;
const UPLOAD_TIMEOUT_MS = 5 * 60_000;
const PROVISION_LEASE_MS = 10 * 60_000;
const SAFE_ID = /^[A-Za-z0-9_-]{8,128}$/;

function isMuxUploadUrl(value: string): boolean {
  if (value.length > 8192) return false;
  try {
    const url = new URL(value);
    return url.protocol === 'https:'
      && (url.hostname.endsWith('.mux.com')
        || url.hostname === 'storage.googleapis.com'
        || url.hostname.endsWith('.storage.googleapis.com'))
      && (!url.port || url.port === '443')
      && !url.username
      && !url.password;
  } catch {
    return false;
  }
}

export type MuxPlaybackState = NonNullable<PrivateDeliveryProvenance['muxPlayback']>;
export type MuxPlaybackCredentials = {
  playbackId: string;
  playbackToken: string;
  thumbnailToken: string;
  storyboardToken: string;
  watermarkLabel: string;
  durationSeconds: number;
};

type MuxConfig = {
  tokenId: string;
  tokenSecret: string;
  signingKeyId: string;
  signingPrivateKey: string;
  playbackRestrictionId?: string;
  watermarkSecret: Buffer;
  uploadUrlEncryptionKey: Buffer;
};

type MuxJson = { data?: Record<string, unknown> };

function readConfig(): MuxConfig | null {
  const tokenId = process.env.MUX_TOKEN_ID?.trim();
  const tokenSecret = process.env.MUX_TOKEN_SECRET?.trim();
  const signingKeyId = process.env.MUX_SIGNING_KEY_ID?.trim();
  const privateKeyBase64 = process.env.MUX_SIGNING_PRIVATE_KEY_BASE64?.trim();
  const playbackRestrictionId = process.env.MUX_PLAYBACK_RESTRICTION_ID?.trim();
  const watermarkSecretBase64 = process.env.MEDIA_WATERMARK_SECRET_BASE64?.trim();
  const uploadUrlEncryptionKeyBase64 = process.env.MUX_UPLOAD_URL_ENCRYPTION_KEY_BASE64?.trim();
  if (!tokenId || !tokenSecret || !signingKeyId || !privateKeyBase64 || !watermarkSecretBase64 || !uploadUrlEncryptionKeyBase64
    || (playbackRestrictionId && !SAFE_ID.test(playbackRestrictionId))) return null;

  try {
    const signingPrivateKey = Buffer.from(privateKeyBase64, 'base64').toString('utf8');
    const watermarkSecret = Buffer.from(watermarkSecretBase64, 'base64');
    const uploadUrlEncryptionKey = Buffer.from(uploadUrlEncryptionKeyBase64, 'base64');
    if (watermarkSecret.length < 32 || uploadUrlEncryptionKey.length !== 32) return null;
    createPrivateKey(signingPrivateKey);
    return {
      tokenId, tokenSecret, signingKeyId, signingPrivateKey,
      ...(playbackRestrictionId ? { playbackRestrictionId } : {}),
      watermarkSecret, uploadUrlEncryptionKey,
    };
  } catch {
    return null;
  }
}

function base64Url(value: string | Buffer): string {
  return Buffer.from(value).toString('base64url');
}

export function signMuxToken(input: {
  playbackId: string;
  audience: 'v' | 't' | 's';
  expiresAt: number;
  keyId: string;
  privateKey: string;
  playbackRestrictionId?: string;
}): string {
  const header = base64Url(JSON.stringify({ alg: 'RS256', typ: 'JWT', kid: input.keyId }));
  const payload = base64Url(JSON.stringify({
    sub: input.playbackId,
    aud: input.audience,
    exp: input.expiresAt,
    ...(input.playbackRestrictionId ? { playback_restriction_id: input.playbackRestrictionId } : {}),
  }));
  const unsigned = `${header}.${payload}`;
  const signature = sign('RSA-SHA256', Buffer.from(unsigned), createPrivateKey(input.privateKey)).toString('base64url');
  return `${unsigned}.${signature}`;
}

function encryptUploadUrl(value: string, key: Buffer): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', key, iv);
  const ciphertext = Buffer.concat([cipher.update(value, 'utf8'), cipher.final()]);
  return `v1.${iv.toString('base64url')}.${cipher.getAuthTag().toString('base64url')}.${ciphertext.toString('base64url')}`;
}

function decryptUploadUrl(value: string, key: Buffer): string {
  try {
    const [version, ivPart, tagPart, ciphertextPart] = value.split('.');
    if (version !== 'v1' || !ivPart || !tagPart || !ciphertextPart) throw new Error();
    const decipher = createDecipheriv('aes-256-gcm', key, Buffer.from(ivPart, 'base64url'));
    decipher.setAuthTag(Buffer.from(tagPart, 'base64url'));
    const url = Buffer.concat([
      decipher.update(Buffer.from(ciphertextPart, 'base64url')),
      decipher.final(),
    ]).toString('utf8');
    if (!isMuxUploadUrl(url)) throw new Error();
    return url;
  } catch {
    throw new Error('Mux upload state is unavailable');
  }
}

async function readBoundedSource(source: Readable, expectedSize: number): Promise<Buffer> {
  if (!Number.isSafeInteger(expectedSize) || expectedSize <= 0 || expectedSize > MAX_SOURCE_BYTES) {
    source.destroy();
    throw new Error('Private media source size is invalid');
  }
  const chunks: Buffer[] = [];
  let size = 0;
  try {
    for await (const chunk of source) {
      const buffer = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
      size += buffer.length;
      if (size > expectedSize || size > MAX_SOURCE_BYTES) throw new Error('Private media source exceeded its verified size');
      chunks.push(buffer);
    }
  } catch {
    source.destroy();
    throw new Error('Private media source could not be read');
  }
  if (size !== expectedSize) throw new Error('Private media source does not match its verified size');
  return Buffer.concat(chunks, size);
}

function asObject(value: unknown): Record<string, unknown> | null {
  return value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : null;
}

@Injectable()
export class MuxPlaybackService {
  private readonly provisions = new ConcurrencyGate(1);
  private readonly resolutions = new ConcurrencyGate(2);
  private config(): MuxConfig {
    const config = readConfig();
    if (!config) throw new Error('Signed playback is unavailable');
    return config;
  }

  private async apiRequest(config: MuxConfig, path: string, init: RequestInit = {}): Promise<MuxJson> {
    try {
      const response = await fetchBounded(`${MUX_API}${path}`, {
        ...init,
        redirect: 'error',
        headers: {
          Authorization: `Basic ${Buffer.from(`${config.tokenId}:${config.tokenSecret}`).toString('base64')}`,
          Accept: 'application/json',
          ...(init.body ? { 'Content-Type': 'application/json' } : {}),
          ...init.headers,
        },
      }, { deadlineAt: Date.now() + API_TIMEOUT_MS, maxResponseBytes: MAX_API_RESPONSE_BYTES, dependency: 'mux', capability: 'media-provisioning' });
      if (!response.ok) throw new Error('Mux request failed');
      const payload = asObject(await response.json());
      return payload as MuxJson | null || {};
    } catch {
      throw new Error('Mux is unavailable');
    }
  }

  private async createUpload(config: MuxConfig, mediaId: string) {
    const payload = await this.apiRequest(config, '/uploads', {
      method: 'POST',
      body: JSON.stringify({
        timeout: 3600,
        new_asset_settings: {
          playback_policies: ['signed'],
          video_quality: 'plus',
          passthrough: mediaId,
          master_access: 'none',
        },
      }),
    });
    const data = asObject(payload.data);
    const id = data?.id;
    const url = data?.url;
    if (typeof id !== 'string' || !SAFE_ID.test(id) || typeof url !== 'string') throw new Error('Mux upload response is invalid');
    if (!isMuxUploadUrl(url)) throw new Error('Mux upload response is invalid');
    return { id, url };
  }

  private async getUpload(config: MuxConfig, uploadId: string): Promise<{ status: string; assetId?: string }> {
    const payload = await this.apiRequest(config, `/uploads/${encodeURIComponent(uploadId)}`);
    const data = asObject(payload.data);
    if (typeof data?.status !== 'string') throw new Error('Mux upload response is invalid');
    const assetId = typeof data.asset_id === 'string' && SAFE_ID.test(data.asset_id) ? data.asset_id : undefined;
    return { status: data.status, ...(assetId ? { assetId } : {}) };
  }

  private async getAsset(config: MuxConfig, assetId: string): Promise<{
    status: string;
    playbackId?: string;
    durationSeconds?: number;
  }> {
    const payload = await this.apiRequest(config, `/assets/${encodeURIComponent(assetId)}`);
    const data = asObject(payload.data);
    if (typeof data?.status !== 'string') throw new Error('Mux asset response is invalid');
    const playbackIds = Array.isArray(data.playback_ids) ? data.playback_ids : [];
    const signedPlayback = playbackIds.map(asObject).find((item) => item?.policy === 'signed' && typeof item.id === 'string' && SAFE_ID.test(item.id));
    const durationSeconds = typeof data.duration === 'number' && Number.isFinite(data.duration) && data.duration > 0 && data.duration <= 604800
      ? data.duration
      : undefined;
    return {
      status: data.status,
      ...(typeof signedPlayback?.id === 'string' ? { playbackId: signedPlayback.id } : {}),
      ...(durationSeconds ? { durationSeconds } : {}),
    };
  }

  async provision(input: {
    mediaId: string;
    source: () => Promise<Readable>;
    size: number;
    mimeType: string;
    state?: MuxPlaybackState;
    checkpoint: (state: MuxPlaybackState) => Promise<void>;
  }): Promise<MuxPlaybackState> {
    const release = this.provisions.tryAcquire();
    if (!release) throw new Error('Signed playback is busy');
    try { return await this.provisionAdmitted(input); } finally { release(); }
  }

  private async provisionAdmitted(input: Parameters<MuxPlaybackService['provision']>[0]): Promise<MuxPlaybackState> {
    const config = this.config();
    let state = input.state;
    if (state?.status === 'READY' || (state?.status === 'PROCESSING' && state.assetId)) return state;
    if (state?.status === 'FAILED') state = undefined;

    if (state?.attemptId || state?.leaseExpiresAt) {
      if (!state.attemptId || !state.leaseExpiresAt) throw new Error('Signed playback state is invalid');
      if (Date.parse(state.leaseExpiresAt) > Date.now()) throw new Error('Signed playback provisioning is already active');
    }

    const attemptId = randomUUID();
    const leaseExpiresAt = new Date(Date.now() + PROVISION_LEASE_MS).toISOString();
    const claimState: MuxPlaybackState = {
      ...(state || { status: 'UPLOADING' as const }),
      attemptId,
      leaseExpiresAt,
    };
    await input.checkpoint(claimState);
    state = claimState;
    let claimHeld = true;
    const saveClaimedState = async (next: MuxPlaybackState) => {
      const claimed: MuxPlaybackState = { ...next, attemptId, leaseExpiresAt };
      await input.checkpoint(claimed);
      state = claimed;
    };

    let uploadId = state?.uploadId;
    let uploadUrl: string | undefined;
    try {
      uploadUrl = state?.uploadUrlEncrypted ? decryptUploadUrl(state.uploadUrlEncrypted, config.uploadUrlEncryptionKey) : undefined;
      if (uploadId) {
        const existing = await this.getUpload(config, uploadId);
        if (existing.assetId) {
          const processing: MuxPlaybackState = { status: 'PROCESSING', uploadId, assetId: existing.assetId };
          await input.checkpoint(processing);
          claimHeld = false;
          return processing;
        }
        if (existing.status === 'errored' || existing.status === 'cancelled' || existing.status === 'timed_out') {
          uploadId = undefined;
          uploadUrl = undefined;
        } else if (existing.status !== 'waiting' || !uploadUrl) {
          throw new Error('Mux upload is not ready to retry');
        }
      }

      const bytes = await readBoundedSource(await input.source(), input.size);
      if (!uploadId || !uploadUrl) {
        const created = await this.createUpload(config, input.mediaId);
        uploadId = created.id;
        uploadUrl = created.url;
        await saveClaimedState({ status: 'UPLOADING', uploadId, uploadUrlEncrypted: encryptUploadUrl(created.url, config.uploadUrlEncryptionKey) });
      }

      const uploadController = new AbortController();
      const timeout = setTimeout(() => uploadController.abort(), UPLOAD_TIMEOUT_MS);
      try {
        const response = await fetch(uploadUrl, {
          method: 'PUT',
          redirect: 'error',
          signal: uploadController.signal,
          headers: { 'Content-Type': input.mimeType, 'Content-Length': String(bytes.length) },
          body: bytes,
        });
          if (!response.ok) throw new Error('Mux upload failed');
      } catch {
          throw new Error('Mux upload failed');
      } finally {
        clearTimeout(timeout);
      }

      const uploaded = await this.getUpload(config, uploadId);
      const processing: MuxPlaybackState = uploaded.assetId
        ? { status: 'PROCESSING', uploadId, assetId: uploaded.assetId }
        : { status: 'PROCESSING', uploadId };
      await input.checkpoint(processing);
      claimHeld = false;
      return processing;
    } catch (error) {
      if (claimHeld && state) {
        const { attemptId: _attemptId, leaseExpiresAt: _leaseExpiresAt, ...retryable } = state;
        await input.checkpoint(retryable).catch(() => undefined);
      }
      throw error;
    }
  }

  async resolveReady(input: {
    mediaId: string;
    state: MuxPlaybackState | undefined;
    checkpoint: (state: MuxPlaybackState) => Promise<void>;
  }): Promise<MuxPlaybackState | null> {
    const release = this.resolutions.tryAcquire();
    if (!release) throw new Error('Signed playback is busy');
    try { return await this.resolveReadyAdmitted(input); } finally { release(); }
  }

  private async resolveReadyAdmitted(input: Parameters<MuxPlaybackService['resolveReady']>[0]): Promise<MuxPlaybackState | null> {
    const config = this.config();
    let state = input.state;
    if (!state) return null;
    if (!state.assetId && state.uploadId) {
      const upload = await this.getUpload(config, state.uploadId);
      if (upload.assetId) {
        state = { status: 'PROCESSING', uploadId: state.uploadId, assetId: upload.assetId };
        await input.checkpoint(state);
      } else if (upload.status === 'errored' || upload.status === 'cancelled' || upload.status === 'timed_out') {
        state = { status: 'FAILED', uploadId: state.uploadId };
        await input.checkpoint(state);
        return null;
      } else {
        return null;
      }
    }
    if (!state.assetId) return null;
    const asset = await this.getAsset(config, state.assetId);
    if (asset.status !== 'ready' || !asset.playbackId || !asset.durationSeconds) {
      if (asset.status === 'errored') {
        state = { status: 'FAILED', uploadId: state.uploadId, assetId: state.assetId };
        await input.checkpoint(state);
      }
      return null;
    }
    const ready: MuxPlaybackState = {
      status: 'READY', uploadId: state.uploadId, assetId: state.assetId,
      playbackId: asset.playbackId, durationSeconds: asset.durationSeconds,
    };
    if (state.status !== 'READY' || state.playbackId !== ready.playbackId || state.durationSeconds !== ready.durationSeconds) {
      await input.checkpoint(ready);
    }
    return ready;
  }

  /** Issue a short-lived signed Mux image URL without calling Mux APIs. */
  issueThumbnailUrl(input: { playbackId: string; ttlSeconds?: number }): string | null {
    if (!SAFE_ID.test(input.playbackId)) return null;
    const config = readConfig();
    if (!config) return null;
    const ttlSeconds = Number.isFinite(input.ttlSeconds) && (input.ttlSeconds ?? 0) > 0
      ? Math.min(Math.ceil(input.ttlSeconds!), 60 * 60)
      : 15 * 60;
    const expiresAt = Math.ceil(Date.now() / 1000) + ttlSeconds;
    const token = signMuxToken({
      playbackId: input.playbackId,
      audience: 't',
      expiresAt,
      keyId: config.signingKeyId,
      privateKey: config.signingPrivateKey,
      ...(config.playbackRestrictionId ? { playbackRestrictionId: config.playbackRestrictionId } : {}),
    });
    return `https://image.mux.com/${encodeURIComponent(input.playbackId)}/thumbnail.jpg?token=${encodeURIComponent(token)}&width=640&height=360&fit_mode=smartcrop`;
  }

  issueCredentials(input: { playbackId: string; durationSeconds: number; viewerId?: string | null }): MuxPlaybackCredentials {
    const config = this.config();
    if (!SAFE_ID.test(input.playbackId) || !Number.isFinite(input.durationSeconds) || input.durationSeconds <= 0) {
      throw new Error('Signed playback metadata is invalid');
    }
    const expiresAt = Math.ceil(Date.now() / 1000) + Math.ceil(input.durationSeconds) + 15 * 60;
    const tokenInput = {
      playbackId: input.playbackId,
      expiresAt,
      keyId: config.signingKeyId,
      privateKey: config.signingPrivateKey,
      ...(config.playbackRestrictionId ? { playbackRestrictionId: config.playbackRestrictionId } : {}),
    };
    const watermarkLabel = input.viewerId
      ? `NX-${createHmac('sha256', config.watermarkSecret).update(input.viewerId).digest('hex').slice(0, 16).toUpperCase()}`
      : 'BẢN XEM THỬ';
    return {
      playbackId: input.playbackId,
      playbackToken: signMuxToken({ ...tokenInput, audience: 'v' }),
      thumbnailToken: signMuxToken({ ...tokenInput, audience: 't' }),
      storyboardToken: signMuxToken({ ...tokenInput, audience: 's' }),
      watermarkLabel,
      durationSeconds: input.durationSeconds,
    };
  }
}
