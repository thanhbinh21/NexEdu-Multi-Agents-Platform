import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { randomBytes, randomUUID } from 'node:crypto';
import { resolveDevelopmentTarget, verifyDevelopmentTarget } from '../../../../scripts/lib/development-targets.mjs';
import { PrismaClient } from '../../src/generated/prisma/index.js';
import { CompanionAttachmentService } from '../../src/media/companion-attachment.service.js';
import { PassThrough, Readable } from 'node:stream';
import { DrainTracker } from '@lms/nestjs-common';
import { MediaController } from '../../src/media/media.controller.js';
import { MediaService } from '../../src/media/media.service.js';
import { PrivateDeliveryService } from '../../src/media/private-delivery.service.js';
import { EmailDeliveryService } from '../../src/notification/email-delivery.service.js';
import { NotificationService } from '../../src/notification/notification.service.js';

describe('CompanionAttachmentService real database concurrency', () => {
  const prisma = new PrismaClient();
  const fixtureOwners: string[] = [];
  const fixtureConversationIds: string[] = [];
  const fixtureAttachmentIds: string[] = [];
  const fixtureNotifications: Array<{ id: string; userId: string }> = [];
  let releaseDelete!: () => void;
  let markDeleteStarted!: () => void;
  let deleteGate: Promise<void> | undefined;
  const deleteStarted = new Promise<void>((resolve) => { markDeleteStarted = resolve; });
  const storageProvider = {
    createPrivateStorageKey: ({ mediaAssetId }: { mediaAssetId: string }) => `integration/companion/${mediaAssetId}`,
    deleteFile: vi.fn(async () => { if (deleteGate) { markDeleteStarted(); await deleteGate; } }),
  };
  const storage = {
    getProvider: () => storageProvider,
    getProviderForStorageKey: () => storageProvider,
  };
  const service = new CompanionAttachmentService(storage as any, prisma);

  function newOwner() {
    const ownerId = randomUUID();
    const conversationId = randomUUID();
    fixtureOwners.push(ownerId);
    fixtureConversationIds.push(conversationId);
    return { ownerId, conversationId };
  }

  async function allocate(ownerId: string, conversationId: string) {
    const result = await service.allocateAttachment({
      ownerId,
      conversationId,
      requestId: randomUUID(),
      requestHash: randomBytes(32).toString('hex'),
      filename: 'diagram.png',
      mimeType: 'image/png',
      size: 64,
    });
    fixtureAttachmentIds.push(result.attachmentId);
    return result;
  }

  beforeAll(async () => {
    expect(process.env.NODE_ENV).toBe('development');
    const target = resolveDevelopmentTarget('platform');
    await verifyDevelopmentTarget(target);
    expect(process.env.DATABASE_URL).toBe(target.connectionString);
    await prisma.$connect();
    const [identity] = await prisma.$queryRaw<Array<{ database: string; schema: string }>>`
      SELECT current_database() AS database, current_schema() AS schema
    `;
    expect(identity).toEqual({ database: target.database, schema: target.schema });
  }, 30_000);

  afterAll(async () => {
    try {
      if (fixtureAttachmentIds.length > 0) {
        const rows = await prisma.mediaAsset.findMany({
          where: {
            id: { in: fixtureAttachmentIds },
            uploaderId: { in: fixtureOwners },
            companionConversationId: { in: fixtureConversationIds },
            accessClass: 'COMPANION_PRIVATE',
          },
          select: { id: true },
        });
        const ids = rows.map(({ id }) => id);
        if (ids.length > 0) {
          const cleanup = await prisma.mediaAsset.deleteMany({
            where: { id: { in: ids }, uploaderId: { in: fixtureOwners }, accessClass: 'COMPANION_PRIVATE' },
          });
          expect(cleanup.count).toBe(ids.length);
        }
      }
    } finally {
      try {
        if (fixtureNotifications.length) await prisma.notification.deleteMany({ where: { OR: fixtureNotifications } });
      } finally { await prisma.$disconnect(); }
    }
  }, 30_000);

  it('enforces the pending quota across concurrent transactions without blocking another owner', async () => {
    const owner = newOwner();
    const attempts = await Promise.allSettled([
      allocate(owner.ownerId, owner.conversationId),
      allocate(owner.ownerId, owner.conversationId),
      allocate(owner.ownerId, owner.conversationId),
    ]);
    expect(attempts.filter((result) => result.status === 'fulfilled')).toHaveLength(2);
    const denied = attempts.find((result) => result.status === 'rejected');
    expect(denied).toMatchObject({ status: 'rejected', reason: { code: 'TOO_MANY_PENDING_UPLOADS', statusCode: 429 } });

    const otherOwner = newOwner();
    await expect(allocate(otherOwner.ownerId, otherOwner.conversationId)).resolves.toMatchObject({ status: 'ALLOCATED' });
  }, 30_000);

  it('keeps purge and allocation safe while storage deletion is in flight', async () => {
    const owner = newOwner();
    const prior = await allocate(owner.ownerId, owner.conversationId);
    const release = new Promise<void>((resolve) => { releaseDelete = resolve; });
    deleteGate = release;

    const revocation = service.revokeAttachment({
      ownerId: owner.ownerId,
      conversationId: owner.conversationId,
      attachmentId: prior.attachmentId,
    });
    let duringPurge: Awaited<ReturnType<typeof allocate>>;
    let revoked: Awaited<typeof revocation>;
    try {
      await deleteStarted;
      duringPurge = await allocate(owner.ownerId, owner.conversationId);
    } finally {
      releaseDelete();
      revoked = await revocation;
      deleteGate = undefined;
    }
    expect(duringPurge!.status).toBe('ALLOCATED');
    expect(revoked!).toMatchObject({ status: 'REVOKED', purgePending: false });
    const [purged, allocated] = await Promise.all([
      prisma.mediaAsset.findUnique({ where: { id: prior.attachmentId }, select: { purgedAt: true } }),
      prisma.mediaAsset.findUnique({ where: { id: duringPurge!.attachmentId }, select: { status: true, purgedAt: true } }),
    ]);
    expect(purged?.purgedAt).toBeInstanceOf(Date);
    expect(allocated).toMatchObject({ status: 'PENDING', purgedAt: null });
  }, 30_000);

  it('keeps OTP and the real inbox responsive under saturated Media and isolates email failure from private bytes', async () => {
    const owner = newOwner();
    const asset = await allocate(owner.ownerId, owner.conversationId);
    await prisma.mediaAsset.update({ where: { id: asset.attachmentId }, data: {
      status: 'UPLOADED', type: 'DOCUMENT', size: 13, mimeType: 'application/octet-stream',
    } });
    const notification = await prisma.notification.create({ data: {
      userId: owner.ownerId, type: 'SYSTEM', channel: 'IN_APP', status: 'SENT',
      title: 'Isolation fixture', body: 'Disposable workload verification',
    } });
    fixtureNotifications.push({ id: notification.id, userId: owner.ownerId });
    const inbox = new NotificationService(prisma as any);
    const mail = new EmailDeliveryService(new DrainTracker());
    const bodies: PassThrough[] = [];
    let bytesReady = false;
    const provider = { getPrivateFile: async () => {
      if (bytesReady) return { statusCode: 200, body: Readable.from(['private-bytes']), contentLength: 13 };
      const body = new PassThrough(); bodies.push(body);
      return { statusCode: 200, body, contentLength: 13 };
    } };
    const deliveryStorage = { getProviderForStorageKey: () => provider } as any;
    const authorization = { authorizeRead: async () => ({ allowed: true }) } as any;
    const media = new MediaController(deliveryStorage, authorization,
      new MediaService(prisma as any, authorization, deliveryStorage),
      new PrivateDeliveryService(prisma as any, {} as any, deliveryStorage));
    const metadataRead = vi.spyOn(prisma.mediaAsset, 'findUnique');
    function response() {
      const res = new PassThrough() as any;
      res.status = (code: number) => { res.statusCode = code; return res; };
      res.setHeader = () => res;
      res.json = (body: unknown) => { res.payload = body; return res; };
      res.locals = { userId: owner.ownerId, userRole: 'STUDENT' };
      res.resume();
      return res;
    }
    const read = (res: any) => media.getMediaContent({
      method: 'GET', get: () => undefined, headers: {}, params: { id: asset.attachmentId },
    } as any, res);
    const responses = Array.from({ length: 4 }, response);
    const active: Promise<unknown>[] = [];
    const priorRss = process.memoryUsage().rss;
    const cpuStart = process.cpuUsage();
    let emailFailure = false;
    vi.stubEnv('AUTH_EMAIL_MODE', 'resend');
    vi.stubEnv('RESEND_API_KEY', 'synthetic-isolation-key');
    vi.stubEnv('RESEND_FROM', 'NexEdu <isolation@example.com>');
    vi.stubEnv('EMAIL_DEV_REDIRECT', 'isolation@example.com');
    // Fault injection stays at the provider transport; no external mail is dispatched.
    vi.stubGlobal('fetch', async () => {
      if (emailFailure) throw new DOMException('Synthetic timeout', 'TimeoutError');
      return new Response(JSON.stringify({ id: 'isolation-message' }), { status: 200 });
    });
    const sample = async () => {
      const started = performance.now();
      const [delivery, result] = await Promise.all([
        mail.sendAuthEmail({ to: 'isolation@example.com', idempotencyKey: randomUUID(), subject: 'OTP', text: '123456', html: '<p>123456</p>' }),
        inbox.listMine(owner.ownerId, false, 10),
      ]);
      expect(delivery).toMatchObject({ simulated: false, messageId: 'isolation-message' });
      expect(result.items.map(item => item.id)).toContain(notification.id);
      return performance.now() - started;
    };
    try {
      const baseline = await Promise.all(Array.from({ length: 2 }, sample));
      active.push(...responses.map(res => read(res)));
      await vi.waitFor(() => expect(bodies).toHaveLength(4));
      const readsBeforeBusy = metadataRead.mock.calls.length;
      const busy = response(); await read(busy);
      expect(busy.statusCode).toBe(503);
      expect(metadataRead.mock.calls.length).toBe(readsBeforeBusy);
      const loaded: number[] = [];
      for (let batch = 0; batch < 8; batch++) loaded.push(...await Promise.all(Array.from({ length: 2 }, sample)));
      const percentile = (samples: number[], p: number) => [...samples].sort((a, b) => a - b)[Math.ceil(samples.length * p) - 1]!;
      expect(percentile(loaded, 0.95)).toBeLessThan(Math.max(5_000, percentile(baseline, 0.95) * 3));
      // A storage timeout must release every occupied slot without losing the inbox.
      bodies.forEach(body => body.destroy(new Error('Synthetic storage timeout')));
      await Promise.all(active);
      expect(responses.every(res => res.statusCode === 503)).toBe(true);
      emailFailure = true;
      await expect(sample()).rejects.toThrow('AUTH_EMAIL_DELIVERY_UNCERTAIN');
      const delivered: Buffer[] = [];
      const ready = response(); ready.on('data', (chunk: Buffer) => delivered.push(chunk));
      bytesReady = true;
      await read(ready);
      expect(ready.statusCode).toBe(200);
      expect(Buffer.concat(delivered).toString()).toBe('private-bytes');
      expect((await inbox.listMine(owner.ownerId, false, 10)).unreadCount).toBe(1);
      const rssGrowth = Math.max(0, process.memoryUsage().rss - priorRss);
      expect(rssGrowth).toBeLessThan(128 * 1024 * 1024);
      process.stdout.write(JSON.stringify({ event: 'platform.development.isolation',
        samples: loaded.length, baselineP95Ms: Math.round(percentile(baseline, 0.95)),
        loadedP95Ms: Math.round(percentile(loaded, 0.95)), loadedP99Ms: Math.round(percentile(loaded, 0.99)),
        rssGrowthBytes: rssGrowth, cpuMicros: process.cpuUsage(cpuStart),
        mediaSlots: 4, otpSlots: 2, bulkSlots: 1, adapterQueue: 0, inboxConcurrency: 2,
      }) + '\n');
    } finally {
      responses.forEach(res => res.destroy());
      bodies.forEach(body => body.destroy());
      await Promise.allSettled(active);
      metadataRead.mockRestore();
      vi.unstubAllGlobals(); vi.unstubAllEnvs();
      await prisma.notification.deleteMany({ where: { id: notification.id, userId: owner.ownerId } });
    }
  }, 60_000);
});
