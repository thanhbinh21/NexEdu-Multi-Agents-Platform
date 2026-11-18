import { HttpException, HttpStatus, Injectable } from '@nestjs/common';
import { createHash, createHmac, randomBytes, randomInt, randomUUID, timingSafeEqual } from 'node:crypto';
import type { ApiResponse } from '@lms/types';
import { withRetry } from '@lms/db-prisma';
import { logger } from '@lms/logger';
import { z } from 'zod';
import { PrismaService } from '../prisma/prisma.service';
import { authException } from './auth-errors';
import { consumeEmailActionBudget } from './auth-rate-limit';
import { writeAuditLog } from '../lib/audit';
import { getEnv } from '../lib/env';
import { encryptCreatorInvitationCode } from './creator-invitation-outbox';

const INVITATION_TTL_MS = 7 * 24 * 60 * 60_000;
const REGISTRATION_TICKET_TTL_MS = 15 * 60_000;
const MAX_INVITATION_ATTEMPTS = 5;
const emailSchema = z.string().trim().toLowerCase().email().max(254);
const submitSchema = z.object({ email: emailSchema });
const validateSchema = z.object({
  code: z.string().regex(/^[a-f0-9]{64}$/i).transform((value) => value.toLowerCase()),
  otp: z.string().regex(/^\d{6}$/),
});
const listSchema = z.object({
  status: z.enum(['PENDING', 'APPROVED', 'REJECTED', 'REVOKED']).optional(),
  search: z.string().trim().max(160).optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(25),
  from: z.string().datetime({ offset: true }).optional(),
  to: z.string().datetime({ offset: true }).optional(),
}).superRefine((value, context) => {
  if (Boolean(value.from) !== Boolean(value.to)) {
    context.addIssue({ code: z.ZodIssueCode.custom, path: ['to'], message: 'Hãy chọn đủ thời gian bắt đầu và kết thúc.' });
    return;
  }
  if (value.from && value.to && Date.parse(value.from) >= Date.parse(value.to)) {
    context.addIssue({ code: z.ZodIssueCode.custom, path: ['to'], message: 'Thời gian kết thúc phải sau thời gian bắt đầu.' });
  }
});

function hashSecret(value: string): string {
  return createHash('sha256').update(value).digest('hex');
}

function matchesHash(storedHash: string | null, value: string): boolean {
  if (!storedHash) return false;
  const expected = Buffer.from(storedHash, 'hex');
  const actual = Buffer.from(hashSecret(value.toLowerCase()), 'hex');
  return expected.length === actual.length && timingSafeEqual(expected, actual);
}

function createInvitationOtpHash(requestId: string, invitationVersion: number, otp: string): string {
  return createHmac('sha256', requireAuthOtpSecret())
    .update(`CREATOR_INVITATION:${requestId}:${invitationVersion}:${otp}`)
    .digest('hex');
}

function requireAuthOtpSecret(): string {
  return getEnv().AUTH_OTP_SECRET;
}

function matchesInvitationOtp(storedHash: string | null, requestId: string, invitationVersion: number, otp: string): boolean {
  if (!storedHash) return false;
  const expected = Buffer.from(storedHash, 'hex');
  const actual = Buffer.from(createInvitationOtpHash(requestId, invitationVersion, otp), 'hex');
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
    const otp = randomInt(0, 1_000_000).toString().padStart(6, '0');
    const now = new Date();
    const expiresAt = new Date(now.getTime() + INVITATION_TTL_MS);

    let decision: { application: any; accessRequest: any };
    try {
      decision = await this.prisma.$transaction(async (tx: any) => {
        await tx.$queryRaw`SELECT id FROM instructor_requests WHERE id = ${applicationId} FOR UPDATE`;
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
        const requestId = currentAccessRequest?.id ?? randomUUID();
        const invitation = {
          status: 'APPROVED', reviewedBy: adminId, reviewedAt: now, rejectionReason: null,
          invitationCodeHash: hashSecret(code), invitationOtpHash: createInvitationOtpHash(requestId, version, otp),
          invitationVersion: version, invitationExpiresAt: expiresAt,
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
          accessRequest = await tx.creatorAccessRequest.create({ data: { id: requestId, email, ...invitation } });
        }
        await tx.creatorInvitationOutbox.updateMany({
          where: { requestId: accessRequest.id, invitationVersion: { lt: version }, status: { in: ['PENDING', 'PROCESSING'] } },
          data: { status: 'CANCELLED', encryptedCode: null, leaseToken: null, leaseExpiresAt: null, lastError: 'INVITATION_SUPERSEDED' },
        });
        await tx.creatorInvitationOutbox.create({ data: {
          requestId: accessRequest.id, invitationVersion: version,
          encryptedCode: encryptCreatorInvitationCode(accessRequest.id, version, code, otp), traceId, status: 'PENDING',
        } });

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

        return { application: updatedApplication, accessRequest };
      });
    } catch (error) {
      if (this.isUniqueConstraintError(error)) {
        throw authException(409, 'ACCOUNT_CHANGED', 'Email này đã có yêu cầu Creator. Hãy tải lại hồ sơ.', traceId);
      }
      throw error;
    }

    return {
      success: true, code: 200, message: 'Hồ sơ đã được duyệt; lời mời đã được xếp hàng gửi đến email đăng ký Creator.',
      data: { application: decision.application, accessRequest: this.publicRequest(decision.accessRequest) }, trace_id: traceId,
    };
  }

  async validateInvitation(body: unknown, traceId: string): Promise<ApiResponse<{ challengeTicket: string; expiresAt: string; email: string }>> {
    const parsed = validateSchema.safeParse(body);
    if (!parsed.success) throw invalidInvitation(traceId);
    const codeHash = hashSecret(parsed.data.code);
    let knownRequest: { id: string; invitationVersion: number } | null;
    try {
      knownRequest = await this.prisma.creatorAccessRequest.findFirst({
        where: { invitationCodeHash: codeHash }, select: { id: true, invitationVersion: true },
      });
    } catch {
      logger.error({ errorCode: 'CREATOR_INVITATION_VALIDATION_FAILED', traceId }, 'Creator invitation validation failed');
      throw authException(503, 'ACCOUNT_AUTHORIZATION_UNAVAILABLE', 'Chưa thể xác minh lời mời lúc này. Hãy thử lại sau.', traceId);
    }
    if (!knownRequest) throw invalidInvitation(traceId);
    let outcome: { kind: 'INVALID' } | { kind: 'VALID'; challengeTicket: string; expiresAt: Date; email: string };
    try {
      outcome = await this.prisma.$transaction(async (tx: any) => {
        await tx.$queryRaw`SELECT id FROM creator_access_requests WHERE id = ${knownRequest.id} FOR UPDATE`;
        const request = await tx.creatorAccessRequest.findUnique({ where: { id: knownRequest.id } });
        const now = new Date();
        if (!request || request.invitationVersion !== knownRequest.invitationVersion
          || !matchesHash(request.invitationCodeHash, parsed.data.code)
          || request.status !== 'APPROVED' || request.invitationUsedAt || request.userId
          || !request.invitationExpiresAt || request.invitationExpiresAt <= now
          || request.invitationAttemptCount >= MAX_INVITATION_ATTEMPTS) return { kind: 'INVALID' as const };

        const approvedApplication = await tx.instructorRequest.findFirst({
          where: {
            email: { equals: request.email, mode: 'insensitive' },
            requestType: 'APPLICATION',
            status: 'approved',
          },
          select: { id: true },
        });
        if (!approvedApplication) return { kind: 'INVALID' as const };

        const otpValid = matchesInvitationOtp(request.invitationOtpHash, request.id, request.invitationVersion, parsed.data.otp);
        if (!otpValid) {
          if (!request.invitationOtpHash) return { kind: 'INVALID' as const };
          await tx.creatorAccessRequest.updateMany({
            where: {
              id: request.id, status: 'APPROVED', invitationVersion: request.invitationVersion,
              invitationUsedAt: null, userId: null, invitationExpiresAt: { gt: now },
              invitationAttemptCount: { lt: MAX_INVITATION_ATTEMPTS },
            },
            data: { invitationAttemptCount: { increment: 1 } },
          });
          return { kind: 'INVALID' as const };
        }

        const existingUser = await tx.user.findFirst({
          where: { email: { equals: request.email, mode: 'insensitive' } }, select: { id: true },
        });
        if (existingUser) return { kind: 'INVALID' as const };

        const changed = await tx.creatorAccessRequest.updateMany({
          where: {
            id: request.id, status: 'APPROVED', invitationVersion: request.invitationVersion,
            invitationUsedAt: null, userId: null, invitationExpiresAt: { gt: now },
            invitationCodeHash: request.invitationCodeHash, invitationOtpHash: request.invitationOtpHash,
            invitationAttemptCount: { lt: MAX_INVITATION_ATTEMPTS },
          },
          data: { invitationAttemptCount: { increment: 1 }, invitationOtpHash: null },
        });
        if (changed.count !== 1) return { kind: 'INVALID' as const };

        const challengeTicket = randomBytes(32).toString('base64url');
        const expiresAt = new Date(Math.min(now.getTime() + REGISTRATION_TICKET_TTL_MS, request.invitationExpiresAt.getTime()));
        await tx.authChallenge.create({
          data: {
            id: randomUUID(),
            ticketHash: hashSecret(challengeTicket),
            purpose: 'REGISTER',
            email: request.email,
            payload: { accountType: 'CREATOR', stage: 'INVITATION_OTP_VERIFIED', accessRequestId: request.id, invitationVersion: request.invitationVersion },
            expiresAt,
          },
        });
        return { kind: 'VALID' as const, challengeTicket, expiresAt, email: request.email };
      });
    } catch {
      logger.error({ errorCode: 'CREATOR_INVITATION_VALIDATION_FAILED', traceId }, 'Creator invitation validation failed');
      throw authException(503, 'ACCOUNT_AUTHORIZATION_UNAVAILABLE', 'Chưa thể xác minh lời mời lúc này. Hãy thử lại sau.', traceId);
    }
    if (outcome.kind !== 'VALID') throw invalidInvitation(traceId);
    return {
      success: true, code: 200, message: 'Lời mời hợp lệ.',
      data: { challengeTicket: outcome.challengeTicket, expiresAt: outcome.expiresAt.toISOString(), email: outcome.email }, trace_id: traceId,
    };
  }

  async listRequests(query: unknown, traceId: string): Promise<ApiResponse<{ requests: unknown[]; total: number; page: number; limit: number }>> {
    const parsed = listSchema.safeParse(query);
    if (!parsed.success) throw authException(400, 'VALIDATION_ERROR', 'Bộ lọc yêu cầu không hợp lệ.', traceId);
    const { status, search, page, limit, from, to } = parsed.data;
    const where = {
      ...(status ? { status } : {}),
      ...(search ? { email: { contains: search, mode: 'insensitive' as const } } : {}),
      ...(from && to ? { createdAt: { gte: new Date(from), lt: new Date(to) } } : {}),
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

  async approve(_id: string, _adminId: string, traceId: string) {
    throw authException(
      409,
      'CREATOR_PROFILE_REQUIRED',
      'Chỉ có thể duyệt hồ sơ Creator đầy đủ. Hãy mở hồ sơ trong danh sách ứng viên Creator.',
      traceId,
    );
  }

  async reissue(id: string, adminId: string, traceId: string) {
    const request = await this.requireRequest(id, traceId);
    if (request.status !== 'APPROVED' || request.invitationUsedAt || request.userId) {
      throw authException(409, 'ACCOUNT_CHANGED', 'Chỉ có thể cấp lại lời mời đã duyệt và chưa được sử dụng.', traceId);
    }
    return this.issueInvitation(request, adminId, traceId);
  }

  async reject(id: string, adminId: string, reasonValue: unknown, traceId: string) {
    const reason = typeof reasonValue === 'string' ? reasonValue.trim().slice(0, 500) : '';
    return this.decide(id, adminId, traceId, ['PENDING', 'APPROVED'], {
      status: 'REJECTED', reviewedBy: adminId, reviewedAt: new Date(), rejectionReason: reason || null,
      invitationCodeHash: null, invitationOtpHash: null, invitationVersion: { increment: 1 }, invitationExpiresAt: null,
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
      invitationOtpHash: null, invitationVersion: { increment: 1 }, invitationExpiresAt: null, emailDeliveryStatus: 'NOT_SENT',
      emailDeliveryMessageId: null, emailDeliveryError: null,
    }, 'CREATOR_ACCESS_INVITATION_REVOKED');
  }

  private async issueInvitation(request: any, adminId: string, traceId: string) {
    const code = randomBytes(32).toString('hex');
    const otp = randomInt(0, 1_000_000).toString().padStart(6, '0');
    const expiresAt = new Date(Date.now() + INVITATION_TTL_MS);
    const nextVersion = request.invitationVersion + 1;
    const updated = await this.prisma.$transaction(async (tx: any) => {
      const application = await tx.instructorRequest.findFirst({
        where: {
          email: { equals: request.email, mode: 'insensitive' },
          requestType: 'APPLICATION',
          status: 'approved',
        },
        select: { id: true },
      });
      if (!application) {
        throw authException(
          409,
          'CREATOR_PROFILE_REQUIRED',
          'Chỉ có thể cấp lại lời mời cho hồ sơ Creator đầy đủ đã được duyệt.',
          traceId,
        );
      }
      await tx.$queryRaw`SELECT id FROM instructor_requests WHERE id = ${application.id} FOR UPDATE`;
      const currentApplication = await tx.instructorRequest.findUnique({
        where: { id: application.id }, select: { email: true, requestType: true, status: true },
      });
      const applicationEmail = emailSchema.safeParse(currentApplication?.email);
      if (!currentApplication || currentApplication.requestType !== 'APPLICATION'
        || currentApplication.status !== 'approved' || !applicationEmail.success
        || applicationEmail.data !== request.email.trim().toLowerCase()) {
        throw authException(
          409,
          'CREATOR_PROFILE_REQUIRED',
          'Chỉ có thể cấp lại lời mời cho hồ sơ Creator đầy đủ đã được duyệt.',
          traceId,
        );
      }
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
          invitationCodeHash: hashSecret(code), invitationOtpHash: createInvitationOtpHash(request.id, nextVersion, otp),
          invitationVersion: { increment: 1 }, invitationExpiresAt: expiresAt,
          invitationUsedAt: null, invitationAttemptCount: 0, emailDeliveryStatus: 'PENDING', emailDeliveryMessageId: null, emailDeliveryError: null,
        },
      });
      if (changed.count !== 1) throw authException(409, 'ACCOUNT_CHANGED', 'Yêu cầu vừa được xử lý; hãy tải lại danh sách.', traceId);
      await tx.creatorInvitationOutbox.updateMany({
        where: { requestId: request.id, invitationVersion: { lt: nextVersion }, status: { in: ['PENDING', 'PROCESSING'] } },
        data: { status: 'CANCELLED', encryptedCode: null, leaseToken: null, leaseExpiresAt: null, lastError: 'INVITATION_SUPERSEDED' },
      });
      await tx.creatorInvitationOutbox.create({ data: {
        requestId: request.id, invitationVersion: nextVersion,
        encryptedCode: encryptCreatorInvitationCode(request.id, nextVersion, code, otp), traceId, status: 'PENDING',
      } });
      const current = await tx.creatorAccessRequest.findUnique({ where: { id: request.id } });
      await writeAuditLog({
        actorId: adminId, actorRole: 'ADMIN', action: 'CREATOR_ACCESS_INVITATION_REISSUED',
        resourceType: 'CreatorAccessRequest', resourceId: request.id, targetLabel: request.email,
        payload: { invitationVersion: nextVersion, expiresAt: expiresAt.toISOString() }, traceId,
      }, tx);
      return current;
    });
    return { success: true, code: 200, message: 'Lời mời đã được xếp hàng gửi.', data: this.publicRequest(updated), trace_id: traceId };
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
      const updatedVersion = data.invitationVersion && typeof data.invitationVersion === 'object'
        && 'increment' in data.invitationVersion ? request.invitationVersion + Number((data.invitationVersion as { increment: unknown }).increment) : request.invitationVersion;
      if (updatedVersion !== request.invitationVersion) {
        await tx.creatorInvitationOutbox.updateMany({
          where: { requestId: request.id, invitationVersion: { lt: updatedVersion }, status: { in: ['PENDING', 'PROCESSING'] } },
          data: { status: 'CANCELLED', encryptedCode: null, leaseToken: null, leaseExpiresAt: null, lastError: 'INVITATION_SUPERSEDED' },
        });
      }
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
    const { invitationCodeHash: _secret, invitationOtpHash: _otpHash, ...safe } = request;
    return safe;
  }

  private isUniqueConstraintError(error: unknown): boolean {
    return typeof error === 'object' && error !== null && 'code' in error && (error as { code?: string }).code === 'P2002';
  }
}
