import { Injectable, HttpException, HttpStatus } from '@nestjs/common';
import type { ApiResponse } from '@lms/types';
import { logger } from '@lms/logger';
import { z } from 'zod';
import { PrismaService } from '../prisma/prisma.service';
import { writeAuditLog } from '../lib/audit';

const TICKET_SELECT = {
  id: true, userId: true, courseId: true, orderId: true, sourceRoute: true, traceId: true,
  subject: true, description: true, category: true,
  status: true, priority: true, createdAt: true, updatedAt: true, closedAt: true,
  replies: {
    orderBy: { createdAt: 'asc' as const },
    select: { id: true, ticketId: true, authorId: true, authorRole: true, message: true, createdAt: true },
  },
} as const;

const createTicketSchema = z.object({
  subject: z.string().trim().min(6, 'Tieu de can it nhat 6 ky tu').max(160),
  description: z.string().trim().min(10, 'Noi dung can it nhat 10 ky tu').max(5000),
  category: z.enum(['PAYMENT', 'COURSE', 'ACCOUNT', 'SYSTEM', 'OTHER']).default('OTHER'),
  priority: z.enum(['LOW', 'NORMAL', 'HIGH']).default('NORMAL'),
  courseId: z.string().trim().min(1).max(120).regex(/^[A-Za-z0-9_-]+$/).optional(),
  orderId: z.string().trim().min(1).max(120).regex(/^[A-Za-z0-9_-]+$/).optional(),
  sourceRoute: z.string().trim().max(200).regex(/^\/(dashboard|learn|courses|qa|support|profile|settings)(\/|\?|$)/).optional(),
  traceId: z.string().trim().max(128).optional(),
});

const replySchema = z.object({
  message: z.string().trim().min(2, 'Noi dung phan hoi can it nhat 2 ky tu').max(5000),
});

function enrichTicket(ticket: any, userMap: Map<string, { id: string; name: string | null; email: string; role: string }>) {
  const owner = userMap.get(ticket.userId) || null;
  return {
    ...ticket,
    userName: owner?.name || null,
    userEmail: owner?.email || null,
    replies: (ticket.replies || []).map((reply: any) => {
      const author = userMap.get(reply.authorId) || null;
      return { ...reply, authorName: author?.name || null, authorEmail: author?.email || null };
    }),
  };
}

@Injectable()
export class SupportService {
  constructor(private readonly prisma: PrismaService) {}

  private async fetchUsers(userIds: string[]) {
    const uniqueIds = [...new Set(userIds.filter(Boolean))];
    if (uniqueIds.length === 0) return new Map<string, { id: string; name: string | null; email: string; role: string }>();
    const users = await this.prisma.user.findMany({
      where: { id: { in: uniqueIds } },
      select: { id: true, name: true, email: true, role: true },
    });
    return new Map(users.map((user) => [user.id, user]));
  }

  async create(body: any, userId: string, traceId: string) {
    const parsed = createTicketSchema.safeParse(body);
    if (!parsed.success) {
      throw new HttpException({ success: false, code: 400, message: parsed.error.issues[0]?.message || 'Du lieu khong hop le', data: null, trace_id: traceId } as ApiResponse<null>, HttpStatus.BAD_REQUEST);
    }
    const { subject, description, category, priority, courseId, orderId, sourceRoute, traceId: contextTraceId } = parsed.data;
    const ticket = await this.prisma.supportTicket.create({
      data: { userId, courseId, orderId, sourceRoute, traceId: contextTraceId || traceId, subject, description, category, priority },
      select: TICKET_SELECT,
    });
    const userMap = await this.fetchUsers([ticket.userId]);
    return { success: true, code: 201, message: 'Da gui yeu cau ho tro', data: enrichTicket(ticket, userMap), trace_id: traceId } as ApiResponse<any>;
  }

  async listMy(userId: string, traceId: string) {
    const tickets = await this.prisma.supportTicket.findMany({
      where: { userId }, orderBy: { createdAt: 'desc' }, select: TICKET_SELECT,
    });
    const userMap = await this.fetchUsers([userId, ...tickets.flatMap((t) => t.replies.map((r) => r.authorId))]);
    return { success: true, code: 200, message: 'Support tickets fetched', data: tickets.map((t) => enrichTicket(t, userMap)), trace_id: traceId } as ApiResponse<any>;
  }

  async get(id: string, userId: string, userRole: string, traceId: string) {
    const role = String(userRole || '').toUpperCase();
    const ticket = await this.prisma.supportTicket.findUnique({ where: { id }, select: TICKET_SELECT });
    if (!ticket) throw new HttpException({ success: false, code: 404, message: 'Khong tim thay yeu cau ho tro', data: null, trace_id: traceId } as ApiResponse<null>, HttpStatus.NOT_FOUND);
    if (ticket.userId !== userId && role !== 'ADMIN') {
      throw new HttpException({ success: false, code: 403, message: 'Ban khong co quyen xem yeu cau nay', data: null, trace_id: traceId } as ApiResponse<null>, HttpStatus.FORBIDDEN);
    }
    const userMap = await this.fetchUsers([ticket.userId, ...ticket.replies.map((r) => r.authorId)]);
    return { success: true, code: 200, message: 'Support ticket fetched', data: enrichTicket(ticket, userMap), trace_id: traceId } as ApiResponse<any>;
  }

  async reply(id: string, body: any, userId: string, userRole: string, traceId: string) {
    const parsed = replySchema.safeParse(body);
    if (!parsed.success) {
      throw new HttpException({ success: false, code: 400, message: parsed.error.issues[0]?.message || 'Du lieu khong hop le', data: null, trace_id: traceId } as ApiResponse<null>, HttpStatus.BAD_REQUEST);
    }
    const role = String(userRole || '').toUpperCase() || 'STUDENT';
    const ticket = await this.prisma.supportTicket.findUnique({ where: { id } });
    if (!ticket) throw new HttpException({ success: false, code: 404, message: 'Khong tim thay yeu cau ho tro', data: null, trace_id: traceId } as ApiResponse<null>, HttpStatus.NOT_FOUND);
    if (ticket.userId !== userId && role !== 'ADMIN') {
      throw new HttpException({ success: false, code: 403, message: 'Ban khong co quyen phan hoi yeu cau nay', data: null, trace_id: traceId } as ApiResponse<null>, HttpStatus.FORBIDDEN);
    }
    if (ticket.status === 'CLOSED') throw new HttpException({ success: false, code: 409, message: 'Yeu cau da dong, khong the phan hoi them', data: null, trace_id: traceId } as ApiResponse<null>, HttpStatus.CONFLICT);

    const [reply, updated] = await this.prisma.$transaction([
      this.prisma.supportTicketReply.create({
        data: { ticketId: ticket.id, authorId: userId, authorRole: role, message: parsed.data.message },
      }),
      this.prisma.supportTicket.update({
        where: { id: ticket.id },
        data: role === 'ADMIN' && ticket.status === 'OPEN' ? { status: 'IN_PROGRESS' } : {},
        select: TICKET_SELECT,
      }),
    ]);
    if (role === 'ADMIN') {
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
    return { success: true, code: 201, message: 'Da gui phan hoi', data: enrichTicket(updated, userMap), trace_id: traceId } as ApiResponse<any>;
  }
}
