import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import { HttpException, HttpStatus, Injectable } from '@nestjs/common';
import { z } from 'zod';
import { PrismaService } from '../prisma/prisma.service';
import { writeAuditLog } from '../lib/audit';
import { isAdminEmailAllowed } from '../auth/admin-email-allowlist';

export const ADMIN_CAPABILITIES = [
  'people.read',
  'people.manage',
  'people.export_pii',
  'people.credential.reset',
  'creator.review',
  'catalog.edit',
  'catalog.review',
  'catalog.publish',
  'catalog.moderate',
  'learning.read',
  'learning.evidence',
  'finance.read',
  'finance.reconcile',
  'finance.payout.review',
  'finance.payout.settle',
  'finance.payout.reveal_bank',
  'ai.read',
  'ai.config',
  'ai.recovery',
  'support.read',
  'support.manage',
  'notify.send',
  'ops.read',
  'ops.recovery',
  'config.edit',
  'config.approve',
  'audit.read',
] as const;

export type AdminCapability = (typeof ADMIN_CAPABILITIES)[number];

function isAdminCapability(value: string): value is AdminCapability {
  return (ADMIN_CAPABILITIES as readonly string[]).includes(value);
}

const createGrantSchema = z.object({
  granteeId: z.string().min(1).max(128),
  capability: z.string().trim().min(2).max(80),
  scope: z.string().trim().min(1).max(80).default('GLOBAL'),
  approvalRef: z.string().trim().min(3).max(120),
  reason: z.string().trim().min(5).max(500),
  expiresAt: z.string().datetime({ offset: true }).optional().nullable(),
});

const revokeGrantSchema = z.object({
  reason: z.string().trim().min(5).max(500),
});

const verifyReauthSchema = z.object({
  password: z.string().min(1).max(200),
  operation: z.string().trim().min(2).max(100),
  targetId: z.string().trim().min(1).max(160),
  payloadHash: z.string().trim().min(8).max(128),
});

function sha256Hex(value: string): string {
  return crypto.createHash('sha256').update(value).digest('hex');
}

@Injectable()
export class AdminGrantsService {
  constructor(private readonly prisma: PrismaService) {}

  async listGrants(traceId: string) {
    const [admins, grants] = await Promise.all([
      this.prisma.user.findMany({
        where: { role: 'ADMIN', status: 'ACTIVE' },
        orderBy: { createdAt: 'asc' },
        select: { id: true, name: true, username: true, email: true, status: true, lastLoginAt: true, createdAt: true },
      }),
      this.prisma.adminCapabilityGrant.findMany({
        orderBy: [{ createdAt: 'desc' }],
        take: 500,
        include: {
          grantee: { select: { id: true, name: true, username: true, email: true, status: true } },
        },
      }),
    ]);

    const activeAdmins = admins.filter((a) => isAdminEmailAllowed(a.email));
    const now = Date.now();

    return {
      success: true,
      code: 200,
      message: 'Đã tải danh sách quyền quản trị.',
      data: {
        capabilities: [...ADMIN_CAPABILITIES],
        admins: activeAdmins,
        grants: grants.map((grant) => {
          const isRevoked = Boolean(grant.revokedAt);
          const isExpired = Boolean(grant.expiresAt && grant.expiresAt.getTime() <= now);
          const isNotYetValid = grant.validFrom.getTime() > now;
          return {
            id: grant.id,
            granteeId: grant.granteeId,
            granteeName: grant.grantee.name,
            granteeUsername: grant.grantee.username,
            capability: grant.capability,
            scope: grant.scope,
            validFrom: grant.validFrom.toISOString(),
            expiresAt: grant.expiresAt ? grant.expiresAt.toISOString() : null,
            revokedAt: grant.revokedAt ? grant.revokedAt.toISOString() : null,
            revokedBy: grant.revokedBy,
            grantedBy: grant.grantedBy,
            approvalRef: grant.approvalRef,
            reason: grant.reason,
            effectiveStatus: !isAdminCapability(grant.capability)
              ? 'UNSUPPORTED'
              : isRevoked ? 'REVOKED' : isExpired ? 'EXPIRED' : isNotYetValid ? 'SCHEDULED' : 'ACTIVE',
            createdAt: grant.createdAt.toISOString(),
          };
        }),
      },
      trace_id: traceId,
    };
  }

  async createGrant(body: unknown, actorId: string, traceId: string) {
    const parsed = createGrantSchema.safeParse(body);
    if (!parsed.success) {
      throw new HttpException(
        { success: false, code: 400, message: parsed.error.issues[0]?.message || 'Thông tin cấp quyền chưa hợp lệ.', data: null, trace_id: traceId },
        HttpStatus.BAD_REQUEST,
      );
    }

    const { granteeId, capability, scope, approvalRef, reason, expiresAt } = parsed.data;
    if (!isAdminCapability(capability)) {
      throw new HttpException(
        { success: false, code: 400, message: 'Mã quyền tác nghiệp không nằm trong danh mục hợp lệ.', data: null, trace_id: traceId },
        HttpStatus.BAD_REQUEST,
      );
    }

    if (granteeId === actorId) {
      throw new HttpException(
        { success: false, code: 403, message: 'Quản trị viên không thể tự cấp quyền tác nghiệp cho chính mình.', data: null, trace_id: traceId },
        HttpStatus.FORBIDDEN,
      );
    }

    const grantee = await this.prisma.user.findUnique({
      where: { id: granteeId },
      select: { id: true, role: true, status: true, email: true, name: true },
    });
    if (!grantee || grantee.role !== 'ADMIN' || grantee.status !== 'ACTIVE' || !isAdminEmailAllowed(grantee.email)) {
      throw new HttpException(
        { success: false, code: 404, message: 'Không tìm thấy tài khoản Admin đang hoạt động để cấp quyền.', data: null, trace_id: traceId },
        HttpStatus.NOT_FOUND,
      );
    }

    const parsedExpiry = expiresAt ? new Date(expiresAt) : null;
    if (parsedExpiry && parsedExpiry.getTime() <= Date.now()) {
      throw new HttpException(
        { success: false, code: 400, message: 'Thời điểm hết hạn phải ở tương lai.', data: null, trace_id: traceId },
        HttpStatus.BAD_REQUEST,
      );
    }

    const grant = await this.prisma.adminCapabilityGrant.create({
      data: {
        granteeId,
        capability,
        scope,
        expiresAt: parsedExpiry,
        grantedBy: actorId,
        approvalRef,
        reason,
      },
    });

    await writeAuditLog({
      actorId,
      actorRole: 'ADMIN',
      action: 'ADMIN_CAPABILITY_GRANTED',
      resourceType: 'ADMIN_CAPABILITY_GRANT',
      resourceId: grant.id,
      targetLabel: `${grantee.name}:${capability}`,
      payload: { granteeId, capability, scope, approvalRef, reason, expiresAt: parsedExpiry?.toISOString() ?? null },
      traceId,
    }, this.prisma);

    return {
      success: true,
      code: 201,
      message: 'Đã cấp quyền quản trị.',
      data: {
        ...grant,
        validFrom: grant.validFrom.toISOString(),
        expiresAt: grant.expiresAt?.toISOString() ?? null,
        revokedAt: null,
        effectiveStatus: 'ACTIVE',
      },
      trace_id: traceId,
    };
  }

  async revokeGrant(grantId: string, body: unknown, actorId: string, traceId: string) {
    const parsed = revokeGrantSchema.safeParse(body);
    if (!parsed.success) {
      throw new HttpException(
        { success: false, code: 400, message: 'Cần nhập lý do thu hồi quyền (tối thiểu 5 ký tự).', data: null, trace_id: traceId },
        HttpStatus.BAD_REQUEST,
      );
    }

    const grant = await this.prisma.adminCapabilityGrant.findUnique({ where: { id: grantId } });
    if (!grant) {
      throw new HttpException(
        { success: false, code: 404, message: 'Không tìm thấy quyền quản trị cần thu hồi.', data: null, trace_id: traceId },
        HttpStatus.NOT_FOUND,
      );
    }
    if (grant.revokedAt) {
      throw new HttpException(
        { success: false, code: 409, message: 'Quyền này đã được thu hồi trước đó.', data: null, trace_id: traceId },
        HttpStatus.CONFLICT,
      );
    }

    const updated = await this.prisma.adminCapabilityGrant.update({
      where: { id: grantId },
      data: { revokedAt: new Date(), revokedBy: actorId },
    });

    await writeAuditLog({
      actorId,
      actorRole: 'ADMIN',
      action: 'ADMIN_CAPABILITY_REVOKED',
      resourceType: 'ADMIN_CAPABILITY_GRANT',
      resourceId: grant.id,
      targetLabel: `${grant.granteeId}:${grant.capability}`,
      payload: { granteeId: grant.granteeId, capability: grant.capability, scope: grant.scope, reason: parsed.data.reason },
      traceId,
    }, this.prisma);

    return {
      success: true,
      code: 200,
      message: 'Đã thu hồi quyền quản trị.',
      data: {
        id: updated.id,
        revokedAt: updated.revokedAt?.toISOString() ?? null,
        revokedBy: updated.revokedBy,
        effectiveStatus: 'REVOKED',
      },
      trace_id: traceId,
    };
  }

  async checkCapability(params: { userId: string; capability: string; scope?: string }, traceId: string) {
    const userId = String(params.userId || '').trim();
    const capability = String(params.capability || '').trim();
    const scope = String(params.scope || 'GLOBAL').trim() || 'GLOBAL';

    if (!userId || !isAdminCapability(capability)) {
      return { success: true, code: 200, message: 'OK', data: { allowed: false, grantId: null }, trace_id: traceId };
    }

    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { id: true, role: true, status: true, email: true },
    });
    if (!user || user.role !== 'ADMIN' || user.status !== 'ACTIVE' || !isAdminEmailAllowed(user.email)) {
      return { success: true, code: 200, message: 'OK', data: { allowed: false, grantId: null }, trace_id: traceId };
    }

    const now = new Date();
    const grant = await this.prisma.adminCapabilityGrant.findFirst({
      where: {
        granteeId: userId,
        capability,
        revokedAt: null,
        validFrom: { lte: now },
        OR: [{ expiresAt: null }, { expiresAt: { gt: now } }],
        scope: { in: scope === 'GLOBAL' ? ['GLOBAL'] : ['GLOBAL', scope] },
      },
      orderBy: { createdAt: 'desc' },
      select: { id: true },
    });

    return {
      success: true,
      code: 200,
      message: 'OK',
      data: { allowed: Boolean(grant), grantId: grant?.id ?? null },
      trace_id: traceId,
    };
  }

  async issueReauthProof(body: unknown, actorId: string, traceId: string) {
    const parsed = verifyReauthSchema.safeParse(body);
    if (!parsed.success) {
      throw new HttpException(
        { success: false, code: 400, message: 'Thiếu thông tin xác thực lại cho thao tác này.', data: null, trace_id: traceId },
        HttpStatus.BAD_REQUEST,
      );
    }

    const actor = await this.prisma.user.findUnique({
      where: { id: actorId },
      select: { id: true, email: true, role: true, status: true, password: true },
    });
    if (!actor || actor.role !== 'ADMIN' || actor.status !== 'ACTIVE' || !isAdminEmailAllowed(actor.email)) {
      throw new HttpException(
        { success: false, code: 403, message: 'Tài khoản quản trị không hợp lệ.', data: null, trace_id: traceId },
        HttpStatus.FORBIDDEN,
      );
    }

    const passwordOk = await bcrypt.compare(parsed.data.password, actor.password);
    if (!passwordOk) {
      throw new HttpException(
        { success: false, code: 403, message: 'Mật khẩu xác nhận chưa chính xác.', data: null, trace_id: traceId },
        HttpStatus.FORBIDDEN,
      );
    }

    const rawToken = crypto.randomBytes(32).toString('hex');
    const tokenHash = sha256Hex(rawToken);
    const expiresAt = new Date(Date.now() + 5 * 60_000);

    await this.prisma.adminReauthProof.create({
      data: {
        actorId,
        operation: parsed.data.operation,
        targetId: parsed.data.targetId,
        payloadHash: parsed.data.payloadHash,
        tokenHash,
        expiresAt,
      },
    });

    return {
      success: true,
      code: 200,
      message: 'Đã xác thực lại danh tính quản trị.',
      data: {
        reauthToken: rawToken,
        expiresAt: expiresAt.toISOString(),
        operation: parsed.data.operation,
        targetId: parsed.data.targetId,
      },
      trace_id: traceId,
    };
  }

  async consumeReauthProof(
    params: { actorId: string; operation: string; targetId: string; payloadHash: string; reauthToken: string },
    traceId: string,
  ) {
    const actorId = String(params.actorId || '').trim();
    const operation = String(params.operation || '').trim();
    const targetId = String(params.targetId || '').trim();
    const payloadHash = String(params.payloadHash || '').trim();
    const reauthToken = String(params.reauthToken || '').trim();

    if (!actorId || !operation || !targetId || !payloadHash || !reauthToken) {
      return { success: true, code: 200, message: 'INVALID', data: { valid: false, proofId: null }, trace_id: traceId };
    }

    const tokenHash = sha256Hex(reauthToken);
    const now = new Date();
    const result = await this.prisma.adminReauthProof.updateMany({
      where: {
        tokenHash,
        actorId,
        operation,
        targetId,
        payloadHash,
        consumedAt: null,
        expiresAt: { gt: now },
      },
      data: { consumedAt: now },
    });

    if (result.count !== 1) {
      return { success: true, code: 200, message: 'INVALID', data: { valid: false, proofId: null }, trace_id: traceId };
    }

    const proof = await this.prisma.adminReauthProof.findUnique({ where: { tokenHash }, select: { id: true } });
    return {
      success: true,
      code: 200,
      message: 'OK',
      data: { valid: true, proofId: proof?.id ?? null },
      trace_id: traceId,
    };
  }

  async getMyEffectiveCapabilities(actorId: string, traceId: string) {
    const now = new Date();
    const grants = await this.prisma.adminCapabilityGrant.findMany({
      where: {
        granteeId: actorId,
        revokedAt: null,
        validFrom: { lte: now },
        OR: [{ expiresAt: null }, { expiresAt: { gt: now } }],
      },
      select: { id: true, capability: true, scope: true, expiresAt: true },
    });
    const effectiveGrants = grants.filter((grant) => isAdminCapability(grant.capability));
    return {
      success: true,
      code: 200,
      message: 'OK',
      data: {
        capabilities: effectiveGrants.map((grant) => grant.capability),
        grants: effectiveGrants,
      },
      trace_id: traceId,
    };
  }
}
