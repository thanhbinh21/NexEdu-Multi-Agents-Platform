import { Injectable, HttpException, HttpStatus } from '@nestjs/common';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { logger } from '@lms/logger';
import type { ApiResponse } from '@lms/types';
import { PrismaService } from '../prisma/prisma.service';
import { deleteSession } from '../lib/redis';
import { writeAuditLog } from '../lib/audit';

const USER_SELECT = {
  id: true, email: true, name: true, role: true, status: true,
  sourceType: true, lastLoginAt: true, createdAt: true, updatedAt: true,
} as const;

const VALID_ROLES = ['LEARNER', 'CREATOR', 'ADMIN', 'STUDENT', 'INSTRUCTOR'] as const;
const VALID_STATUSES = ['ACTIVE', 'BANNED', 'SUSPENDED'] as const;
const BCRYPT_SALT_ROUNDS = 10;

const updatePasswordSchema = z.object({
  password: z.string().min(8, 'Mat khau toi thieu 8 ky tu'),
});

const updateConfigSchema = z.object({
  key: z.string().min(2).max(100),
  value: z.unknown(),
  description: z.string().max(500).optional(),
});

const updateTicketSchema = z.object({
  status: z.enum(['OPEN', 'IN_PROGRESS', 'RESOLVED', 'CLOSED']).optional(),
  priority: z.enum(['LOW', 'NORMAL', 'HIGH']).optional(),
});

const replySchema = z.object({
  message: z.string().trim().min(2, 'Noi dung phan hoi can it nhat 2 ky tu').max(5000),
});

const listSupportQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  status: z.enum(['OPEN', 'IN_PROGRESS', 'RESOLVED', 'CLOSED']).optional(),
  category: z.enum(['PAYMENT', 'COURSE', 'ACCOUNT', 'SYSTEM', 'OTHER']).optional(),
  search: z.string().trim().optional(),
});

const SUPPORT_TICKET_SELECT = {
  id: true,
  userId: true,
  courseId: true,
  orderId: true,
  sourceRoute: true,
  traceId: true,
  subject: true,
  description: true,
  category: true,
  status: true,
  priority: true,
  createdAt: true,
  updatedAt: true,
  closedAt: true,
  replies: {
    orderBy: { createdAt: 'asc' as const },
    select: { id: true, ticketId: true, authorId: true, authorRole: true, message: true, createdAt: true },
  },
} as const;

const configValidators: Record<string, (value: unknown) => string | null> = {
  platform_fee_pct: (value) => validateNumber(value, 0, 100),
  instructor_revenue_pct: (value) => validateNumber(value, 0, 100),
  payout_min_amount_vnd: (value) => validateNumber(value, 0, 50_000_000),
  payout_processing_days: (value) => validateNumber(value, 1, 30),
  payout_auto_approve_enabled: validateBoolean,
  payment_provider: (value) => (value === 'SEPAY' ? null : 'payment_provider must be SEPAY'),
  sepay_enabled: validateBoolean,
  order_pending_minutes: (value) => validateNumber(value, 1, 1440),
  email_notifications_enabled: validateBoolean,
  admin_alert_email: validateOptionalEmail,
  ai_features_enabled: validateBoolean,
  ai_monthly_quota_per_user: (value) => validateNumber(value, 0, 10_000),
  max_login_attempts: (value) => validateNumber(value, 1, 20),
  session_max_age_days: (value) => validateNumber(value, 1, 30),
  admin_ip_allowlist: (value) => (typeof value === 'string' ? null : 'admin_ip_allowlist must be text'),
};

function validateNumber(value: unknown, min: number, max: number) {
  if (typeof value !== 'number' || !Number.isFinite(value)) return 'Value must be a number';
  if (value < min || value > max) return `Value must be between ${min} and ${max}`;
  return null;
}

function validateBoolean(value: unknown) {
  return typeof value === 'boolean' ? null : 'Value must be true or false';
}

function validateOptionalEmail(value: unknown) {
  if (typeof value !== 'string') return 'Value must be text';
  if (!value.trim()) return null;
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim()) ? null : 'Value must be a valid email';
}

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
export class AdminService {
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

  async listUsers(query: any, traceId: string) {
    const page = Math.max(1, parseInt(query.page) || 1);
    const limit = Math.min(100, Math.max(1, parseInt(query.limit) || 20));
    const search = query.search || undefined;
    const role = query.role?.toUpperCase() || undefined;
    const status = query.status?.toUpperCase() || undefined;

    const where: Record<string, unknown> = {};
    if (search) {
      where.OR = [
        { name: { contains: search, mode: 'insensitive' } },
        { email: { contains: search, mode: 'insensitive' } },
      ];
    }
    if (role && VALID_ROLES.includes(role as any)) where.role = role;
    if (status && VALID_STATUSES.includes(status as any)) where.status = status;

    const [users, total] = await Promise.all([
      this.prisma.user.findMany({ where, select: USER_SELECT, skip: (page - 1) * limit, take: limit, orderBy: { createdAt: 'desc' } }),
      this.prisma.user.count({ where }),
    ]);

    return {
      success: true, code: 200, message: 'Users retrieved successfully',
      data: { users, pagination: { page, limit, total, totalPages: Math.ceil(total / limit) } },
      trace_id: traceId,
    } as ApiResponse<any>;
  }

  async getUser(id: string, traceId: string) {
    const user = await this.prisma.user.findUnique({ where: { id }, select: USER_SELECT });
    if (!user) {
      throw new HttpException({ success: false, code: 404, message: 'User not found', data: null, trace_id: traceId } as ApiResponse<null>, HttpStatus.NOT_FOUND);
    }
    return { success: true, code: 200, message: 'User retrieved successfully', data: user, trace_id: traceId } as ApiResponse<any>;
  }

  async updateUserRole(id: string, body: any, adminId: string, traceId: string) {
    const role = String(body?.role || '').toUpperCase();
    const reason = typeof body?.reason === 'string' ? body.reason.trim() : '';
    if (!VALID_ROLES.includes(role as any)) {
      throw new HttpException({ success: false, code: 400, message: `Invalid role. Must be one of: ${VALID_ROLES.join(', ')}`, data: null, trace_id: traceId } as ApiResponse<null>, HttpStatus.BAD_REQUEST);
    }
    const existing = await this.prisma.user.findUnique({ where: { id } });
    if (!existing) throw new HttpException({ success: false, code: 404, message: 'User not found', data: null, trace_id: traceId } as ApiResponse<null>, HttpStatus.NOT_FOUND);
    if (existing.role === 'ADMIN') throw new HttpException({ success: false, code: 403, message: 'Cannot modify admin account', data: null, trace_id: traceId } as ApiResponse<null>, HttpStatus.FORBIDDEN);
    const canonical = (value: string) => value === 'STUDENT' ? 'LEARNER' : value === 'INSTRUCTOR' ? 'CREATOR' : value;
    const legacyInstructorOverride = role === 'INSTRUCTOR' && String(existing.role) === 'STUDENT';
    const isPromotingToAdmin = role === 'ADMIN';
    if (!isPromotingToAdmin && canonical(role) !== canonical(String(existing.role)) && !legacyInstructorOverride) {
      throw new HttpException({ success: false, code: 409, message: 'Account type cannot be switched. Use a separate Creator account and Creator application.', data: null, trace_id: traceId } as ApiResponse<null>, HttpStatus.CONFLICT);
    }
    if (legacyInstructorOverride && reason.length < 5) {
      throw new HttpException({ success: false, code: 400, message: 'Legacy role override is disabled for new accounts; a documented migration reason is required', data: null, trace_id: traceId } as ApiResponse<null>, HttpStatus.BAD_REQUEST);
    }

    const updated = await this.prisma.user.update({ where: { id }, data: { role: role as any }, select: USER_SELECT });
    logger.info({ userId: id, newRole: role, adminId }, 'User role updated');
    await writeAuditLog({ actorId: adminId, actorRole: 'ADMIN', action: 'USER_ROLE_UPDATED', resourceType: 'USER', resourceId: id, targetLabel: updated.email, payload: { previousRole: existing.role, nextRole: role, ...(reason ? { reason } : {}) }, traceId }, this.prisma);
    return { success: true, code: 200, message: 'User role updated successfully', data: updated, trace_id: traceId } as ApiResponse<any>;
  }

  async updateUserStatus(id: string, body: any, adminId: string, traceId: string) {
    const { status } = body;
    if (!status || !VALID_STATUSES.includes(status.toUpperCase() as any)) {
      throw new HttpException({ success: false, code: 400, message: `Invalid status. Must be one of: ${VALID_STATUSES.join(', ')}`, data: null, trace_id: traceId } as ApiResponse<null>, HttpStatus.BAD_REQUEST);
    }
    const existing = await this.prisma.user.findUnique({ where: { id } });
    if (!existing) throw new HttpException({ success: false, code: 404, message: 'User not found', data: null, trace_id: traceId } as ApiResponse<null>, HttpStatus.NOT_FOUND);
    if (existing.role === 'ADMIN') throw new HttpException({ success: false, code: 403, message: 'Cannot modify admin account', data: null, trace_id: traceId } as ApiResponse<null>, HttpStatus.FORBIDDEN);

    const isRestricting = status.toUpperCase() === 'BANNED' || status.toUpperCase() === 'SUSPENDED';
    const [updated] = await this.prisma.$transaction([
      this.prisma.user.update({ where: { id }, data: { status: status.toUpperCase() as any }, select: USER_SELECT }),
      ...(isRestricting ? [this.prisma.refreshToken.deleteMany({ where: { userId: id } })] : []),
    ]);
    if (isRestricting) await deleteSession(id);

    logger.info({ userId: id, newStatus: status.toUpperCase(), adminId }, 'User status updated');
    await writeAuditLog({ actorId: adminId, actorRole: 'ADMIN', action: 'USER_STATUS_UPDATED', resourceType: 'USER', resourceId: id, targetLabel: updated.email, payload: { previousStatus: existing.status, nextStatus: status.toUpperCase() }, traceId }, this.prisma);
    return { success: true, code: 200, message: 'User status updated successfully', data: updated, trace_id: traceId } as ApiResponse<any>;
  }

  async updateUserPassword(id: string, body: any, adminId: string, traceId: string) {
    const validated = updatePasswordSchema.safeParse(body);
    if (!validated.success) {
      throw new HttpException({ success: false, code: 400, message: validated.error.errors[0]?.message || 'Invalid request', data: null, trace_id: traceId } as ApiResponse<null>, HttpStatus.BAD_REQUEST);
    }
    const existing = await this.prisma.user.findUnique({ where: { id }, select: { id: true, role: true } });
    if (!existing) throw new HttpException({ success: false, code: 404, message: 'User not found', data: null, trace_id: traceId } as ApiResponse<null>, HttpStatus.NOT_FOUND);
    if (existing.role === 'ADMIN') throw new HttpException({ success: false, code: 403, message: 'Cannot modify admin account', data: null, trace_id: traceId } as ApiResponse<null>, HttpStatus.FORBIDDEN);

    const hashedPassword = await bcrypt.hash(validated.data.password, BCRYPT_SALT_ROUNDS);
    await this.prisma.user.update({ where: { id }, data: { password: hashedPassword }, select: { id: true } });
    logger.info({ userId: id, adminId }, 'User password updated by admin');
    await writeAuditLog({ actorId: adminId, actorRole: 'ADMIN', action: 'USER_PASSWORD_RESET', resourceType: 'USER', resourceId: id, targetLabel: existing.id, payload: { passwordReset: true }, traceId }, this.prisma);
    return { success: true, code: 200, message: 'User password updated successfully', data: { id }, trace_id: traceId } as ApiResponse<any>;
  }

  async getStats(traceId: string) {
    const now = new Date();
    const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);
    const [totalUsers, usersByRole, newUsersThisMonth, usersByStatus] = await Promise.all([
      this.prisma.user.count(),
      this.prisma.user.groupBy({ by: ['role'], _count: { role: true } }),
      this.prisma.user.count({ where: { createdAt: { gte: startOfMonth } } }),
      this.prisma.user.groupBy({ by: ['status'], _count: { status: true } }),
    ]);
    const roleMap: Record<string, number> = {};
    for (const entry of usersByRole) roleMap[entry.role] = entry._count.role;
    const statusMap: Record<string, number> = {};
    for (const entry of usersByStatus) statusMap[entry.status] = entry._count.status;

    return { success: true, code: 200, message: 'Stats retrieved successfully', data: { totalUsers, usersByRole: roleMap, newUsersThisMonth, usersByStatus: statusMap }, trace_id: traceId } as ApiResponse<any>;
  }

  async listAuditLogs(query: any, traceId: string) {
    const page = Math.max(1, parseInt(query.page) || 1);
    const limit = Math.min(100, Math.max(1, parseInt(query.limit) || 20));
    const action = String(query.action || '').trim();
    const resourceType = String(query.resourceType || '').trim();
    const actorId = String(query.actorId || '').trim();
    const where: Record<string, any> = {};
    if (action) where.action = { contains: action, mode: 'insensitive' };
    if (resourceType) where.resourceType = { contains: resourceType, mode: 'insensitive' };
    if (actorId) where.actorId = actorId;

    const [logs, total] = await Promise.all([
      this.prisma.auditLog.findMany({ where, skip: (page - 1) * limit, take: limit, orderBy: { createdAt: 'desc' } }),
      this.prisma.auditLog.count({ where }),
    ]);
    const actorIds = [...new Set(logs.map((item) => item.actorId))];
    const actors = actorIds.length > 0
      ? await this.prisma.user.findMany({
          where: { id: { in: actorIds } },
          select: { id: true, name: true, email: true, role: true },
        })
      : [];
    const actorMap = new Map(actors.map((actor) => [actor.id, actor]));
    return {
      success: true,
      code: 200,
      message: 'Audit logs fetched',
      data: {
        items: logs.map((item) => {
          const actor = actorMap.get(item.actorId) || null;
          return { ...item, actorName: actor?.name || null, actorEmail: actor?.email || null };
        }),
        pagination: { page, limit, total, totalPages: Math.ceil(total / limit) },
      },
      trace_id: traceId,
    } as ApiResponse<any>;
  }

  async listSystemConfigs(traceId: string) {
    const items = await this.prisma.systemConfig.findMany({ orderBy: { updatedAt: 'desc' } });
    return { success: true, code: 200, message: 'System configs retrieved successfully', data: items, trace_id: traceId } as ApiResponse<any>;
  }

  async upsertSystemConfig(body: any, adminId: string, traceId: string) {
    const parsed = updateConfigSchema.safeParse(body);
    if (!parsed.success) {
      throw new HttpException({ success: false, code: 400, message: parsed.error.issues[0]?.message || 'Invalid payload', data: null, trace_id: traceId } as ApiResponse<null>, HttpStatus.BAD_REQUEST);
    }
    const configError = configValidators[parsed.data.key]?.(parsed.data.value);
    if (configError) {
      throw new HttpException({ success: false, code: 400, message: configError, data: null, trace_id: traceId } as ApiResponse<null>, HttpStatus.BAD_REQUEST);
    }
    const existing = await this.prisma.systemConfig.findUnique({ where: { key: parsed.data.key } });
    const config = await this.prisma.systemConfig.upsert({
      where: { key: parsed.data.key },
      update: {
        value: parsed.data.value as never,
        description: parsed.data.description ?? null,
        updatedBy: adminId,
      },
      create: {
        key: parsed.data.key,
        value: parsed.data.value as never,
        description: parsed.data.description ?? null,
        updatedBy: adminId,
      },
    });
    await writeAuditLog({
      actorId: adminId,
      actorRole: 'ADMIN',
      action: existing ? 'SYSTEM_CONFIG_UPDATED' : 'SYSTEM_CONFIG_CREATED',
      resourceType: 'SYSTEM_CONFIG',
      resourceId: config.id,
      targetLabel: config.key,
      payload: { previousValue: existing?.value ?? null, nextValue: config.value },
      traceId,
    }, this.prisma);
    return { success: true, code: 200, message: 'System config saved', data: config, trace_id: traceId } as ApiResponse<any>;
  }

  async listSupportTickets(query: any, traceId: string) {
    const parsed = listSupportQuerySchema.safeParse(query);
    if (!parsed.success) {
      throw new HttpException({ success: false, code: 400, message: parsed.error.issues[0]?.message || 'Query khong hop le', data: null, trace_id: traceId } as ApiResponse<null>, HttpStatus.BAD_REQUEST);
    }
    const { page, limit, status, category, search } = parsed.data;
    const where: Record<string, any> = {};
    if (status) where.status = status;
    if (category) where.category = category;
    if (search) {
      where.OR = [
        { subject: { contains: search, mode: 'insensitive' } },
        { description: { contains: search, mode: 'insensitive' } },
      ];
    }
    const [tickets, total] = await Promise.all([
      this.prisma.supportTicket.findMany({ where, skip: (page - 1) * limit, take: limit, orderBy: { createdAt: 'desc' }, select: SUPPORT_TICKET_SELECT }),
      this.prisma.supportTicket.count({ where }),
    ]);
    const userMap = await this.fetchUsers([...tickets.map((ticket) => ticket.userId), ...tickets.flatMap((ticket) => ticket.replies.map((reply) => reply.authorId))]);
    return {
      success: true,
      code: 200,
      message: 'Support tickets fetched',
      data: {
        items: tickets.map((ticket) => enrichTicket(ticket, userMap)),
        pagination: { page, limit, total, totalPages: Math.ceil(total / limit) },
      },
      trace_id: traceId,
    } as ApiResponse<any>;
  }

  async getSupportMetrics(query: any, traceId: string) {
    const now = new Date();
    const fallbackFrom = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
    const fromValue = new Date(String(query?.from || ''));
    const toValue = new Date(String(query?.to || ''));
    const from = Number.isNaN(fromValue.getTime()) ? fallbackFrom : fromValue;
    const to = Number.isNaN(toValue.getTime()) ? now : toValue;
    const tickets = await this.prisma.supportTicket.findMany({
      where: { createdAt: { gte: from, lte: to } },
      select: {
        category: true,
        createdAt: true,
        closedAt: true,
        replies: { select: { authorRole: true, createdAt: true }, orderBy: { createdAt: 'asc' } },
      },
    });
    const incidentsByCategory = { PAYMENT: 0, COURSE: 0, SYSTEM: 0 };
    const responseTimes: number[] = [];
    const resolutionTimes: number[] = [];
    for (const ticket of tickets) {
      if (ticket.category in incidentsByCategory) incidentsByCategory[ticket.category as keyof typeof incidentsByCategory] += 1;
      const firstAdminReply = ticket.replies.find((reply: { authorRole: string }) => reply.authorRole === 'ADMIN');
      if (firstAdminReply) responseTimes.push(Math.round((firstAdminReply.createdAt.getTime() - ticket.createdAt.getTime()) / 60_000));
      if (ticket.closedAt) resolutionTimes.push(Math.round((ticket.closedAt.getTime() - ticket.createdAt.getTime()) / 60_000));
    }
    const average = (values: number[]) => values.length ? Math.round(values.reduce((sum, value) => sum + value, 0) / values.length) : null;
    const incidentCount = Object.values(incidentsByCategory).reduce((sum, value) => sum + value, 0);
    const enrollmentDenominator = Number(query?.enrollmentDenominator);
    const hasEnrollmentDenominator = Number.isFinite(enrollmentDenominator) && enrollmentDenominator > 0;
    return {
      success: true,
      code: 200,
      message: 'Support metrics fetched',
      data: {
        capturedAt: now.toISOString(),
        cohort: { from: from.toISOString(), to: to.toISOString() },
        incidentsByCategory,
        responseTimeMinutes: average(responseTimes),
        resolutionTimeMinutes: average(resolutionTimes),
        ratePer100Enrollments: hasEnrollmentDenominator
          ? {
              status: 'AVAILABLE',
              value: Math.round((incidentCount / enrollmentDenominator) * 10000) / 100,
              numerator: incidentCount,
              denominator: enrollmentDenominator,
              rule: 'PAYMENT/COURSE/SYSTEM support tickets per 100 enrollments; denominator supplied from learning-service for the same cohort',
            }
          : {
              status: 'NOT_AVAILABLE',
              value: null,
              numerator: null,
              denominator: null,
              rule: 'PAYMENT/COURSE/SYSTEM support tickets per 100 enrollments; enrollment denominator is owned by learning-service',
            },
      },
      trace_id: traceId,
    } as ApiResponse<any>;
  }

  async updateSupportTicket(id: string, body: any, adminId: string, traceId: string) {
    const parsed = updateTicketSchema.safeParse(body);
    if (!parsed.success) {
      throw new HttpException({ success: false, code: 400, message: parsed.error.issues[0]?.message || 'Du lieu khong hop le', data: null, trace_id: traceId } as ApiResponse<null>, HttpStatus.BAD_REQUEST);
    }
    const ticket = await this.prisma.supportTicket.findUnique({ where: { id } });
    if (!ticket) throw new HttpException({ success: false, code: 404, message: 'Khong tim thay yeu cau ho tro', data: null, trace_id: traceId } as ApiResponse<null>, HttpStatus.NOT_FOUND);
    const status = parsed.data.status;
    const closedAt = status === 'CLOSED' ? new Date() : status ? null : ticket.closedAt;
    const updated = await this.prisma.supportTicket.update({
      where: { id },
      data: { status: status ?? ticket.status, priority: parsed.data.priority ?? ticket.priority, closedAt },
      select: SUPPORT_TICKET_SELECT,
    });
    await writeAuditLog({
      actorId: adminId,
      actorRole: 'ADMIN',
      action: 'SUPPORT_TICKET_UPDATED',
      resourceType: 'SUPPORT_TICKET',
      resourceId: updated.id,
      targetLabel: updated.subject,
      payload: { before: ticket, after: updated },
      traceId,
    }, this.prisma);
    const userMap = await this.fetchUsers([updated.userId, ...updated.replies.map((reply) => reply.authorId)]);
    return { success: true, code: 200, message: 'Support ticket updated', data: enrichTicket(updated, userMap), trace_id: traceId } as ApiResponse<any>;
  }

  async replySupportTicket(id: string, body: any, adminId: string, traceId: string) {
    const parsed = replySchema.safeParse(body);
    if (!parsed.success) {
      throw new HttpException({ success: false, code: 400, message: parsed.error.issues[0]?.message || 'Du lieu khong hop le', data: null, trace_id: traceId } as ApiResponse<null>, HttpStatus.BAD_REQUEST);
    }
    const ticket = await this.prisma.supportTicket.findUnique({ where: { id } });
    if (!ticket) throw new HttpException({ success: false, code: 404, message: 'Khong tim thay yeu cau ho tro', data: null, trace_id: traceId } as ApiResponse<null>, HttpStatus.NOT_FOUND);
    if (ticket.status === 'CLOSED') {
      throw new HttpException({ success: false, code: 409, message: 'Yeu cau da dong, khong the phan hoi them', data: null, trace_id: traceId } as ApiResponse<null>, HttpStatus.CONFLICT);
    }
    const [reply, updated] = await this.prisma.$transaction([
      this.prisma.supportTicketReply.create({
        data: { ticketId: id, authorId: adminId, authorRole: 'ADMIN', message: parsed.data.message },
      }),
      this.prisma.supportTicket.update({
        where: { id },
        data: ticket.status === 'OPEN' ? { status: 'IN_PROGRESS' } : {},
        select: SUPPORT_TICKET_SELECT,
      }),
    ]);
    await writeAuditLog({
      actorId: adminId,
      actorRole: 'ADMIN',
      action: 'SUPPORT_TICKET_REPLIED',
      resourceType: 'SUPPORT_TICKET',
      resourceId: ticket.id,
      targetLabel: ticket.subject,
      payload: { replyId: reply.id },
      traceId,
    }, this.prisma);
    const userMap = await this.fetchUsers([updated.userId, ...updated.replies.map((item) => item.authorId)]);
    return { success: true, code: 201, message: 'Da gui phan hoi', data: enrichTicket(updated, userMap), trace_id: traceId } as ApiResponse<any>;
  }
}
