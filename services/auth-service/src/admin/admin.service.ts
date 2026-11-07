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
import { storedContributionContext, verifyContributionSupportContext } from '../support/contribution-context';
import { lockUserSessions, revokeAuthSessions, updatePasswordAndRevokeSessions } from '../auth/session-security';
import { isAdminEmailAllowed } from '../auth/admin-email-allowlist';
import { authException } from '../auth/auth-errors';
import { newPasswordSchema } from '../auth/password-policy';

const USER_SELECT = {
  id: true, email: true, name: true, role: true, status: true,
  sourceType: true, lastLoginAt: true, createdAt: true, updatedAt: true,
} as const;

const VALID_ROLES = ['LEARNER', 'CREATOR', 'ADMIN', 'STUDENT'] as const;
const VALID_STATUSES = ['ACTIVE', 'BANNED', 'SUSPENDED'] as const;
const BCRYPT_SALT_ROUNDS = 10;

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
  refreshContributionContext: z.literal(true).optional(),
});

const replySchema = z.object({
  commandId: z.string().uuid().optional(),
  message: z.string().trim().min(2, 'Noi dung phan hoi can it nhat 2 ky tu').max(5000),
});

const listSupportQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  status: z.enum(['OPEN', 'IN_PROGRESS', 'CLOSED']).optional(),
  category: z.enum(['PAYMENT', 'COURSE', 'ACCOUNT', 'SYSTEM', 'OTHER']).optional(),
  role: z.enum(['LEARNER', 'CREATOR']).optional(),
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
  contextVerifiedAt: true,
  contextEvidenceHash: true,
  caseVersion: true,
  replies: {
    orderBy: { createdAt: 'asc' as const },
      select: { id: true, ticketId: true, authorId: true, authorRole: true, message: true, createdAt: true },
  },
  caseEvents: { orderBy: { createdAt: 'asc' as const } },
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
    userRole: owner?.role ? canonicalRole(owner.role).toUpperCase() : null,
    replies: (ticket.replies || []).map((reply: any) => {
      const author = userMap.get(reply.authorId) || null;
      return { ...reply, authorName: author?.name || null, authorEmail: author?.email || null };
    }),
  };
}

@Injectable()
export class AdminService {
  constructor(private readonly prisma: PrismaService) {}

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
    const recipientCount = await this.prisma.user.count({ where: { status: 'ACTIVE', role: { in: roles as any } } });
    return { success: true, code: 200, message: 'Notification audience counted', data: { audience: parsed.data, recipientCount }, trace_id: traceId } as ApiResponse<{ audience: string; recipientCount: number }>;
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
    const isPromotingToAdmin = role === 'ADMIN';
    if (isPromotingToAdmin && !isAdminEmailAllowed(existing.email)) {
      throw new HttpException({ success: false, code: 403, message: 'Target email is not authorized for Admin access', data: null, trace_id: traceId } as ApiResponse<null>, HttpStatus.FORBIDDEN);
    }
    if (!isPromotingToAdmin && role !== String(existing.role).toUpperCase()) {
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

  async updateUserPassword(id: string, body: any, adminId: string, traceId: string) {
    const validated = updatePasswordSchema.safeParse(body);
    if (!validated.success) {
      throw authException(400, 'PASSWORD_POLICY_VIOLATION', validated.error.errors[0]?.message || 'Invalid password', traceId);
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
    const parsed = listSupportQuerySchema.safeParse(query);
    if (!parsed.success) {
      throw new HttpException({ success: false, code: 400, message: parsed.error.issues[0]?.message || 'Query khong hop le', data: null, trace_id: traceId } as ApiResponse<null>, HttpStatus.BAD_REQUEST);
    }
    const { page, limit, status, category, role, search } = parsed.data;
    const where: Record<string, any> = {};
    if (status) where.status = status;
    if (category) where.category = category;
    if (role) {
      const requesters = await this.prisma.user.findMany({
        where: { role: role === 'LEARNER' ? { in: ['LEARNER', 'STUDENT'] } : role },
        select: { id: true },
      });
      where.userId = { in: requesters.map((requester: { id: string }) => requester.id) };
    }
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
    const ticket = await this.prisma.supportTicket.findUnique({ where: { id }, include: { caseEvents: { orderBy: { createdAt: 'asc' } } } });
    if (!ticket) throw new HttpException({ success: false, code: 404, message: 'Khong tim thay yeu cau ho tro', data: null, trace_id: traceId } as ApiResponse<null>, HttpStatus.NOT_FOUND);
    const status = parsed.data.status;
    if (parsed.data.expectedCaseVersion !== undefined && parsed.data.expectedCaseVersion !== ticket.caseVersion) {
      throw new HttpException({ success: false, code: 409, message: 'Support case changed; reload evidence before retrying', data: null, trace_id: traceId } as ApiResponse<null>, HttpStatus.CONFLICT);
    }
    if (!status && !parsed.data.priority && !parsed.data.refreshContributionContext) {
      throw new HttpException({ success: false, code: 400, message: 'A case status or priority change is required', data: null, trace_id: traceId } as ApiResponse<null>, HttpStatus.BAD_REQUEST);
    }
    if (ticket.status === 'CLOSED' && status && status !== 'OPEN' && status !== 'CLOSED') {
      throw new HttpException({ success: false, code: 409, message: 'Closed cases must be reopened before reassignment', data: null, trace_id: traceId } as ApiResponse<null>, HttpStatus.CONFLICT);
    }
    if (ticket.status === 'CLOSED' && status === 'OPEN' && !parsed.data.reason) {
      throw new HttpException({ success: false, code: 400, message: 'A reopen reason is required', data: null, trace_id: traceId } as ApiResponse<null>, HttpStatus.BAD_REQUEST);
    }
    const nextStatus = status ?? ticket.status;
    const contributionContext = storedContributionContext(ticket.caseEvents, traceId);
    if (contributionContext && parsed.data.expectedCaseVersion === undefined) throw new HttpException({success:false,code:400,message:'Contribution case changes require the exact case version',data:null,trace_id:traceId},400);
    if (parsed.data.refreshContributionContext && (!contributionContext || status || parsed.data.priority)) throw new HttpException({success:false,code:400,message:'Contribution context refresh is a separate reasoned case command',data:null,trace_id:traceId},400);
    let contributionVerification: Awaited<ReturnType<typeof verifyContributionSupportContext>> | null = null;
    if (contributionContext && (parsed.data.refreshContributionContext || nextStatus === 'CLOSED')) {
      if (parsed.data.expectedCaseVersion === undefined || !parsed.data.reason) throw new HttpException({success:false,code:400,message:'Contribution disposition requires the exact case version and a review reason',data:null,trace_id:traceId},400);
      contributionVerification = await verifyContributionSupportContext(contributionContext, ticket.userId, traceId);
      if (!parsed.data.refreshContributionContext && contributionContext.classification === 'RIGHTS_DISPUTE'
        && contributionVerification.evidence.author?.id === adminId) throw new HttpException({success:false,code:403,message:'An author cannot adjudicate their own rights complaint',data:null,trace_id:traceId},403);
      if (!parsed.data.refreshContributionContext && contributionVerification.evidenceHash !== ticket.contextEvidenceHash) throw new HttpException({success:false,code:409,message:'Contribution facts changed; refresh and review the exact case context before disposition',data:null,trace_id:traceId},409);
    }
    const closedAt = nextStatus === 'CLOSED' ? (ticket.closedAt || new Date()) : null;
    const eventType = parsed.data.refreshContributionContext ? 'CONTRIBUTION_CONTEXT_REVERIFIED' : ticket.status === 'CLOSED' && nextStatus === 'OPEN'
      ? 'CASE_REOPENED'
      : status && status !== ticket.status
        ? 'STATUS_CHANGED'
        : 'PRIORITY_CHANGED';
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
          ...(parsed.data.refreshContributionContext && contributionVerification ? { contextEvidenceHash: contributionVerification.evidenceHash, contextVerifiedAt: new Date() } : {}),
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
          metadata: JSON.parse(JSON.stringify({ previousStatus: ticket.status, nextStatus, previousPriority: ticket.priority, nextPriority: parsed.data.priority ?? ticket.priority, traceId,
            ...(contributionVerification ? { contributionContext: contributionVerification.context, contributionEvidence: contributionVerification.evidence, contributionEvidenceHash: contributionVerification.evidenceHash } : {}) })),
        },
      });
      if (contributionVerification && !parsed.data.refreshContributionContext && status && status !== ticket.status) {
        await enqueueAuthNotificationIntent(tx, {
          recipientUserId: ticket.userId, type: 'SUPPORT_CASE_UPDATED',
          title: 'Yêu cầu về đóng góp đã có quyết định',
          body: parsed.data.reason!,
          eventId: `support-disposition:${id}:${ticket.caseVersion + 1}`,
          metadata: { ticketId: id, route: `/support/${id}`, caseVersion: ticket.caseVersion + 1,
            packVersionId: contributionVerification.context.packVersionId, unitId: contributionVerification.context.unitId,
            contentHash: contributionVerification.evidence.contentHash, status: nextStatus },
          sourceResourceType: 'SUPPORT_TICKET', sourceResourceId: id, traceId,
        });
      }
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
    const [reply, updated, replayed] = await this.prisma.$transaction(async (tx) => {
      if (parsed.data.commandId) {
        await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${parsed.data.commandId}, 0))`;
      }
      await tx.$queryRaw`SELECT id FROM support_tickets WHERE id = ${id} FOR UPDATE`;
      if (parsed.data.commandId) {
        const existingReply = await tx.supportTicketReply.findUnique({ where: { id: parsed.data.commandId } });
        if (existingReply) {
          if (existingReply.ticketId !== id || existingReply.authorId !== adminId || existingReply.message !== parsed.data.message) {
            throw new HttpException({ success: false, code: 409, message: 'Reply command ID was already used for a different support reply', data: null, trace_id: traceId }, HttpStatus.CONFLICT);
          }
          const currentTicket = await tx.supportTicket.findUniqueOrThrow({ where: { id }, select: SUPPORT_TICKET_SELECT });
          return [existingReply, currentTicket, true] as const;
        }
      }
      if (ticket.status === 'CLOSED') {
        throw new HttpException({ success: false, code: 409, message: 'Yeu cau da dong, khong the phan hoi them', data: null, trace_id: traceId } as ApiResponse<null>, HttpStatus.CONFLICT);
      }
      const changed = await tx.supportTicket.updateMany({
        where: { id, caseVersion: ticket.caseVersion, status: ticket.status },
        data: { ...(ticket.status === 'OPEN' ? { status: 'IN_PROGRESS' } : {}), caseVersion: { increment: 1 } },
      });
      if (changed.count !== 1) throw new HttpException({ success: false, code: 409, message: 'Support case changed; reload before replying', data: null, trace_id: traceId }, 409);
      const createdReply = await tx.supportTicketReply.create({
        data: { ...(parsed.data.commandId ? { id: parsed.data.commandId } : {}), ticketId: id, authorId: adminId, authorRole: 'ADMIN', message: parsed.data.message },
      });
      const updatedTicket = await tx.supportTicket.findUniqueOrThrow({
        where: { id },
        select: SUPPORT_TICKET_SELECT,
      });
      await tx.supportCaseEvent.create({
        data: {
          ticketId: id,
          eventType: 'REPLY_ADDED',
          actorId: adminId,
          actorRole: 'ADMIN',
          metadata: { replyId: createdReply.id },
        },
      });
      await enqueueAuthNotificationIntent(tx, {
        recipientUserId: ticket.userId,
        type: 'SUPPORT_CASE_UPDATED',
        title: 'Yeu cau ho tro co phan hoi moi',
        body: parsed.data.message,
        eventId: `support-reply:${ticket.id}:${createdReply.id}`,
        metadata: { ticketId: ticket.id, route: `/support/${ticket.id}` },
        sourceResourceType: 'SUPPORT_TICKET',
        sourceResourceId: ticket.id,
        traceId,
      });
      return [createdReply, updatedTicket, false] as const;
    });
    if (!replayed) await writeAuditLog({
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
    return { success: true, code: replayed ? 200 : 201, message: replayed ? 'Support reply already recorded' : 'Da gui phan hoi', data: enrichTicket(updated, userMap), trace_id: traceId } as ApiResponse<any>;
  }
}
