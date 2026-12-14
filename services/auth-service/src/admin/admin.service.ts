import { Injectable, HttpException, HttpStatus } from '@nestjs/common';
import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { logger } from '@lms/logger';
import { notificationAudienceSchema, type ApiResponse } from '@lms/types';
import { PrismaService } from '../prisma/prisma.service';
import { deleteSession } from '../lib/redis';
import { writeAuditLog } from '../lib/audit';
import { canonicalRole, createGovernanceCommand, hashEvidence, GOVERNANCE_POLICY_VERSION } from '@lms/nestjs-common';
import { enqueueAuthNotificationIntent } from '../notification-outbox/notification-outbox';
import { lockUserSessions, revokeAuthSessions, updatePasswordAndRevokeSessions } from '../auth/session-security';
import { isAdminEmailAllowed } from '../auth/admin-email-allowlist';
import { authException } from '../auth/auth-errors';
import { newPasswordSchema } from '../auth/password-policy';
import { SupportService, SUPPORT_TICKET_SELECT } from '../support/support.service';

const USER_SELECT = {
  id: true, email: true, name: true, username: true, role: true, status: true,
  sourceType: true, lastLoginAt: true, createdAt: true, updatedAt: true,
  creatorCredential: { select: { id: true, status: true, version: true, effectiveAt: true } },
} as const;

const MAX_USER_EXPORT_ROWS = 5_000;

function neutralizeCsvCell(value: unknown): string {
  const raw = value === null || value === undefined ? '' : String(value);
  const safe = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
  return `"${safe.replace(/"/g, '""')}"`;
}

const VALID_ROLES = ['LEARNER', 'CREATOR', 'ADMIN', 'STUDENT'] as const;
const VALID_STATUSES = ['ACTIVE', 'BANNED', 'SUSPENDED'] as const;
const USER_TIME_INTERVALS = ['hour', 'day', 'month'] as const;
const BCRYPT_SALT_ROUNDS = 10;

type UserTimeInterval = (typeof USER_TIME_INTERVALS)[number];

interface AdminUserTimeRange {
  from: Date;
  to: Date;
  fromIso: string;
  toIso: string;
  interval: UserTimeInterval;
}

interface AdminUserAnalyticsRow {
  bucketKey: string;
  students: bigint | number | string;
  creators: bigint | number | string;
  admins: bigint | number | string;
  activeUsers: bigint | number | string;
  bannedUsers: bigint | number | string;
}

function invalidUserTimeFilter(traceId: string): HttpException {
  return new HttpException({
    success: false,
    code: 400,
    message: 'Khoảng thời gian chưa hợp lệ.',
    data: null,
    trace_id: traceId,
  } as ApiResponse<null>, HttpStatus.BAD_REQUEST);
}

function parseUserTimeRange(query: Record<string, unknown>, traceId: string): AdminUserTimeRange | null {
  const hasTimeFilter = ['from', 'to', 'interval'].some((key) => query[key] !== undefined && query[key] !== '');
  if (!hasTimeFilter) return null;

  const parsed = z.object({
    from: z.string().datetime({ offset: true }),
    to: z.string().datetime({ offset: true }),
    interval: z.enum(USER_TIME_INTERVALS),
  }).safeParse({ from: query.from, to: query.to, interval: query.interval });
  if (!parsed.success) throw invalidUserTimeFilter(traceId);

  const from = new Date(parsed.data.from);
  const to = new Date(parsed.data.to);
  const duration = to.getTime() - from.getTime();
  if (!Number.isFinite(duration) || duration <= 0) throw invalidUserTimeFilter(traceId);
  if (parsed.data.interval === 'hour' && duration > 24 * 60 * 60 * 1000) throw invalidUserTimeFilter(traceId);
  if (parsed.data.interval === 'day' && duration > 90 * 24 * 60 * 60 * 1000) throw invalidUserTimeFilter(traceId);

  return {
    from,
    to,
    fromIso: from.toISOString(),
    toIso: to.toISOString(),
    interval: parsed.data.interval,
  };
}

function escapeLikePattern(value: string): string {
  return `%${value.replace(/[\\%_]/g, (character) => `\\${character}`)}%`;
}

function userSearchConditions(search: string) {
  const escapedSearch = search.replace(/[\\%_]/g, (character) => `\\${character}`);
  return [
    { id: { equals: search, mode: 'insensitive' as const } },
    { username: { contains: escapedSearch, mode: 'insensitive' as const } },
    { name: { contains: escapedSearch, mode: 'insensitive' as const } },
    { email: { contains: escapedSearch, mode: 'insensitive' as const } },
  ];
}

function aggregateCount(value: bigint | number | string): number {
  const count = Number(value);
  return Number.isFinite(count) ? count : 0;
}

const updatePasswordSchema = z.object({
  password: newPasswordSchema,
});

const creatorCredentialCommandSchema = z.object({
  status: z.enum(['ACTIVE', 'REVOKED', 'SUSPENDED']),
  reason: z.string().trim().min(10).max(1000),
  idempotencyKey: z.string().trim().min(8).max(160),
  commandId: z.string().trim().min(8).max(160).optional(),
  expectedVersion: z.number().int().positive().optional(),
});

const updateConfigSchema = z.object({
  key: z.string().min(2).max(100),
  value: z.unknown(),
  description: z.string().max(500).optional(),
});

const updateTicketSchema = z.object({
  status: z.enum(['OPEN', 'IN_PROGRESS', 'CLOSED']).optional(),
  priority: z.enum(['LOW', 'NORMAL', 'HIGH']).optional(),
  reason: z.string().trim().min(5).max(1000).optional(),
  expectedCaseVersion: z.coerce.number().int().positive().optional(),
}).strict();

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
  max_login_attempts: (value) => validateNumber(value, 1, 20),
  session_max_age_days: (value) => validateNumber(value, 1, 30),
  admin_ip_allowlist: (value) => (typeof value === 'string' ? null : 'admin_ip_allowlist must be text'),
  feature_skill_support_intake: validateBoolean,
  feature_creator_self_publish_notices: validateBoolean,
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

@Injectable()
export class AdminService {
  constructor(private readonly prisma: PrismaService, private readonly supportService: SupportService) {}

  async getNotificationAudienceCount(audience: unknown, traceId: string) {
    const parsed = notificationAudienceSchema.safeParse(audience);
    if (!parsed.success) {
      throw new HttpException({ success: false, code: 400, message: 'Notification audience is invalid', data: null, trace_id: traceId } as ApiResponse<null>, HttpStatus.BAD_REQUEST);
    }
    const roles = parsed.data === 'ALL_USERS'
      ? ['LEARNER', 'STUDENT', 'CREATOR']
      : parsed.data === 'LEARNERS'
        ? ['LEARNER', 'STUDENT']
        : ['CREATOR'];
    const users = await this.prisma.user.findMany({
      where: { status: 'ACTIVE', role: { in: roles as any } },
      orderBy: { id: 'asc' },
      select: { id: true },
    });
    const userIds = users.map((u) => u.id);
    const snapshotHash = crypto.createHash('sha256').update(`${parsed.data}:${userIds.join(',')}`).digest('hex');
    const now = Date.now();
    return {
      success: true,
      code: 200,
      message: 'Notification audience counted',
      data: {
        audience: parsed.data,
        recipientCount: userIds.length,
        snapshotHash,
        generatedAt: new Date(now).toISOString(),
        expiresAt: new Date(now + 5 * 60_000).toISOString(),
      },
      trace_id: traceId,
    };
  }

  private buildUserExportWhere(body: any) {
    const search = typeof body?.search === 'string' ? body.search.trim() || undefined : undefined;
    const role = typeof body?.role === 'string' ? body.role.toUpperCase() || undefined : undefined;
    const status = typeof body?.status === 'string' ? body.status.toUpperCase() || undefined : undefined;
    const matchesStudentRole = role === 'STUDENT' || role === 'LEARNER';
    const validRole = role && VALID_ROLES.includes(role as any) && !matchesStudentRole ? role : undefined;
    const validStatus = status && VALID_STATUSES.includes(status as any) ? status : undefined;

    const where: Record<string, unknown> = {};
    if (search) {
      where.OR = userSearchConditions(search);
    }
    if (matchesStudentRole) where.role = { in: ['LEARNER', 'STUDENT'] };
    else if (validRole) where.role = validRole;
    if (validStatus) where.status = validStatus;
    return { where, search, role, status };
  }

  async precheckExportUsersLimit(body: any, traceId: string) {
    const { where } = this.buildUserExportWhere(body);
    const totalMatching = await this.prisma.user.count({ where });
    if (totalMatching > MAX_USER_EXPORT_ROWS) {
      throw new HttpException({
        success: false,
        code: 422,
        message: `Số lượng bản ghi (${totalMatching}) vượt giới hạn xuất tối đa ${MAX_USER_EXPORT_ROWS} dòng. Hãy thu hẹp bộ lọc.`,
        data: { totalMatching, maxRows: MAX_USER_EXPORT_ROWS },
        trace_id: traceId,
      }, HttpStatus.UNPROCESSABLE_ENTITY);
    }
  }

  async exportUsers(body: any, adminId: string, traceId: string, includeEmail: boolean) {
    const { where, search, role, status } = this.buildUserExportWhere(body);

    const totalMatching = await this.prisma.user.count({ where });
    if (totalMatching > MAX_USER_EXPORT_ROWS) {
      throw new HttpException({
        success: false,
        code: 422,
        message: `Số lượng bản ghi (${totalMatching}) vượt giới hạn xuất tối đa ${MAX_USER_EXPORT_ROWS} dòng. Hãy thu hẹp bộ lọc.`,
        data: { totalMatching, maxRows: MAX_USER_EXPORT_ROWS },
        trace_id: traceId,
      }, HttpStatus.UNPROCESSABLE_ENTITY);
    }

    const rows = await this.prisma.user.findMany({
      where,
      select: {
        id: true,
        username: true,
        name: true,
        ...(includeEmail ? { email: true } : {}),
        role: true,
        status: true,
        createdAt: true,
        creatorCredential: { select: { status: true } },
      },
      orderBy: { createdAt: 'desc' },
      take: MAX_USER_EXPORT_ROWS,
    });

    const headers = includeEmail
      ? ['id', 'username', 'name', 'email', 'role', 'status', 'creatorCredentialStatus', 'createdAt']
      : ['id', 'username', 'name', 'role', 'status', 'creatorCredentialStatus', 'createdAt'];

    const lines = [headers.join(',')];
    for (const row of rows) {
      const cells = includeEmail
        ? [
            row.id,
            row.username || '',
            row.name,
            (row as { email?: string }).email || '',
            row.role,
            row.status,
            row.creatorCredential?.status || 'NONE',
            row.createdAt.toISOString(),
          ]
        : [
            row.id,
            row.username || '',
            row.name,
            row.role,
            row.status,
            row.creatorCredential?.status || 'NONE',
            row.createdAt.toISOString(),
          ];
      lines.push(cells.map(neutralizeCsvCell).join(','));
    }

    await writeAuditLog({
      actorId: adminId,
      actorRole: 'ADMIN',
      action: 'ADMIN_USERS_EXPORTED',
      resourceType: 'USER',
      resourceId: 'export',
      targetLabel: `rows:${rows.length}`,
      payload: {
        rowCount: rows.length,
        includeEmail,
        scope: { search: search ?? null, role: role ?? null, status: status ?? null },
      },
      traceId,
    }, this.prisma);

    return {
      success: true,
      code: 200,
      message: `Đã xuất ${rows.length} tài khoản.`,
      data: {
        filename: `nexedu-users-${new Date().toISOString().slice(0, 10)}.csv`,
        mimeType: 'text/csv;charset=utf-8',
        csv: lines.join('\n'),
        rowCount: rows.length,
        totalMatching,
        truncated: totalMatching > rows.length,
        maxRows: MAX_USER_EXPORT_ROWS,
        includeEmail,
        exportedAt: new Date().toISOString(),
      },
      trace_id: traceId,
    };
  }

  async listUserSessions(userId: string, traceId: string) {
    const user = await this.prisma.user.findUnique({ where: { id: userId }, select: { id: true } });
    if (!user) {
      throw new HttpException({ success: false, code: 404, message: 'User not found', data: null, trace_id: traceId } as ApiResponse<null>, HttpStatus.NOT_FOUND);
    }
    const sessions = await this.prisma.authSession.findMany({
      where: { userId },
      orderBy: { createdAt: 'desc' },
      take: 30,
      select: {
        id: true,
        method: true,
        persistence: true,
        deviceLabel: true,
        createdAt: true,
        lastSeenAt: true,
        expiresAt: true,
        revokedAt: true,
      },
    });
    return {
      success: true,
      code: 200,
      message: 'User sessions loaded',
      data: {
        userId,
        sessions: sessions.map((s) => ({
          id: s.id,
          method: s.method,
          persistence: s.persistence,
          deviceLabel: s.deviceLabel || 'Trình duyệt web',
          createdAt: s.createdAt.toISOString(),
          lastSeenAt: s.lastSeenAt.toISOString(),
          expiresAt: s.expiresAt.toISOString(),
          revokedAt: s.revokedAt ? s.revokedAt.toISOString() : null,
          active: !s.revokedAt && s.expiresAt.getTime() > Date.now(),
        })),
      },
      trace_id: traceId,
    };
  }

  async revokeUserSession(userId: string, sessionId: string, adminId: string, rawReason: unknown, traceId: string) {
    const reason = typeof rawReason === 'string' ? rawReason.trim() : '';
    if (reason.length < 5) {
      throw new HttpException({ success: false, code: 400, message: 'Cần ghi rõ lý do thu hồi phiên (tối thiểu 5 ký tự).', data: null, trace_id: traceId } as ApiResponse<null>, HttpStatus.BAD_REQUEST);
    }
    const user = await this.prisma.user.findUnique({ where: { id: userId }, select: { id: true, role: true, email: true } });
    if (!user) {
      throw new HttpException({ success: false, code: 404, message: 'User not found', data: null, trace_id: traceId } as ApiResponse<null>, HttpStatus.NOT_FOUND);
    }
    if (user.role === 'ADMIN') {
      throw new HttpException({ success: false, code: 403, message: 'Cannot modify admin account sessions here', data: null, trace_id: traceId } as ApiResponse<null>, HttpStatus.FORBIDDEN);
    }
    const now = new Date();
    const updated = await this.prisma.$transaction(async (tx) => {
      const res = await tx.authSession.updateMany({
        where: { id: sessionId, userId, revokedAt: null },
        data: { revokedAt: now },
      });
      if (res.count === 0) return false;
      await tx.refreshToken.deleteMany({ where: { sessionId, userId } });
      return true;
    });
    if (!updated) {
      throw new HttpException({ success: false, code: 409, message: 'Phiên không tồn tại hoặc đã bị thu hồi.', data: null, trace_id: traceId } as ApiResponse<null>, HttpStatus.CONFLICT);
    }
    await deleteSession(userId);
    await writeAuditLog({
      actorId: adminId,
      actorRole: 'ADMIN',
      action: 'USER_SESSION_REVOKED',
      resourceType: 'AUTH_SESSION',
      resourceId: sessionId,
      targetLabel: user.email,
      payload: { userId, sessionId, reason },
      traceId,
    }, this.prisma);
    return {
      success: true,
      code: 200,
      message: 'Đã thu hồi phiên đăng nhập.',
      data: { userId, sessionId, revokedAt: now.toISOString() },
      trace_id: traceId,
    };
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

  async listUsers(query: any, traceId: string) {
    const page = Math.max(1, parseInt(query.page) || 1);
    const limit = Math.min(100, Math.max(1, parseInt(query.limit) || 20));
    const search = typeof query.search === 'string' ? query.search.trim() || undefined : undefined;
    const role = query.role?.toUpperCase() || undefined;
    const status = query.status?.toUpperCase() || undefined;
    const timeRange = parseUserTimeRange(query, traceId);
    const matchesStudentRole = role === 'STUDENT' || role === 'LEARNER';
    const validRole = role && VALID_ROLES.includes(role as any) && !matchesStudentRole ? role : undefined;
    const validStatus = status && VALID_STATUSES.includes(status as any) ? status : undefined;

    const where: Record<string, unknown> = {};
    if (search) {
      where.OR = userSearchConditions(search);
    }
    if (matchesStudentRole) where.role = { in: ['LEARNER', 'STUDENT'] };
    else if (validRole) where.role = validRole;
    if (validStatus) where.status = validStatus;
    if (timeRange && !search) where.createdAt = { gte: timeRange.from, lt: timeRange.to };

    const [users, total, analytics] = await Promise.all([
      this.prisma.user.findMany({ where, select: USER_SELECT, skip: (page - 1) * limit, take: limit, orderBy: { createdAt: 'desc' } }),
      this.prisma.user.count({ where }),
      timeRange
        ? this.getFilteredUserAnalytics(timeRange, search, validRole, validStatus, matchesStudentRole)
        : Promise.resolve(null),
    ]);

    return {
      success: true, code: 200, message: 'Users retrieved successfully',
      data: {
        users,
        pagination: { page, limit, total, totalPages: Math.ceil(total / limit) },
        ...(analytics ? { analytics } : {}),
      },
      trace_id: traceId,
    } as ApiResponse<any>;
  }

  private async getFilteredUserAnalytics(
    timeRange: AdminUserTimeRange,
    search: string | undefined,
    role: string | undefined,
    status: string | undefined,
    matchesStudentRole: boolean,
  ) {
    const searchPattern = search ? escapeLikePattern(search) : null;
    const keyFormat = timeRange.interval === 'hour'
      ? 'YYYY-MM-DD"T"HH24'
      : timeRange.interval === 'day'
        ? 'YYYY-MM-DD'
        : 'YYYY-MM';

    // created_at is a timestamp without timezone that stores UTC wall time.
    // Convert it to an instant and then to Vietnam local time before bucketing.
    const rows = await this.prisma.$queryRaw<AdminUserAnalyticsRow[]>`
      WITH matching_users AS (
        SELECT created_at, status, role
        FROM users
        WHERE created_at >= (${timeRange.fromIso}::timestamptz AT TIME ZONE 'UTC')
          AND created_at < (${timeRange.toIso}::timestamptz AT TIME ZONE 'UTC')
          AND (
            ${searchPattern}::text IS NULL
            OR lower(id) = lower(${search})
            OR username ILIKE ${searchPattern} ESCAPE CHR(92)
            OR name ILIKE ${searchPattern} ESCAPE CHR(92)
            OR email ILIKE ${searchPattern} ESCAPE CHR(92)
          )
          AND (
            (${matchesStudentRole}::boolean AND role::text IN ('LEARNER', 'STUDENT'))
            OR (${role}::text IS NOT NULL AND role::text = ${role})
            OR (${role}::text IS NULL AND NOT ${matchesStudentRole}::boolean)
          )
          AND (${status}::text IS NULL OR status::text = ${status})
      )
      SELECT
        to_char(
          date_trunc(${timeRange.interval}, (created_at AT TIME ZONE 'UTC') AT TIME ZONE 'Asia/Ho_Chi_Minh'),
          ${keyFormat}
        ) AS "bucketKey",
        COUNT(*) FILTER (WHERE role::text IN ('LEARNER', 'STUDENT'))::bigint AS students,
        COUNT(*) FILTER (WHERE role::text = 'CREATOR')::bigint AS creators,
        COUNT(*) FILTER (WHERE role::text = 'ADMIN')::bigint AS admins,
        COUNT(*) FILTER (WHERE status::text = 'ACTIVE')::bigint AS "activeUsers",
        COUNT(*) FILTER (WHERE status::text = 'BANNED')::bigint AS "bannedUsers"
      FROM matching_users
      GROUP BY 1
      ORDER BY 1
    `;

    const totals = rows.reduce((sum, row) => ({
      activeUsers: sum.activeUsers + aggregateCount(row.activeUsers),
      creators: sum.creators + aggregateCount(row.creators),
      bannedUsers: sum.bannedUsers + aggregateCount(row.bannedUsers),
    }), { activeUsers: 0, creators: 0, bannedUsers: 0 });

    return {
      ...totals,
      registrations: rows.map((row) => ({
        bucketKey: row.bucketKey,
        students: aggregateCount(row.students),
        creators: aggregateCount(row.creators),
        admins: aggregateCount(row.admins),
      })),
    };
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
    if (role === 'ADMIN') {
      throw new HttpException({
        success: false,
        code: 403,
        message: 'Quyền quản trị viên chỉ được quản lý qua cấu hình máy chủ và cơ chế đồng bộ tại Auth Service.',
        data: null,
        trace_id: traceId,
      } as ApiResponse<null>, HttpStatus.FORBIDDEN);
    }
    if (role !== String(existing.role).toUpperCase()) {
      throw new HttpException({ success: false, code: 409, message: 'Account roles cannot be changed through this action. To become a Creator, register a separate Creator account with an unused email.', data: null, trace_id: traceId } as ApiResponse<null>, HttpStatus.CONFLICT);
    }

    const updated = await this.prisma.user.update({ where: { id }, data: { role: role as any }, select: USER_SELECT });
    logger.info({ userId: id, newRole: role, adminId }, 'User role updated');
    await writeAuditLog({ actorId: adminId, actorRole: 'ADMIN', action: 'USER_ROLE_UPDATED', resourceType: 'USER', resourceId: id, targetLabel: updated.email, payload: { previousRole: existing.role, nextRole: role, ...(reason ? { reason } : {}) }, traceId }, this.prisma);
    return { success: true, code: 200, message: 'User role updated successfully', data: updated, trace_id: traceId } as ApiResponse<any>;
  }

  async updateUserStatus(id: string, body: any, adminId: string, traceId: string) {
    const status = String(body?.status || '').toUpperCase();
    const reason = typeof body?.reason === 'string' ? body.reason.trim() : 'Admin status transition';
    const idempotencyKey = typeof body?.idempotencyKey === 'string' && body.idempotencyKey.trim()
      ? body.idempotencyKey.trim()
      : `user-status:${id}:${status}:${traceId}`;
    if (!status || !VALID_STATUSES.includes(status as any)) {
      throw new HttpException({ success: false, code: 400, message: `Invalid status. Must be one of: ${VALID_STATUSES.join(', ')}`, data: null, trace_id: traceId } as ApiResponse<null>, HttpStatus.BAD_REQUEST);
    }
    const existing = await this.prisma.user.findUnique({ where: { id } });
    if (!existing) throw new HttpException({ success: false, code: 404, message: 'User not found', data: null, trace_id: traceId } as ApiResponse<null>, HttpStatus.NOT_FOUND);
    if (existing.role === 'ADMIN') throw new HttpException({ success: false, code: 403, message: 'Cannot modify admin account', data: null, trace_id: traceId } as ApiResponse<null>, HttpStatus.FORBIDDEN);

    const isRestricting = status === 'BANNED' || status === 'SUSPENDED';
    const creatorAccount = existing.role === 'CREATOR';
    const command = createGovernanceCommand({
      commandId: typeof body?.commandId === 'string' && body.commandId.trim() ? body.commandId.trim() : idempotencyKey,
      idempotencyKey,
      command: `account.${status.toLowerCase()}`,
      actorId: adminId,
      actorRole: 'ADMIN',
      reason,
      traceId,
      evidenceRefs: [`auth:user:${id}`],
    });

    const result = await this.prisma.$transaction(async (tx) => {
      await lockUserSessions(tx, id);
      if (creatorAccount) {
        await tx.$executeRawUnsafe('SELECT pg_advisory_xact_lock(hashtextextended($1, 0))', `creator-credential:user:${id}`);
      }
      const updated = await tx.user.update({
        where: { id },
        data: { status: status as any, ...(isRestricting ? { authVersion: { increment: 1 } } : {}) },
        select: USER_SELECT,
      });
      // Account suspension and Creator contribution eligibility are separate
      // axes. Preserve the Creator credential for an explicit credential command.
      if (isRestricting) {
        const revokedAt = new Date();
        await revokeAuthSessions(tx, id, revokedAt);
        await tx.passwordResetToken.updateMany({ where: { userId: id, usedAt: null }, data: { usedAt: revokedAt } });
        await tx.authChallenge.updateMany({ where: { userId: id, consumedAt: null }, data: { consumedAt: revokedAt } });
        await tx.googleOAuthState.updateMany({ where: { userId: id, consumedAt: null }, data: { consumedAt: revokedAt } });
        await tx.googleOAuthHandoff.updateMany({ where: { userId: id, consumedAt: null }, data: { consumedAt: revokedAt } });
      }
      return updated;
    });
    if (isRestricting) await deleteSession(id);

    logger.info({ userId: id, newStatus: status, adminId }, 'User status updated');
    await writeAuditLog({ actorId: adminId, actorRole: 'ADMIN', action: 'USER_STATUS_UPDATED', resourceType: 'USER', resourceId: id, targetLabel: result.email, payload: { previousStatus: existing.status, nextStatus: status, reason, policyVersion: GOVERNANCE_POLICY_VERSION, idempotencyKey }, traceId }, this.prisma);
    return { success: true, code: 200, message: 'User status updated successfully', data: result, trace_id: traceId } as ApiResponse<any>;
  }

  async updateCreatorCredential(id: string, body: any, adminId: string, traceId: string) {
    const parsed = creatorCredentialCommandSchema.safeParse(body);
    if (!parsed.success) {
      throw new HttpException({ success: false, code: 400, message: parsed.error.issues[0]?.message || 'Invalid Creator credential command', data: null, trace_id: traceId } as ApiResponse<null>, HttpStatus.BAD_REQUEST);
    }
    const command = parsed.data;
    const commandId = command.commandId || command.idempotencyKey;
    const governanceCommand = createGovernanceCommand({
      commandId,
      idempotencyKey: command.idempotencyKey,
      command: `creator-credential.${command.status.toLowerCase()}`,
      actorId: adminId,
      actorRole: 'ADMIN',
      reason: command.reason,
      traceId,
      ...(command.expectedVersion === undefined ? {} : { expectedVersion: command.expectedVersion }),
      evidenceRefs: [`auth:creator-credential:${id}`],
    });

    const result = await this.prisma.$transaction(async (tx) => {
      // Serialize requests that reuse a target, idempotency key, or command ID.
      // Sorting the lock names gives concurrent commands a consistent order.
      const lockNames = [
        `creator-credential:idempotency:${command.idempotencyKey}`,
        `creator-credential:command:${commandId}`,
        `creator-credential:user:${id}`,
      ].sort();
      for (const lockName of lockNames) {
        await tx.$executeRawUnsafe('SELECT pg_advisory_xact_lock(hashtextextended($1, 0))', lockName);
      }

      const duplicate = await tx.creatorCredentialDecision.findFirst({
        where: { OR: [{ idempotencyKey: command.idempotencyKey }, { commandId }] },
        include: { credential: { select: { id: true, userId: true } } },
      });
      if (duplicate) {
        const expectedHash = hashEvidence({
          userId: id,
          credentialId: duplicate.credentialId,
          fromStatus: duplicate.fromStatus,
          toStatus: command.status,
          reason: command.reason,
          expectedVersion: command.expectedVersion ?? null,
        });
        if (
          duplicate.credential.userId !== id
          || duplicate.toStatus !== command.status
          || duplicate.reason !== command.reason
          || duplicate.commandId !== commandId
          || duplicate.evidenceHash !== expectedHash
        ) {
          throw new HttpException({ success: false, code: 409, message: 'Credential command key conflicts with another target or transition', data: null, trace_id: traceId } as ApiResponse<null>, HttpStatus.CONFLICT);
        }
        const [user, credential, approvedApplication, approvedAccessRequest] = await Promise.all([
          tx.user.findUnique({ where: { id }, select: { id: true, role: true, status: true } }),
          tx.creatorCredential.findUnique({ where: { userId: id }, select: { id: true, userId: true, status: true, version: true } }),
          tx.instructorRequest.findFirst({ where: { userId: id, status: 'approved', requestType: 'APPLICATION' }, select: { id: true } }),
          tx.creatorAccessRequest?.findUnique({ where: { userId: id }, select: { id: true, status: true } }) ?? null,
        ]);
        if (!user || !credential) {
          throw new HttpException({ success: false, code: 404, message: 'Creator credential not found', data: null, trace_id: traceId } as ApiResponse<null>, HttpStatus.NOT_FOUND);
        }
        return { user, applicationId: approvedApplication?.id ?? approvedAccessRequest?.id ?? null, credential, replayed: true, appliedStatus: duplicate.toStatus };
      }

      const [user, approvedApplication, approvedAccessRequest] = await Promise.all([
        tx.user.findUnique({ where: { id }, select: { id: true, role: true, status: true } }),
        tx.instructorRequest.findFirst({
          where: { userId: id, status: 'approved', requestType: 'APPLICATION' },
          select: { id: true },
        }),
        tx.creatorAccessRequest?.findUnique({ where: { userId: id }, select: { id: true, status: true } }) ?? null,
      ]);
      if (!user) throw new HttpException({ success: false, code: 404, message: 'User not found', data: null, trace_id: traceId } as ApiResponse<null>, HttpStatus.NOT_FOUND);
      const approvalRecordId = approvedApplication?.id
        ?? (approvedAccessRequest?.status === 'APPROVED' ? approvedAccessRequest.id : null);
      if (user.role !== 'CREATOR' || user.status !== 'ACTIVE' || !approvalRecordId) {
        throw new HttpException({ success: false, code: 409, message: 'Creator credential changes require an active account with an approved Creator application', data: null, trace_id: traceId } as ApiResponse<null>, HttpStatus.CONFLICT);
      }

      // Approved applications historically imply an active credential. Materialize
      // that compatibility state before applying the explicit lifecycle command.
      const credential = await tx.creatorCredential.upsert({
        where: { userId: id },
        create: { userId: id, status: 'ACTIVE', reason: 'Approved Creator application compatibility state', reviewedBy: adminId },
        update: {},
        select: { id: true, userId: true, status: true, version: true },
      });
      if (command.expectedVersion !== undefined && command.expectedVersion !== credential.version) {
        throw new HttpException({ success: false, code: 409, message: 'Creator credential changed; reload its current version before retrying', data: null, trace_id: traceId } as ApiResponse<null>, HttpStatus.CONFLICT);
      }

      if (credential.status !== command.status) {
        const transition = await tx.creatorCredential.updateMany({
          where: { id: credential.id, status: credential.status, version: credential.version },
          data: {
            status: command.status,
            version: { increment: 1 },
            reason: command.reason,
            effectiveAt: new Date(),
            reviewedBy: adminId,
          },
        });
        if (transition.count !== 1) {
          throw new HttpException({ success: false, code: 409, message: 'Creator credential changed during review', data: null, trace_id: traceId } as ApiResponse<null>, HttpStatus.CONFLICT);
        }

        const action = command.status === 'ACTIVE' ? 'REACTIVATE' : command.status === 'SUSPENDED' ? 'SUSPEND' : 'REVOKE';
        await tx.creatorCredentialDecision.create({
          data: {
            id: crypto.randomUUID(),
            credentialId: credential.id,
            commandId: governanceCommand.commandId,
            idempotencyKey: governanceCommand.idempotencyKey,
            action,
            fromStatus: credential.status,
            toStatus: command.status,
            actorId: governanceCommand.actorId,
            actorRole: governanceCommand.actorRole,
            reason: governanceCommand.reason,
            policyVersion: governanceCommand.policyVersion,
            traceId: governanceCommand.traceId,
            evidenceHash: hashEvidence({ userId: id, credentialId: credential.id, fromStatus: credential.status, toStatus: command.status, reason: command.reason, expectedVersion: command.expectedVersion ?? null }),
          },
        });
        await writeAuditLog({
          actorId: adminId,
          actorRole: 'ADMIN',
          action: 'CREATOR_CREDENTIAL_UPDATED',
          resourceType: 'CREATOR_CREDENTIAL',
          resourceId: credential.id,
          targetLabel: id,
          payload: { applicationId: approvalRecordId, previousStatus: credential.status, nextStatus: command.status, version: credential.version + 1, reason: command.reason, idempotencyKey: command.idempotencyKey },
          traceId,
        }, tx);
      } else {
        await tx.creatorCredentialDecision.create({
          data: {
            id: crypto.randomUUID(),
            credentialId: credential.id,
            commandId: governanceCommand.commandId,
            idempotencyKey: governanceCommand.idempotencyKey,
            action: 'CONFIRM',
            fromStatus: credential.status,
            toStatus: command.status,
            actorId: governanceCommand.actorId,
            actorRole: governanceCommand.actorRole,
            reason: governanceCommand.reason,
            policyVersion: governanceCommand.policyVersion,
            traceId: governanceCommand.traceId,
            evidenceHash: hashEvidence({ userId: id, credentialId: credential.id, fromStatus: credential.status, toStatus: command.status, reason: command.reason, expectedVersion: command.expectedVersion ?? null }),
          },
        });
        await writeAuditLog({
          actorId: adminId,
          actorRole: 'ADMIN',
          action: 'CREATOR_CREDENTIAL_CONFIRMED',
          resourceType: 'CREATOR_CREDENTIAL',
          resourceId: credential.id,
          targetLabel: id,
          payload: { applicationId: approvalRecordId, status: credential.status, version: credential.version, reason: command.reason, idempotencyKey: command.idempotencyKey },
          traceId,
        }, tx);
      }

      const currentCredential = credential.status === command.status
        ? credential
        : await tx.creatorCredential.findUnique({ where: { id: credential.id }, select: { id: true, userId: true, status: true, version: true } });
      if (!currentCredential) throw new HttpException({ success: false, code: 404, message: 'Creator credential not found', data: null, trace_id: traceId } as ApiResponse<null>, HttpStatus.NOT_FOUND);
      return { user, applicationId: approvalRecordId, credential: currentCredential, replayed: false, appliedStatus: command.status };
    });

    return {
      success: true,
      code: 200,
      message: result.replayed ? 'Credential command already applied' : 'Creator credential status updated; account access and learning history remain independent.',
      data: {
        userId: id,
        role: result.user.role,
        accountStatus: result.user.status,
        applicationId: result.applicationId,
        ...(result.replayed ? { appliedStatus: result.appliedStatus } : {}),
        credentialId: result.credential.id,
        credentialStatus: result.credential.status,
        credentialVersion: result.credential.version,
        eligible: result.user.status === 'ACTIVE' && result.user.role === 'CREATOR' && result.credential.status === 'ACTIVE' && Boolean(result.applicationId),
      },
      trace_id: traceId,
    } as ApiResponse<any>;
  }

  async precheckPasswordResetTarget(id: string, body: any, traceId: string) {
    const validated = updatePasswordSchema.safeParse(body);
    if (!validated.success) {
      throw authException(400, 'PASSWORD_POLICY_VIOLATION', validated.error.issues[0]?.message || 'Invalid password', traceId);
    }
    const existing = await this.prisma.user.findUnique({ where: { id }, select: { id: true, role: true } });
    if (!existing) {
      throw new HttpException({ success: false, code: 404, message: 'User not found', data: null, trace_id: traceId } as ApiResponse<null>, HttpStatus.NOT_FOUND);
    }
    if (existing.role === 'ADMIN') {
      throw new HttpException({ success: false, code: 403, message: 'Cannot modify admin account', data: null, trace_id: traceId } as ApiResponse<null>, HttpStatus.FORBIDDEN);
    }
  }

  async updateUserPassword(id: string, body: any, adminId: string, traceId: string) {
    const validated = updatePasswordSchema.safeParse(body);
    if (!validated.success) {
      throw authException(400, 'PASSWORD_POLICY_VIOLATION', validated.error.issues[0]?.message || 'Invalid password', traceId);
    }
    const hashedPassword = await bcrypt.hash(validated.data.password, BCRYPT_SALT_ROUNDS);
    const updated = await this.prisma.$transaction(async (tx) => updatePasswordAndRevokeSessions(tx, {
      userId: id,
      hashedPassword,
      audit: {
        actorId: adminId,
        actorRole: 'ADMIN',
        action: 'USER_PASSWORD_RESET',
        targetLabel: id,
        payload: { passwordReset: true, method: 'ADMIN_RESET' },
        traceId,
      },
      validateUser: (user) => {
        if (user.role === 'ADMIN') throw new HttpException(
          { success: false, code: 403, message: 'Cannot modify admin account', data: null, trace_id: traceId } as ApiResponse<null>,
          HttpStatus.FORBIDDEN,
        );
      },
    }));
    if (!updated) throw new HttpException({ success: false, code: 404, message: 'User not found', data: null, trace_id: traceId } as ApiResponse<null>, HttpStatus.NOT_FOUND);
    await deleteSession(id);
    logger.info({ userId: id, adminId }, 'User password updated by admin');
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

  private parseAuditDate(raw: unknown, bound: 'from' | 'to', traceId: string): Date | undefined {
    if (raw === undefined || raw === null) return undefined;
    const value = String(raw).trim();
    if (!value) return undefined;
    const parsed = /^\d{4}-\d{2}-\d{2}$/.test(value)
      ? new Date(bound === 'from' ? `${value}T00:00:00.000+07:00` : `${value}T23:59:59.999+07:00`)
      : new Date(value);
    if (Number.isNaN(parsed.getTime())) {
      throw new HttpException(
        { success: false, code: 400, message: 'Khoảng thời gian tra cứu nhật ký chưa hợp lệ.', data: null, trace_id: traceId } as ApiResponse<null>,
        HttpStatus.BAD_REQUEST,
      );
    }
    return parsed;
  }

  async listAuditLogs(query: any, traceId: string) {
    const page = Math.max(1, parseInt(query.page) || 1);
    const limit = Math.min(100, Math.max(1, parseInt(query.limit) || 20));
    const action = String(query.action || '').trim();
    const resourceType = String(query.resourceType || '').trim();
    const actorId = String(query.actorId || '').trim();
    const resourceId = String(query.resourceId || '').trim();
    const outcomeFilter = String(query.outcome || '').trim().toUpperCase();
    const reasonFilter = String(query.reason || '').trim().slice(0, 200);
    const fromDate = this.parseAuditDate(query.from, 'from', traceId);
    const toDate = this.parseAuditDate(query.to, 'to', traceId);
    if (fromDate && toDate && fromDate.getTime() > toDate.getTime()) {
      throw new HttpException(
        { success: false, code: 400, message: 'Ngày bắt đầu phải nhỏ hơn hoặc bằng ngày kết thúc.', data: null, trace_id: traceId } as ApiResponse<null>,
        HttpStatus.BAD_REQUEST,
      );
    }

    const where: Record<string, any> = {};
    const andConditions: Record<string, any>[] = [];
    if (action) where.action = { contains: action, mode: 'insensitive' };
    if (resourceType) {
      const types = resourceType.split(',').map((t) => t.trim()).filter(Boolean);
      where.resourceType = types.length > 1
        ? { in: types }
        : { contains: resourceType, mode: 'insensitive' };
    }
    const actorRole = String(query.actorRole || '').trim().toUpperCase();
    if (actorRole && actorRole !== 'ALL') {
      where.actorRole = actorRole === 'LEARNER' || actorRole === 'STUDENT'
        ? { in: ['LEARNER', 'STUDENT'] }
        : actorRole;
    }
    if (fromDate || toDate) {
      where.createdAt = {
        ...(fromDate ? { gte: fromDate } : {}),
        ...(toDate ? { lte: toDate } : {}),
      };
    }
    if (outcomeFilter && outcomeFilter !== 'ALL') {
      if (outcomeFilter === 'FAILED') {
        andConditions.push({
          OR: [
            { payload: { path: ['outcome'], equals: 'FAILED' } },
            { action: { endsWith: '_FAILED' } },
            { action: { endsWith: '_ERROR' } },
          ],
        });
      } else if (outcomeFilter === 'DENIED') {
        andConditions.push({
          OR: [
            { payload: { path: ['outcome'], equals: 'DENIED' } },
            { action: { endsWith: '_DENIED' } },
            { action: { endsWith: '_REJECTED' } },
          ],
        });
      } else if (outcomeFilter === 'UNKNOWN') {
        andConditions.push({
          OR: [
            { payload: { path: ['outcome'], equals: 'UNKNOWN' } },
            { action: { endsWith: '_UNKNOWN' } },
          ],
        });
      } else if (outcomeFilter === 'SUCCESS') {
        andConditions.push({
          OR: [
            { payload: { path: ['outcome'], equals: 'SUCCESS' } },
            {
              AND: [
                { action: { not: { endsWith: '_FAILED' } } },
                { action: { not: { endsWith: '_DENIED' } } },
                { action: { not: { endsWith: '_REJECTED' } } },
                { action: { not: { endsWith: '_ERROR' } } },
                { action: { not: { endsWith: '_UNKNOWN' } } },
              ],
            },
          ],
        });
      } else {
        andConditions.push({ payload: { path: ['outcome'], equals: outcomeFilter } });
      }
    }
    if (reasonFilter) {
      andConditions.push({ payload: { path: ['reason'], string_contains: reasonFilter, mode: 'insensitive' } });
    }
    if (actorId && resourceId && actorId === resourceId) {
      andConditions.push({ OR: [{ actorId }, { resourceId }] });
    } else {
      if (actorId) where.actorId = actorId;
      if (resourceId) where.resourceId = resourceId;
    }
    if (andConditions.length > 0) {
      where.AND = andConditions;
    }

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
          const payloadRecord = item.payload && typeof item.payload === 'object' && !Array.isArray(item.payload)
            ? (item.payload as Record<string, unknown>)
            : null;
          const reason = typeof payloadRecord?.reason === 'string' && payloadRecord.reason.trim()
            ? payloadRecord.reason.trim()
            : null;
          const rawOutcome = typeof payloadRecord?.outcome === 'string' && payloadRecord.outcome.trim()
            ? payloadRecord.outcome.trim().toUpperCase()
            : null;
          const outcome = rawOutcome
            ?? (/(_FAILED|_ERROR)$/i.test(item.action)
              ? 'FAILED'
              : /(_DENIED|_REJECTED)$/i.test(item.action)
                ? 'DENIED'
                : /_UNKNOWN$/i.test(item.action)
                  ? 'UNKNOWN'
                  : 'SUCCESS');
          return {
            ...item,
            actorRole: item.actorRole,
            actorName: actor?.name || null,
            actorEmail: actor?.email || null,
            reason,
            outcome,
          };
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
    if (parsed.data.key === 'ai_features_enabled' || parsed.data.key === 'ai_monthly_quota_per_user') {
      throw new HttpException({ success: false, code: 409,
        message: 'Thiết lập này không còn được sử dụng. Hãy quản lý tính năng AI tại trang AI Agent.',
        data: { reason: 'AI_SETTING_RETIRED' }, trace_id: traceId } as ApiResponse<{ reason: string }>, HttpStatus.CONFLICT);
    }
    if (parsed.data.key === 'platform_fee_pct' || parsed.data.key === 'instructor_revenue_pct') {
      throw new HttpException({
        success: false,
        code: 409,
        message: 'Commercial fee policy is owned by Payment Service; Auth SystemConfig is read-only for this key',
        data: null,
        trace_id: traceId,
      } as ApiResponse<null>, HttpStatus.CONFLICT);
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
    return this.supportService.listAdmin(query, traceId);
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
    const ticket = await this.prisma.supportTicket.findUnique({ where: { id }, include: { caseEvents: { orderBy: { createdAt: 'asc' } } } });
    if (!ticket) throw new HttpException({ success: false, code: 404, message: 'Khong tim thay yeu cau ho tro', data: null, trace_id: traceId } as ApiResponse<null>, HttpStatus.NOT_FOUND);
    const status = parsed.data.status;
    if (parsed.data.expectedCaseVersion !== undefined && parsed.data.expectedCaseVersion !== ticket.caseVersion) {
      throw new HttpException({ success: false, code: 409, message: 'Support case changed; reload evidence before retrying', data: null, trace_id: traceId } as ApiResponse<null>, HttpStatus.CONFLICT);
    }
    if (!status && !parsed.data.priority) {
      throw new HttpException({ success: false, code: 400, message: 'A case status or priority change is required', data: null, trace_id: traceId } as ApiResponse<null>, HttpStatus.BAD_REQUEST);
    }
    if (ticket.status === 'CLOSED') {
      throw new HttpException({
        success: false,
        code: 409,
        message: 'Yêu cầu hỗ trợ đã đóng ở chế độ chỉ đọc và không thể mở lại hoặc chỉnh sửa.',
        data: null,
        trace_id: traceId,
      } as ApiResponse<null>, HttpStatus.CONFLICT);
    }
    const nextStatus = status ?? ticket.status;
    const closedAt = nextStatus === 'CLOSED' ? (ticket.closedAt || new Date()) : null;
    const eventType = status && status !== ticket.status ? 'STATUS_CHANGED' : 'PRIORITY_CHANGED';
    const updated = await this.prisma.$transaction(async (tx) => {
      if (nextStatus === 'CLOSED') {
        await tx.$queryRaw`SELECT id FROM support_tickets WHERE id = ${id} FOR UPDATE`;
        const adminReply = await tx.supportTicketReply.findFirst({
          where: { ticketId: id, authorRole: 'ADMIN' },
          select: { id: true },
        });
        if (!adminReply) {
          throw new HttpException({
            success: false,
            code: 409,
            message: 'An Admin reply is required before closing this support ticket',
            data: null,
            trace_id: traceId,
          } as ApiResponse<null>, HttpStatus.CONFLICT);
        }
      }
      const changed = await tx.supportTicket.updateMany({
        where: {
          id,
          ...(parsed.data.expectedCaseVersion !== undefined ? { caseVersion: parsed.data.expectedCaseVersion } : { caseVersion: ticket.caseVersion }),
        },
        data: {
          status: nextStatus,
          priority: parsed.data.priority ?? ticket.priority,
          closedAt,
          caseVersion: { increment: 1 },
        },
      });
      if (changed.count !== 1) throw new HttpException({ success: false, code: 409, message: 'Support case changed; reload evidence before retrying', data: null, trace_id: traceId } as ApiResponse<null>, HttpStatus.CONFLICT);
      await tx.supportCaseEvent.create({
        data: {
          ticketId: id,
          eventType,
          actorId: adminId,
          actorRole: 'ADMIN',
          reason: parsed.data.reason || `Case ${eventType.toLowerCase()}`,
          evidenceHash: hashEvidence({ ticketId: id, previousVersion: ticket.caseVersion, nextStatus, nextPriority: parsed.data.priority ?? ticket.priority }),
          metadata: { previousStatus: ticket.status, nextStatus, previousPriority: ticket.priority, nextPriority: parsed.data.priority ?? ticket.priority, traceId },
        },
      });
      return tx.supportTicket.findUniqueOrThrow({ where: { id }, select: SUPPORT_TICKET_SELECT });
    });
    await writeAuditLog({
      actorId: adminId,
      actorRole: 'ADMIN',
      action: 'SUPPORT_TICKET_UPDATED',
      resourceType: 'SUPPORT_TICKET',
      resourceId: updated.id,
      targetLabel: updated.subject,
      payload: { before: ticket, after: updated, reason: parsed.data.reason || null, policyVersion: GOVERNANCE_POLICY_VERSION },
      traceId,
    }, this.prisma);
    const [ticketView] = await this.supportService.enrichTickets([updated]);
    return { success: true, code: 200, message: 'Support ticket updated', data: ticketView, trace_id: traceId } as ApiResponse<any>;
  }

  async replySupportTicket(id: string, body: any, adminId: string, traceId: string) {
    return this.supportService.reply(id, body, adminId, 'ADMIN', traceId, {
      notificationTitle: 'Yeu cau ho tro co phan hoi moi',
    });
  }
}
