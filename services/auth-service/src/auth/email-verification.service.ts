import { HttpException, HttpStatus, Injectable } from '@nestjs/common';
import axios from 'axios';
import bcrypt from 'bcryptjs';
import { createHash, createHmac, randomBytes, randomInt, randomUUID, timingSafeEqual } from 'node:crypto';
import type { ApiResponse, AuthSessionIssued, EmailVerificationPending, EmailVerificationResendResult, EmailVerificationResult, RegistrationPending } from '@lms/types';
import { internalHeaders } from '@lms/nestjs-common';
import { logger } from '@lms/logger';
import { withRetry } from '@lms/db-prisma';
import { z } from 'zod';
import { PrismaService } from '../prisma/prisma.service';
import { generateTokenPair } from '../lib/jwt';
import { setSession } from '../lib/redis';
import { getEnv } from '../lib/env';
import { writeAuditLog } from '../lib/audit';
import { hasActiveAuthSession, lockUserSessions } from './session-security';
import { authException } from './auth-errors';
import { consumeEmailActionBudget, takeChallengeResendCooldown } from './auth-rate-limit';
import { generateUniqueUsername } from './username';
import { newPasswordSchema } from './password-policy';

const OTP_TTL_MINUTES = 10;
const RESEND_COOLDOWN_SECONDS = 60;
const MAX_CHALLENGE_ATTEMPTS = 5;
const MAX_CHALLENGE_AGE_MS = 30 * 60_000;
const SESSION_SECONDS = 24 * 60 * 60;

const registrationSchema = z.object({
  accountType: z.enum(['LEARNER', 'CREATOR']).default('LEARNER'),
  email: z.string().trim().toLowerCase().email().max(320),
  password: newPasswordSchema,
  name: z.string().trim().min(2).max(200),
  creatorInvitationTicket: z.string().min(32).max(128).optional(),
});

const verificationSchema = z.object({
  challengeTicket: z.string().min(32).max(128),
  code: z.string().regex(/^\d{6}$/),
});

type EmailChallengePurpose = 'REGISTER' | 'EMAIL_VERIFY';
type EmailChallengePayload = { passwordHash: string; name: string; accountType: 'LEARNER' | 'CREATOR'; reviewedBy?: string | null };

export interface EmailVerificationSessionBinding {
  userId: string;
  email: string;
  role: string;
  status: string;
  emailVerifiedAt: Date | null;
  authVersion: number;
  sessionRevision: string;
  sessionId?: string | null;
}

function hashTicket(ticket: string): string {
  return createHash('sha256').update(ticket).digest('hex');
}

function createCodeHash(secret: string, challengeId: string, purpose: EmailChallengePurpose, version: number, code: string): string {
  return createHmac('sha256', secret).update(`${purpose}:${challengeId}:${version}:${code}`).digest('hex');
}

function codeMatches(secret: string, challenge: { id: string; purpose: string; codeVersion: number; otpHash: string | null }, code: string): boolean {
  if (!challenge.otpHash || !['REGISTER', 'EMAIL_VERIFY'].includes(challenge.purpose)) return false;
  const actual = Buffer.from(challenge.otpHash, 'hex');
  const expected = Buffer.from(createCodeHash(secret, challenge.id, challenge.purpose as EmailChallengePurpose, challenge.codeVersion, code), 'hex');
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}

function maskedEmail(email: string): string {
  const [local, domain] = email.split('@');
  const visible = local.length < 3 ? local[0] : `${local[0]}…${local.at(-1)}`;
  return `${visible}@${domain}`;
}

function genericVerificationError(traceId: string): HttpException {
  return authException(HttpStatus.BAD_REQUEST, 'VERIFICATION_INVALID_OR_EXPIRED', 'Verification code is invalid or expired', traceId);
}

function invalidTicketError(traceId: string): HttpException {
  return genericVerificationError(traceId);
}

@Injectable()
export class EmailVerificationService {
  constructor(private readonly prisma: PrismaService) {}

  async register(body: unknown, traceId: string): Promise<ApiResponse<RegistrationPending>> {
    const parsed = registrationSchema.safeParse(body);
    if (!parsed.success) {
      throw authException(HttpStatus.BAD_REQUEST, 'VALIDATION_ERROR', parsed.error.issues[0]?.message || 'Invalid registration details', traceId);
    }
    await consumeEmailActionBudget(parsed.data.email, traceId);

    if (parsed.data.accountType === 'CREATOR' && !parsed.data.creatorInvitationTicket) {
      throw authException(403, 'PERMISSION_DENIED', 'Cần lời mời Creator hợp lệ để đăng ký.', traceId);
    }

    const [passwordHash, existing] = await Promise.all([
      bcrypt.hash(parsed.data.password, 10),
      this.prisma.user.findMany({ where: { email: { equals: parsed.data.email, mode: 'insensitive' } }, take: 1, select: { id: true } }),
    ]);
    const challengeId = randomUUID();
    const ticket = randomBytes(32).toString('base64url');
    const code = randomInt(0, 1_000_000).toString().padStart(6, '0');
    const now = new Date();
    const expiresAt = new Date(now.getTime() + OTP_TTL_MINUTES * 60_000);
    const resendAvailableAt = new Date(now.getTime() + RESEND_COOLDOWN_SECONDS * 1000);

    if (parsed.data.accountType === 'CREATOR') {
      const invitationTicket = parsed.data.creatorInvitationTicket!;
      const challenge = await this.prisma.authChallenge.findUnique({ where: { ticketHash: hashTicket(invitationTicket) } });
      const invitation = challenge?.payload as { accountType?: string; stage?: string; accessRequestId?: string; invitationVersion?: number; reviewedBy?: string | null } | null;
      const accessRequest = invitation?.accessRequestId
        ? await this.prisma.creatorAccessRequest.findUnique({ where: { id: invitation.accessRequestId } })
        : null;
      if (!challenge || challenge.purpose !== 'REGISTER' || challenge.email !== parsed.data.email
        || challenge.consumedAt || challenge.expiresAt <= now || invitation?.accountType !== 'CREATOR'
        || invitation.stage !== 'INVITATION_VALIDATED' || !accessRequest || accessRequest.email !== parsed.data.email
        || accessRequest.status !== 'APPROVED' || accessRequest.invitationUsedAt
        || accessRequest.invitationVersion !== invitation.invitationVersion
        || !accessRequest.invitationExpiresAt || accessRequest.invitationExpiresAt <= now) {
        throw authException(403, 'PERMISSION_DENIED', 'Lời mời Creator không hợp lệ hoặc đã hết hạn.', traceId);
      }
      if (existing.length > 0) {
        throw authException(HttpStatus.CONFLICT, 'EMAIL_ALREADY_REGISTERED', 'Email này đã có tài khoản NexEdu. Hãy đăng nhập hoặc khôi phục mật khẩu.', traceId);
      }

      const codeVersion = challenge.codeVersion + 1;
      const changed = await this.prisma.authChallenge.updateMany({
        where: { id: challenge.id, purpose: 'REGISTER', consumedAt: null, codeVersion: challenge.codeVersion, attemptCount: challenge.attemptCount, expiresAt: { gt: now } },
        data: {
          codeVersion,
          attemptCount: { increment: 1 },
          otpHash: createCodeHash(getEnv().AUTH_OTP_SECRET, challenge.id, 'REGISTER', codeVersion, code),
          payload: { passwordHash, name: parsed.data.name, accountType: 'CREATOR', accessRequestId: accessRequest.id, invitationVersion: accessRequest.invitationVersion, reviewedBy: accessRequest.reviewedBy ?? invitation.reviewedBy ?? null },
          expiresAt,
        },
      });
      if (changed.count !== 1) throw authException(409, 'ACCOUNT_CHANGED', 'Lời mời vừa được sử dụng; hãy xác thực lại.', traceId);
      this.dispatchVerificationEmail({ challengeId: challenge.id, codeVersion, email: parsed.data.email, code, purpose: 'REGISTER', traceId });
      const resendAvailableAt = new Date(now.getTime() + RESEND_COOLDOWN_SECONDS * 1000);
      return {
        success: true, code: HttpStatus.ACCEPTED,
        message: 'If the registration details are eligible, a verification code will be sent.',
        data: { verificationRequired: true, challengeTicket: invitationTicket, maskedEmail: maskedEmail(parsed.data.email), expiresAt: expiresAt.toISOString(), resendAvailableAt: resendAvailableAt.toISOString() },
        trace_id: traceId,
      };
    }

    if (parsed.data.accountType === 'LEARNER' && existing.length === 0) {
      const codeVersion = 1;
      await withRetry(() => this.prisma.authChallenge.create({
        data: {
          id: challengeId,
          ticketHash: hashTicket(ticket),
          purpose: 'REGISTER',
          email: parsed.data.email,
          otpHash: createCodeHash(getEnv().AUTH_OTP_SECRET, challengeId, 'REGISTER', codeVersion, code),
          codeVersion,
          payload: { passwordHash, name: parsed.data.name, accountType: parsed.data.accountType },
          createdAt: now,
          expiresAt,
        },
      }));
      this.dispatchVerificationEmail({ challengeId, codeVersion, email: parsed.data.email, code, purpose: 'REGISTER', traceId });
    }

    return {
      success: true,
      code: HttpStatus.ACCEPTED,
      message: 'If the registration details are eligible, a verification code will be sent.',
      data: {
        verificationRequired: true,
        challengeTicket: ticket,
        maskedEmail: maskedEmail(parsed.data.email),
        expiresAt: expiresAt.toISOString(),
        resendAvailableAt: resendAvailableAt.toISOString(),
      },
      trace_id: traceId,
    };
  }

  async startEmailVerification(binding: EmailVerificationSessionBinding, traceId: string): Promise<ApiResponse<EmailVerificationPending | EmailVerificationResult>> {
    if (binding.status !== 'ACTIVE') throw authException(403, 'ACCOUNT_INACTIVE', 'Account is not active', traceId);
    if (binding.authVersion < 0) throw authException(401, 'SESSION_INVALID', 'Session is invalid', traceId);
    if (binding.emailVerifiedAt) {
      return {
        success: true,
        code: HttpStatus.OK,
        message: 'Email is already verified',
        data: { verified: true, emailVerifiedAt: binding.emailVerifiedAt.toISOString() },
        trace_id: traceId,
      };
    }

    await consumeEmailActionBudget(binding.email, traceId);
    const challenge = await this.createEmailChallenge({
      purpose: 'EMAIL_VERIFY', email: binding.email, userId: binding.userId,
      authVersion: binding.authVersion, sessionRevision: binding.sessionRevision, sessionId: binding.sessionId,
    }, traceId);
    this.dispatchVerificationEmail({ ...challenge.dispatch, purpose: 'EMAIL_VERIFY', traceId });
    return {
      success: true,
      code: HttpStatus.ACCEPTED,
      message: 'If the email can be verified, a code will be sent.',
      data: { challengeTicket: challenge.ticket, maskedEmail: maskedEmail(binding.email), expiresAt: challenge.expiresAt.toISOString(), resendAvailableAt: challenge.resendAvailableAt.toISOString() },
      trace_id: traceId,
    };
  }

  async verifyEmail(params: {
    challengeTicket: string;
    code: string;
    binding?: Pick<EmailVerificationSessionBinding, 'userId' | 'sessionRevision' | 'sessionId'>;
    traceId: string;
  }): Promise<ApiResponse<AuthSessionIssued | EmailVerificationResult>> {
    const parsed = verificationSchema.safeParse(params);
    if (!parsed.success) throw genericVerificationError(params.traceId);
    const ticketHash = hashTicket(parsed.data.challengeTicket);
    const challenge = await this.prisma.authChallenge.findUnique({ where: { ticketHash } });
    if (!challenge) throw invalidTicketError(params.traceId);

    let result: { kind: 'INVALID' } | { kind: 'VERIFIED'; emailVerifiedAt: Date } | { kind: 'REGISTERED'; user: any; tokens: { accessToken: string; refreshToken: string }; expiresAt: Date };
    try {
      result = await this.prisma.$transaction(async (tx) => {
        if (challenge.purpose === 'EMAIL_VERIFY' && challenge.userId) {
          await lockUserSessions(tx, challenge.userId);
        }
        await tx.$queryRaw`SELECT id FROM auth_challenges WHERE id = ${challenge.id} FOR UPDATE`;
        const current = await tx.authChallenge.findUnique({ where: { id: challenge.id } });
        const now = new Date();
        if (!current || current.consumedAt || current.expiresAt <= now || current.attemptCount >= MAX_CHALLENGE_ATTEMPTS) return { kind: 'INVALID' as const };
        if (current.purpose !== challenge.purpose || current.userId !== challenge.userId) return { kind: 'INVALID' as const };
        if (current.purpose === 'EMAIL_VERIFY') {
          if (!params.binding || current.userId !== params.binding.userId || current.sessionRevision !== params.binding.sessionRevision
            || (current.sessionId ?? null) !== (params.binding.sessionId ?? null)
            || !await hasActiveAuthSession(tx, current.userId!, params.binding.sessionId, now)) return { kind: 'INVALID' as const };
          const user = await tx.user.findUnique({ where: { id: current.userId! }, select: { id: true, role: true, status: true, authVersion: true } });
          if (!user || user.authVersion !== current.authVersion || user.status !== 'ACTIVE') return { kind: 'INVALID' as const };
        } else if (current.purpose !== 'REGISTER') {
          return { kind: 'INVALID' as const };
        }

        if (!codeMatches(getEnv().AUTH_OTP_SECRET, current, parsed.data.code)) {
          await tx.authChallenge.updateMany({
            where: { id: current.id, consumedAt: null, attemptCount: current.attemptCount },
            data: { attemptCount: { increment: 1 } },
          });
          return { kind: 'INVALID' as const };
        }

        if (current.purpose === 'REGISTER') {
          await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${current.email}, 0))`;
          const existing = await tx.user.findMany({ where: { email: { equals: current.email, mode: 'insensitive' } }, take: 1, select: { id: true } });
          if (existing.length) {
            await tx.authChallenge.updateMany({ where: { id: current.id, consumedAt: null }, data: { consumedAt: now } });
            return { kind: 'INVALID' as const };
          }
          const payload = current.payload as (EmailChallengePayload & { accessRequestId?: string; invitationVersion?: number }) | null;
          if (!payload?.passwordHash || !payload.name || !['LEARNER', 'CREATOR'].includes(payload.accountType)
            || (payload.accountType === 'CREATOR' && (!payload.accessRequestId || !Number.isInteger(payload.invitationVersion)))) {
            await tx.authChallenge.updateMany({ where: { id: current.id, consumedAt: null }, data: { consumedAt: now } });
            return { kind: 'INVALID' as const };
          }
          const creatorUserId = payload.accountType === 'CREATOR' ? randomUUID() : undefined;
          const claimed = await tx.authChallenge.updateMany({
            where: { id: current.id, consumedAt: null, codeVersion: current.codeVersion, attemptCount: current.attemptCount, expiresAt: { gt: now } },
            data: { consumedAt: now },
          });
          if (claimed.count !== 1) return { kind: 'INVALID' as const };

          if (payload.accountType === 'CREATOR') {
            const invitationClaim = await tx.creatorAccessRequest.updateMany({
              where: {
                id: payload.accessRequestId!, email: current.email, status: 'APPROVED', invitationVersion: payload.invitationVersion!,
                invitationUsedAt: null, invitationExpiresAt: { gt: now }, userId: null,
              },
              data: { invitationUsedAt: now },
            });
            if (invitationClaim.count !== 1) return { kind: 'INVALID' as const };
          }

          const user = await tx.user.create({
            data: {
              ...(creatorUserId ? { id: creatorUserId } : {}),
              email: current.email,
              password: payload.passwordHash,
              name: payload.name,
              username: await generateUniqueUsername(tx as unknown as Pick<PrismaService, 'user'>, current.email),
              role: payload.accountType,
              sourceType: 'CREDENTIALS',
              emailVerifiedAt: now,
              passwordSetAt: now,
              legacyAuthAllowed: false,
            },
            select: { id: true, email: true, name: true, username: true, avatar: true, role: true },
          });
          if (payload.accountType === 'CREATOR') {
            const linkedInvitation = await tx.creatorAccessRequest.updateMany({
              where: {
                id: payload.accessRequestId!, email: current.email, status: 'APPROVED', invitationVersion: payload.invitationVersion!,
                invitationUsedAt: now, userId: null,
              },
              data: { userId: user.id },
            });
            if (linkedInvitation.count !== 1) throw genericVerificationError(params.traceId);
            await tx.creatorCredential.create({
              data: {
                userId: user.id,
                status: 'ACTIVE',
                reason: 'Approved Creator access request',
                reviewedBy: payload.reviewedBy ?? null,
                effectiveAt: now,
              },
            });
          }
          await lockUserSessions(tx, user.id);
          const expiresAt = new Date(now.getTime() + SESSION_SECONDS * 1000);
          const sessionId = randomUUID();
          const tokens = generateTokenPair(
            { userId: user.id, email: user.email, role: user.role, sid: sessionId },
            getEnv().JWT_SECRET,
            `${SESSION_SECONDS}s`,
            `${SESSION_SECONDS}s`,
          );
          await tx.authSession.create({
            data: {
              id: sessionId, userId: user.id, method: 'REGISTRATION_OTP', persistence: 'SESSION', deviceLabel: null,
              createdAt: now, lastSeenAt: now, expiresAt, revokedAt: null,
            },
          });
          await tx.refreshToken.create({
            data: { token: hashToken(tokens.refreshToken), userId: user.id, sessionId, expiresAt, persistence: 'SESSION' },
          });
          await writeAuditLog({
            actorId: user.id,
            actorRole: user.role,
            action: 'USER_EMAIL_VERIFIED',
            resourceType: 'USER', resourceId: user.id,
            targetLabel: user.id,
            payload: { method: 'REGISTRATION_OTP', authSecurityEventVersion: 1 },
            traceId: params.traceId,
          }, tx);
          await writeAuditLog({
            actorId: user.id, actorRole: user.role, action: 'USER_LOGIN', resourceType: 'USER', resourceId: user.id,
            payload: { method: 'REGISTRATION_OTP', authSecurityEventVersion: 1 }, traceId: params.traceId,
          }, tx);
          return { kind: 'REGISTERED' as const, user, tokens, expiresAt };
        }

        const claimed = await tx.authChallenge.updateMany({
          where: { id: current.id, userId: params.binding!.userId, sessionRevision: params.binding!.sessionRevision, authVersion: current.authVersion, consumedAt: null, codeVersion: current.codeVersion, expiresAt: { gt: now } },
          data: { consumedAt: now },
        });
        if (claimed.count !== 1) return { kind: 'INVALID' as const };
        const verifiedUser = await tx.user.findUnique({ where: { id: current.userId! }, select: { id: true, role: true } });
        if (!verifiedUser) return { kind: 'INVALID' as const };
        await tx.user.update({ where: { id: current.userId! }, data: { emailVerifiedAt: now } });
        await writeAuditLog({
          actorId: current.userId!,
          actorRole: verifiedUser.role,
          action: 'USER_EMAIL_VERIFIED',
          resourceType: 'USER', resourceId: verifiedUser.id,
          targetLabel: current.userId!,
          payload: { method: 'EMAIL_VERIFICATION_OTP', authSecurityEventVersion: 1 },
          traceId: params.traceId,
        }, tx);
        return { kind: 'VERIFIED' as const, emailVerifiedAt: now };
      });
    } catch (error) {
      if (error && typeof error === 'object' && 'code' in error && error.code === 'P2002') throw genericVerificationError(params.traceId);
      throw error;
    }

    if (result.kind === 'INVALID') throw genericVerificationError(params.traceId);
    if (result.kind === 'VERIFIED') {
      return { success: true, code: 200, message: 'Email verified', data: { verified: true, emailVerifiedAt: result.emailVerifiedAt.toISOString() }, trace_id: params.traceId };
    }

    await setSession(result.user.id, { email: result.user.email, role: result.user.role, loginAt: new Date().toISOString() }, SESSION_SECONDS);
    return {
      success: true,
      code: 200,
      message: 'Email verified and account created',
      data: {
        user: { id: result.user.id, email: result.user.email, name: result.user.name, username: result.user.username, avatar: result.user.avatar, role: result.user.role },
        accessToken: result.tokens.accessToken,
        refreshToken: result.tokens.refreshToken,
        session: { persistence: 'session', expiresAt: result.expiresAt.toISOString() },
      },
      trace_id: params.traceId,
    };
  }

  async resendEmail(params: {
    challengeTicket: string;
    binding?: Pick<EmailVerificationSessionBinding, 'userId' | 'sessionRevision' | 'sessionId'>;
    traceId: string;
  }): Promise<ApiResponse<EmailVerificationResendResult>> {
    const ticket = z.string().min(32).max(128).safeParse(params.challengeTicket);
    if (!ticket.success) throw invalidTicketError(params.traceId);
    const challenge = await this.prisma.authChallenge.findUnique({ where: { ticketHash: hashTicket(ticket.data) } });
    const now = new Date();
    if (!challenge || challenge.consumedAt || challenge.expiresAt <= now || challenge.attemptCount >= MAX_CHALLENGE_ATTEMPTS
      || !['REGISTER', 'EMAIL_VERIFY'].includes(challenge.purpose)) throw invalidTicketError(params.traceId);
    if (challenge.purpose === 'EMAIL_VERIFY'
      && (!params.binding || challenge.userId !== params.binding.userId || challenge.sessionRevision !== params.binding.sessionRevision
        || (challenge.sessionId ?? null) !== (params.binding.sessionId ?? null))) {
      throw invalidTicketError(params.traceId);
    }
    const firstResendAvailableAt = challenge.createdAt.getTime() + RESEND_COOLDOWN_SECONDS * 1000;
    if (now.getTime() < firstResendAvailableAt) {
      throw authException(HttpStatus.TOO_MANY_REQUESTS, 'RATE_LIMITED', 'Please wait before requesting another code', params.traceId, {
        retryAfterSeconds: Math.ceil((firstResendAvailableAt - now.getTime()) / 1000),
      });
    }
    await consumeEmailActionBudget(challenge.email, params.traceId);
    await takeChallengeResendCooldown(challenge.id, params.traceId);

    const version = challenge.codeVersion + 1;
    const code = randomInt(0, 1_000_000).toString().padStart(6, '0');
    const absoluteExpiry = challenge.createdAt.getTime() + MAX_CHALLENGE_AGE_MS;
    const expiresAt = new Date(Math.min(now.getTime() + OTP_TTL_MINUTES * 60_000, absoluteExpiry));
    const changed = await this.prisma.$transaction(async (tx) => {
      if (challenge.purpose === 'EMAIL_VERIFY') {
        await lockUserSessions(tx, challenge.userId!);
        const user = await tx.user.findUnique({ where: { id: challenge.userId! }, select: { authVersion: true, status: true } });
        if (!params.binding || (challenge.sessionId ?? null) !== (params.binding.sessionId ?? null)
          || !user || user.status !== 'ACTIVE' || user.authVersion !== challenge.authVersion
          || !await hasActiveAuthSession(tx, challenge.userId!, params.binding.sessionId, now)) return { count: 0 };
      }
      return tx.authChallenge.updateMany({
        where: { id: challenge.id, codeVersion: challenge.codeVersion, attemptCount: challenge.attemptCount, consumedAt: null, expiresAt: { gt: now } },
        data: {
          otpHash: createCodeHash(getEnv().AUTH_OTP_SECRET, challenge.id, challenge.purpose as EmailChallengePurpose, version, code),
          codeVersion: { increment: 1 },
          resendCount: { increment: 1 },
          expiresAt,
        },
      });
    });
    if (changed.count !== 1) throw invalidTicketError(params.traceId);

    this.dispatchVerificationEmail({ challengeId: challenge.id, codeVersion: version, email: challenge.email, code, purpose: challenge.purpose as EmailChallengePurpose, traceId: params.traceId });
    return {
      success: true,
      code: 200,
      message: 'If the verification request is eligible, a new code will be sent.',
      data: { expiresAt: expiresAt.toISOString(), resendAvailableAt: new Date(now.getTime() + RESEND_COOLDOWN_SECONDS * 1000).toISOString() },
      trace_id: params.traceId,
    };
  }

  private async createEmailChallenge(binding: Pick<EmailVerificationSessionBinding, 'userId' | 'email' | 'authVersion' | 'sessionRevision' | 'sessionId'> & { purpose: 'EMAIL_VERIFY' }, traceId: string) {
    const id = randomUUID();
    const ticket = randomBytes(32).toString('base64url');
    const code = randomInt(0, 1_000_000).toString().padStart(6, '0');
    const now = new Date();
    const expiresAt = new Date(now.getTime() + OTP_TTL_MINUTES * 60_000);
    await this.prisma.$transaction(async (tx) => {
      await lockUserSessions(tx, binding.userId);
      const user = await tx.user.findUnique({ where: { id: binding.userId }, select: { email: true, status: true, authVersion: true } });
      if (!user || user.status !== 'ACTIVE' || user.email !== binding.email || user.authVersion !== binding.authVersion
        || !await hasActiveAuthSession(tx, binding.userId, binding.sessionId, now)) {
        throw authException(HttpStatus.UNAUTHORIZED, 'SESSION_INVALID', 'Session is invalid or expired', traceId);
      }
      await tx.authChallenge.create({
        data: {
          id,
          ticketHash: hashTicket(ticket),
          purpose: binding.purpose,
          email: binding.email,
          userId: binding.userId,
          sessionId: binding.sessionId ?? null,
          otpHash: createCodeHash(getEnv().AUTH_OTP_SECRET, id, binding.purpose, 1, code),
          codeVersion: 1,
          authVersion: binding.authVersion,
          sessionRevision: binding.sessionRevision,
          createdAt: now,
          expiresAt,
        },
      });
    });
    return {
      ticket,
      expiresAt,
      resendAvailableAt: new Date(now.getTime() + RESEND_COOLDOWN_SECONDS * 1000),
      dispatch: { challengeId: id, codeVersion: 1, email: binding.email, code },
    };
  }

  private dispatchVerificationEmail(params: {
    challengeId: string;
    codeVersion: number;
    email: string;
    code: string;
    purpose: EmailChallengePurpose;
    traceId: string;
  }): void {
    // shortcut: dispatch is process-local and can be lost on restart; upgrade only when delivery SLA requires durable queuing.
    setImmediate(() => { void this.sendVerificationEmail(params); });
  }

  private async sendVerificationEmail(params: {
    challengeId: string;
    codeVersion: number;
    email: string;
    code: string;
    purpose: EmailChallengePurpose;
    traceId: string;
  }): Promise<void> {
    try {
      const env = getEnv();
      const currentChallenge = await this.prisma.authChallenge.findUnique({
        where: { id: params.challengeId },
        select: { codeVersion: true, consumedAt: true, expiresAt: true },
      });
      if (!currentChallenge || currentChallenge.codeVersion !== params.codeVersion || currentChallenge.consumedAt || currentChallenge.expiresAt <= new Date()) {
        return;
      }
      const notificationUrl = (env.NOTIFICATION_SERVICE_URL || 'http://localhost:3005').replace(/\/$/, '');
      const response = await axios.post(`${notificationUrl}/internal/email-verification`, {
        email: params.email,
        code: params.code,
        expiresInMinutes: OTP_TTL_MINUTES,
        purpose: params.purpose,
      }, {
        timeout: 20_000,
        headers: {
          ...internalHeaders('auth-service', params.traceId, env.INTERNAL_SERVICE_SECRET),
          'Idempotency-Key': `auth-email-verification/${params.challengeId}/${params.codeVersion}`,
          'Content-Type': 'application/json',
        },
      });
      const responseData = response.data?.data;
      const messageId = typeof responseData?.messageId === 'string' && responseData.messageId.length <= 256 ? responseData.messageId : undefined;
      logger.info({ challengeId: params.challengeId, messageId, simulated: responseData?.simulated === true, traceId: params.traceId }, 'Auth verification email dispatch completed');
    } catch (error) {
      const provider = error && typeof error === 'object'
        ? error as { code?: unknown; response?: { status?: unknown; data?: { data?: { reason?: unknown } } } }
        : {};
      const responseStatus = typeof provider.response?.status === 'number' ? provider.response.status : undefined;
      const rawReason = provider.response?.data?.data?.reason;
      const reason = rawReason === 'AUTH_EMAIL_REJECTED' || rawReason === 'AUTH_EMAIL_DELIVERY_UNCERTAIN' || rawReason === 'AUTH_EMAIL_UNAVAILABLE'
        ? rawReason
        : undefined;
      if (reason === 'AUTH_EMAIL_REJECTED') {
        await this.prisma.authChallenge.updateMany({
          where: { id: params.challengeId, codeVersion: params.codeVersion, consumedAt: null },
          data: { consumedAt: new Date() },
        }).catch(() => undefined);
      }
      const errorCode = typeof provider.code === 'string' && /^[A-Z0-9_]{1,64}$/.test(provider.code) ? provider.code : undefined;
      logger.warn({ challengeId: params.challengeId, responseStatus, reason, errorCode, traceId: params.traceId }, 'Auth verification email delivery failed');
    }
  }
}

function hashToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}
