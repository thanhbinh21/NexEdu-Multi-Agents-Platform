import { Readable } from 'node:stream';
import { readFile, stat } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import sharp from 'sharp';
import { Prisma } from '../../src/generated/prisma/index.js';
import { CompanionAttachmentError, CompanionAttachmentService } from '../../src/media/companion-attachment.service.js';
import { MediaService } from '../../src/media/media.service.js';

describe('CompanionAttachmentService (C4-01)', () => {
  let service: CompanionAttachmentService;
  let storageProvider: any;
  let prisma: any;
  let records: any[];
  let png: Buffer;

  it('awaits an active attachment cleanup pass before closing owner resources', async () => {
    vi.useFakeTimers();
    vi.stubEnv('PLATFORM_RUNTIME_ENABLED', 'true');
    vi.stubEnv('PLATFORM_MEDIA_CLEANUP_ENABLED', 'true');
    let release!: (count: number) => void;
    const work = new Promise<number>((resolve) => { release = resolve; });
    vi.spyOn(service, 'cleanupExpired').mockReturnValue(work);
    service.onModuleInit();
    try {
      await vi.advanceTimersByTimeAsync(60_000);
      let closed = false;
      const closing = Promise.resolve(service.onModuleDestroy()).then(() => { closed = true; });
      await Promise.resolve();
      expect(closed).toBe(false);
      release(0);
      await closing;
      expect(closed).toBe(true);
    } finally {
      release(0);
      await service.onModuleDestroy();
      vi.unstubAllEnvs();
      vi.useRealTimers();
    }
  });

  it('does not start the cleanup worker unless Platform runtime and Media cleanup are enabled', async () => {
    vi.useFakeTimers();
    vi.stubEnv('PLATFORM_RUNTIME_ENABLED', 'false');
    vi.stubEnv('PLATFORM_MEDIA_CLEANUP_ENABLED', 'false');
    const cleanup = vi.spyOn(service, 'cleanupExpired');
    service.onModuleInit();
    try {
      await vi.advanceTimersByTimeAsync(60_000);
      expect(cleanup).not.toHaveBeenCalled();
    } finally {
      await service.onModuleDestroy();
      vi.unstubAllEnvs();
      vi.useRealTimers();
    }
  });

  const makeInput = (overrides: Record<string, unknown> = {}) => ({
    ownerId: 'owner-1',
    conversationId: '00000000-0000-4000-8000-000000000100',
    requestId: randomUUID(),
    requestHash: 'a'.repeat(64),
    filename: 'code.png',
    mimeType: 'image/png',
    size: 0,
    ...overrides,
  });

  beforeEach(async () => {
    png = await sharp({ create: { width: 1, height: 1, channels: 3, background: '#f00' } }).png().toBuffer();
    records = [];
    storageProvider = {
      createPrivateStorageKey: vi.fn(({ mediaAssetId }: { mediaAssetId: string }) => `local/companion/private/${mediaAssetId}.png`),
      uploadPrivateFile: vi.fn(async (_key: string, file: { filePath: string; size: number; sha256: string }) => {
        expect((await stat(file.filePath)).size).toBe(file.size);
        expect((await readFile(file.filePath)).length).toBe(file.size);
      }),
      getPrivateFile: vi.fn(async (key: string) => {
        const record = records.find((item) => item.storageKey === key);
        return { statusCode: 200, body: Readable.from([png.subarray(0, record.size)]) };
      }),
      deleteFile: vi.fn().mockResolvedValue(undefined),
      fileExists: vi.fn().mockResolvedValue(true),
    };
    const delegate = {
      findUnique: vi.fn(async ({ where }: any) => records.find((item) => item.uploaderId === where.uploaderId_companionRequestId.uploaderId
        && item.companionRequestId === where.uploaderId_companionRequestId.companionRequestId) || null),
      findFirst: vi.fn(async ({ where }: any) => records.find((item) => Object.entries(where).every(([key, value]: [string, any]) => item[key] === value)) || null),
      count: vi.fn(async ({ where }: any) => records.filter((item) => Object.entries(where).every(([key, value]: [string, any]) => (
        typeof value === 'object' && value !== null && 'not' in value ? item[key] !== value.not
          : typeof value === 'object' && value !== null && 'in' in value ? value.in.includes(item[key])
            : item[key] === value
      ))).length),
      create: vi.fn(async ({ data }: any) => {
        const record = { ...data, createdAt: new Date(), updatedAt: new Date(), revokedAt: null, purgedAt: null };
        records.push(record);
        return record;
      }),
      updateMany: vi.fn(async ({ where, data }: any) => {
        const matching = records.filter((item) => Object.entries(where).every(([key, value]: [string, any]) => {
          if (value && typeof value === 'object' && 'gt' in value) return item[key] > value.gt;
          if (value && typeof value === 'object' && 'not' in value) return item[key] !== value.not;
          if (value && typeof value === 'object' && 'equals' in value) return value.equals === Prisma.DbNull
            ? item[key] == null : JSON.stringify(item[key]) === JSON.stringify(value.equals);
          if (value === null) return item[key] == null;
          return item[key] === value;
        }));
        for (const record of matching) Object.assign(record, data);
        return { count: matching.length };
      }),
      findMany: vi.fn(async ({ where, take }: any) => records.filter((item) => Object.entries(where).every(([key, value]: [string, any]) => {
        if (key === 'OR') return value.some((condition: any) => Object.entries(condition).every(([field, comparison]: [string, any]) => (
          comparison?.not !== undefined ? item[field] !== comparison.not : comparison?.lte ? item[field] <= comparison.lte : item[field] === comparison
        )));
        return item[key] === value;
      })).slice(0, take)),
      deleteMany: vi.fn(async () => ({ count: 0 })),
    };
    prisma = {
      mediaAsset: delegate,
      $transaction: vi.fn(async (callback: any) => callback({ mediaAsset: delegate, $executeRaw: vi.fn() })),
    };
    const storage = { getProvider: () => storageProvider, getProviderForStorageKey: () => storageProvider } as any;
    service = new CompanionAttachmentService(storage, prisma, new MediaService(prisma, {} as any, storage));
  });

  it('persists allocation by exact owner, conversation, request hash, and expiry', async () => {
    const input = makeInput({ size: png.length });
    const first = await service.allocateAttachment(input);
    const replay = await service.allocateAttachment(input);
    expect(replay.attachmentId).toBe(first.attachmentId);
    expect(records).toHaveLength(1);
    expect(records[0]).toMatchObject({ accessClass: 'COMPANION_PRIVATE', uploaderId: input.ownerId, companionConversationId: input.conversationId, companionRequestHash: input.requestHash });
    await expect(service.allocateAttachment({ ...input, requestHash: 'b'.repeat(64) })).rejects.toThrow(CompanionAttachmentError);
  });

  it('spools verified decoded bytes for private storage and serves them only while READY', async () => {
    const input = makeInput({ size: png.length });
    const allocated = await service.allocateAttachment(input);
    const identity = { ownerId: input.ownerId, conversationId: input.conversationId, attachmentId: allocated.attachmentId };
    const ready = await service.storeAttachmentBytes(identity, png);
    expect(ready.status).toBe('READY');
    expect(ready.width).toBe(1);
    expect(ready.height).toBe(1);
    expect(storageProvider.createPrivateStorageKey).toHaveBeenCalledWith(expect.objectContaining({ mediaAssetId: allocated.attachmentId, folder: 'companion' }));
    expect(storageProvider.uploadPrivateFile).toHaveBeenCalledWith(records[0].storageKey, expect.objectContaining({ filePath: expect.any(String), sha256: expect.any(String) }));
    expect(await service.getAttachmentView(identity)).toMatchObject({ sha256: records[0].companionValidation.sha256 });
    expect(await service.getAttachmentBytes(identity)).toMatchObject({ mimeType: 'image/png', sha256: records[0].companionValidation.sha256 });
  });

  it('accepts a fully decoded JPEG and reports the sanitized dimensions', async () => {
    const jpeg = await sharp({ create: { width: 2, height: 3, channels: 3, background: '#0f0' } }).jpeg().toBuffer();
    const input = makeInput({ filename: 'shot.jpg', mimeType: 'image/jpeg', size: jpeg.length });
    const allocated = await service.allocateAttachment(input);
    const ready = await service.storeAttachmentBytes({ ownerId: input.ownerId, conversationId: input.conversationId, attachmentId: allocated.attachmentId }, jpeg);
    expect(ready).toMatchObject({ status: 'READY', mimeType: 'image/jpeg', width: 2, height: 3 });
  });

  it('accepts a fully decoded static WebP image', async () => {
    const webp = await sharp({ create: { width: 3, height: 2, channels: 3, background: '#00f' } }).webp().toBuffer();
    const input = makeInput({ filename: 'diagram.webp', mimeType: 'image/webp', size: webp.length });
    const allocated = await service.allocateAttachment(input);
    const ready = await service.storeAttachmentBytes({ ownerId: input.ownerId, conversationId: input.conversationId, attachmentId: allocated.attachmentId }, webp);
    expect(ready).toMatchObject({ status: 'READY', mimeType: 'image/webp', width: 3, height: 2 });
  });

  it('prevents concurrent identical callers from writing the same storage key twice and permits a safe replay', async () => {
    const input = makeInput({ size: png.length });
    const allocated = await service.allocateAttachment(input);
    const identity = { ownerId: input.ownerId, conversationId: input.conversationId, attachmentId: allocated.attachmentId };
    const results = await Promise.allSettled([
      service.storeAttachmentBytes(identity, png),
      service.storeAttachmentBytes(identity, png),
    ]);
    expect(results.filter((result) => result.status === 'fulfilled')).toHaveLength(1);
    const rejection = results.find((result) => result.status === 'rejected');
    if (rejection?.status === 'rejected') expect(rejection.reason).toMatchObject({ code: 'UPLOAD_IN_PROGRESS' });
    expect((await service.storeAttachmentBytes(identity, png)).status).toBe('READY');
    expect(storageProvider.deleteFile).not.toHaveBeenCalled();
    expect((await service.getAttachmentView(identity)).status).toBe('READY');
  });

  it('claims an upload before writing storage so a competing payload cannot overwrite it', async () => {
    const otherPng = await sharp({ create: { width: 1, height: 1, channels: 3, background: '#00f' } }).png().toBuffer();
    expect(otherPng.length).toBe(png.length);
    const input = makeInput({ size: png.length });
    const allocated = await service.allocateAttachment(input);
    const identity = { ownerId: input.ownerId, conversationId: input.conversationId, attachmentId: allocated.attachmentId };
    let unblock!: () => void;
    let markStarted!: () => void;
    const started = new Promise<void>((resolve) => { markStarted = resolve; });
    const blocked = new Promise<void>((resolve) => { unblock = resolve; });
    storageProvider.uploadPrivateFile.mockImplementationOnce(async (_key: string, file: { sha256: string }) => {
      markStarted();
      await blocked;
      storageProvider.storedSha256 = file.sha256;
    });

    const winner = service.storeAttachmentBytes(identity, png);
    await started;
    await expect(service.storeAttachmentBytes(identity, otherPng)).rejects.toThrow('UPLOAD_IN_PROGRESS');
    unblock();
    await expect(winner).resolves.toMatchObject({ status: 'READY' });
    expect(storageProvider.storedSha256).toBe(records[0].companionValidation.sha256);
    expect(storageProvider.uploadPrivateFile).toHaveBeenCalledTimes(1);
  });

  it('rejects header-only image bytes instead of marking them READY', async () => {
    const truncatedPng = png.subarray(0, 33);
    const input = makeInput({ size: truncatedPng.length });
    const allocated = await service.allocateAttachment(input);
    await expect(service.storeAttachmentBytes({ ownerId: input.ownerId, conversationId: input.conversationId, attachmentId: allocated.attachmentId }, truncatedPng)).rejects.toThrow('INVALID_IMAGE_CONTENT');
    expect(records[0].status).toBe('FAILED');
    expect(storageProvider.uploadPrivateFile).not.toHaveBeenCalled();
  });

  it('revokes before purge and retries a failed physical delete', async () => {
    const input = makeInput({ size: png.length });
    const allocated = await service.allocateAttachment(input);
    const identity = { ownerId: input.ownerId, conversationId: input.conversationId, attachmentId: allocated.attachmentId };
    await service.storeAttachmentBytes(identity, png);
    storageProvider.deleteFile.mockRejectedValueOnce(new Error('temporary storage failure'));
    const revoked = await service.revokeAttachment(identity);
    expect(revoked).toMatchObject({ status: 'REVOKED', purgePending: true });
    expect(records[0].revokedAt).toBeInstanceOf(Date);
    await expect(service.allocateAttachment(input)).rejects.toThrow('REQUEST_CLOSED');
    expect((await service.getAttachmentView(identity)).status).toBe('REVOKED');
    expect(await service.cleanupExpired()).toBe(1);
    expect((await service.getAttachmentView(identity)).status).toBe('PURGED');
  });

  it('retries revoked non-companion assets after their upload capability expires', async () => {
    const pendingDelete = {
      id: 'media-pending-delete',
      storageKey: 'local/media-pending-delete',
      accessClass: 'PRIVATE_DRAFT',
      revokedAt: new Date(0),
      purgedAt: null,
      presignedExp: new Date(0),
    };
    records.push(pendingDelete);
    prisma.mediaAsset.findMany.mockImplementation(async ({ where }: any) =>
      typeof where.accessClass === 'object' ? [pendingDelete] : []);
    storageProvider.deleteFile.mockRejectedValueOnce(new Error('provider details must stay private'));

    await service.cleanupExpired();

    expect(storageProvider.deleteFile).toHaveBeenCalledWith(pendingDelete.storageKey);
    expect(pendingDelete.purgedAt).toBeNull();
  });

  it('fences all owner attachments for a conversation before purging them', async () => {
    const first = makeInput({ size: png.length, requestId: randomUUID() });
    const second = makeInput({ size: png.length, requestId: randomUUID() });
    const other = makeInput({ conversationId: '00000000-0000-4000-8000-000000000200', size: png.length, requestId: randomUUID() });
    const a = await service.allocateAttachment(first);
    const b = await service.allocateAttachment(second);
    await service.storeAttachmentBytes({ ownerId: second.ownerId, conversationId: second.conversationId, attachmentId: b.attachmentId }, png);
    const c = await service.allocateAttachment(other);
    const result = await service.revokeConversation(first.ownerId, first.conversationId);
    expect(result).toEqual({ conversationId: first.conversationId, revokedCount: 2, purgePendingCount: 0 });
    await expect(service.getAttachmentBytes({ ownerId: first.ownerId, conversationId: first.conversationId, attachmentId: a.attachmentId })).rejects.toThrow();
    await expect(service.getAttachmentBytes({ ownerId: second.ownerId, conversationId: second.conversationId, attachmentId: b.attachmentId })).rejects.toThrow();
    expect((await service.getAttachmentView({ ownerId: other.ownerId, conversationId: other.conversationId, attachmentId: c.attachmentId })).status).toBe('ALLOCATED');
  });

  it('enforces the per-owner pending upload bound', async () => {
    for (let i = 0; i < 2; i += 1) await service.allocateAttachment(makeInput({ requestId: randomUUID(), size: png.length }));
    await expect(service.allocateAttachment(makeInput({ requestId: randomUUID(), size: png.length }))).rejects.toThrow('TOO_MANY_PENDING_UPLOADS');
  });
});
