import { Injectable, Logger, OnModuleDestroy, OnModuleInit, Optional } from '@nestjs/common';
import type { ApiResponse, CreateNotificationBroadcast, NotificationBroadcastChannel, NotificationBroadcastDto } from '@lms/types';
import { canonicalRole, internalHeaders, readRuntimeSystemConfig } from '@lms/nestjs-common';
import crypto, { randomUUID } from 'node:crypto';
import { fetchWithTimeout } from '../lib/http.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { EmailDeliveryService } from './email-delivery.service.js';
import {
  EmailDeliveryError,
  isAdminEmailDeliveryReceipt,
  SAFE_EMAIL_FAILURES,
  sendAdminNotificationEmail,
  type AdminEmailDeliveryReceipt,
} from './resend.adapter.js';

const BATCH_SIZE = 100;
const MAX_ATTEMPTS = 5;
const RETRY_BASE_MS = 15_000;
const CLAIM_STALE_MS = 2 * 60_000;

type BroadcastCommand = CreateNotificationBroadcast;
type BroadcastCounts = { PENDING: number; PROCESSING: number; SENT: number; FAILED: number };

function isUniqueConstraintError(error: unknown): boolean {
  return Boolean(error && typeof error === 'object' && 'code' in error && error.code === 'P2002');
}

function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (character) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;',
  })[character]!);
}

function renderBroadcastEmailHtml(title: string, body: string): string {
  const safeTitle = escapeHtml(title);
  const safeBody = escapeHtml(body).replace(/\r?\n/g, '<br/>');
  return `<div style="font-family:Arial,Helvetica,sans-serif;max-width:600px;margin:0 auto;color:#172033;">
  <h2 style="margin:0 0 12px;color:#174ea6;">${safeTitle}</h2>
  <div style="font-size:15px;line-height:1.6;color:#334155;">${safeBody}</div>
  <p style="margin-top:20px;font-size:12px;color:#64748b;">Thông báo từ hệ thống NexEdu.</p>
</div>`;
}

function broadcastMatches(broadcast: any, command: BroadcastCommand, adminId: string): boolean {
  return broadcast.createdBy === adminId
    && broadcast.audience === command.audience
    && (broadcast.channel ?? 'IN_APP') === (command.channel ?? 'IN_APP')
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

  constructor(
    private readonly prisma: PrismaService,
    @Optional() private readonly emailDelivery?: EmailDeliveryService,
  ) {}

  async onModuleInit(): Promise<void> {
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

    const channel: NotificationBroadcastChannel = command.channel ?? 'IN_APP';
    const recipientChannels: Array<'IN_APP' | 'EMAIL'> = channel === 'BOTH' ? ['IN_APP', 'EMAIL'] : [channel];

    try {
      await this.prisma.$transaction(async (tx: any) => {
        await tx.notificationBroadcast.create({
          data: {
            id: command.commandId,
            commandId: command.commandId,
            audience: command.audience,
            channel,
            title: command.title,
            body: command.body,
            createdBy: adminId,
            recipientCount: userIds.length,
            traceId,
            status: 'QUEUED',
          },
        });
        const recipientRows = userIds.flatMap((userId: string) =>
          recipientChannels.map((recipientChannel) => ({
            broadcastId: command.commandId,
            userId,
            channel: recipientChannel,
          })),
        );
        for (let offset = 0; offset < recipientRows.length; offset += 500) {
          const batch = recipientRows.slice(offset, offset + 500);
          await tx.notificationBroadcastRecipient.createMany({
            data: batch,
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
    const failed = await this.prisma.notificationBroadcastRecipient.findMany({
      where: { broadcastId: id, status: 'FAILED' },
      select: { id: true, userId: true, channel: true, lastErrorCode: true },
    });
    const emails = await this.prisma.notification.findMany({
      where: { sourceResourceType: 'ADMIN_BROADCAST', sourceResourceId: id, channel: 'EMAIL' },
      select: { eventId: true, status: true, lastError: true },
    });
    const byEvent = new Map(emails.map((email) => [email.eventId, email]));
    const retryableIds: string[] = [];
    for (const recipient of failed) {
      if (recipient.channel !== 'EMAIL') {
        retryableIds.push(recipient.id);
        continue;
      }
      if (['EMAIL_DELIVERY_UNCERTAIN', 'BROADCAST_EMAIL_DISPATCH_STARTED'].includes(recipient.lastErrorCode || '')) continue;
      const eventId = `admin-broadcast-email:${id}:${recipient.userId}`;
      const notification = byEvent.get(eventId);
      const safeNotificationError = notification?.status === 'FAILED'
        && SAFE_EMAIL_FAILURES.includes(notification.lastError || '');
      const knownNoDispatch = !notification
        && ['BROADCAST_EMAIL_RECIPIENT_LOOKUP_FAILED', 'BROADCAST_EMAIL_CLAIM_RECOVERED', 'EMAIL_RECIPIENT_MISSING', 'EMAIL_DISABLED_BY_CONFIG'].includes(recipient.lastErrorCode || '');
      if (safeNotificationError || knownNoDispatch) retryableIds.push(recipient.id);
    }
    const retried = await this.prisma.notificationBroadcastRecipient.updateMany({
      where: { broadcastId: id, id: { in: retryableIds }, status: 'FAILED' },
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
        data: { status: 'PROCESSING', claimToken, claimedAt: new Date(), attemptCount: { increment: 1 }, lastErrorCode: 'BROADCAST_CLAIMED' },
      });
      const claimed = await this.prisma.notificationBroadcastRecipient.findMany({ where: { claimToken, status: 'PROCESSING' } });
      if (claimed.length === 0) return;

      const broadcast = await this.prisma.notificationBroadcast.findUnique({ where: { id: broadcastId } });
      if (!broadcast) return;

      const inAppClaimed = claimed.filter((recipient: { channel?: string }) => (recipient.channel ?? 'IN_APP') === 'IN_APP');
      const emailClaimed = claimed.filter((recipient: { channel?: string }) => recipient.channel === 'EMAIL');

      if (inAppClaimed.length > 0) {
        await this.deliverInAppBatch(broadcast, inAppClaimed, claimToken);
      }
      if (emailClaimed.length > 0) {
        await this.deliverEmailBatch(broadcast, emailClaimed, claimToken);
      }
      await this.refreshStatus(broadcastId);
    } catch {
      this.logger.error({ errorCode: 'BROADCAST_WORKER_BATCH_FAILED' }, 'Broadcast worker batch failed');
    }
  }

  private async deliverInAppBatch(
    broadcast: any,
    claimed: Array<{ id: string; userId: string; attemptCount: number }>,
    claimToken: string,
  ): Promise<void> {
    try {
      const deliveredAt = new Date();
      await this.prisma.$transaction(async (tx: any) => {
        await tx.notification.createMany({
          data: claimed.map((recipient) => ({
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
          where: { id: { in: claimed.map((recipient) => recipient.id) }, status: 'PROCESSING', claimToken },
          data: { status: 'SENT', deliveredAt, claimToken: null, claimedAt: null, lastErrorCode: null },
        });
      });
    } catch {
      await this.requeueOrFailClaimed(claimed, claimToken, 'BROADCAST_BATCH_DELIVERY_FAILED');
      this.logger.warn({ errorCode: 'BROADCAST_BATCH_DELIVERY_FAILED', broadcastId: broadcast.id, traceId: broadcast.traceId }, 'Broadcast delivery batch failed');
    }
  }

  private async deliverEmailBatch(
    broadcast: any,
    claimed: Array<{ id: string; userId: string; attemptCount: number }>,
    claimToken: string,
  ): Promise<void> {
    const emailFlag = await readRuntimeSystemConfig({
      caller: 'platform-notification',
      key: 'email_notifications_enabled',
      fallback: true,
      validate: (value): value is boolean => typeof value === 'boolean',
      traceId: broadcast.traceId || '',
    });

    const recipientsInfo = emailFlag.value ? await this.fetchRecipientContacts(
      claimed.map((recipient) => recipient.userId),
      broadcast.traceId || '',
    ) : null;
    if (recipientsInfo && !recipientsInfo.ok) {
      await this.requeueOrFailClaimed(claimed, claimToken, 'BROADCAST_EMAIL_RECIPIENT_LOOKUP_FAILED');
      return;
    }

    const html = renderBroadcastEmailHtml(broadcast.title, broadcast.body);
    const subject = `[NexEdu] ${broadcast.title}`;
    const sendEmailFn = (to: string, subj: string, bodyHtml: string, idempotencyKey: string): Promise<AdminEmailDeliveryReceipt> =>
      this.emailDelivery
        ? this.emailDelivery.sendAdminNotificationEmail(to, subj, bodyHtml, idempotencyKey)
        : sendAdminNotificationEmail(to, subj, bodyHtml, idempotencyKey);

    const retryCandidates: Array<{ id: string; userId: string; attemptCount: number }> = [];

    for (const recipient of claimed) {
      const eventId = `admin-broadcast-email:${broadcast.id}:${recipient.userId}`;
      const contact = recipientsInfo?.contacts.get(recipient.userId);
      const started = await this.prisma.notificationBroadcastRecipient.updateMany({
        where: { id: recipient.id, status: 'PROCESSING', claimToken, lastErrorCode: 'BROADCAST_CLAIMED' },
        data: { lastErrorCode: 'BROADCAST_EMAIL_DISPATCH_STARTED' },
      });
      if (started.count !== 1) continue;

      // A single-email retry competes for this same Notification, independently of the batch token.
      const metadata = { broadcastId: broadcast.id, audience: broadcast.audience };
      const inserted = await this.prisma.notification.createMany({
        data: [{
          eventId, userId: recipient.userId, type: 'ADMIN_BROADCAST', channel: 'EMAIL', status: 'PENDING',
          title: broadcast.title, body: broadcast.body, metadata, traceId: broadcast.traceId,
          sourceService: 'notification-service', sourceResourceType: 'ADMIN_BROADCAST', sourceResourceId: broadcast.id,
          attemptCount: 1,
        }],
        skipDuplicates: true,
      });
      if (!inserted.count) {
        const claimedEmail = await this.prisma.notification.updateMany({
          where: { eventId, status: 'FAILED', lastError: { in: SAFE_EMAIL_FAILURES } },
          data: { status: 'PENDING', lastError: null, attemptCount: { increment: 1 } },
        });
        if (claimedEmail.count !== 1) {
          const row = await this.prisma.notification.findUnique({
            where: { eventId }, select: { status: true, sentAt: true, metadata: true },
          });
          const proof = row?.metadata;
          const simulated = row?.status === 'MOCKED';
          if (proof && typeof proof === 'object' && !Array.isArray(proof)
            && (simulated || (row.status === 'SENT' && row.sentAt))
            && isAdminEmailDeliveryReceipt({ ...proof, simulated })) {
            await this.prisma.notificationBroadcastRecipient.updateMany({
              where: { id: recipient.id, status: 'PROCESSING', claimToken },
              data: { status: 'SENT', deliveredAt: row.sentAt ?? new Date(), claimToken: null, claimedAt: null, lastErrorCode: null },
            });
          } else {
            await this.markEmailClaimUncertain(recipient.id, claimToken);
          }
          continue;
        }
      }

      let receipt: AdminEmailDeliveryReceipt | undefined;
      let failure: string | null = !emailFlag.value ? 'EMAIL_DISABLED_BY_CONFIG' : 'EMAIL_RECIPIENT_MISSING';
      if (emailFlag.value && contact?.email) {
        try {
          const result = await sendEmailFn(contact.email, subject, html, eventId);
          if (!isAdminEmailDeliveryReceipt(result)) throw new EmailDeliveryError('EMAIL_DELIVERY_UNCERTAIN');
          receipt = result;
          failure = null;
        } catch (error) {
          failure = error instanceof EmailDeliveryError ? error.code : 'EMAIL_DELIVERY_UNCERTAIN';
        }
      }

      const deliveredAt = receipt ? new Date() : null;
      try {
        const stored = await this.prisma.notification.updateMany({
          where: { eventId, status: 'PENDING' },
          data: {
            status: !receipt ? 'FAILED' : receipt.deliveryMode === 'DEV_SINK' ? 'MOCKED' : 'SENT',
            sentAt: receipt?.deliveryMode === 'RESEND' ? deliveredAt : null,
            lastError: failure,
            metadata: receipt ? {
              ...metadata, deliveryMode: receipt.deliveryMode,
              ...(receipt.deliveryMode === 'DEV_SINK' ? { sinkRecordedAt: receipt.sinkRecordedAt } : { messageId: receipt.messageId }),
            } : metadata,
          },
        });
        if (stored.count !== 1) throw new Error('BROADCAST_RECEIPT_NOT_STORED');
      } catch {
        await this.markEmailClaimUncertain(recipient.id, claimToken);
        continue;
      }
      if (failure === 'EMAIL_DELIVERY_RETRYABLE' || failure === 'EMAIL_DELIVERY_UNAVAILABLE') {
        retryCandidates.push(recipient);
        continue;
      }
      await this.prisma.notificationBroadcastRecipient.updateMany({
        where: { id: recipient.id, status: 'PROCESSING', claimToken },
        data: { status: receipt ? 'SENT' : 'FAILED', deliveredAt, claimToken: null, claimedAt: null, lastErrorCode: failure },
      });
    }
    if (retryCandidates.length > 0) {
      await this.requeueOrFailClaimed(retryCandidates, claimToken, 'BROADCAST_EMAIL_DELIVERY_FAILED');
    }
  }

  private async markEmailClaimUncertain(id: string, claimToken: string): Promise<void> {
    await this.prisma.notificationBroadcastRecipient.updateMany({
      where: { id, status: 'PROCESSING', claimToken },
      data: { status: 'FAILED', claimToken: null, claimedAt: null, lastErrorCode: 'EMAIL_DELIVERY_UNCERTAIN' },
    });
  }

  private async requeueOrFailClaimed(
    claimed: Array<{ id: string; attemptCount: number }>,
    claimToken: string,
    lastErrorCode: string,
  ): Promise<void> {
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
          lastErrorCode,
        },
      });
    }
  }

  private async fetchRecipientContacts(
    userIds: string[],
    traceId: string,
  ): Promise<{ ok: true; contacts: Map<string, { email: string; name: string }> } | { ok: false }> {
    const ids = [...new Set(userIds.filter(Boolean))];
    if (ids.length === 0) return { ok: true, contacts: new Map() };
    const baseUrl = (process.env.AUTH_SERVICE_URL || 'http://localhost:3001').replace(/\/$/, '');
    try {
      const response = await fetchWithTimeout(`${baseUrl}/internal/users/batch`, {
        method: 'POST',
        headers: { ...internalHeaders('platform-notification', traceId), 'content-type': 'application/json' },
        body: JSON.stringify({ userIds: ids.slice(0, BATCH_SIZE) }),
      }, Number(process.env.INTERNAL_HTTP_TIMEOUT_MS || '5000'), 'READ');
      const envelope = await response.json().catch(() => null) as ApiResponse<{ users?: unknown }> | null;
      const users = envelope?.success && envelope.code === response.status && envelope.data?.users
        && typeof envelope.data.users === 'object' && !Array.isArray(envelope.data.users)
        ? envelope.data.users as Record<string, unknown>
        : null;
      if (!response.ok || !users) return { ok: false };
      const contacts = new Map<string, { email: string; name: string }>();
      for (const id of ids) {
        const user = users[id];
        if (!user || typeof user !== 'object' || Array.isArray(user)) continue;
        const record = user as { email?: unknown; name?: unknown };
        if (typeof record.email === 'string' && record.email.trim()) {
          contacts.set(id, {
            email: record.email.trim(),
            name: typeof record.name === 'string' ? record.name.trim() : '',
          });
        }
      }
      return { ok: true, contacts };
    } catch {
      return { ok: false };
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
    const broadcastIds = rows.map((row) => row.id);
    const groups = await this.prisma.notificationBroadcastRecipient.groupBy({
      by: ['broadcastId', 'channel', 'status'],
      where: { broadcastId: { in: broadcastIds } },
      _count: { _all: true },
    });
    const countMap = new Map<string, BroadcastCounts>();
    const inAppSentMap = new Map<string, number>();
    for (const group of groups) {
      const counts = countMap.get(group.broadcastId) || { PENDING: 0, PROCESSING: 0, SENT: 0, FAILED: 0 };
      const status = group.status as keyof BroadcastCounts;
      counts[status] += group._count._all;
      countMap.set(group.broadcastId, counts);
      if ((group.channel ?? 'IN_APP') === 'IN_APP' && status === 'SENT') {
        inAppSentMap.set(group.broadcastId, (inAppSentMap.get(group.broadcastId) || 0) + group._count._all);
      }
    }

    const persistedMap = new Map<string, number>();
    const emailSinkMap = new Map<string, number>();
    const emailSentMap = new Map<string, number>();
    const readMap = new Map<string, number>();

    if (typeof this.prisma.notification?.groupBy === 'function') {
      const [notificationGroups, readGroups] = await Promise.all([
        this.prisma.notification.groupBy({
          by: ['sourceResourceId', 'channel', 'status'],
          where: {
            sourceResourceType: 'ADMIN_BROADCAST',
            sourceResourceId: { in: broadcastIds },
          },
          _count: { _all: true },
        }),
        this.prisma.notification.groupBy({
          by: ['sourceResourceId'],
          where: {
            sourceResourceType: 'ADMIN_BROADCAST',
            sourceResourceId: { in: broadcastIds },
            channel: 'IN_APP',
            readAt: { not: null },
          },
          _count: { _all: true },
        }),
      ]);
      for (const group of notificationGroups) {
        const id = group.sourceResourceId;
        if (!id) continue;
        if (group.channel === 'IN_APP') {
          persistedMap.set(id, (persistedMap.get(id) || 0) + group._count._all);
        } else if (group.channel === 'EMAIL') {
          if (group.status === 'MOCKED') {
            emailSinkMap.set(id, (emailSinkMap.get(id) || 0) + group._count._all);
          } else if (group.status === 'SENT') {
            emailSentMap.set(id, (emailSentMap.get(id) || 0) + group._count._all);
          }
        }
      }
      for (const group of readGroups) {
        if (group.sourceResourceId) {
          readMap.set(group.sourceResourceId, group._count._all);
        }
      }
    }

    return rows.map((row) => {
      const counts = countMap.get(row.id) || { PENDING: 0, PROCESSING: 0, SENT: 0, FAILED: 0 };
      const channel: NotificationBroadcastChannel = row.channel ?? 'IN_APP';
      const persistedCount = persistedMap.get(row.id) ?? inAppSentMap.get(row.id) ?? 0;
      return {
        id: row.id,
        audience: row.audience,
        channel,
        title: row.title,
        body: row.body,
        status: row.status,
        recipientCount: row.recipientCount,
        persistedCount,
        deliveredCount: counts.SENT,
        emailSinkCount: emailSinkMap.get(row.id) ?? 0,
        emailSentCount: emailSentMap.get(row.id) ?? 0,
        readCount: readMap.get(row.id) ?? 0,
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
      select: { id: true, broadcastId: true, channel: true, lastErrorCode: true },
      take: 1000,
    });
    if (stale.length === 0) return;
    const inAppClaims = stale.filter((recipient) => recipient.channel !== 'EMAIL');
    const emailBeforeDispatch = stale.filter((recipient) => recipient.channel === 'EMAIL' && recipient.lastErrorCode === 'BROADCAST_CLAIMED');
    const emailUncertain = stale.filter((recipient) => recipient.channel === 'EMAIL' && recipient.lastErrorCode !== 'BROADCAST_CLAIMED');
    for (const [recipients, lastErrorCode] of [
      [inAppClaims, 'BROADCAST_CLAIM_RECOVERED'],
      [emailBeforeDispatch, 'BROADCAST_EMAIL_CLAIM_RECOVERED'],
      [emailUncertain, 'EMAIL_DELIVERY_UNCERTAIN'],
    ] as const) {
      if (recipients.length === 0) continue;
      const uncertain = lastErrorCode === 'EMAIL_DELIVERY_UNCERTAIN';
      await this.prisma.notificationBroadcastRecipient.updateMany({
        where: {
          id: { in: recipients.map((recipient) => recipient.id) },
          status: 'PROCESSING',
          claimedAt: { lt: staleBefore },
          ...(recipients === emailBeforeDispatch ? { lastErrorCode: 'BROADCAST_CLAIMED' } : {}),
        },
        data: {
          status: uncertain ? 'FAILED' : 'PENDING',
          claimToken: null,
          claimedAt: null,
          ...(uncertain ? {} : { nextAttemptAt: new Date() }),
          lastErrorCode,
        },
      });
    }
    for (const id of new Set(stale.map((recipient: { broadcastId: string }) => recipient.broadcastId))) await this.refreshStatus(id);
  }
}
