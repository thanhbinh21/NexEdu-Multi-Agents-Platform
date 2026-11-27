import { createHash, randomUUID } from 'node:crypto';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import sharp from 'sharp';
import type {
  CompanionAttachmentView,
  InitCompanionAttachmentResponse,
} from '@lms/types';
import { Prisma, type MediaAsset } from '../generated/prisma/index.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { StorageService } from '../storage/storage.service.js';
import { validatePlatformMediaEnv } from '@lms/env-validator';
import { MediaService } from './media.service.js';
import {
  isSupportedCompanionImageDescriptor,
  MAX_COMPANION_IMAGE_BYTES,
} from '../upload/companion-image-file.js';

const MAX_PENDING_PER_ACTOR = 2;
const MAX_TOTAL_PER_ACTOR = 20;
const MAX_TOTAL_ATTACHMENTS = 200;
const CLEANUP_BATCH_SIZE = 20;
const ATTACHMENT_TTL_MS = 24 * 60 * 60 * 1000;
const TOMBSTONE_TTL_MS = 30 * 24 * 60 * 60 * 1000;

export class CompanionAttachmentError extends Error {
  constructor(readonly code: string, readonly statusCode: number) {
    super(code);
    this.name = 'CompanionAttachmentError';
  }
}

export type CompanionAttachmentIdentity = {
  ownerId: string;
  conversationId: string;
  attachmentId: string;
};

export type InternalCompanionAttachmentView = CompanionAttachmentView & { sha256?: string };

export type CompanionAttachmentInit = {
  ownerId: string;
  conversationId: string;
  requestId: string;
  requestHash: string;
  filename: string;
  mimeType: string;
  size: number;
  authorizationExpiresAt?: Date;
};

type ValidatedImage = {
  bytes: Buffer;
  sha256: string;
  mimeType: 'image/jpeg' | 'image/png' | 'image/webp';
  width: number;
  height: number;
};

@Injectable()
export class CompanionAttachmentService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(CompanionAttachmentService.name);
  private cleanupTimer?: NodeJS.Timeout;
  private cleanupWork?: Promise<void>;
  private stopping = false;

  constructor(
    private readonly storageService: StorageService,
    private readonly prisma: PrismaService,
    private readonly mediaService: MediaService,
  ) {}

  onModuleInit(): void {
    if (process.env.PLATFORM_RUNTIME_ENABLED !== 'true' || process.env.PLATFORM_MEDIA_CLEANUP_ENABLED !== 'true') return;
    try {
      validatePlatformMediaEnv();
      this.storageService.getProvider();
    } catch {
      this.logger.error('Media cleanup worker configuration is unavailable');
      return;
    }
    this.cleanupTimer = setInterval(() => {
      if (this.stopping || this.cleanupWork) return;
      this.cleanupWork = this.cleanupExpired().then(() => undefined).catch(() => {
        this.logger.warn('Companion attachment cleanup pass failed');
      }).finally(() => { this.cleanupWork = undefined; });
    }, 60_000);
    this.cleanupTimer.unref();
  }

  stopAcceptingWork(): void {
    this.stopping = true;
    if (this.cleanupTimer) clearInterval(this.cleanupTimer);
    this.cleanupTimer = undefined;
  }

  async drain(): Promise<void> {
    this.stopAcceptingWork();
    await this.cleanupWork;
  }

  onModuleDestroy(): Promise<void> { return this.drain(); }

  async allocateAttachment(input: CompanionAttachmentInit): Promise<InitCompanionAttachmentResponse> {
    if (!input.ownerId || !input.conversationId || !input.requestId || !/^[a-f0-9]{64}$/i.test(input.requestHash)) {
      throw new CompanionAttachmentError('INVALID_INPUT', 400);
    }
    if (!isSupportedCompanionImageDescriptor(input.filename, input.mimeType, input.size)) {
      throw new CompanionAttachmentError('INVALID_IMAGE_DESCRIPTOR', 400);
    }

    const allocated = await this.prisma.$transaction(async (tx) => {
      await tx.$executeRaw(Prisma.sql`SELECT pg_advisory_xact_lock(0, 0)`);
      await tx.$executeRaw(Prisma.sql`SELECT pg_advisory_xact_lock(hashtextextended(${input.ownerId}, 0))`);
      const existing = await tx.mediaAsset.findUnique({
        where: { uploaderId_companionRequestId: { uploaderId: input.ownerId, companionRequestId: input.requestId } },
      });
      if (existing) {
        if (existing.companionConversationId !== input.conversationId || existing.companionRequestHash !== input.requestHash.toLowerCase()) {
          throw new CompanionAttachmentError('REQUEST_MISMATCH', 409);
        }
        if (existing.revokedAt || existing.purgedAt || existing.status === 'FAILED' || !existing.payloadExpiresAt || existing.payloadExpiresAt <= new Date()) {
          throw new CompanionAttachmentError('REQUEST_CLOSED', existing.payloadExpiresAt && existing.payloadExpiresAt <= new Date() ? 410 : 409);
        }
        return existing;
      }

      const pendingCount = await tx.mediaAsset.count({
        where: { accessClass: 'COMPANION_PRIVATE', uploaderId: input.ownerId, status: 'PENDING', purgedAt: null },
      });
      const actorCount = await tx.mediaAsset.count({
        where: { accessClass: 'COMPANION_PRIVATE', uploaderId: input.ownerId, purgedAt: null },
      });
      const totalCount = await tx.mediaAsset.count({
        where: { accessClass: 'COMPANION_PRIVATE', purgedAt: null },
      });
      if (pendingCount >= MAX_PENDING_PER_ACTOR) throw new CompanionAttachmentError('TOO_MANY_PENDING_UPLOADS', 429);
      if (actorCount >= MAX_TOTAL_PER_ACTOR || totalCount >= MAX_TOTAL_ATTACHMENTS) {
        throw new CompanionAttachmentError('STORAGE_LIMIT_EXCEEDED', 429);
      }

      const id = randomUUID();
      const expiresAt = new Date(Math.min(Date.now() + ATTACHMENT_TTL_MS, input.authorizationExpiresAt?.getTime() ?? Number.POSITIVE_INFINITY));
      if (expiresAt <= new Date()) throw new CompanionAttachmentError('NOT_AUTHORIZED', 403);
      const storageKey = this.storageService.getProvider().createPrivateStorageKey({
        mediaAssetId: id,
        filename: input.filename,
        mimeType: input.mimeType,
        folder: 'companion',
      });
      return tx.mediaAsset.create({
        data: {
          id,
          filename: input.filename,
          storageKey,
          mimeType: input.mimeType,
          size: input.size,
          type: 'IMAGE',
          status: 'PENDING',
          accessClass: 'COMPANION_PRIVATE',
          uploaderId: input.ownerId,
          companionConversationId: input.conversationId,
          companionRequestId: input.requestId,
          companionRequestHash: input.requestHash.toLowerCase(),
          payloadExpiresAt: expiresAt,
        },
      });
    });

    return {
      attachmentId: allocated.id,
      status: 'ALLOCATED',
      uploadPath: `/api/learning-companion/conversations/${input.conversationId}/attachments/${allocated.id}/upload`,
      expiresAt: allocated.payloadExpiresAt!.toISOString(),
    };
  }

  async storeAttachmentBytes(identity: CompanionAttachmentIdentity, bytes: Buffer): Promise<InternalCompanionAttachmentView> {
    const record = await this.findOwned(identity);
    if (this.state(record) !== 'ALLOCATED') {
      if (this.state(record) === 'READY') {
        let replay: ValidatedImage;
        try { replay = await this.validateImage(record, bytes); }
        catch { throw new CompanionAttachmentError('REQUEST_MISMATCH', 409); }
        if (replay.sha256 === this.validation(record)?.sha256) return this.formatView(record);
        throw new CompanionAttachmentError('REQUEST_MISMATCH', 409);
      }
      throw new CompanionAttachmentError(this.state(record) === 'EXPIRED' ? 'EXPIRED' : 'INVALID_STATE', 409);
    }
    if (bytes.length !== record.size || bytes.length > MAX_COMPANION_IMAGE_BYTES) {
      await this.failUpload(record.id);
      throw new CompanionAttachmentError('INVALID_IMAGE_SIZE', 400);
    }

    let image: ValidatedImage;
    try {
      image = await this.validateImage(record, bytes);
    } catch {
      await this.failUpload(record.id);
      throw new CompanionAttachmentError('INVALID_IMAGE_CONTENT', 400);
    }

    // Reserve the single storage key before I/O. A durable CAS prevents two
    // workers from overwriting one another without holding a DB lock over I/O.
    const uploadClaim = randomUUID();
    const claim = await this.prisma.mediaAsset.updateMany({
      where: {
        id: record.id,
        uploaderId: identity.ownerId,
        companionConversationId: identity.conversationId,
        accessClass: 'COMPANION_PRIVATE',
        status: 'PENDING',
        companionValidation: { equals: Prisma.DbNull },
        revokedAt: null,
        payloadExpiresAt: { gt: new Date() },
      },
      data: { companionValidation: { uploadClaim, sha256: image.sha256 } },
    });
    if (claim.count !== 1) {
      const current = await this.findOwned(identity);
      if (this.state(current) === 'READY' && this.validation(current)?.sha256 === image.sha256) return this.formatView(current);
      if (this.state(current) === 'READY') throw new CompanionAttachmentError('REQUEST_MISMATCH', 409);
      if (this.state(current) === 'ALLOCATED' && this.uploadClaim(current)) {
        throw new CompanionAttachmentError('UPLOAD_IN_PROGRESS', 409);
      }
      throw new CompanionAttachmentError(this.state(current) === 'EXPIRED' ? 'EXPIRED' : 'INVALID_STATE', 409);
    }

    const directory = await mkdtemp(path.join(tmpdir(), 'nexedu-companion-'));
    const filePath = path.join(directory, 'image');
    try {
      await writeFile(filePath, image.bytes, { flag: 'wx', mode: 0o600 });
      await this.storageService.getProviderForStorageKey(record.storageKey).uploadPrivateFile(record.storageKey, {
        filePath,
        mimeType: image.mimeType,
        size: image.bytes.length,
        sha256: image.sha256,
      });
    } catch (error) {
      await this.prisma.mediaAsset.updateMany({
        where: { id: record.id, companionValidation: { equals: { uploadClaim, sha256: image.sha256 } }, revokedAt: null },
        data: { status: 'FAILED', revokedAt: new Date() },
      });
      try { await this.purgeStorage(record); }
      catch { this.logger.warn(`Companion attachment cleanup pending for ${record.id}`); }
      throw error;
    } finally {
      await rm(directory, { recursive: true, force: true });
    }

    const update = await this.prisma.mediaAsset.updateMany({
      where: {
        id: record.id,
        uploaderId: identity.ownerId,
        companionConversationId: identity.conversationId,
        accessClass: 'COMPANION_PRIVATE',
        status: 'PENDING',
        companionValidation: { equals: { uploadClaim, sha256: image.sha256 } },
        revokedAt: null,
        payloadExpiresAt: { gt: new Date() },
      },
      data: {
        status: 'UPLOADED',
        mimeType: image.mimeType,
        size: image.bytes.length,
        companionValidation: { sha256: image.sha256, mimeType: image.mimeType, size: image.bytes.length, width: image.width, height: image.height },
      },
    });
    if (update.count !== 1) {
      const current = await this.findOwned(identity);
      if (this.state(current) === 'READY') {
        if (this.validation(current)?.sha256 === image.sha256) return this.formatView(current);
        throw new CompanionAttachmentError('REQUEST_MISMATCH', 409);
      }
      try { await this.storageService.getProviderForStorageKey(record.storageKey).deleteFile(record.storageKey); }
      catch {
        await this.prisma.mediaAsset.updateMany({
          where: { id: record.id, accessClass: 'COMPANION_PRIVATE', purgedAt: { not: null } },
          data: { purgedAt: null },
        });
        this.logger.warn(`Companion attachment cleanup pending for ${record.id}`);
      }
      throw new CompanionAttachmentError('INVALID_STATE', 409);
    }
    return this.getAttachmentView(identity);
  }

  async getAttachmentView(identity: CompanionAttachmentIdentity): Promise<InternalCompanionAttachmentView> {
    return this.formatView(await this.findOwned(identity));
  }

  async getAttachmentBytes(identity: CompanionAttachmentIdentity): Promise<{ stream: unknown; mimeType: string; size: number; sha256: string }> {
    const record = await this.findOwned(identity);
    if (this.state(record) !== 'READY') throw new CompanionAttachmentError(this.state(record) === 'EXPIRED' ? 'EXPIRED' : 'NOT_READY', 409);
    const validation = this.validation(record);
    if (!validation) throw new CompanionAttachmentError('NOT_READY', 409);
    const response = await this.storageService.getProviderForStorageKey(record.storageKey).getPrivateFile(record.storageKey);
    return { stream: response.body, mimeType: validation.mimeType, size: validation.size, sha256: validation.sha256 };
  }

  async revokeAttachment(identity: CompanionAttachmentIdentity): Promise<{ attachmentId: string; status: 'REVOKED'; purgePending: boolean }> {
    const record = await this.findOwned(identity);
    await this.prisma.mediaAsset.updateMany({
      where: { id: record.id, uploaderId: identity.ownerId, companionConversationId: identity.conversationId, revokedAt: null },
      data: { revokedAt: new Date() },
    });
    let purgePending = false;
    try {
      await this.purgeStorage(record);
    } catch {
      purgePending = true;
      this.logger.warn(`Companion attachment purge pending for ${record.id}`);
    }
    return { attachmentId: record.id, status: 'REVOKED', purgePending };
  }

  async revokeConversation(ownerId: string, conversationId: string): Promise<{ conversationId: string; revokedCount: number; purgePendingCount: number }> {
    const fenced = await this.prisma.mediaAsset.updateMany({
      where: { accessClass: 'COMPANION_PRIVATE', uploaderId: ownerId, companionConversationId: conversationId, revokedAt: null },
      data: { revokedAt: new Date() },
    });
    const records = await this.prisma.mediaAsset.findMany({
      where: { accessClass: 'COMPANION_PRIVATE', uploaderId: ownerId, companionConversationId: conversationId, purgedAt: null },
      take: MAX_TOTAL_PER_ACTOR,
    });
    let purgePendingCount = 0;
    for (const record of records) {
      try { await this.purgeStorage(record); }
      catch {
        purgePendingCount += 1;
        this.logger.warn(`Companion attachment purge pending for ${record.id}`);
      }
    }
    return { conversationId, revokedCount: fenced.count, purgePendingCount };
  }

  async cleanupExpired(now = new Date()): Promise<number> {
    const records = await this.prisma.mediaAsset.findMany({
      where: {
        accessClass: 'COMPANION_PRIVATE',
        purgedAt: null,
        OR: [{ revokedAt: { not: null } }, { payloadExpiresAt: { lte: now } }],
      },
      orderBy: [{ revokedAt: 'asc' }, { payloadExpiresAt: 'asc' }],
      take: CLEANUP_BATCH_SIZE,
    });
    let purged = 0;
    for (const record of records) {
      try {
        await this.purgeStorage(record);
        purged += 1;
      } catch {
        this.logger.warn(`Companion attachment purge pending for ${record.id}`);
      }
    }
    const tombstoneBefore = new Date(now.getTime() - TOMBSTONE_TTL_MS);
    await this.prisma.mediaAsset.deleteMany({
      where: { accessClass: 'COMPANION_PRIVATE', purgedAt: { lt: tombstoneBefore } },
    });
    return purged + await this.mediaService.retryPendingDeletes(now);
  }

  private async validateImage(record: MediaAsset, bytes: Buffer): Promise<ValidatedImage> {
    const image = sharp(bytes, { limitInputPixels: 20_000_000, animated: true }).timeout({ seconds: 10 });
    const metadata = await image.metadata();
    const mimeType = metadata.format === 'jpeg' ? 'image/jpeg' : metadata.format === 'png' ? 'image/png' : metadata.format === 'webp' ? 'image/webp' : null;
    if (!mimeType || mimeType !== record.mimeType || (metadata.pages ?? 1) !== 1
      || !metadata.width || !metadata.height || metadata.width > 8192 || metadata.height > 8192
      || metadata.width * metadata.height > 20_000_000) {
      throw new CompanionAttachmentError('INVALID_IMAGE_CONTENT', 400);
    }
    const output = await image.rotate().toFormat(metadata.format as 'jpeg' | 'png' | 'webp').toBuffer({ resolveWithObject: true });
    if (output.data.length < 1 || output.data.length > MAX_COMPANION_IMAGE_BYTES
      || output.info.width > 8192 || output.info.height > 8192 || output.info.width * output.info.height > 20_000_000) {
      throw new CompanionAttachmentError('INVALID_IMAGE_CONTENT', 400);
    }
    return {
      bytes: output.data,
      sha256: createHash('sha256').update(output.data).digest('hex'),
      mimeType,
      width: output.info.width,
      height: output.info.height,
    };
  }

  private async findOwned(identity: CompanionAttachmentIdentity): Promise<MediaAsset> {
    const record = await this.prisma.mediaAsset.findFirst({
      where: {
        id: identity.attachmentId,
        uploaderId: identity.ownerId,
        companionConversationId: identity.conversationId,
        accessClass: 'COMPANION_PRIVATE',
      },
    });
    if (!record) throw new CompanionAttachmentError('NOT_FOUND', 404);
    return record;
  }

  private async failUpload(id: string): Promise<void> {
    await this.prisma.mediaAsset.updateMany({ where: { id, status: 'PENDING', companionValidation: { equals: Prisma.DbNull }, revokedAt: null }, data: { status: 'FAILED' } });
  }

  private async purgeStorage(record: MediaAsset): Promise<void> {
    if (record.purgedAt) return;
    await this.storageService.getProviderForStorageKey(record.storageKey).deleteFile(record.storageKey);
    await this.prisma.mediaAsset.updateMany({
      where: { id: record.id, accessClass: 'COMPANION_PRIVATE', purgedAt: null },
      data: { purgedAt: new Date(), filename: 'purged', companionValidation: Prisma.DbNull },
    });
  }

  private state(record: MediaAsset): CompanionAttachmentView['status'] {
    if (record.purgedAt) return 'PURGED';
    if (record.revokedAt) return 'REVOKED';
    if (record.payloadExpiresAt && record.payloadExpiresAt <= new Date()) return 'EXPIRED';
    if (record.status === 'UPLOADED') return 'READY';
    if (record.status === 'FAILED') return 'FAILED';
    return 'ALLOCATED';
  }

  private validation(record: MediaAsset): { sha256: string; mimeType: string; size: number; width: number; height: number } | null {
    if (!record.companionValidation || typeof record.companionValidation !== 'object' || Array.isArray(record.companionValidation)) return null;
    const value = record.companionValidation as Record<string, unknown>;
    if (typeof value.sha256 !== 'string' || typeof value.mimeType !== 'string' || typeof value.size !== 'number'
      || typeof value.width !== 'number' || typeof value.height !== 'number') return null;
    return { sha256: value.sha256, mimeType: value.mimeType, size: value.size, width: value.width, height: value.height };
  }

  private uploadClaim(record: MediaAsset): string | null {
    if (!record.companionValidation || typeof record.companionValidation !== 'object' || Array.isArray(record.companionValidation)) return null;
    const value = record.companionValidation as Record<string, unknown>;
    return typeof value.uploadClaim === 'string' ? value.uploadClaim : null;
  }

  private formatView(record: MediaAsset): InternalCompanionAttachmentView {
    const validation = this.validation(record);
    return {
      attachmentId: record.id,
      status: this.state(record),
      mimeType: (validation?.mimeType || record.mimeType) as CompanionAttachmentView['mimeType'],
      size: validation?.size || record.size,
      ...(validation ? { width: validation.width, height: validation.height } : {}),
      ...(this.state(record) === 'READY' && validation ? { sha256: validation.sha256 } : {}),
      expiresAt: (record.payloadExpiresAt || record.createdAt).toISOString(),
    };
  }
}
