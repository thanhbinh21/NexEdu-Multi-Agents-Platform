import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import type { ApiResponse, CreateNotificationBroadcast, NotificationBroadcastDto } from '@lms/types';
import { canonicalRole, internalHeaders } from '@lms/nestjs-common';
import crypto, { randomUUID } from 'node:crypto';
import { fetchWithTimeout } from '../lib/http.js';
import { PrismaService } from '../prisma/prisma.service.js';

const BATCH_SIZE = 100;
const MAX_ATTEMPTS = 5;
const RETRY_BASE_MS = 15_000;
const CLAIM_STALE_MS = 2 * 60_000;

type BroadcastCommand = CreateNotificationBroadcast;
type BroadcastCounts = { PENDING: number; PROCESSING: number; SENT: number; FAILED: number };

function isUniqueConstraintError(error: unknown): boolean {
  return Boolean(error && typeof error === 'object' && 'code' in error && error.code === 'P2002');
}

function broadcastMatches(broadcast: any, command: BroadcastCommand, adminId: string): boolean {
  return broadcast.createdBy === adminId
    && broadcast.audience === command.audience
    && broadcast.title === command.title
    && broadcast.body === command.body;
}

@Injectable()
export class NotificationBroadcastService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(NotificationBroadcastService.name);
  private timer: NodeJS.Timeout | null = null;
  private activeBatch: Promise<void> | null = null;
  private stopping = false;
  private enabled = false;
  private startupReady = false;

  constructor(private readonly prisma: PrismaService) {}

  async onModuleInit(): Promise<void> {
    if (process.env.PLATFORM_RUNTIME_ENABLED !== 'true' || process.env.PLATFORM_NOTIFICATION_BROADCAST_ENABLED !== 'true') return;
    this.enabled = true;
    try {
      await this.recoverStaleClaims();
    } catch {
      this.logger.error({ errorCode: 'BROADCAST_WORKER_DATABASE_UNAVAILABLE' }, 'Broadcast worker did not start because its database is unavailable');
      return;
    }
    this.startupReady = true;
    this.timer = setInterval(() => void this.processNextBatch(), 2_000);
    this.timer.unref();
    void this.processNextBatch();
  }

  isReady(): boolean { return !this.enabled || this.startupReady; }

  stopAcceptingWork(): void {
    this.stopping = true;
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
  }

  async drain(): Promise<void> {
    this.stopAcceptingWork();
    await this.activeBatch;
  }

  onModuleDestroy(): Promise<void> { return this.drain(); }

  async create(command: BroadcastCommand, adminId: string, traceId: string): Promise<NotificationBroadcastDto> {
    const existing = await this.prisma.notificationBroadcast.findUnique({ where: { commandId: command.commandId } });
    if (existing) return this.replayOrConflict(existing, command, adminId);

    const audienceSnapshot = await this.fetchAudience(command.audience, traceId);
    const userIds = audienceSnapshot.userIds;
    if (userIds.length === 0) throw new Error('BROADCAST_AUDIENCE_EMPTY');
    if (command.expectedSnapshotHash && command.expectedSnapshotHash.toLowerCase() !== audienceSnapshot.snapshotHash.toLowerCase()) {
      const driftError = new Error('BROADCAST_AUDIENCE_DRIFT') as Error & {
        recipientCount?: number;
        snapshotHash?: string;
      };
      driftError.recipientCount = userIds.length;
      driftError.snapshotHash = audienceSnapshot.snapshotHash;
      throw driftError;
    }

    try {
      await this.prisma.$transaction(async (tx: any) => {
        await tx.notificationBroadcast.create({
          data: {
            id: command.commandId,
            commandId: command.commandId,
            audience: command.audience,
            title: command.title,
            body: command.body,
            createdBy: adminId,
            recipientCount: userIds.length,
            traceId,
            status: 'QUEUED',
          },
        });
        for (let offset = 0; offset < userIds.length; offset += 500) {
          const batch = userIds.slice(offset, offset + 500);
          await tx.notificationBroadcastRecipient.createMany({
            data: batch.map((userId: string) => ({ broadcastId: command.commandId, userId })),
            skipDuplicates: true,
          });
        }
      });
    } catch (error) {
      if (isUniqueConstraintError(error)) {
        const replay = await this.prisma.notificationBroadcast.findUnique({ where: { commandId: command.commandId } });
        if (replay) return this.replayOrConflict(replay, command, adminId);
      }
      throw error;
    }

    const created = await this.get(command.commandId);
    if (this.enabled) void this.processNextBatch();
    return created;
  }

  async list(page: number, limit: number): Promise<{ items: NotificationBroadcastDto[]; pagination: { page: number; limit: number; total: number; totalPages: number } }> {
    const [rows, total] = await Promise.all([
      this.prisma.notificationBroadcast.findMany({
        orderBy: { createdAt: 'desc' }, skip: (page - 1) * limit, take: limit,
      }),
      this.prisma.notificationBroadcast.count(),
    ]);
    const items = await this.addCounts(rows);
    const names = await this.fetchAdminNames(rows.map((row: { createdBy: string }) => row.createdBy), rows[0]?.traceId || '');
    return {
      items: items.map((item) => ({ ...item, createdByName: names.get(item.createdBy) || null })),
      pagination: { page, limit, total, totalPages: Math.ceil(total / limit) },
    };
  }

  async get(id: string): Promise<NotificationBroadcastDto> {
    const row = await this.prisma.notificationBroadcast.findUnique({ where: { id } });
    if (!row) throw new Error('BROADCAST_NOT_FOUND');
    return (await this.addCounts([row]))[0]!;
  }

  async retry(id: string): Promise<NotificationBroadcastDto> {
    const broadcast = await this.prisma.notificationBroadcast.findUnique({ where: { id } });
    if (!broadcast) throw new Error('BROADCAST_NOT_FOUND');
    const retried = await this.prisma.notificationBroadcastRecipient.updateMany({
      where: { broadcastId: id, status: 'FAILED' },
      data: { status: 'PENDING', attemptCount: 0, nextAttemptAt: new Date(), claimToken: null, claimedAt: null, lastErrorCode: null },
    });
    if (retried.count === 0) {
      const current = await this.get(id);
      if (current.failedCount === 0) return current;
      throw new Error('BROADCAST_NOT_RETRYABLE');
    }
    await this.refreshStatus(id);
    if (this.enabled) void this.processNextBatch();
    return this.get(id);
  }

  async processNextBatch(): Promise<void> {
    if (this.stopping || this.activeBatch) return;
    const activeBatch = this.processBatch();
    this.activeBatch = activeBatch;
    try {
      await activeBatch;
    } finally {
      if (this.activeBatch === activeBatch) this.activeBatch = null;
    }
  }

  private async processBatch(): Promise<void> {
    try {
      await this.recoverStaleClaims();
      if (this.stopping) return;
      const candidates = await this.prisma.notificationBroadcastRecipient.findMany({
        where: {
          status: 'PENDING',
          nextAttemptAt: { lte: new Date() },
          broadcast: { status: { in: ['QUEUED', 'PROCESSING'] } },
        },
        orderBy: [{ nextAttemptAt: 'asc' }, { createdAt: 'asc' }],
        take: BATCH_SIZE,
        select: { id: true, broadcastId: true },
      });
      if (this.stopping || candidates.length === 0) return;

      const broadcastId = candidates[0]!.broadcastId;
      const selected = candidates.filter((candidate: { broadcastId: string }) => candidate.broadcastId === broadcastId);
      const claimToken = randomUUID();
      if (this.stopping) return;
      await this.prisma.notificationBroadcastRecipient.updateMany({
        where: { id: { in: selected.map((item: { id: string }) => item.id) }, status: 'PENDING' },
        data: { status: 'PROCESSING', claimToken, claimedAt: new Date(), attemptCount: { increment: 1 } },
      });
      const claimed = await this.prisma.notificationBroadcastRecipient.findMany({ where: { claimToken, status: 'PROCESSING' } });
      if (claimed.length === 0) return;

      const broadcast = await this.prisma.notificationBroadcast.findUnique({ where: { id: broadcastId } });
      if (!broadcast) return;

      try {
        const deliveredAt = new Date();
        await this.prisma.$transaction(async (tx: any) => {
          await tx.notification.createMany({
            data: claimed.map((recipient: { userId: string }) => ({
              userId: recipient.userId,
              type: 'ADMIN_BROADCAST',
              channel: 'IN_APP',
              status: 'SENT',
              title: broadcast.title,
              body: broadcast.body,
              metadata: { broadcastId: broadcast.id, audience: broadcast.audience },
              eventId: `admin-broadcast:${broadcast.id}:${recipient.userId}`,
              traceId: broadcast.traceId,
              sourceService: 'notification-service',
              sourceResourceType: 'ADMIN_BROADCAST',
              sourceResourceId: broadcast.id,
              sentAt: deliveredAt,
            })),
            skipDuplicates: true,
          });
          await tx.notificationBroadcastRecipient.updateMany({
            where: { id: { in: claimed.map((recipient: { id: string }) => recipient.id) }, status: 'PROCESSING', claimToken },
            data: { status: 'SENT', deliveredAt, claimToken: null, claimedAt: null, lastErrorCode: null },
          });
        });
      } catch {
        const now = Date.now();
        const failedGroups = new Map<number, { ids: string[]; failed: boolean; nextAttemptAt: Date }>();
        for (const recipient of claimed) {
          const attemptCount = recipient.attemptCount;
          const group = failedGroups.get(attemptCount);
          if (group) {
            group.ids.push(recipient.id);
            continue;
          }
          const failed = recipient.attemptCount >= MAX_ATTEMPTS;
          const backoff = Math.min(RETRY_BASE_MS * (2 ** Math.max(recipient.attemptCount - 1, 0)), 5 * 60_000);
          failedGroups.set(attemptCount, {
            ids: [recipient.id],
            failed,
            nextAttemptAt: new Date(now + backoff),
          });
        }
        for (const group of failedGroups.values()) {
          await this.prisma.notificationBroadcastRecipient.updateMany({
            where: { id: { in: group.ids }, status: 'PROCESSING', claimToken },
            data: {
              status: group.failed ? 'FAILED' : 'PENDING',
              nextAttemptAt: group.nextAttemptAt,
              claimToken: null,
              claimedAt: null,
              lastErrorCode: 'BROADCAST_BATCH_DELIVERY_FAILED',
            },
          });
        }
        this.logger.warn({ errorCode: 'BROADCAST_BATCH_DELIVERY_FAILED', broadcastId, traceId: broadcast.traceId }, 'Broadcast delivery batch failed');
      }
      await this.refreshStatus(broadcastId);
    } catch {
      this.logger.error({ errorCode: 'BROADCAST_WORKER_BATCH_FAILED' }, 'Broadcast worker batch failed');
    }
  }

  private async fetchAudience(
    audience: BroadcastCommand['audience'],
    traceId: string,
  ): Promise<{ userIds: string[]; snapshotHash: string }> {
    const baseUrl = (process.env.AUTH_SERVICE_URL || 'http://localhost:3001').replace(/\/$/, '');
    let response: Response;
    try {
      response = await fetchWithTimeout(
        `${baseUrl}/internal/users/notification-audience?audience=${encodeURIComponent(audience)}`,
        { headers: internalHeaders('platform-notification', traceId) },
        Number(process.env.INTERNAL_HTTP_TIMEOUT_MS || '5000'),
        'READ',
      );
    } catch {
      this.logger.warn({ errorCode: 'AUTH_AUDIENCE_UNAVAILABLE', traceId }, 'Broadcast audience lookup failed');
      throw new Error('AUTH_AUDIENCE_UNAVAILABLE');
    }
    if (!response.ok) {
      this.logger.warn({ errorCode: 'AUTH_AUDIENCE_REJECTED', traceId, status: response.status }, 'Broadcast audience lookup was rejected');
      throw new Error('AUTH_AUDIENCE_UNAVAILABLE');
    }
    const envelope = await response.json().catch(() => null) as ApiResponse<{ userIds?: unknown; snapshotHash?: unknown }> | null;
    if (!envelope || envelope.success !== true || envelope.code !== response.status || !Array.isArray(envelope.data?.userIds)) {
      this.logger.warn({ errorCode: 'AUTH_AUDIENCE_RESPONSE_INVALID', traceId }, 'Broadcast audience response was invalid');
      throw new Error('AUTH_AUDIENCE_UNAVAILABLE');
    }
    const validIds = envelope.data.userIds.filter((id): id is string => typeof id === 'string'
      && id.length > 0
      && id.length <= 255
      && id.trim() === id
      && !/[\u0000-\u001f\u007f]/.test(id));
    if (validIds.length !== envelope.data.userIds.length) {
      this.logger.warn({ errorCode: 'AUTH_AUDIENCE_RESPONSE_INVALID', traceId }, 'Broadcast audience response contained invalid identifiers');
      throw new Error('AUTH_AUDIENCE_UNAVAILABLE');
    }
    const uniqueSorted = [...new Set(validIds)].sort();
    const snapshotHash = typeof envelope.data.snapshotHash === 'string' && /^[a-f0-9]{64}$/i.test(envelope.data.snapshotHash)
      ? envelope.data.snapshotHash
      : crypto.createHash('sha256').update(`${audience}:${uniqueSorted.join(',')}`).digest('hex');
    return { userIds: uniqueSorted, snapshotHash };
  }

  private replayOrConflict(existing: any, command: BroadcastCommand, adminId: string): Promise<NotificationBroadcastDto> {
    if (!broadcastMatches(existing, command, adminId)) throw new Error('BROADCAST_COMMAND_CONFLICT');
    return this.get(existing.id);
  }

  private async addCounts(rows: any[]): Promise<NotificationBroadcastDto[]> {
    if (rows.length === 0) return [];
    const groups = await this.prisma.notificationBroadcastRecipient.groupBy({
      by: ['broadcastId', 'status'],
      where: { broadcastId: { in: rows.map((row) => row.id) } },
      _count: { _all: true },
    });
    const countMap = new Map<string, BroadcastCounts>();
    for (const group of groups) {
      const counts = countMap.get(group.broadcastId) || { PENDING: 0, PROCESSING: 0, SENT: 0, FAILED: 0 };
      counts[group.status as keyof BroadcastCounts] = group._count._all;
      countMap.set(group.broadcastId, counts);
    }
    return rows.map((row) => {
      const counts = countMap.get(row.id) || { PENDING: 0, PROCESSING: 0, SENT: 0, FAILED: 0 };
      return {
        id: row.id,
        audience: row.audience,
        title: row.title,
        body: row.body,
        status: row.status,
        recipientCount: row.recipientCount,
        deliveredCount: counts.SENT,
        pendingCount: counts.PENDING,
        processingCount: counts.PROCESSING,
        failedCount: counts.FAILED,
        createdBy: row.createdBy,
        traceId: row.traceId,
        createdAt: row.createdAt.toISOString(),
        completedAt: row.completedAt?.toISOString() || null,
      };
    });
  }

  private async fetchAdminNames(userIds: string[], traceId: string): Promise<Map<string, string>> {
    const ids = [...new Set(userIds.filter(Boolean))];
    if (ids.length === 0) return new Map();
    const baseUrl = (process.env.AUTH_SERVICE_URL || 'http://localhost:3001').replace(/\/$/, '');
    try {
      const response = await fetchWithTimeout(`${baseUrl}/internal/users/batch`, {
        method: 'POST',
        headers: { ...internalHeaders('platform-notification', traceId), 'content-type': 'application/json' },
        body: JSON.stringify({ userIds: ids.slice(0, 100) }),
      }, Number(process.env.INTERNAL_HTTP_TIMEOUT_MS || '5000'), 'READ');
      const envelope = await response.json().catch(() => null) as ApiResponse<{ users?: unknown }> | null;
      const users = envelope?.success && envelope.code === response.status && envelope.data?.users
        && typeof envelope.data.users === 'object' && !Array.isArray(envelope.data.users)
        ? envelope.data.users as Record<string, unknown>
        : null;
      if (!response.ok || !users) return new Map();
      const names = new Map<string, string>();
      for (const id of ids) {
        const user = users[id];
        if (!user || typeof user !== 'object' || Array.isArray(user)) continue;
        const record = user as { name?: unknown; role?: unknown };
        if (canonicalRole(typeof record.role === 'string' ? record.role : null) === 'admin'
          && typeof record.name === 'string' && record.name.trim()) names.set(id, record.name.trim().slice(0, 120));
      }
      return names;
    } catch {
      this.logger.warn({ errorCode: 'BROADCAST_ACTOR_LOOKUP_FAILED', traceId }, 'Broadcast actor names are unavailable');
      return new Map();
    }
  }

  private async refreshStatus(id: string): Promise<void> {
    const [broadcast, groups] = await Promise.all([
      this.prisma.notificationBroadcast.findUnique({ where: { id }, select: { id: true } }),
      this.prisma.notificationBroadcastRecipient.groupBy({
        by: ['status'], where: { broadcastId: id }, _count: { _all: true },
      }),
    ]);
    if (!broadcast) return;
    const counts: BroadcastCounts = { PENDING: 0, PROCESSING: 0, SENT: 0, FAILED: 0 };
    for (const group of groups) counts[group.status as keyof BroadcastCounts] = group._count._all;
    const status = counts.PROCESSING > 0
      ? 'PROCESSING'
      : counts.PENDING > 0
        ? 'QUEUED'
        : counts.FAILED > 0
          ? 'PARTIAL_FAILURE'
          : 'COMPLETED';
    await this.prisma.notificationBroadcast.update({
      where: { id },
      data: { status, completedAt: status === 'COMPLETED' || status === 'PARTIAL_FAILURE' ? new Date() : null },
    });
  }

  private async recoverStaleClaims(): Promise<void> {
    const staleBefore = new Date(Date.now() - CLAIM_STALE_MS);
    const stale = await this.prisma.notificationBroadcastRecipient.findMany({
      where: { status: 'PROCESSING', claimedAt: { lt: staleBefore } },
      select: { id: true, broadcastId: true },
      take: 1000,
    });
    if (stale.length === 0) return;
    await this.prisma.notificationBroadcastRecipient.updateMany({
      where: { id: { in: stale.map((recipient: { id: string }) => recipient.id) }, status: 'PROCESSING', claimedAt: { lt: staleBefore } },
      data: { status: 'PENDING', claimToken: null, claimedAt: null, nextAttemptAt: new Date(), lastErrorCode: 'BROADCAST_CLAIM_RECOVERED' },
    });
    for (const id of new Set(stale.map((recipient: { broadcastId: string }) => recipient.broadcastId))) await this.refreshStatus(id);
  }
}
