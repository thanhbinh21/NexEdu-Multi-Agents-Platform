import { fetchWithTimeout } from '../lib/http';
import { Injectable, HttpException, HttpStatus } from '@nestjs/common';
import type { ApiResponse } from '@lms/types';
import { logger } from '@lms/logger';
import { z } from 'zod';
import { PrismaService } from '../prisma/prisma.service';
import { writeAuditLog } from '../lib/audit';
import { canonicalRole, hashEvidence, internalHeaders } from '@lms/nestjs-common';
import { enqueueAuthNotificationIntent } from '../notification-outbox/notification-outbox';
import { contributionSupportContextSchema, verifyContributionSupportContext } from './contribution-context';

export const SUPPORT_TICKET_SELECT = {
  id: true, userId: true, courseId: true, orderId: true, sourceRoute: true, traceId: true,
  subject: true, description: true, category: true,
  status: true, priority: true, createdAt: true, updatedAt: true, closedAt: true,
  contextVerifiedAt: true, contextEvidenceHash: true, caseVersion: true,
  replies: {
    orderBy: { createdAt: 'asc' as const },
      select: { id: true, ticketId: true, authorId: true, authorRole: true, message: true, createdAt: true },
  },
  caseEvents: { orderBy: { createdAt: 'asc' as const } },
} as const;

const createTicketSchema = z.object({
  commandId: z.string().uuid().optional(),
  subject: z.string().trim().min(6, 'Tieu de can it nhat 6 ky tu').max(160),
  description: z.string().trim().min(10, 'Noi dung can it nhat 10 ky tu').max(5000),
  category: z.enum(['PAYMENT', 'COURSE', 'ACCOUNT', 'SYSTEM', 'OTHER']).default('OTHER'),
  priority: z.enum(['LOW', 'NORMAL', 'HIGH']).default('NORMAL'),
  courseId: z.string().trim().min(1).max(120).regex(/^[A-Za-z0-9_-]+$/).optional(),
  orderId: z.string().trim().min(1).max(120).regex(/^[A-Za-z0-9_-]+$/).optional(),
  sourceRoute: z.string().trim().max(200).regex(/^\/(dashboard|learn|courses|qa|support|profile|settings|creator\/studio)(\/|\?|$)/).optional(),
  traceId: z.string().trim().max(128).optional(),
  contributionContext: contributionSupportContextSchema.optional(),
});

const replySchema = z.object({
  commandId: z.string().uuid().optional(),
  message: z.string().trim().min(2, 'Noi dung phan hoi can it nhat 2 ky tu').max(5000),
});

const SUPPORT_STATUSES = ['OPEN', 'IN_PROGRESS', 'CLOSED'] as const;
const SUPPORT_CATEGORIES = ['PAYMENT', 'COURSE', 'ACCOUNT', 'SYSTEM', 'OTHER'] as const;

const adminListSchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  status: z.enum(SUPPORT_STATUSES).optional(),
  category: z.enum(SUPPORT_CATEGORIES).optional(),
  role: z.enum(['LEARNER', 'CREATOR']).optional(),
  search: z.string().trim().optional(),
  from: z.string().datetime({ offset: true }).optional(),
  to: z.string().datetime({ offset: true }).optional(),
  interval: z.enum(['hour', 'day', 'month']).optional(),
}).superRefine((query, context) => {
  const hasFrom = Boolean(query.from);
  const hasTo = Boolean(query.to);
  const hasInterval = Boolean(query.interval);

  if (hasFrom !== hasTo || hasFrom !== hasInterval) {
    context.addIssue({
      code: z.ZodIssueCode.custom,
      message: 'Khoảng thời gian cần có đủ mốc bắt đầu, kết thúc và nhịp thống kê.',
    });
    return;
  }

  if (query.from && query.to && Date.parse(query.from) >= Date.parse(query.to)) {
    context.addIssue({
      code: z.ZodIssueCode.custom,
      message: 'Mốc bắt đầu phải sớm hơn mốc kết thúc.',
    });
  }
});

type SupportTicketStatus = typeof SUPPORT_STATUSES[number];
type SupportTicketCategory = typeof SUPPORT_CATEGORIES[number];

interface SupportTicketAggregateRow {
  bucketStart: Date | string;
  status: SupportTicketStatus;
  category: SupportTicketCategory;
  count: number | bigint;
}

function escapeLikeValue(value: string): string {
  return value.replace(/[\\%_]/g, (character) => `\\${character}`);
}

function escapeLikePattern(value: string): string {
  return `%${escapeLikeValue(value)}%`;
}

function enrichTicket(ticket: any, userMap: Map<string, { id: string; name: string | null; email: string; role: string }>) {
  const owner = userMap.get(ticket.userId) || null;
  return {
    ...ticket,
    userName: owner?.name || null,
    userEmail: owner?.email || null,
    userRole: owner?.role ? canonicalRole(owner.role).toUpperCase() : null,
    replies: (ticket.replies || []).map((reply: any) => {
      const author = userMap.get(reply.authorId) || null;
      return { ...reply, authorName: author?.name || null, authorEmail: author?.email || null };
    }),
  };
}

@Injectable()
export class SupportService {
  constructor(private readonly prisma: PrismaService) {}

  private assertSupportRequester(role: string, traceId: string): void {
    if (!['LEARNER', 'CREATOR'].includes(canonicalRole(role).toUpperCase())) {
      throw new HttpException({ success: false, code: 403, message: 'Support requests are available to Learners and Creators', data: null, trace_id: traceId } as ApiResponse<null>, HttpStatus.FORBIDDEN);
    }
  }

  private async assertActiveAccount(userId: string, traceId: string, claimedRole?: string) {
    const user = await this.prisma.user.findUnique({ where: { id: userId }, select: { id: true, role: true, status: true } });
    if (!user) {
      throw new HttpException({ success: false, code: 401, message: 'Account is unavailable', data: null, trace_id: traceId } as ApiResponse<null>, HttpStatus.UNAUTHORIZED);
    }
    if (user.status !== 'ACTIVE') {
      throw new HttpException({ success: false, code: 403, message: 'Account restricted; private Support data is unavailable', data: null, trace_id: traceId } as ApiResponse<null>, HttpStatus.FORBIDDEN);
    }
    if (claimedRole && canonicalRole(claimedRole) !== canonicalRole(user.role)) {
      throw new HttpException({ success: false, code: 403, message: 'Account role changed; refresh your session before continuing', data: null, trace_id: traceId } as ApiResponse<null>, HttpStatus.FORBIDDEN);
    }
    return { role: String(user.role || '') };
  }

  private async verifyContext(input: { userId: string; courseId?: string; orderId?: string; traceId: string }) {
    if (!input.courseId && !input.orderId) return { evidenceHash: null, courseVersionId: null };

    if (input.orderId) {
      const baseUrl = (process.env.PAYMENT_SERVICE_URL || 'http://localhost:3003').replace(/\/$/, '');
      const params = new URLSearchParams({ userId: input.userId });
      let response: Response;
      try {
        response = await fetchWithTimeout(`${baseUrl}/internal/orders/${encodeURIComponent(input.orderId)}/support-evidence?${params.toString()}`, {
          headers: internalHeaders('auth-service', input.traceId),
          signal: AbortSignal.timeout(8000),
        });
      } catch {
        throw new HttpException({ success: false, code: 503, message: 'Payment evidence is unavailable', data: null, trace_id: input.traceId } as ApiResponse<null>, HttpStatus.SERVICE_UNAVAILABLE);
      }
      const body = await response.json().catch(() => null) as { data?: { courseId?: string; courseVersionId?: string | null }; message?: string } | null;
      if (!response.ok || !body?.data) {
        const status = response.status === 403 ? 403 : response.status === 404 ? 404 : 409;
        throw new HttpException({ success: false, code: status, message: body?.message || 'Payment context is not owned by the requester', data: null, trace_id: input.traceId } as ApiResponse<null>, status);
      }
      if (input.courseId && body.data.courseId !== input.courseId) {
        throw new HttpException({ success: false, code: 409, message: 'Order and course context do not match', data: null, trace_id: input.traceId } as ApiResponse<null>, HttpStatus.CONFLICT);
      }
      return { evidenceHash: hashEvidence(body.data), courseVersionId: body.data.courseVersionId || null };
    }

    const baseUrl = (process.env.LEARNING_SERVICE_URL || 'http://localhost:3006').replace(/\/$/, '');
    const params = new URLSearchParams({ userId: input.userId, courseId: input.courseId! });
    let response: Response;
    try {
      response = await fetchWithTimeout(`${baseUrl}/internal/enrollment/check?${params.toString()}`, {
        headers: internalHeaders('auth-service', input.traceId),
        signal: AbortSignal.timeout(8000),
      });
    } catch {
      throw new HttpException({ success: false, code: 503, message: 'Learning ownership evidence is unavailable', data: null, trace_id: input.traceId } as ApiResponse<null>, HttpStatus.SERVICE_UNAVAILABLE);
    }
    const body = await response.json().catch(() => null) as { data?: { enrolled?: boolean; courseVersionId?: string | null }; message?: string } | null;
    if (!response.ok || !body?.data?.enrolled) {
      throw new HttpException({ success: false, code: response.ok ? 403 : 503, message: response.ok ? 'Course context is not owned by the requester' : 'Learning ownership evidence is unavailable', data: null, trace_id: input.traceId } as ApiResponse<null>, response.ok ? HttpStatus.FORBIDDEN : HttpStatus.SERVICE_UNAVAILABLE);
    }
    return { evidenceHash: hashEvidence(body.data), courseVersionId: body.data.courseVersionId || null };
  }

  private async fetchUsers(userIds: string[]) {
    const uniqueIds = [...new Set(userIds.filter(Boolean))];
    if (uniqueIds.length === 0) return new Map<string, { id: string; name: string | null; email: string; role: string }>();
    const users = await this.prisma.user.findMany({
      where: { id: { in: uniqueIds } },
      select: { id: true, name: true, email: true, role: true },
    });
    return new Map(users.map((user) => [user.id, user]));
  }

  async enrichTickets(tickets: any[]) {
    const userMap = await this.fetchUsers([
      ...tickets.map((ticket) => ticket.userId),
      ...tickets.flatMap((ticket) => ticket.replies.map((reply: any) => reply.authorId)),
    ]);
    return tickets.map((ticket) => enrichTicket(ticket, userMap));
  }

  async listAdmin(query: unknown, traceId: string) {
    const parsed = adminListSchema.safeParse(query);
    if (!parsed.success) {
      throw new HttpException({ success: false, code: 400, message: parsed.error.issues[0]?.message || 'Query khong hop le', data: null, trace_id: traceId } as ApiResponse<null>, HttpStatus.BAD_REQUEST);
    }
    const { page, limit, status, category, role, search, from, to, interval } = parsed.data;
    const where: Record<string, any> = {};
    if (status) where.status = status;
    if (category) where.category = category;
    if (from && to) where.createdAt = { gte: new Date(from), lt: new Date(to) };
    if (role) {
      const requesters = await this.prisma.user.findMany({
        where: { role: role === 'LEARNER' ? { in: ['LEARNER', 'STUDENT'] } : role },
        select: { id: true },
      });
      where.userId = { in: requesters.map((requester: { id: string }) => requester.id) };
    }
    if (search) {
      const escapedSearch = escapeLikeValue(search);
      where.OR = [
        { subject: { contains: escapedSearch, mode: 'insensitive' } },
        { description: { contains: escapedSearch, mode: 'insensitive' } },
      ];
    }
    const searchPattern = search ? escapeLikePattern(search) : null;
    const aggregatePromise = from && to && interval
      ? this.prisma.$queryRaw<SupportTicketAggregateRow[]>`
          SELECT
            GREATEST(
              date_trunc(
                ${interval},
                ((ticket.created_at AT TIME ZONE 'UTC') AT TIME ZONE 'Asia/Ho_Chi_Minh')
              ) AT TIME ZONE 'Asia/Ho_Chi_Minh',
              ${from}::timestamptz
            ) AS "bucketStart",
            ticket.status::text AS status,
            ticket.category::text AS category,
            COUNT(*)::int AS count
          FROM support_tickets AS ticket
          WHERE ticket.created_at >= (${from}::timestamptz AT TIME ZONE 'UTC')
            AND ticket.created_at < (${to}::timestamptz AT TIME ZONE 'UTC')
            AND (${status ?? null}::text IS NULL OR ticket.status::text = ${status ?? null}::text)
            AND (${category ?? null}::text IS NULL OR ticket.category::text = ${category ?? null}::text)
            AND (
              ${role ?? null}::text IS NULL
              OR EXISTS (
                SELECT 1
                FROM users AS requester
                WHERE requester.id = ticket.user_id
                  AND (
                    (${role ?? null}::text = 'LEARNER' AND requester.role::text IN ('LEARNER', 'STUDENT'))
                    OR (${role ?? null}::text = 'CREATOR' AND requester.role::text = 'CREATOR')
                  )
              )
            )
            AND (
              ${searchPattern}::text IS NULL
              OR ticket.subject ILIKE ${searchPattern} ESCAPE CHR(92)
              OR ticket.description ILIKE ${searchPattern} ESCAPE CHR(92)
            )
          GROUP BY 1, 2, 3
          ORDER BY 1, 2, 3
        `
      : Promise.resolve([] as SupportTicketAggregateRow[]);

    const [tickets, total, aggregateRows] = await Promise.all([
      this.prisma.supportTicket.findMany({ where, skip: (page - 1) * limit, take: limit, orderBy: { createdAt: 'desc' }, select: SUPPORT_TICKET_SELECT }),
      this.prisma.supportTicket.count({ where }),
      aggregatePromise,
    ]);
    const items = await this.enrichTickets(tickets);
    let analytics: {
      summary: {
        total: number;
        byStatus: Record<SupportTicketStatus, number>;
        byCategory: Record<SupportTicketCategory, number>;
      };
      timeSeries: Array<{ bucketStart: string; status: SupportTicketStatus; count: number }>;
    } | undefined;

    if (from && to && interval) {
      const byStatus = Object.fromEntries(SUPPORT_STATUSES.map((value) => [value, 0])) as Record<SupportTicketStatus, number>;
      const byCategory = Object.fromEntries(SUPPORT_CATEGORIES.map((value) => [value, 0])) as Record<SupportTicketCategory, number>;
      const seriesCounts = new Map<string, { bucketStart: string; status: SupportTicketStatus; count: number }>();

      for (const row of aggregateRows) {
        const count = Number(row.count);
        if (!Number.isFinite(count) || count <= 0) continue;
        if (row.status in byStatus) byStatus[row.status] += count;
        if (row.category in byCategory) byCategory[row.category] += count;

        const bucketStart = new Date(row.bucketStart).toISOString();
        const seriesKey = `${bucketStart}:${row.status}`;
        const current = seriesCounts.get(seriesKey);
        if (current) current.count += count;
        else seriesCounts.set(seriesKey, { bucketStart, status: row.status, count });
      }

      analytics = {
        summary: { total, byStatus, byCategory },
        timeSeries: [...seriesCounts.values()],
      };
    }

    return {
      success: true,
      code: 200,
      message: 'Support tickets fetched',
      data: {
        items,
        pagination: { page, limit, total, totalPages: Math.ceil(total / limit) },
        ...(analytics ? { analytics } : {}),
      },
      trace_id: traceId,
    } as ApiResponse<any>;
  }

  async create(body: any, userId: string, traceId: string) {
    const actor = await this.assertActiveAccount(userId, traceId);
    this.assertSupportRequester(actor.role, traceId);
    const parsed = createTicketSchema.safeParse(body);
    if (!parsed.success) {
      throw new HttpException({ success: false, code: 400, message: parsed.error.issues[0]?.message || 'Du lieu khong hop le', data: null, trace_id: traceId } as ApiResponse<null>, HttpStatus.BAD_REQUEST);
    }
    const { commandId, subject, description, category, priority, courseId, orderId, sourceRoute, traceId: contextTraceId, contributionContext } = parsed.data;
    const actorRole = canonicalRole(actor.role).toUpperCase() || 'LEARNER';
    if (commandId) {
      const existing = await this.prisma.supportTicket.findUnique({ where: { id: commandId }, select: SUPPORT_TICKET_SELECT });
      if (existing) return this.replayCreate(existing, { userId, subject, description, category, priority, courseId, orderId, sourceRoute }, traceId);
    }
    if (contributionContext && (courseId || orderId)) throw new HttpException({success:false,code:400,message:'Contribution context cannot be combined with Course or Order context',data:null,trace_id:traceId},400);
    const verified = await this.verifyContext({ userId, courseId, orderId, traceId });
    const contribution = contributionContext ? await verifyContributionSupportContext(contributionContext, userId, traceId) : null;
    const evidenceHash = contribution?.evidenceHash ?? verified.evidenceHash;
    const [ticket, replayed] = await this.prisma.$transaction(async (tx) => {
      if (commandId) await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${commandId}, 0))`;
      if (commandId) {
        const existing = await tx.supportTicket.findUnique({ where: { id: commandId }, select: SUPPORT_TICKET_SELECT });
        if (existing) {
          this.assertCreateReplayMatches(existing, { userId, subject, description, category, priority, courseId, orderId, sourceRoute }, traceId);
          return [existing, true] as const;
        }
      }
      const created = await tx.supportTicket.create({
        data: {
          ...(commandId ? { id: commandId } : {}),
          userId, courseId, orderId, sourceRoute, traceId: contextTraceId || traceId, subject, description, category, priority,
          contextVerifiedAt: courseId || orderId || contribution ? new Date() : null,
          contextEvidenceHash: evidenceHash,
          caseEvents: {
            create: {
              eventType: 'CASE_CREATED', actorId: userId, actorRole,
              evidenceHash,
              metadata: JSON.parse(JSON.stringify({ courseId: courseId || null, orderId: orderId || null, courseVersionId: verified.courseVersionId,
                ...(contribution ? { contributionContext: contribution.context, contributionEvidence: contribution.evidence } : {}) })),
            },
          },
        },
        select: SUPPORT_TICKET_SELECT,
      });
      if (typeof tx.user?.findMany === 'function') {
        const admins = await tx.user.findMany({ where: { role: 'ADMIN', status: 'ACTIVE' }, select: { id: true }, take: 100 });
        await Promise.all(admins.map((admin: { id: string }) => enqueueAuthNotificationIntent(tx, {
          recipientUserId: admin.id,
          recipientRole: 'ADMIN',
          type: 'SUPPORT_CASE_UPDATED',
          title: 'Có yêu cầu hỗ trợ mới',
          body: 'Một người dùng đã gửi yêu cầu hỗ trợ mới.',
          eventId: `support-created:${created.id}:${admin.id}`,
          metadata: { ticketId: created.id, route: `/admin/support/${created.id}` },
          sourceResourceType: 'SUPPORT_TICKET',
          sourceResourceId: created.id,
          traceId,
        })));
      }
      return [created, false] as const;
    });
    const userMap = await this.fetchUsers([ticket.userId]);
    return { success: true, code: replayed ? 200 : 201, message: replayed ? 'Support request already recorded' : 'Da gui yeu cau ho tro', data: enrichTicket(ticket, userMap), trace_id: traceId } as ApiResponse<any>;
  }

  private assertCreateReplayMatches(
    ticket: any,
    input: { userId: string; subject: string; description: string; category: string; priority: string; courseId?: string; orderId?: string; sourceRoute?: string },
    traceId: string,
  ) {
    if (ticket.userId !== input.userId
      || ticket.subject !== input.subject
      || ticket.description !== input.description
      || ticket.category !== input.category
      || ticket.priority !== input.priority
      || (ticket.courseId || undefined) !== input.courseId
      || (ticket.orderId || undefined) !== input.orderId
      || (ticket.sourceRoute || undefined) !== input.sourceRoute) {
      throw new HttpException({ success: false, code: 409, message: 'Support request command conflicts with an existing request', data: null, trace_id: traceId } as ApiResponse<null>, HttpStatus.CONFLICT);
    }
  }

  private replayCreate(ticket: any, input: Parameters<SupportService['assertCreateReplayMatches']>[1], traceId: string) {
    this.assertCreateReplayMatches(ticket, input, traceId);
    return this.fetchUsers([ticket.userId]).then((userMap) => ({
      success: true,
      code: 200,
      message: 'Support request already recorded',
      data: enrichTicket(ticket, userMap),
      trace_id: traceId,
    } as ApiResponse<any>));
  }

  async listMy(userId: string, traceId: string) {
    const actor = await this.assertActiveAccount(userId, traceId);
    this.assertSupportRequester(actor.role, traceId);
    const tickets = await this.prisma.supportTicket.findMany({
      where: { userId }, orderBy: { createdAt: 'desc' }, select: SUPPORT_TICKET_SELECT,
    });
    const userMap = await this.fetchUsers([userId, ...tickets.flatMap((t) => t.replies.map((r) => r.authorId))]);
    return { success: true, code: 200, message: 'Support tickets fetched', data: tickets.map((t) => enrichTicket(t, userMap)), trace_id: traceId } as ApiResponse<any>;
  }

  async get(id: string, userId: string, userRole: string, traceId: string) {
    const actor = await this.assertActiveAccount(userId, traceId, userRole);
    const role = actor.role.toUpperCase();
    const ticket = await this.prisma.supportTicket.findUnique({ where: { id }, select: SUPPORT_TICKET_SELECT });
    if (!ticket) throw new HttpException({ success: false, code: 404, message: 'Khong tim thay yeu cau ho tro', data: null, trace_id: traceId } as ApiResponse<null>, HttpStatus.NOT_FOUND);
    if (canonicalRole(actor.role).toUpperCase() !== 'ADMIN') this.assertSupportRequester(actor.role, traceId);
    if (ticket.userId !== userId && role !== 'ADMIN') {
      throw new HttpException({ success: false, code: 403, message: 'Ban khong co quyen xem yeu cau nay', data: null, trace_id: traceId } as ApiResponse<null>, HttpStatus.FORBIDDEN);
    }
    const userMap = await this.fetchUsers([ticket.userId, ...ticket.replies.map((r) => r.authorId)]);
    return { success: true, code: 200, message: 'Support ticket fetched', data: enrichTicket(ticket, userMap), trace_id: traceId } as ApiResponse<any>;
  }

  async reply(
    id: string,
    body: any,
    userId: string,
    userRole: string,
    traceId: string,
    options: { notificationTitle?: string } = {},
  ) {
    const parsed = replySchema.safeParse(body);
    if (!parsed.success) {
      throw new HttpException({ success: false, code: 400, message: parsed.error.issues[0]?.message || 'Du lieu khong hop le', data: null, trace_id: traceId } as ApiResponse<null>, HttpStatus.BAD_REQUEST);
    }
    const actor = await this.assertActiveAccount(userId, traceId, userRole);
    const role = actor.role.toUpperCase() || 'STUDENT';
    if (canonicalRole(role).toUpperCase() !== 'ADMIN') this.assertSupportRequester(role, traceId);
    const ticket = await this.prisma.supportTicket.findUnique({ where: { id } });
    if (!ticket) throw new HttpException({ success: false, code: 404, message: 'Khong tim thay yeu cau ho tro', data: null, trace_id: traceId } as ApiResponse<null>, HttpStatus.NOT_FOUND);
    if (ticket.userId !== userId && role !== 'ADMIN') {
      throw new HttpException({ success: false, code: 403, message: 'Ban khong co quyen phan hoi yeu cau nay', data: null, trace_id: traceId } as ApiResponse<null>, HttpStatus.FORBIDDEN);
    }

    const [reply, updated, replayed] = await this.prisma.$transaction(async (tx) => {
      if (parsed.data.commandId) {
        await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${parsed.data.commandId}, 0))`;
      }
      await tx.$queryRaw`SELECT id FROM support_tickets WHERE id = ${ticket.id} FOR UPDATE`;
      if (parsed.data.commandId) {
        const existingReply = await tx.supportTicketReply.findUnique({ where: { id: parsed.data.commandId } });
        if (existingReply) {
          if (existingReply.ticketId !== ticket.id || existingReply.authorId !== userId || existingReply.message !== parsed.data.message) {
            throw new HttpException({ success: false, code: 409, message: 'Reply command ID was already used for a different support reply', data: null, trace_id: traceId }, HttpStatus.CONFLICT);
          }
          const currentTicket = await tx.supportTicket.findUniqueOrThrow({ where: { id: ticket.id }, select: SUPPORT_TICKET_SELECT });
          return [existingReply, currentTicket, true] as const;
        }
      }
      if (ticket.status === 'CLOSED') throw new HttpException({ success: false, code: 409, message: 'Yeu cau da dong, khong the phan hoi them', data: null, trace_id: traceId } as ApiResponse<null>, HttpStatus.CONFLICT);
      const changed = await tx.supportTicket.updateMany({
        where: { id: ticket.id, caseVersion: ticket.caseVersion, status: ticket.status },
        data: {
          ...(role === 'ADMIN' && ticket.status === 'OPEN' ? { status: 'IN_PROGRESS' } : {}),
          caseVersion: { increment: 1 },
        },
      });
      if (changed.count !== 1) throw new HttpException({ success: false, code: 409, message: 'Support case changed; reload before replying', data: null, trace_id: traceId }, 409);
      const createdReply = await tx.supportTicketReply.create({
        data: { ...(parsed.data.commandId ? { id: parsed.data.commandId } : {}), ticketId: ticket.id, authorId: userId, authorRole: role, message: parsed.data.message },
      });
      const updatedTicket = await tx.supportTicket.findUniqueOrThrow({
        where: { id: ticket.id },
        select: SUPPORT_TICKET_SELECT,
      });
      await tx.supportCaseEvent.create({
        data: { ticketId: ticket.id, eventType: 'REPLY_ADDED', actorId: userId, actorRole: role, metadata: { replyId: createdReply.id } },
      });
      if (role === 'ADMIN') {
        await enqueueAuthNotificationIntent(tx, {
          recipientUserId: ticket.userId,
          type: 'SUPPORT_CASE_UPDATED',
          title: options.notificationTitle || 'Yêu cầu hỗ trợ có phản hồi mới',
          body: parsed.data.message,
          eventId: `support-reply:${ticket.id}:${createdReply.id}`,
          metadata: { ticketId: ticket.id, route: `/support/${ticket.id}` },
          sourceResourceType: 'SUPPORT_TICKET',
          sourceResourceId: ticket.id,
          traceId,
        });
      } else if (typeof tx.user?.findMany === 'function') {
        const admins = await tx.user.findMany({ where: { role: 'ADMIN', status: 'ACTIVE' }, select: { id: true }, take: 100 });
        await Promise.all(admins.map((admin: { id: string }) => enqueueAuthNotificationIntent(tx, {
          recipientUserId: admin.id,
          recipientRole: 'ADMIN',
          type: 'SUPPORT_CASE_UPDATED',
          title: 'Yêu cầu hỗ trợ có cập nhật mới',
          body: `Người dùng đã cập nhật yêu cầu: ${ticket.subject}`,
          eventId: `support-reply:${ticket.id}:${createdReply.id}:${admin.id}`,
          metadata: { ticketId: ticket.id, route: `/admin/support/${ticket.id}` },
          sourceResourceType: 'SUPPORT_TICKET',
          sourceResourceId: ticket.id,
          traceId,
        })));
      }
      return [createdReply, updatedTicket, false] as const;
    });
    if (role === 'ADMIN' && !replayed) {
      await writeAuditLog({
        actorId: userId,
        actorRole: 'ADMIN',
        action: 'SUPPORT_TICKET_REPLIED',
        resourceType: 'SUPPORT_TICKET',
        resourceId: ticket.id,
        targetLabel: ticket.subject,
        payload: { replyId: reply.id },
        traceId,
      }, this.prisma);
    }
    const userMap = await this.fetchUsers([updated.userId, ...updated.replies.map((r) => r.authorId)]);
    return { success: true, code: replayed ? 200 : 201, message: replayed ? 'Support reply already recorded' : 'Da gui phan hoi', data: enrichTicket(updated, userMap), trace_id: traceId } as ApiResponse<any>;
  }
}
