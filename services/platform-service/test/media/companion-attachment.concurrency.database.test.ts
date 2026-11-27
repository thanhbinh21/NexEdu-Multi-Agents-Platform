import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { randomBytes, randomUUID } from 'node:crypto';
import { resolveDevelopmentTarget, verifyDevelopmentTarget } from '../../../../scripts/lib/development-targets.mjs';
import { PrismaClient } from '../../src/generated/prisma/index.js';
import { CompanionAttachmentService } from '../../src/media/companion-attachment.service.js';

describe('CompanionAttachmentService real database concurrency', () => {
  const prisma = new PrismaClient();
  const fixtureOwners: string[] = [];
  const fixtureConversationIds: string[] = [];
  const fixtureAttachmentIds: string[] = [];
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
      await prisma.$disconnect();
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
});
