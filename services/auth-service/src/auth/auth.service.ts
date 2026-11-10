import { Injectable, HttpException, HttpStatus } from '@nestjs/common';
import type { Request } from 'express';
import bcrypt from 'bcryptjs';
import axios from 'axios';
import { z } from 'zod';
import { logger } from '@lms/logger';
import { googleOAuthPkceCookieName, normalizeGoogleOAuthOrigin, normalizeReturnIntent, type ApiResponse, type AuthSecurityHistory, type AuthSecurityHistoryItem, type AuthSessionList, type AuthSessionMethod, type AuthSessionRevocation, type AuthSessionSummary, type GoogleOAuthOrigin } from '@lms/types';
import { internalHeaders } from '@lms/nestjs-common';
import { PrismaService } from '../prisma/prisma.service';
import { generateTokenPair, verifyToken } from '../lib/jwt';
import { setSession, deleteSession, markRefreshTokenRotated, wasRefreshTokenRotated } from '../lib/redis';
import { getEnv } from '../lib/env';
import { writeAuditLog } from '../lib/audit';
import { hasActiveAuthSession, lockUserSessions, revokeAuthSessions, updatePasswordAndRevokeSessions } from './session-security';
import { enqueueAuthSecurityNotificationIntent } from '../notification-outbox/notification-outbox';
import { isAdminEmailAllowed } from './admin-email-allowlist';
import { withRetry } from '@lms/db-prisma';
import { randomBytes, randomUUID, createHash } from 'node:crypto';
import {
  createGoogleAuthorizationRequest,
  hashOAuthSecret,
  verifyGoogleIdToken,
} from './google-oauth.js';
import { EmailVerificationService } from './email-verification.service';
import { AccountProfileService } from './account-profile.service';
import { AuthSessionService, type CurrentAuthSession } from './session.service';
import { GoogleOAuthService } from './google-oauth.service';
import { authException } from './auth-errors';
import type { Prisma } from '../generated/prisma';
import { reserveLoginAttempt, clearLoginFailures, claimAuthFailureDiagnostic, consumeEmailActionBudget, recordLoginFailure } from './auth-rate-limit';
import { newPasswordSchema } from './password-policy';

// ─── Schemas ────────────────────────────────────────────────────────────────────

const forgotPasswordSchema = z.object({
  email: z.string().trim().toLowerCase().email('Email không hợp lệ'),
});

const changePasswordSchema = z.object({ currentPassword: z.string().min(1), newPassword: newPasswordSchema });
const reauthenticateSchema = z.object({ currentPassword: z.string().min(1) });

const resetPasswordSchema = z.object({
  token: z.string().min(1, 'Reset token là bắt buộc'),
  newPassword: newPasswordSchema,
});

// ─── Constants ──────────────────────────────────────────────────────────────────

const BCRYPT_SALT_ROUNDS = 10;
const DUMMY_PASSWORD_HASH = '$2a$10$yI8zajOaBDef1PKSqi4LoOfD.U2NCZe.XjWaKFhOFqMrFumG5HJ9C';
const REFRESH_TOKEN_DAYS = 7;
const RESET_TOKEN_MINUTES = 15;
const OAUTH_STATE_MINUTES = 10;
const OAUTH_HANDOFF_MINUTES = 2;
const REFRESH_REUSE_GRACE_MS = 10_000;








@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly emailVerification: EmailVerificationService,
    private readonly accountProfile: AccountProfileService,
    private readonly sessions: AuthSessionService,
    private readonly googleOAuth: GoogleOAuthService,
  ) {}

  // ─── Register ─────────────────────────────────────────────────────────────────

  async register(body: any, traceId: string) {
    return this.emailVerification.register(body, traceId);
  }

  // ─── Login ────────────────────────────────────────────────────────────────────

  async login(...args: Parameters<AuthSessionService['login']>) { return this.sessions.login(...args); }
  async refresh(...args: Parameters<AuthSessionService['refresh']>) { return this.sessions.refresh(...args); }
  async logout(req: Request, traceId: string) { return this.sessions.logout(req, traceId); }
  async getSession(req: Request, traceId: string) { return this.sessions.getSession(req, traceId); }
  async listSessions(req: Request, query: unknown, traceId: string) { return this.sessions.listSessions(req, query, traceId); }
  async getSecurityHistory(req: Request, query: unknown, traceId: string) { return this.sessions.getSecurityHistory(req, query, traceId); }
  async revokeSession(req: Request, id: string, body: unknown, traceId: string) { return this.sessions.revokeSession(req, id, body, traceId); }
  async revokeAllSessions(req: Request, body: unknown, traceId: string) { return this.sessions.revokeAllSessions(req, body, traceId); }
  async getSecurityState(req: Request, traceId: string) { return this.sessions.getSecurityState(req, traceId); }

  async startEmailVerification(req: Request, traceId: string) {
    this.assertTrustedBrowserOrigin(req, traceId);
    const session = await this.requireCurrentSession(req, traceId);
    return this.emailVerification.startEmailVerification({
      userId: session.userId,
      email: session.email,
      role: session.role,
      status: session.status,
      emailVerifiedAt: session.emailVerifiedAt,
      authVersion: session.authVersion,
      sessionRevision: session.sessionRevision,
      sessionId: session.sessionId,
    }, traceId);
  }

  async verifyEmail(body: any, req: Request, traceId: string) {
    const session = await this.optionalCurrentSession(req, traceId);
    return this.emailVerification.verifyEmail({
      challengeTicket: typeof body?.challengeTicket === 'string' ? body.challengeTicket : '',
      code: typeof body?.code === 'string' ? body.code : '',
      binding: session ? { userId: session.userId, sessionRevision: session.sessionRevision, sessionId: session.sessionId } : undefined,
      traceId,
    });
  }

  async resendEmail(body: any, req: Request, traceId: string) {
    const session = await this.optionalCurrentSession(req, traceId);
    return this.emailVerification.resendEmail({
      challengeTicket: typeof body?.challengeTicket === 'string' ? body.challengeTicket : '',
      binding: session ? { userId: session.userId, sessionRevision: session.sessionRevision, sessionId: session.sessionId } : undefined,
      traceId,
    });
  }

  // ─── Become Educator ──────────────────────────────────────────────────────────

  async becomeEducator(_req: Request, traceId: string): Promise<never> {
    throw authException(HttpStatus.FORBIDDEN, 'PERMISSION_DENIED', 'Instructor role requires an approved instructor request or a documented admin override', traceId);
  }

  async updateAvatar(req: Request, body: { avatarUrl?: string | null }, traceId: string) {
    return this.accountProfile.updateAvatar(req, body, traceId);
  }

  // ─── Password Recovery ────────────────────────────────────────────────────────

  async requestPasswordReset(body: any, traceId: string) {
    const parsed = forgotPasswordSchema.safeParse(body);
    if (!parsed.success) throw authException(400, 'VALIDATION_ERROR', parsed.error.issues[0]?.message || 'Invalid email', traceId);

    const email = parsed.data.email;
    await consumeEmailActionBudget(email, traceId);
    const matches = await this.sessions.findUsersByNormalizedEmail(email);
    const user = matches.length === 1 ? matches[0] : null;
    if (user?.status === 'ACTIVE') await this.issuePasswordReset(user.id, 'PASSWORD_RESET', traceId);

    return {
      success: true,
      code: 200,
      message: 'If the account is eligible, password instructions will be sent.',
      data: null,
      trace_id: traceId,
    } as ApiResponse<null>;
  }

  async setupPassword(req: Request, traceId: string) {
    this.assertTrustedBrowserOrigin(req, traceId);
    const session = await this.requireCurrentSession(req, traceId);
    if (session.passwordSetAt) throw authException(409, 'PASSWORD_ALREADY_SET', 'A password is already set for this account', traceId);
    await consumeEmailActionBudget(session.email, traceId);
    const setup = await this.issuePasswordReset(session.userId, 'PASSWORD_SETUP', traceId, session);
    if (setup === 'SESSION_INVALID') throw authException(401, 'SESSION_INVALID', 'Session is invalid or expired', traceId);

    return {
      success: true,
      code: 200,
      message: 'If password setup is available, instructions will be sent.',
      data: { requested: true },
      trace_id: traceId,
    } as ApiResponse<{ requested: true }>;
  }

  async changePassword(req: Request, body: unknown, traceId: string) {
    this.assertTrustedBrowserOrigin(req, traceId);
    const parsed = changePasswordSchema.safeParse(body);
    if (!parsed.success) throw authException(400, 'PASSWORD_POLICY_VIOLATION', parsed.error.issues[0]?.message || 'Invalid password', traceId);

    const session = await this.requireCurrentSession(req, traceId);
    if (!session.passwordSetAt) throw authException(409, 'PASSWORD_NOT_SET', 'Set a password by email before changing it', traceId);
    await reserveLoginAttempt(session.email, traceId);
    const hashedPassword = await bcrypt.hash(parsed.data.newPassword, BCRYPT_SALT_ROUNDS);

    const outcome = await withRetry(() => this.prisma.$transaction(async (tx) => {
      await lockUserSessions(tx, session.userId);
      const current = await tx.user.findUnique({
        where: { id: session.userId },
        select: { id: true, email: true, password: true, passwordSetAt: true, role: true, status: true },
      });
      if (!current || current.status !== 'ACTIVE' || current.email !== session.email) return 'ACCOUNT_CHANGED' as const;
      if (!await hasActiveAuthSession(tx, session.userId, session.sessionId)) return 'ACCOUNT_CHANGED' as const;
      if (!current.passwordSetAt || current.password !== session.password) return 'SESSION_CHANGED' as const;
      if (!await bcrypt.compare(parsed.data.currentPassword, current.password)) return 'CURRENT_PASSWORD_INVALID' as const;
      await clearLoginFailures(session.email, traceId);

      await updatePasswordAndRevokeSessions(tx, {
        userId: session.userId,
        hashedPassword,
        lockAlreadyHeld: true,
        validateUser: (user) => {
          if (user.status !== 'ACTIVE') throw authException(403, 'ACCOUNT_INACTIVE', 'Account is not active', traceId);
        },
        audit: (user) => ({
          actorId: user.id,
          actorRole: user.role,
          action: 'USER_PASSWORD_CHANGED',
          targetLabel: user.id,
          payload: { method: 'SELF_CHANGE' },
          traceId,
        }),
      });
      return 'CHANGED' as const;
    }));

    if (outcome === 'CURRENT_PASSWORD_INVALID') {
      await recordLoginFailure(session.email, traceId);
      throw authException(401, 'CURRENT_PASSWORD_INVALID', 'Current password is incorrect', traceId);
    }
    if (outcome !== 'CHANGED') throw authException(401, 'ACCOUNT_CHANGED', 'Account changed; sign in again', traceId);
    await deleteSession(session.userId);

    return {
      success: true,
      code: 200,
      message: 'Password changed. Sign in again with the new password.',
      data: { changed: true },
      trace_id: traceId,
    } as ApiResponse<{ changed: true }>;
  }

  async reauthenticate(req: Request, body: unknown, traceId: string) {
    this.assertTrustedBrowserOrigin(req, traceId);
    const parsed = reauthenticateSchema.safeParse(body);
    if (!parsed.success) throw authException(400, 'VALIDATION_ERROR', 'Current password is required', traceId);

    const session = await this.requireCurrentSession(req, traceId);
    if (!session.passwordSetAt) throw authException(409, 'PASSWORD_NOT_SET', 'Use Google to reauthenticate this account', traceId);
    await reserveLoginAttempt(session.email, traceId);

    const ticket = randomBytes(32).toString('base64url');
    const now = new Date();
    const expiresAt = new Date(now.getTime() + 5 * 60_000);
    const outcome = await withRetry(() => this.prisma.$transaction(async (tx) => {
      await lockUserSessions(tx, session.userId);
      const user = await tx.user.findUnique({
        where: { id: session.userId },
        select: { id: true, email: true, password: true, passwordSetAt: true, authVersion: true, status: true },
      });
      if (!user || user.status !== 'ACTIVE' || user.email !== session.email
        || user.authVersion !== session.authVersion || !user.passwordSetAt || user.password !== session.password) {
        return 'ACCOUNT_CHANGED' as const;
      }
      if (!await hasActiveAuthSession(tx, session.userId, session.sessionId)) return 'ACCOUNT_CHANGED' as const;
      if (!await bcrypt.compare(parsed.data.currentPassword, user.password)) return 'CURRENT_PASSWORD_INVALID' as const;
      await clearLoginFailures(session.email, traceId);
      await tx.authChallenge.create({
        data: {
          ticketHash: createHash('sha256').update(ticket).digest('hex'),
          purpose: 'REAUTH',
          email: user.email,
          userId: user.id,
          authVersion: user.authVersion,
          sessionRevision: session.sessionRevision,
          sessionId: session.sessionId,
          expiresAt,
        },
      });
      return 'AUTHENTICATED' as const;
    }));

    if (outcome === 'CURRENT_PASSWORD_INVALID') {
      await recordLoginFailure(session.email, traceId);
      throw authException(401, 'CURRENT_PASSWORD_INVALID', 'Current password is incorrect', traceId);
    }
    if (outcome !== 'AUTHENTICATED') throw authException(401, 'ACCOUNT_CHANGED', 'Account changed; sign in again', traceId);

    return {
      success: true,
      code: 200,
      message: 'Recent authentication confirmed',
      data: { reauthTicket: ticket, expiresAt: expiresAt.toISOString() },
      trace_id: traceId,
    } as ApiResponse<{ reauthTicket: string; expiresAt: string }>;
  }

  async confirmPasswordReset(body: any, traceId: string) {
    const parsed = resetPasswordSchema.safeParse(body);
    if (!parsed.success) throw authException(400, 'PASSWORD_POLICY_VIOLATION', parsed.error.issues[0]?.message || 'Invalid password', traceId);

    const tokenHash = createHash('sha256').update(parsed.data.token).digest('hex');
    const resetRecord = await withRetry(() => this.prisma.passwordResetToken.findUnique({ where: { tokenHash } }));
    const now = new Date();
    if (!resetRecord || resetRecord.usedAt || resetRecord.expiresAt <= now) {
      throw authException(400, 'PASSWORD_RESET_INVALID_OR_EXPIRED', 'Password link is invalid or expired', traceId);
    }

    const hashedPassword = await bcrypt.hash(parsed.data.newPassword, BCRYPT_SALT_ROUNDS);
    const outcome = await withRetry(() => this.prisma.$transaction(async (tx) => {
      await lockUserSessions(tx, resetRecord.userId);
      const user = await tx.user.findUnique({
        where: { id: resetRecord.userId },
        select: { id: true, role: true, status: true, passwordSetAt: true },
      });
      if (!user || user.status !== 'ACTIVE' || (resetRecord.purpose === 'PASSWORD_SETUP' && user.passwordSetAt !== null)) {
        return 'INVALID' as const;
      }

      const claimed = await tx.passwordResetToken.updateMany({
        where: { id: resetRecord.id, purpose: resetRecord.purpose, usedAt: null, expiresAt: { gt: new Date() } },
        data: { usedAt: new Date() },
      });
      if (claimed.count !== 1) return 'INVALID' as const;

      const updated = await updatePasswordAndRevokeSessions(tx, {
        userId: resetRecord.userId,
        hashedPassword,
        lockAlreadyHeld: true,
        markEmailVerified: true,
        validateUser: (currentUser) => {
          if (currentUser.status !== 'ACTIVE') throw authException(400, 'PASSWORD_RESET_INVALID_OR_EXPIRED', 'Password link is invalid or expired', traceId);
        },
        audit: (currentUser) => ({
          actorId: currentUser.id,
          actorRole: currentUser.role,
          action: 'USER_PASSWORD_RESET',
          targetLabel: currentUser.id,
          payload: { passwordReset: true, method: resetRecord.purpose === 'PASSWORD_SETUP' ? 'PASSWORD_SETUP' : 'PUBLIC_RESET' },
          traceId,
        }),
      });
      return updated ? 'UPDATED' as const : 'INVALID' as const;
    }));

    if (outcome !== 'UPDATED') {
      throw authException(400, 'PASSWORD_RESET_INVALID_OR_EXPIRED', 'Password link is invalid or expired', traceId);
    }
    await deleteSession(resetRecord.userId);

    return {
      success: true,
      code: 200,
      message: 'Password updated. Sign in with the new password.',
      data: null,
      trace_id: traceId,
    } as ApiResponse<null>;
  }

  private async issuePasswordReset(userId: string, purpose: 'PASSWORD_RESET' | 'PASSWORD_SETUP', traceId: string, currentSession?: CurrentAuthSession): Promise<'ISSUED' | 'INELIGIBLE' | 'SESSION_INVALID'> {
    const rawToken = randomBytes(32).toString('hex');
    const tokenHash = createHash('sha256').update(rawToken).digest('hex');
    const expiresAt = new Date(Date.now() + RESET_TOKEN_MINUTES * 60_000);
    const result = await withRetry(() => this.prisma.$transaction(async (tx) => {
      await lockUserSessions(tx, userId);
      const user = await tx.user.findUnique({
        where: { id: userId },
        select: { id: true, email: true, role: true, status: true, passwordSetAt: true, authVersion: true },
      });
      if (currentSession && (!await hasActiveAuthSession(tx, userId, currentSession.sessionId)
        || !user || user.authVersion !== currentSession.authVersion || user.email !== currentSession.email)) return { kind: 'SESSION_INVALID' as const };
      if (!user || user.status !== 'ACTIVE' || (purpose === 'PASSWORD_SETUP' && user.passwordSetAt !== null)) return { kind: 'INELIGIBLE' as const };
      await tx.passwordResetToken.updateMany({
        where: { userId, usedAt: null },
        data: { usedAt: new Date() },
      });
      const record = await tx.passwordResetToken.create({
        data: { tokenHash, userId, purpose, expiresAt },
        select: { id: true },
      });
      return { kind: 'ISSUED' as const, id: record.id, email: user.email };
    }));
    if (result.kind !== 'ISSUED') return result.kind;

    // shortcut: reset email dispatch is process-local; pending token is durable and can be reissued after restart.
    setImmediate(() => { void this.sendPasswordResetEmail({ recordId: result.id, email: result.email, token: rawToken, purpose, traceId }); });
    return 'ISSUED';
  }

  private async sendPasswordResetEmail(params: {
    recordId: string;
    email: string;
    token: string;
    purpose: 'PASSWORD_RESET' | 'PASSWORD_SETUP';
    traceId: string;
  }): Promise<void> {
    try {
      const env = getEnv();
      const currentRecord = await this.prisma.passwordResetToken.findUnique({
        where: { id: params.recordId },
        select: { usedAt: true, expiresAt: true },
      });
      if (!currentRecord || currentRecord.usedAt || currentRecord.expiresAt <= new Date()) {
        return;
      }
      const notificationServiceUrl = (env.NOTIFICATION_SERVICE_URL || 'http://localhost:3005').replace(/\/$/, '');
      const response = await axios.post(notificationServiceUrl + '/internal/password-reset-email', {
        email: params.email,
        token: params.token,
        expiresInMinutes: RESET_TOKEN_MINUTES,
        purpose: params.purpose,
      }, {
        timeout: 20_000,
        headers: {
          ...internalHeaders('auth-service', params.traceId, env.INTERNAL_SERVICE_SECRET),
          'Idempotency-Key': 'auth-password-reset/' + params.recordId,
          'Content-Type': 'application/json',
        },
      });
      const responseData = response.data?.data;
      const messageId = typeof responseData?.messageId === 'string' && responseData.messageId.length <= 256 ? responseData.messageId : undefined;
      logger.info({ resetRecordId: params.recordId, messageId, simulated: responseData?.simulated === true, traceId: params.traceId }, 'Auth password email dispatch completed');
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
        await this.prisma.passwordResetToken.updateMany({
          where: { id: params.recordId, usedAt: null },
          data: { usedAt: new Date() },
        }).catch(() => undefined);
      }
      const errorCode = typeof provider.code === 'string' && /^[A-Z0-9_]{1,64}$/.test(provider.code) ? provider.code : undefined;
      logger.warn({ resetRecordId: params.recordId, responseStatus, reason, errorCode, traceId: params.traceId }, 'Auth password email delivery failed');
    }
  }
  rejectLegacyGoogleLink(...args: Parameters<GoogleOAuthService['rejectLegacyGoogleLink']>) { return this.googleOAuth.rejectLegacyGoogleLink(...args); }
  async startGoogleAuthorization(...args: Parameters<GoogleOAuthService['startGoogleAuthorization']>) { return this.googleOAuth.startGoogleAuthorization(...args); }
  async startGoogleLink(...args: Parameters<GoogleOAuthService['startGoogleLink']>) { return this.googleOAuth.startGoogleLink(...args); }
  async startGoogleReauthentication(...args: Parameters<GoogleOAuthService['startGoogleReauthentication']>) { return this.googleOAuth.startGoogleReauthentication(...args); }
  async completeGoogleCallback(...args: Parameters<GoogleOAuthService['completeGoogleCallback']>) { return this.googleOAuth.completeGoogleCallback(...args); }
  async exchangeGoogleHandoff(...args: Parameters<GoogleOAuthService['exchangeGoogleHandoff']>) { return this.googleOAuth.exchangeGoogleHandoff(...args); }
  googleOAuthCapabilities(...args: Parameters<GoogleOAuthService['googleOAuthCapabilities']>) { return this.googleOAuth.googleOAuthCapabilities(...args); }
  async googleCallbackFailureRedirect(...args: Parameters<GoogleOAuthService['googleCallbackFailureRedirect']>) { return this.googleOAuth.googleCallbackFailureRedirect(...args); }

  private async requireCurrentSession(req: Request, traceId: string): Promise<CurrentAuthSession> {
    const authorization = req.headers.authorization;
    const token = authorization?.startsWith('Bearer ') ? authorization.slice(7) : '';
    const payload = token ? verifyToken(token, getEnv().JWT_SECRET) : null;
    const request = req as Request & { userId?: string };
    const actorId = request.userId || String(req.headers['x-user-id'] || '');
    if (!payload || payload.type !== 'access' || !actorId || payload.userId !== actorId) {
      throw authException(401, 'SESSION_INVALID', 'Session is invalid or expired', traceId);
    }

    const user = await this.prisma.user.findUnique({
      where: { id: payload.userId },
      select: {
        id: true, email: true, role: true, status: true, password: true,
        passwordSetAt: true, emailVerifiedAt: true, authVersion: true,
      },
    });
    if (!user) throw authException(401, 'SESSION_INVALID', 'Session is invalid or expired', traceId);
    this.assertActiveAccount(user.status, traceId);
    this.assertAdminEmailAllowed(user.role, user.email, traceId);
    if (payload.sid && !await hasActiveAuthSession(this.prisma, user.id, payload.sid)) {
      throw authException(401, 'SESSION_INVALID', 'Session is invalid or expired', traceId);
    }

    return {
      userId: user.id,
      email: user.email,
      role: user.role,
      status: user.status,
      password: user.password,
      passwordSetAt: user.passwordSetAt,
      emailVerifiedAt: user.emailVerifiedAt,
      authVersion: user.authVersion,
      sessionRevision: createHash('sha256').update(token).digest('hex'),
      sessionId: payload.sid ?? null,
      accessExpiresAt: Number.isInteger(payload.exp) ? payload.exp! : null,
    };
  }

  private assertTrustedBrowserOrigin(req: Request, traceId: string): void {
    const origin = req.headers.origin;
    if (!origin) return;
    const configuredWebUrl = getEnv().WEB_APP_URL;
    let trustedOrigin: string;
    try {
      trustedOrigin = new URL(configuredWebUrl).origin;
      if (new URL(origin).origin !== origin || origin !== trustedOrigin) throw new Error('origin mismatch');
    } catch {
      throw authException(403, 'PERMISSION_DENIED', 'Request origin is not allowed', traceId);
    }
  }

  private async optionalCurrentSession(req: Request, traceId: string): Promise<CurrentAuthSession | undefined> {
    if (!req.headers.authorization) return undefined;
    return this.requireCurrentSession(req, traceId);
  }



  private assertActiveAccount(status: string, traceId: string): void {
    if (status === 'ACTIVE') return;
    throw authException(HttpStatus.FORBIDDEN, 'ACCOUNT_INACTIVE', 'Account is not active', traceId);
  }

  private assertAdminEmailAllowed(role: string, email: string | null | undefined, traceId: string): void {
    if (role === 'ADMIN' && !isAdminEmailAllowed(email)) throw this.adminEmailDenied(traceId);
  }

  private adminEmailDenied(traceId: string): HttpException {
    return authException(HttpStatus.FORBIDDEN, 'ADMIN_NOT_ALLOWED', 'Admin account is not authorized', traceId);
  }


}
