import { HttpException, HttpStatus, Injectable } from '@nestjs/common';
import axios from 'axios';
import { createHash, randomBytes, randomUUID, timingSafeEqual } from 'node:crypto';
import { internalHeaders } from '@lms/nestjs-common';
import type { ApiResponse } from '@lms/types';
import { logger } from '@lms/logger';
import { withRetry } from '@lms/db-prisma';
import { z } from 'zod';
import { PrismaService } from '../prisma/prisma.service';
import { authException } from './auth-errors';
import { consumeEmailActionBudget } from './auth-rate-limit';
import { writeAuditLog } from '../lib/audit';
import { getEnv } from '../lib/env';

const INVITATION_TTL_MS = 7 * 24 * 60 * 60_000;
const REGISTRATION_TICKET_TTL_MS = 15 * 60_000;
const MAX_INVITATION_ATTEMPTS = 5;
const emailSchema = z.string().trim().toLowerCase().email().max(254);
const submitSchema = z.object({ email: emailSchema });
const validateSchema = z.object({ email: emailSchema, code: z.string().regex(/^[a-f0-9]{64}$/i) });
const listSchema = z.object({
  status: z.enum(['PENDING', 'APPROVED', 'REJECTED', 'REVOKED']).optional(),
  search: z.string().trim().max(160).optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(25),
});

function hashSecret(value: string): string {
  return createHash('sha256').update(value).digest('hex');
}

function matchesHash(storedHash: string | null, value: string): boolean {
  if (!storedHash) return false;
  const expected = Buffer.from(storedHash, 'hex');
  const actual = Buffer.from(hashSecret(value), 'hex');
  return expected.length === actual.length && timingSafeEqual(expected, actual);
}

function invalidInvitation(traceId: string): HttpException {
  return authException(HttpStatus.BAD_REQUEST, 'VERIFICATION_INVALID_OR_EXPIRED', 'Lời mời không hợp lệ hoặc đã hết hạn.', traceId);
}

@Injectable()
export class CreatorAccessService {
  constructor(private readonly prisma: PrismaService) {}

  async submitRequest(body: unknown, traceId: string): Promise<ApiResponse<{ accepted: true; alreadyRegistered: boolean }>> {
    const parsed = submitSchema.safeParse(body);
    if (!parsed.success) throw authException(400, 'VALIDATION_ERROR', 'Email không hợp lệ.', traceId);
    const email = parsed.data.email;
    await consumeEmailActionBudget(email, traceId);

    const [existingRequest, existingUser] = await Promise.all([
      this.prisma.creatorAccessRequest.findUnique({ where: { email }, select: { id: true } }),
      this.prisma.user.findFirst({ where: { email: { equals: email, mode: 'insensitive' } }, select: { id: true } }),
    ]);
    if (existingUser) {
      return {
        success: true, code: 202, message: 'Email này đã được sử dụng. Vui lòng dùng email khác.',
        data: { accepted: true, alreadyRegistered: true }, trace_id: traceId,
      };
    }
    if (!existingRequest && !existingUser) {
      try {
        await withRetry(() => this.prisma.creatorAccessRequest.create({ data: { email } }));
      } catch (error) {
        if (!this.isUniqueConstraintError(error)) throw error;
      }
    }

    return {
      success: true, code: 202, message: 'Nếu yêu cầu đủ điều kiện, NexEdu sẽ gửi email sau khi Admin xem xét.',
      data: { accepted: true, alreadyRegistered: false }, trace_id: traceId,
    };
  }

  async approveLearnerApplication(applicationId: string, adminId: string, traceId: string) {
    const code = randomBytes(32).toString('hex');
    const now = new Date();
    const expiresAt = new Date(now.getTime() + INVITATION_TTL_MS);

    let decision: { application: any; accessRequest: any; email: string; version: number };
    try {
      decision = await this.prisma.$transaction(async (tx: any) => {
        const application = await tx.instructorRequest.findUnique({ where: { id: applicationId } });
        if (!application) throw authException(404, 'VALIDATION_ERROR', 'Không tìm thấy hồ sơ Creator.', traceId);
        if (application.status !== 'pending' || application.requestType !== 'APPLICATION') {
          throw authException(409, 'ACCOUNT_CHANGED', 'Hồ sơ không còn ở trạng thái chờ duyệt.', traceId);
        }

        const applicant = await tx.user.findUnique({
          where: { id: application.userId }, select: { id: true, email: true, role: true, status: true },
        });
        if (!applicant || applicant.status !== 'ACTIVE'
          || !['LEARNER', 'STUDENT'].includes(String(applicant.role).toUpperCase())) {
          throw authException(409, 'ACCOUNT_CHANGED', 'Tài khoản ứng viên đã thay đổi. Hãy tải lại hồ sơ.', traceId);
        }

        const parsedEmail = emailSchema.safeParse(application.email);
        if (!parsedEmail.success || parsedEmail.data === applicant.email.trim().toLowerCase()) {
          throw authException(409, 'ACCOUNT_CHANGED', 'Email đăng ký Creator không hợp lệ hoặc đã được dùng.', traceId);
        }
        const email = parsedEmail.data;
        await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${email}, 0))`;

        const existingUser = await tx.user.findFirst({
          where: { email: { equals: email, mode: 'insensitive' } }, select: { id: true },
        });
        if (existingUser) throw authException(409, 'ACCOUNT_CHANGED', 'Email này đã thuộc một tài khoản NexEdu.', traceId);

        const currentAccessRequest = await tx.creatorAccessRequest.findUnique({ where: { email } });
        if (currentAccessRequest?.status === 'APPROVED' || currentAccessRequest?.invitationUsedAt || currentAccessRequest?.userId) {
          throw authException(409, 'ACCOUNT_CHANGED', 'Email này đã có yêu cầu Creator được duyệt.', traceId);
        }

        const version = (currentAccessRequest?.invitationVersion ?? 0) + 1;
        const invitation = {
          status: 'APPROVED', reviewedBy: adminId, reviewedAt: now, rejectionReason: null,
          invitationCodeHash: hashSecret(code), invitationVersion: version, invitationExpiresAt: expiresAt,
          invitationUsedAt: null, invitationAttemptCount: 0, emailDeliveryStatus: 'PENDING',
          emailDeliveryMessageId: null, emailDeliveryError: null,
        };
        let accessRequest: any;
        if (currentAccessRequest) {
          const changedAccessRequest = await tx.creatorAccessRequest.updateMany({
            where: {
              id: currentAccessRequest.id, status: currentAccessRequest.status,
              invitationVersion: currentAccessRequest.invitationVersion, invitationUsedAt: null, userId: null,
            },
            data: invitation,
          });
          if (changedAccessRequest.count !== 1) throw authException(409, 'ACCOUNT_CHANGED', 'Yêu cầu vừa được xử lý; hãy tải lại hồ sơ.', traceId);
          accessRequest = await tx.creatorAccessRequest.findUnique({ where: { id: currentAccessRequest.id } });
        } else {
          accessRequest = await tx.creatorAccessRequest.create({ data: { email, ...invitation } });
        }

        const changedApplication = await tx.instructorRequest.updateMany({
          where: { id: application.id, status: 'pending' },
          data: { status: 'approved', rejectionReason: null, reviewedBy: adminId, reviewedAt: now },
        });
        if (changedApplication.count !== 1) throw authException(409, 'ACCOUNT_CHANGED', 'Hồ sơ vừa được xử lý; hãy tải lại danh sách.', traceId);
        const updatedApplication = await tx.instructorRequest.findUnique({ where: { id: application.id } });
        if (!updatedApplication || !accessRequest) throw authException(503, 'ACCOUNT_AUTHORIZATION_UNAVAILABLE', 'Chưa thể hoàn tất quyết định hồ sơ. Hãy thử lại.', traceId);

        await writeAuditLog({
          actorId: adminId, actorRole: 'ADMIN', action: 'CREATOR_APPLICATION_APPROVED',
          resourceType: 'CREATOR_APPLICATION', resourceId: application.id, targetLabel: application.fullName,
          payload: { userId: applicant.id, creatorEmail: email }, traceId,
        }, tx);
        await writeAuditLog({
          actorId: adminId, actorRole: 'ADMIN', action: 'CREATOR_ACCESS_REQUEST_APPROVED',
          resourceType: 'CreatorAccessRequest', resourceId: accessRequest.id, targetLabel: email,
          payload: { applicationId: application.id, invitationVersion: version, expiresAt: expiresAt.toISOString() }, traceId,
        }, tx);

        return { application: updatedApplication, accessRequest, email, version };
      });
    } catch (error) {
      if (this.isUniqueConstraintError(error)) {
        throw authException(409, 'ACCOUNT_CHANGED', 'Email này đã có yêu cầu Creator. Hãy tải lại hồ sơ.', traceId);
      }
      throw error;
    }

    this.dispatchInvitationEmail({ requestId: decision.accessRequest.id, email: decision.email, code, version: decision.version, traceId });
    return {
      success: true, code: 200, message: 'Hồ sơ đã được duyệt; lời mời đang được gửi đến email đăng ký Creator.',
      data: { application: decision.application, accessRequest: this.publicRequest(decision.accessRequest) }, trace_id: traceId,
    };
  }

  async validateInvitation(body: unknown, traceId: string): Promise<ApiResponse<{ challengeTicket: string; expiresAt: string }>> {
    const parsed = validateSchema.safeParse(body);
    if (!parsed.success) throw invalidInvitation(traceId);
    const request = await this.prisma.creatorAccessRequest.findUnique({ where: { email: parsed.data.email } });
    const now = new Date();
    if (!request || request.status !== 'APPROVED' || request.invitationUsedAt || !request.invitationExpiresAt
      || request.invitationExpiresAt <= now || request.invitationAttemptCount >= MAX_INVITATION_ATTEMPTS) {
      throw invalidInvitation(traceId);
    }
    const existingUser = await this.prisma.user.findFirst({
      where: { email: { equals: request.email, mode: 'insensitive' } }, select: { id: true },
    });
    if (existingUser) throw invalidInvitation(traceId);
    const attempt = await this.prisma.creatorAccessRequest.updateMany({
      where: { id: request.id, status: 'APPROVED', invitationVersion: request.invitationVersion, invitationUsedAt: null,
        invitationExpiresAt: { gt: now }, invitationAttemptCount: { lt: MAX_INVITATION_ATTEMPTS } },
      data: { invitationAttemptCount: { increment: 1 } },
    });
    if (attempt.count !== 1 || !matchesHash(request.invitationCodeHash, parsed.data.code)) throw invalidInvitation(traceId);

    const challengeTicket = randomBytes(32).toString('base64url');
    const expiresAt = new Date(now.getTime() + REGISTRATION_TICKET_TTL_MS);
    const challengeId = randomUUID();
    await this.prisma.authChallenge.create({
      data: {
        id: challengeId,
        ticketHash: hashSecret(challengeTicket),
        purpose: 'REGISTER',
        email: request.email,
        payload: { accountType: 'CREATOR', stage: 'INVITATION_VALIDATED', accessRequestId: request.id, invitationVersion: request.invitationVersion },
        expiresAt,
      },
    });
    return {
      success: true, code: 200, message: 'Lời mời hợp lệ.',
      data: { challengeTicket, expiresAt: expiresAt.toISOString() }, trace_id: traceId,
    };
  }

  async listRequests(query: unknown, traceId: string): Promise<ApiResponse<{ requests: unknown[]; total: number; page: number; limit: number }>> {
    const parsed = listSchema.safeParse(query);
    if (!parsed.success) throw authException(400, 'VALIDATION_ERROR', 'Bộ lọc yêu cầu không hợp lệ.', traceId);
    const { status, search, page, limit } = parsed.data;
    const where = {
      ...(status ? { status } : {}),
      ...(search ? { email: { contains: search, mode: 'insensitive' as const } } : {}),
    };
    const [requests, total] = await Promise.all([
      this.prisma.creatorAccessRequest.findMany({
        where, orderBy: { createdAt: 'desc' }, skip: (page - 1) * limit, take: limit,
        select: {
          id: true, email: true, status: true, reviewedBy: true, reviewedAt: true, rejectionReason: true,
          invitationVersion: true, invitationExpiresAt: true, invitationUsedAt: true,
          emailDeliveryStatus: true, emailDeliveryMessageId: true, emailDeliveryError: true, createdAt: true, updatedAt: true,
        },
      }),
      this.prisma.creatorAccessRequest.count({ where }),
    ]);
    const visibleRequests = requests.map((request) => {
      const { updatedAt, ...publicRequest } = request;
      const interrupted = request.emailDeliveryStatus === 'PENDING' && updatedAt.getTime() < Date.now() - 120_000;
      return { ...publicRequest, emailDeliveryStatus: interrupted ? 'UNKNOWN' : request.emailDeliveryStatus };
    });
    return { success: true, code: 200, message: 'OK', data: { requests: visibleRequests, total, page, limit }, trace_id: traceId };
  }

  async approve(id: string, adminId: string, traceId: string) {
    const request = await this.requireRequest(id, traceId);
    if (request.invitationUsedAt || request.userId) throw authException(409, 'ACCOUNT_CHANGED', 'Lời mời này đã được sử dụng.', traceId);
    if (!['PENDING', 'REJECTED', 'REVOKED'].includes(request.status)) throw authException(409, 'ACCOUNT_CHANGED', 'Yêu cầu đã được xử lý.', traceId);
    return this.issueInvitation(request, adminId, traceId, true);
  }

  async reissue(id: string, adminId: string, traceId: string) {
    const request = await this.requireRequest(id, traceId);
    if (request.status !== 'APPROVED' || request.invitationUsedAt || request.userId) {
      throw authException(409, 'ACCOUNT_CHANGED', 'Chỉ có thể cấp lại lời mời đã duyệt và chưa được sử dụng.', traceId);
    }
    return this.issueInvitation(request, adminId, traceId, false);
  }

  async reject(id: string, adminId: string, reasonValue: unknown, traceId: string) {
    const reason = typeof reasonValue === 'string' ? reasonValue.trim().slice(0, 500) : '';
    return this.decide(id, adminId, traceId, ['PENDING', 'APPROVED'], {
      status: 'REJECTED', reviewedBy: adminId, reviewedAt: new Date(), rejectionReason: reason || null,
      invitationCodeHash: null, invitationVersion: { increment: 1 }, invitationExpiresAt: null,
      emailDeliveryStatus: 'NOT_SENT', emailDeliveryMessageId: null, emailDeliveryError: null,
    }, 'CREATOR_ACCESS_REQUEST_REJECTED');
  }

  async revoke(id: string, adminId: string, traceId: string) {
    const request = await this.requireRequest(id, traceId);
    if (request.status !== 'APPROVED' || request.invitationUsedAt || request.userId) {
      throw authException(409, 'ACCOUNT_CHANGED', 'Chỉ có thể thu hồi lời mời đã duyệt và chưa được sử dụng.', traceId);
    }
    return this.decide(id, adminId, traceId, ['APPROVED'], {
      status: 'REVOKED', reviewedBy: adminId, reviewedAt: new Date(), invitationCodeHash: null,
      invitationVersion: { increment: 1 }, invitationExpiresAt: null, emailDeliveryStatus: 'NOT_SENT',
      emailDeliveryMessageId: null, emailDeliveryError: null,
    }, 'CREATOR_ACCESS_INVITATION_REVOKED');
  }

  private async issueInvitation(request: any, adminId: string, traceId: string, approval: boolean) {
    const code = randomBytes(32).toString('hex');
    const expiresAt = new Date(Date.now() + INVITATION_TTL_MS);
    const nextVersion = request.invitationVersion + 1;
    const updated = await this.prisma.$transaction(async (tx: any) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${request.email}, 0))`;
      const existingUser = await tx.user.findFirst({
        where: { email: { equals: request.email, mode: 'insensitive' } }, select: { id: true },
      });
      if (existingUser) {
        throw authException(409, 'ACCOUNT_CHANGED', 'Email này đã thuộc một tài khoản NexEdu.', traceId);
      }
      const changed = await tx.creatorAccessRequest.updateMany({
        where: { id: request.id, status: request.status, invitationVersion: request.invitationVersion, invitationUsedAt: null, userId: null },
        data: {
          ...(approval ? { status: 'APPROVED', reviewedBy: adminId, reviewedAt: new Date(), rejectionReason: null } : {}),
          invitationCodeHash: hashSecret(code), invitationVersion: { increment: 1 }, invitationExpiresAt: expiresAt,
          invitationUsedAt: null, invitationAttemptCount: 0, emailDeliveryStatus: 'PENDING', emailDeliveryMessageId: null, emailDeliveryError: null,
        },
      });
      if (changed.count !== 1) throw authException(409, 'ACCOUNT_CHANGED', 'Yêu cầu vừa được xử lý; hãy tải lại danh sách.', traceId);
      const current = await tx.creatorAccessRequest.findUnique({ where: { id: request.id } });
      await writeAuditLog({
        actorId: adminId, actorRole: 'ADMIN', action: approval ? 'CREATOR_ACCESS_REQUEST_APPROVED' : 'CREATOR_ACCESS_INVITATION_REISSUED',
        resourceType: 'CreatorAccessRequest', resourceId: request.id, targetLabel: request.email,
        payload: { invitationVersion: nextVersion, expiresAt: expiresAt.toISOString() }, traceId,
      }, tx);
      return current;
    });
    this.dispatchInvitationEmail({ requestId: request.id, email: request.email, code, version: nextVersion, traceId });
    return { success: true, code: 200, message: 'Đã duyệt và gửi lời mời.', data: this.publicRequest(updated), trace_id: traceId };
  }

  private async decide(id: string, adminId: string, traceId: string, allowed: string[], data: Record<string, unknown>, action: string) {
    const request = await this.requireRequest(id, traceId);
    if (!allowed.includes(request.status) || request.invitationUsedAt || request.userId) {
      throw authException(409, 'ACCOUNT_CHANGED', 'Yêu cầu vừa được xử lý; hãy tải lại danh sách.', traceId);
    }
    const updated = await this.prisma.$transaction(async (tx: any) => {
      const changed = await tx.creatorAccessRequest.updateMany({
        where: { id, status: request.status, invitationVersion: request.invitationVersion, invitationUsedAt: null, userId: null }, data,
      });
      if (changed.count !== 1) throw authException(409, 'ACCOUNT_CHANGED', 'Yêu cầu vừa được xử lý; hãy tải lại danh sách.', traceId);
      const current = await tx.creatorAccessRequest.findUnique({ where: { id } });
      await writeAuditLog({ actorId: adminId, actorRole: 'ADMIN', action, resourceType: 'CreatorAccessRequest', resourceId: id, targetLabel: request.email, traceId }, tx);
      return current;
    });
    return { success: true, code: 200, message: 'Đã cập nhật yêu cầu.', data: this.publicRequest(updated), trace_id: traceId };
  }

  private async requireRequest(id: string, traceId: string) {
    const request = await this.prisma.creatorAccessRequest.findUnique({ where: { id } });
    if (!request) throw authException(404, 'VALIDATION_ERROR', 'Không tìm thấy yêu cầu đăng ký Creator.', traceId);
    return request;
  }

  private publicRequest(request: any) {
    const { invitationCodeHash: _secret, ...safe } = request;
    return safe;
  }

  private dispatchInvitationEmail(input: { requestId: string; email: string; code: string; version: number; traceId: string }) {
    setImmediate(() => { void this.sendInvitationEmail(input); });
  }

  private async sendInvitationEmail(input: { requestId: string; email: string; code: string; version: number; traceId: string }) {
    try {
      const env = getEnv();
      const notificationUrl = (env.NOTIFICATION_SERVICE_URL || 'http://localhost:3005').replace(/\/$/, '');
      const response = await axios.post(`${notificationUrl}/internal/creator-invitation`, {
        email: input.email, requestId: input.requestId, code: input.code, expiresInDays: 7,
      }, {
        timeout: 20_000,
        headers: {
          ...internalHeaders('auth-service', input.traceId, env.INTERNAL_SERVICE_SECRET),
          'Idempotency-Key': `creator-invitation/${input.requestId}/${input.version}`,
          'Content-Type': 'application/json',
        },
      });
      const data = response.data?.data;
      await this.prisma.creatorAccessRequest.updateMany({
        where: { id: input.requestId, invitationVersion: input.version, invitationUsedAt: null },
        data: { emailDeliveryStatus: data?.simulated === true ? 'SIMULATED' : 'SENT', emailDeliveryMessageId: data?.messageId || null, emailDeliveryError: null },
      });
    } catch (error) {
      const status = (error as any)?.response?.data?.data?.reason === 'AUTH_EMAIL_REJECTED' ? 'FAILED' : 'UNKNOWN';
      await this.prisma.creatorAccessRequest.updateMany({
        where: { id: input.requestId, invitationVersion: input.version, invitationUsedAt: null },
        data: { emailDeliveryStatus: status, emailDeliveryMessageId: null, emailDeliveryError: status },
      }).catch(() => undefined);
      logger.warn({ requestId: input.requestId, version: input.version, status, traceId: input.traceId }, 'Creator invitation email was not confirmed');
    }
  }

  private isUniqueConstraintError(error: unknown): boolean {
    return typeof error === 'object' && error !== null && 'code' in error && (error as { code?: string }).code === 'P2002';
  }
}
