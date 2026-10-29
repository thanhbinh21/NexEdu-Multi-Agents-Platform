import { Injectable, HttpException, HttpStatus } from '@nestjs/common';
import type { Request } from 'express';
import bcrypt from 'bcryptjs';
import axios from 'axios';
import { z } from 'zod';
import { logger } from '@lms/logger';
import { googleOAuthPkceCookieName, normalizeGoogleOAuthOrigin, normalizeReturnIntent, type ApiResponse, type GoogleOAuthOrigin } from '@lms/types';
import { internalHeaders } from '@lms/nestjs-common';
import { PrismaService } from '../prisma/prisma.service';
import { generateTokenPair, verifyToken } from '../lib/jwt';
import { setSession, deleteSession, markRefreshTokenRotated, wasRefreshTokenRotated } from '../lib/redis';
import { getEnv } from '../lib/env';
import { writeAuditLog } from '../lib/audit';
import { lockUserSessions, updatePasswordAndRevokeSessions } from './session-security';
import { isAdminEmailAllowed } from './admin-email-allowlist';
import { withRetry } from '@lms/db-prisma';
import { randomBytes, createHash } from 'node:crypto';
import {
  createGoogleAuthorizationRequest,
  hashOAuthSecret,
  verifyGoogleIdToken,
} from './google-oauth.js';
import { EmailVerificationService } from './email-verification.service';
import { authException } from './auth-errors';
import { reserveLoginAttempt, clearLoginFailures, consumeEmailActionBudget, recordLoginFailure } from './auth-rate-limit';

// ─── Schemas ────────────────────────────────────────────────────────────────────

const loginSchema = z.object({
  email: z.string().trim().toLowerCase().email('Email khong hop le'),
  password: z.string().min(1, 'Vui long nhap mat khau'),
  rememberMe: z.boolean().default(false),
});

const refreshSchema = z.object({
  refreshToken: z.string().min(1, 'Refresh token la bat buoc'),
});

const forgotPasswordSchema = z.object({
  email: z.string().trim().toLowerCase().email('Email không hợp lệ'),
});

const newPasswordSchema = z.string().min(15, 'Password must be at least 15 characters').refine(
  (value) => Buffer.byteLength(value, 'utf8') <= 72,
  'Password must be no more than 72 UTF-8 bytes',
);
const changePasswordSchema = z.object({ currentPassword: z.string().min(1), newPassword: newPasswordSchema });
const reauthenticateSchema = z.object({ currentPassword: z.string().min(1) });

const avatarSchema = z.object({
  avatarUrl: z.string().trim().url().max(2_000).refine((value) => ['http:', 'https:'].includes(new URL(value).protocol), 'Avatar URL must use http or https').nullable(),
});

const resetPasswordSchema = z.object({
  token: z.string().min(1, 'Reset token là bắt buộc'),
  newPassword: newPasswordSchema,
});

// ─── Constants ──────────────────────────────────────────────────────────────────

const BCRYPT_SALT_ROUNDS = 10;
const DUMMY_PASSWORD_HASH = '$2a$10$yI8zajOaBDef1PKSqi4LoOfD.U2NCZe.XjWaKFhOFqMrFumG5HJ9C';
function hashRefreshToken(rawToken: string): string {
  return hashOAuthSecret(rawToken);
}
const REFRESH_TOKEN_DAYS = 7;
const RESET_TOKEN_MINUTES = 15;
const OAUTH_STATE_MINUTES = 10;
const OAUTH_HANDOFF_MINUTES = 2;

type GoogleOAuthIntent = 'LOGIN' | 'LINK' | 'REAUTH';

type CurrentAuthSession = {
  userId: string;
  email: string;
  role: string;
  status: string;
  password: string;
  passwordSetAt: Date | null;
  emailVerifiedAt: Date | null;
  authVersion: number;
  sessionRevision: string;
};

type OAuthUser = {
  id: string;
  email: string;
  name: string;
  username: string | null;
  avatar: string | null;
  role: 'LEARNER' | 'CREATOR' | 'ADMIN' | 'STUDENT';
  status: string;
  authVersion: number;
};

@Injectable()
export class AuthService {
  constructor(private readonly prisma: PrismaService, private readonly emailVerification: EmailVerificationService) {}

  // ─── Register ─────────────────────────────────────────────────────────────────

  async register(body: any, traceId: string) {
    return this.emailVerification.register(body, traceId);
  }

  // ─── Login ────────────────────────────────────────────────────────────────────

  async login(body: any, traceId: string) {
    const parsed = loginSchema.safeParse(body);
    if (!parsed.success) {
      throw authException(HttpStatus.BAD_REQUEST, 'VALIDATION_ERROR', parsed.error.errors[0].message, traceId);
    }

    await reserveLoginAttempt(parsed.data.email, traceId);
    const matchingUsers = await this.findUsersByNormalizedEmail(parsed.data.email);
    const user = matchingUsers[0];

    const isPasswordValid = await bcrypt.compare(parsed.data.password, user?.password || DUMMY_PASSWORD_HASH);
    if (!user || matchingUsers.length > 1 || !isPasswordValid || user.status !== 'ACTIVE') {
      await recordLoginFailure(parsed.data.email, traceId);
      throw authException(HttpStatus.UNAUTHORIZED, 'INVALID_CREDENTIALS', 'Invalid email or password', traceId);
    }
    if (user.role === 'ADMIN' && !isAdminEmailAllowed(user.email)) throw this.adminEmailDenied(traceId);

    const env = getEnv();
    const issued = await withRetry(() => this.prisma.$transaction(async (tx) => {
      await lockUserSessions(tx, user.id);
      const currentUser = await tx.user.findUnique({
        where: { id: user.id },
        select: { id: true, email: true, password: true, name: true, username: true, avatar: true, role: true, status: true },
      });
      if (!currentUser) {
        throw authException(HttpStatus.UNAUTHORIZED, 'INVALID_CREDENTIALS', 'Invalid email or password', traceId);
      }
      if (currentUser.status !== 'ACTIVE' || currentUser.password !== user.password) {
        await recordLoginFailure(parsed.data.email, traceId);
        throw authException(HttpStatus.UNAUTHORIZED, 'INVALID_CREDENTIALS', 'Invalid email or password', traceId);
      }
      if (currentUser.role === 'ADMIN' && !isAdminEmailAllowed(currentUser.email)) throw this.adminEmailDenied(traceId);
      await clearLoginFailures(currentUser.email, traceId);

      const now = new Date();
      const persistence = parsed.data.rememberMe ? 'PERSISTENT' : 'SESSION';
      const refreshTokenExpiry = new Date(now.getTime() + (parsed.data.rememberMe ? REFRESH_TOKEN_DAYS * 24 * 60 * 60 : 24 * 60 * 60) * 1000);
      const refreshSeconds = Math.max(1, Math.floor((refreshTokenExpiry.getTime() - now.getTime()) / 1000));
      const tokens = generateTokenPair(
        { userId: currentUser.id, email: currentUser.email, role: currentUser.role }, env.JWT_SECRET, `${refreshSeconds}s`, `${refreshSeconds}s`,
      );
      await tx.user.update({ where: { id: currentUser.id }, data: { lastLoginAt: now } });
      await tx.refreshToken.create({
        data: { token: hashRefreshToken(tokens.refreshToken), userId: currentUser.id, expiresAt: refreshTokenExpiry, persistence },
      });
      return { user: currentUser, tokens, loginAt: now, persistence, expiresAt: refreshTokenExpiry, sessionSeconds: refreshSeconds };
    }));

    await setSession(issued.user.id, { email: issued.user.email, role: issued.user.role, loginAt: issued.loginAt.toISOString() }, issued.sessionSeconds);

    logger.info({ userId: issued.user.id }, 'User logged in successfully');

    return {
      success: true, code: 200, message: 'Đăng nhập thành công',
      data: {
        user: { id: issued.user.id, email: issued.user.email, name: issued.user.name, username: issued.user.username ?? null, avatar: issued.user.avatar, role: issued.user.role },
        accessToken: issued.tokens.accessToken, refreshToken: issued.tokens.refreshToken,
        session: { persistence: issued.persistence === 'PERSISTENT' ? 'persistent' : 'session', expiresAt: issued.expiresAt.toISOString() },
      },
      trace_id: traceId,
    } as ApiResponse<any>;
  }

  // ─── Refresh ──────────────────────────────────────────────────────────────────

  async refresh(body: any, traceId: string) {
    const parsed = refreshSchema.safeParse(body);
    if (!parsed.success) {
      throw authException(HttpStatus.BAD_REQUEST, 'VALIDATION_ERROR', parsed.error.errors[0].message, traceId);
    }

    const tokenHash = hashRefreshToken(parsed.data.refreshToken);
    // Tokens issued before the hash-at-rest rollout were stored verbatim.
    // Accept one such token during the transition and rotate it immediately;
    // all newly persisted tokens remain hashed.
    const storedToken = await this.prisma.refreshToken.findUnique({
      where: { token: tokenHash },
      include: { user: true },
    }) ?? await this.prisma.refreshToken.findUnique({
      where: { token: parsed.data.refreshToken },
      include: { user: true },
    });

    if (!storedToken) {
      const wasRotated = await wasRefreshTokenRotated(tokenHash);
      if (wasRotated === null) throw authException(HttpStatus.SERVICE_UNAVAILABLE, 'RATE_LIMITER_UNAVAILABLE', 'Authentication is temporarily unavailable', traceId);
      if (wasRotated) throw authException(HttpStatus.CONFLICT, 'SESSION_CONFLICT', 'Refresh token was rotated by another request', traceId);
      throw authException(HttpStatus.UNAUTHORIZED, 'SESSION_INVALID', 'Refresh token is invalid or revoked', traceId);
    }

    const env = getEnv();
    const payload = verifyToken(parsed.data.refreshToken, env.JWT_SECRET);

    if (!payload || payload.type !== 'refresh' || payload.userId !== storedToken.user.id) {
      await this.prisma.refreshToken.deleteMany({ where: { id: storedToken.id } });
      throw authException(HttpStatus.UNAUTHORIZED, 'SESSION_INVALID', 'Refresh token is invalid or expired', traceId);
    }

    const now = new Date();

    const rotated = await this.prisma.$transaction(async (tx) => {
      await lockUserSessions(tx, storedToken.user.id);
      const currentUser = await tx.user.findUnique({
        where: { id: storedToken.user.id },
        select: { id: true, email: true, role: true, status: true },
      });
      if (!currentUser || currentUser.status !== 'ACTIVE') {
        await tx.refreshToken.deleteMany({ where: { userId: storedToken.user.id } });
        return { kind: 'RESTRICTED' as const, status: currentUser?.status ?? 'DELETED', adminEmailDenied: false };
      }
      const now = new Date();
      if (storedToken.expiresAt <= now) {
        await tx.refreshToken.deleteMany({ where: { id: storedToken.id, token: storedToken.token } });
        return { kind: 'EXPIRED' as const };
      }

      if (currentUser.role === 'ADMIN' && !isAdminEmailAllowed(currentUser.email)) {
        await tx.refreshToken.deleteMany({ where: { userId: storedToken.user.id } });
        return { kind: 'RESTRICTED' as const, status: currentUser.status, adminEmailDenied: true };
      }

      const deleted = await tx.refreshToken.deleteMany({ where: { id: storedToken.id, token: storedToken.token } });
      if (deleted.count === 0) return { kind: 'ALREADY_ROTATED' as const };

      const refreshTokenExpiry = storedToken.expiresAt;
      const remainingSeconds = Math.max(1, Math.floor((refreshTokenExpiry.getTime() - now.getTime()) / 1000));
      if (!await markRefreshTokenRotated(tokenHash, remainingSeconds)) {
        throw authException(HttpStatus.SERVICE_UNAVAILABLE, 'RATE_LIMITER_UNAVAILABLE', 'Authentication is temporarily unavailable', traceId);
      }
      const persistence = storedToken.persistence ?? 'SESSION';
      const nextTokens = generateTokenPair(
        { userId: currentUser.id, email: currentUser.email, role: currentUser.role },
        env.JWT_SECRET,
        `${remainingSeconds}s`,
        `${remainingSeconds}s`,
      );

      // Rotation must not silently turn a session-only login into a persistent
      // session. Retain the expiry chosen at login.
      await tx.refreshToken.create({
        data: { token: hashRefreshToken(nextTokens.refreshToken), userId: currentUser.id, expiresAt: refreshTokenExpiry, persistence },
      });

      return { kind: 'ROTATED' as const, tokens: nextTokens, user: currentUser, persistence, expiresAt: refreshTokenExpiry };
    });

    if (rotated.kind === 'RESTRICTED') {
      await deleteSession(storedToken.user.id);
      if (rotated.adminEmailDenied) throw this.adminEmailDenied(traceId);
      throw authException(HttpStatus.FORBIDDEN, 'ACCOUNT_INACTIVE', 'Account is not active', traceId);
      return;
    }
    if (rotated.kind === 'EXPIRED') {
      throw authException(HttpStatus.UNAUTHORIZED, 'SESSION_INVALID', 'Refresh token has expired', traceId);
    }
    if (rotated.kind === 'ALREADY_ROTATED') {
      throw authException(HttpStatus.CONFLICT, 'SESSION_CONFLICT', 'Refresh token was rotated by another request', traceId);
    }

    const remainingSessionSeconds = Math.max(1, Math.floor((storedToken.expiresAt.getTime() - now.getTime()) / 1000));
    await setSession(rotated.user.id, {
      email: rotated.user.email, role: rotated.user.role, refreshedAt: new Date().toISOString(),
    }, remainingSessionSeconds);

    logger.info({ userId: rotated.user.id }, 'Token refreshed successfully');

    return {
      success: true, code: 200, message: 'Token refreshed successfully',
      data: {
        accessToken: rotated.tokens.accessToken,
        refreshToken: rotated.tokens.refreshToken,
        session: { persistence: rotated.persistence === 'PERSISTENT' ? 'persistent' : 'session', expiresAt: rotated.expiresAt.toISOString() },
      },
      trace_id: traceId,
    } as ApiResponse<any>;
  }

  // ─── Logout ───────────────────────────────────────────────────────────────────

  async logout(req: Request, traceId: string) {
    const authorization = req.headers.authorization;
    const token = authorization?.startsWith('Bearer ') ? authorization.slice(7) : '';
    const payload = token ? verifyToken(token, getEnv().JWT_SECRET) : null;
    const request = req as Request & { userId?: string };
    const actorId = request.userId || String(req.headers['x-user-id'] || '');
    if (!payload || payload.type !== 'access' || !actorId || payload.userId !== actorId) {
      throw authException(401, 'SESSION_INVALID', 'Session is invalid or expired', traceId);
    }

    await this.prisma.$transaction(async (tx) => {
      await lockUserSessions(tx, payload.userId);
      const user = await tx.user.findUnique({ where: { id: payload.userId }, select: { id: true } });
      if (user) await tx.user.update({ where: { id: user.id }, data: { authVersion: { increment: 1 } } });
      await tx.refreshToken.deleteMany({ where: { userId: payload.userId } });
      await tx.passwordResetToken.updateMany({ where: { userId: payload.userId, usedAt: null }, data: { usedAt: new Date() } });
      await tx.authChallenge.updateMany({ where: { userId: payload.userId, consumedAt: null }, data: { consumedAt: new Date() } });
      await tx.googleOAuthState.updateMany({ where: { userId: payload.userId, consumedAt: null }, data: { consumedAt: new Date() } });
      await tx.googleOAuthHandoff.updateMany({ where: { userId: payload.userId, consumedAt: null }, data: { consumedAt: new Date() } });
    });
    await deleteSession(payload.userId);

    logger.info({ userId: payload.userId }, 'User logged out successfully');
    return {
      success: true, code: 200, message: 'Logout successful', data: null, trace_id: traceId,
    } as ApiResponse<null>;
  }
  async getSession(req: Request, traceId: string) {
    const authHeader = req.headers.authorization;
    const token = authHeader?.startsWith('Bearer ') ? authHeader.slice(7) : '';
    const payload = token ? verifyToken(token, getEnv().JWT_SECRET) : null;
    const actorId = (req as Request & { userId?: string }).userId || String(req.headers['x-user-id'] || '');
    if (!payload || payload.type !== 'access' || payload.userId !== actorId) {
      throw authException(HttpStatus.UNAUTHORIZED, 'SESSION_INVALID', 'Session is invalid or expired', traceId);
    }

    const user = await this.prisma.user.findUnique({
      where: { id: payload.userId },
      select: { id: true, email: true, name: true, username: true, avatar: true, role: true, status: true },
    });
    if (!user) throw authException(HttpStatus.UNAUTHORIZED, 'SESSION_INVALID', 'Session is invalid or expired', traceId);
    this.assertActiveAccount(user.status, traceId);
    this.assertAdminEmailAllowed(user.role, user.email, traceId);

    return {
      success: true,
      code: 200,
      message: 'Session verified',
      data: {
        user: { id: user.id, email: user.email, name: user.name, username: user.username, avatar: user.avatar, role: user.role },
        sessionRevision: createHash('sha256').update(token).digest('hex'),
      },
      trace_id: traceId,
    } as ApiResponse<any>;
  }

  async getSecurityState(userId: string, traceId: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { id: true, status: true, emailVerifiedAt: true, legacyAuthAllowed: true, passwordSetAt: true },
    });
    if (!user) throw authException(HttpStatus.UNAUTHORIZED, 'SESSION_INVALID', 'Account is unavailable', traceId);
    this.assertActiveAccount(user.status, traceId);
    const googleIdentity = await this.prisma.googleOAuthIdentity.findUnique({
      where: { provider_userId: { provider: 'GOOGLE', userId } },
      select: { id: true },
    });
    return {
      success: true,
      code: 200,
      message: 'Authentication security state fetched',
      data: {
        emailVerifiedAt: user.emailVerifiedAt?.toISOString() ?? null,
        legacyAuthAllowed: user.legacyAuthAllowed,
        hasPassword: user.passwordSetAt !== null,
        googleLinked: Boolean(googleIdentity),
      },
      trace_id: traceId,
    } as ApiResponse<any>;
  }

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
    }, traceId);
  }

  async verifyEmail(body: any, req: Request, traceId: string) {
    const session = await this.optionalCurrentSession(req, traceId);
    return this.emailVerification.verifyEmail({
      challengeTicket: typeof body?.challengeTicket === 'string' ? body.challengeTicket : '',
      code: typeof body?.code === 'string' ? body.code : '',
      binding: session ? { userId: session.userId, sessionRevision: session.sessionRevision } : undefined,
      traceId,
    });
  }

  async resendEmail(body: any, req: Request, traceId: string) {
    const session = await this.optionalCurrentSession(req, traceId);
    return this.emailVerification.resendEmail({
      challengeTicket: typeof body?.challengeTicket === 'string' ? body.challengeTicket : '',
      binding: session ? { userId: session.userId, sessionRevision: session.sessionRevision } : undefined,
      traceId,
    });
  }

  // ─── Become Educator ──────────────────────────────────────────────────────────

  async becomeEducator(_req: Request, traceId: string): Promise<never> {
    throw authException(HttpStatus.FORBIDDEN, 'PERMISSION_DENIED', 'Instructor role requires an approved instructor request or a documented admin override', traceId);
  }

  async updateAvatar(req: Request, body: { avatarUrl?: string | null }, traceId: string) {
    const parsed = avatarSchema.safeParse({ avatarUrl: body?.avatarUrl ?? null });
    if (!parsed.success) {
      throw authException(HttpStatus.BAD_REQUEST, 'VALIDATION_ERROR', parsed.error.issues[0]?.message || 'Invalid avatar URL', traceId);
    }

    const userId = (req as Request & { userId?: string }).userId || String(req.headers['x-user-id'] || '');
    if (!userId) {
      throw authException(HttpStatus.UNAUTHORIZED, 'AUTHENTICATION_REQUIRED', 'User identity is required', traceId);
    }

    const user = await this.prisma.user.update({
      where: { id: userId },
      data: { avatar: parsed.data.avatarUrl || null },
      select: { id: true, email: true, name: true, username: true, avatar: true, role: true },
    });

    return {
      success: true,
      code: 200,
      message: parsed.data.avatarUrl ? 'Avatar updated successfully' : 'Avatar removed successfully',
      data: { user },
      trace_id: traceId,
    } as ApiResponse<{ user: typeof user }>;
  }

  // ─── Password Recovery ────────────────────────────────────────────────────────

  async requestPasswordReset(body: any, traceId: string) {
    const parsed = forgotPasswordSchema.safeParse(body);
    if (!parsed.success) throw authException(400, 'VALIDATION_ERROR', parsed.error.issues[0]?.message || 'Invalid email', traceId);

    const email = parsed.data.email;
    await consumeEmailActionBudget(email, traceId);
    const matches = await this.findUsersByNormalizedEmail(email);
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
    await this.issuePasswordReset(session.userId, 'PASSWORD_SETUP', traceId);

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

  private async issuePasswordReset(userId: string, purpose: 'PASSWORD_RESET' | 'PASSWORD_SETUP', traceId: string): Promise<void> {
    const rawToken = randomBytes(32).toString('hex');
    const tokenHash = createHash('sha256').update(rawToken).digest('hex');
    const expiresAt = new Date(Date.now() + RESET_TOKEN_MINUTES * 60_000);
    const result = await withRetry(() => this.prisma.$transaction(async (tx) => {
      await lockUserSessions(tx, userId);
      const user = await tx.user.findUnique({
        where: { id: userId },
        select: { id: true, email: true, role: true, status: true, passwordSetAt: true },
      });
      if (!user || user.status !== 'ACTIVE' || (purpose === 'PASSWORD_SETUP' && user.passwordSetAt !== null)) return null;
      await tx.passwordResetToken.updateMany({
        where: { userId, usedAt: null },
        data: { usedAt: new Date() },
      });
      const record = await tx.passwordResetToken.create({
        data: { tokenHash, userId, purpose, expiresAt },
        select: { id: true },
      });
      return { id: record.id, email: user.email };
    }));
    if (!result) return;

    // shortcut: reset email dispatch is process-local; pending token is durable and can be reissued after restart.
    setImmediate(() => { void this.sendPasswordResetEmail({ recordId: result.id, email: result.email, token: rawToken, purpose, traceId }); });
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
  async startGoogleAuthorization(params: {
    intent: GoogleOAuthIntent;
    origin?: unknown;
    userId?: string;
    returnTo?: string;
    rememberMe?: boolean;
    authVersion?: number;
    sessionRevision?: string;
    reauthChallengeId?: string;
    traceId: string;
  }): Promise<{ authorizationUrl: string; codeVerifier: string; pkceCookieName: string }> {
    const config = this.getGoogleOAuthConfig(params.traceId);
    if (params.intent !== 'LOGIN') {
      if (!params.userId || !Number.isInteger(params.authVersion) || !params.sessionRevision) {
        throw authException(401, 'AUTHENTICATION_REQUIRED', 'Authentication is required', params.traceId);
      }
      const user = await this.prisma.user.findUnique({ where: { id: params.userId } }) as OAuthUser | null;
      if (!user) throw authException(401, 'SESSION_INVALID', 'Account is unavailable', params.traceId);
      this.assertActiveAccount(user.status, params.traceId);
      this.assertAdminEmailAllowed(user.role, user.email, params.traceId);
      if (params.intent === 'LINK' && !params.reauthChallengeId) {
        throw authException(401, 'REAUTHENTICATION_INVALID_OR_EXPIRED', 'Recent authentication is required', params.traceId);
      }
    }

    const request = createGoogleAuthorizationRequest({
      clientId: config.clientId,
      redirectUrl: config.redirectUrl,
    });
    const pkceCookieName = googleOAuthPkceCookieName(request.state);
    if (!pkceCookieName) throw this.oauthException(500, 'Google authorization state is invalid', params.traceId);
    const expiresAt = new Date(Date.now() + OAUTH_STATE_MINUTES * 60_000);
    const persistence = params.rememberMe === true ? 'PERSISTENT' : 'SESSION';
    const sessionExpiresAt = params.intent === 'LOGIN'
      ? new Date(Date.now() + (persistence === 'PERSISTENT' ? REFRESH_TOKEN_DAYS : 1) * 24 * 60 * 60 * 1000)
      : null;
    await this.prisma.googleOAuthState.create({
      data: {
        stateHash: hashOAuthSecret(request.state),
        nonceHash: hashOAuthSecret(request.nonce),
        codeVerifierHash: hashOAuthSecret(request.codeVerifier),
        intent: params.intent,
        origin: params.intent === 'LOGIN' ? normalizeGoogleOAuthOrigin(params.origin) : 'LOGIN',
        userId: params.intent === 'LOGIN' ? null : params.userId,
        returnTo: this.safeOAuthReturnTo(params.returnTo),
        rememberMe: params.intent === 'LOGIN' && persistence === 'PERSISTENT',
        sessionExpiresAt,
        authVersion: params.intent === 'LOGIN' ? null : params.authVersion,
        sessionRevision: params.intent === 'LOGIN' ? null : params.sessionRevision,
        reauthChallengeId: params.intent === 'LINK' ? params.reauthChallengeId : null,
        expiresAt,
      },
    });

    logger.info({ event: 'auth.google.authorization_started', intent: params.intent, userId: params.userId, traceId: params.traceId }, 'auth.google.authorization_started');
    return { authorizationUrl: request.authorizationUrl, codeVerifier: request.codeVerifier, pkceCookieName };
  }

  rejectLegacyGoogleLink(traceId: string): never {
    throw authException(405, 'PERMISSION_DENIED', 'Use a recent reauthentication before linking Google', traceId);
  }

  async startGoogleLink(req: Request, body: unknown, traceId: string) {
    this.assertTrustedBrowserOrigin(req, traceId);
    const parsed = z.object({ reauthTicket: z.string().min(32).max(128), returnTo: z.string().max(2000).optional() }).safeParse(body);
    if (!parsed.success) throw authException(401, 'REAUTHENTICATION_INVALID_OR_EXPIRED', 'Recent authentication is required', traceId);
    const session = await this.requireCurrentSession(req, traceId);
    const ticketHash = createHash('sha256').update(parsed.data.reauthTicket).digest('hex');
    const now = new Date();
    const proof = await this.prisma.$transaction(async (tx) => {
      await lockUserSessions(tx, session.userId);
      const user = await tx.user.findUnique({
        where: { id: session.userId },
        select: { id: true, status: true, authVersion: true, email: true, role: true },
      });
      const challenge = await tx.authChallenge.findUnique({ where: { ticketHash } });
      if (!user || user.status !== 'ACTIVE' || user.authVersion !== session.authVersion || !challenge
        || challenge.purpose !== 'REAUTH' || challenge.userId !== session.userId
        || challenge.authVersion !== session.authVersion || challenge.sessionRevision !== session.sessionRevision
        || challenge.consumedAt || challenge.expiresAt <= now) return null;
      const claimed = await tx.authChallenge.updateMany({
        where: {
          id: challenge.id, purpose: 'REAUTH', userId: session.userId,
          authVersion: session.authVersion, sessionRevision: session.sessionRevision,
          consumedAt: null, expiresAt: { gt: now },
        },
        data: { consumedAt: now },
      });
      return claimed.count === 1 ? { challengeId: challenge.id } : null;
    });
    if (!proof) throw authException(401, 'REAUTHENTICATION_INVALID_OR_EXPIRED', 'Recent authentication is invalid or expired', traceId);

    const start = await this.startGoogleAuthorization({
      intent: 'LINK', userId: session.userId, returnTo: parsed.data.returnTo,
      authVersion: session.authVersion, sessionRevision: session.sessionRevision,
      reauthChallengeId: proof.challengeId, traceId,
    });
    return {
      success: true, code: 200, message: 'Google linking started',
      data: start, trace_id: traceId,
    } as ApiResponse<typeof start>;
  }

  async startGoogleReauthentication(req: Request, body: unknown, traceId: string) {
    this.assertTrustedBrowserOrigin(req, traceId);
    const parsed = z.object({ returnTo: z.string().max(2000).optional() }).safeParse(body || {});
    if (!parsed.success) throw authException(400, 'VALIDATION_ERROR', 'Invalid return destination', traceId);
    const session = await this.requireCurrentSession(req, traceId);
    const identity = await this.prisma.googleOAuthIdentity.findUnique({
      where: { provider_userId: { provider: 'GOOGLE', userId: session.userId } },
      select: { id: true },
    });
    if (!identity) throw authException(409, 'GOOGLE_LINK_CONFLICT', 'A linked Google account is required', traceId);
    const start = await this.startGoogleAuthorization({
      intent: 'REAUTH', userId: session.userId, returnTo: parsed.data.returnTo,
      authVersion: session.authVersion, sessionRevision: session.sessionRevision, traceId,
    });
    return {
      success: true, code: 200, message: 'Google reauthentication started',
      data: start, trace_id: traceId,
    } as ApiResponse<typeof start>;
  }

  async completeGoogleCallback(params: {
    code: string;
    state: string;
    codeVerifier: string;
    traceId: string;
  }): Promise<{ redirectUrl: string }> {
    const config = this.getGoogleOAuthConfig(params.traceId);
    const pkceCookieName = googleOAuthPkceCookieName(params.state);
    if (!pkceCookieName) throw this.oauthException(400, 'Google authorization state is invalid', params.traceId);
    const stateHash = hashOAuthSecret(params.state);
    const savedState = await this.prisma.googleOAuthState.findUnique({ where: { stateHash } });
    const now = new Date();
    if (!savedState || savedState.consumedAt || savedState.expiresAt <= now) {
      throw this.oauthException(400, 'Google authorization state is invalid or expired', params.traceId);
    }

    const consumed = await this.prisma.googleOAuthState.updateMany({
      where: { id: savedState.id, consumedAt: null, expiresAt: { gt: now } },
      data: { consumedAt: now },
    });
    if (consumed.count !== 1) {
      throw this.oauthException(409, 'Google authorization state was already used', params.traceId);
    }
    if (hashOAuthSecret(params.codeVerifier) !== savedState.codeVerifierHash) {
      throw this.oauthException(400, 'Google authorization verifier is invalid', params.traceId);
    }

    const idToken = await this.exchangeGoogleCode({
      code: params.code,
      codeVerifier: params.codeVerifier,
      clientId: config.clientId,
      clientSecret: config.clientSecret,
      redirectUrl: config.redirectUrl,
      traceId: params.traceId,
    });
    const claims = await verifyGoogleIdToken(idToken, {
      clientId: config.clientId,
      expectedNonceHash: savedState.nonceHash,
    });

    if (savedState.intent === 'LINK' || savedState.intent === 'REAUTH') {
      return this.completeGoogleBoundCallback({ savedState, claims, pkceCookieName, traceId: params.traceId });
    }

    const resolveIdentity = () => this.prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${claims.email.trim().toLowerCase()}, 0))`;
      const existingIdentity = await tx.googleOAuthIdentity.findUnique({
        where: { provider_providerSubject: { provider: 'GOOGLE', providerSubject: claims.sub } },
      });

      if (existingIdentity) {
        const identityUser = await tx.user.findUnique({ where: { id: existingIdentity.userId } }) as OAuthUser | null;
        if (!identityUser) throw this.oauthException(404, 'Linked user not found', params.traceId);
        this.assertActiveAccount(identityUser.status, params.traceId);
        this.assertAdminEmailAllowed(identityUser.role, identityUser.email, params.traceId);
        if (claims.emailVerified && identityUser.email.toLowerCase() === claims.email.toLowerCase()) {
          await tx.user.update({ where: { id: identityUser.id, emailVerifiedAt: null }, data: { emailVerifiedAt: new Date() } });
        }
        return { kind: 'USER' as const, user: identityUser };
      }

      const emailOwners = await this.findUsersByNormalizedEmail(claims.email, tx);
      if (emailOwners.length > 0) return { kind: 'EXISTING_ACCOUNT' as const };
      const creatorInvitation = await tx.creatorAccessRequest.findUnique({ where: { email: claims.email } });
      if (creatorInvitation?.status === 'APPROVED' && !creatorInvitation.invitationUsedAt
        && creatorInvitation.invitationExpiresAt && creatorInvitation.invitationExpiresAt > new Date()) {
        return { kind: 'CREATOR_INVITATION' as const };
      }

      const created = await tx.user.create({
        data: {
          email: claims.email,
          password: await bcrypt.hash(randomBytes(32).toString('hex'), BCRYPT_SALT_ROUNDS),
          name: claims.name?.trim().slice(0, 200) || claims.email.split('@')[0] || 'Google user',
          username: await this.generateUniqueUsername(claims.email),
          role: 'LEARNER',
          sourceType: 'GOOGLE',
          emailVerifiedAt: claims.emailVerified ? new Date() : null,
          passwordSetAt: null,
          legacyAuthAllowed: false,
          lastLoginAt: new Date(),
        },
      }) as OAuthUser;
      await tx.googleOAuthIdentity.create({
        data: { provider: 'GOOGLE', providerSubject: claims.sub, userId: created.id, email: claims.email },
      });
      return { kind: 'USER' as const, user: created };
    });

    let resolution: Awaited<ReturnType<typeof resolveIdentity>> | undefined;
    for (let attempt = 0; attempt < 2; attempt += 1) {
      try {
        resolution = await resolveIdentity();
        break;
      } catch (error) {
        if (!this.isUniqueConstraintError(error) || attempt === 1) throw error;
      }
    }
    if (!resolution) throw new Error('Google identity resolution did not complete');
    const safeReturnTo = normalizeReturnIntent(savedState.returnTo);

    if (resolution.kind === 'EXISTING_ACCOUNT') {
      const url = new URL('/login', getEnv().WEB_APP_URL);
      url.searchParams.set('oauthError', 'existing_account_required');
      if (savedState.returnTo) url.searchParams.set('returnTo', savedState.returnTo);
      return { redirectUrl: url.toString() };
    }
    if (resolution.kind === 'CREATOR_INVITATION') {
      const url = new URL('/register/creator', getEnv().WEB_APP_URL);
      url.searchParams.set('oauthError', 'creator_invitation_required');
      return { redirectUrl: url.toString() };
    }
    const user = resolution.user;

    const handoff = randomBytes(32).toString('base64url');
    const persistence = savedState.rememberMe ? 'PERSISTENT' : 'SESSION';
    const sessionExpiresAt = savedState.sessionExpiresAt || new Date(Date.now() + (persistence === 'PERSISTENT' ? REFRESH_TOKEN_DAYS : 1) * 24 * 60 * 60 * 1000);
    const created = await this.prisma.$transaction(async (tx) => {
      await lockUserSessions(tx, user.id);
      const currentUser = await tx.user.findUnique({
        where: { id: user.id },
        select: { id: true, email: true, role: true, status: true, authVersion: true },
      });
      if (!currentUser || currentUser.status !== 'ACTIVE' || currentUser.authVersion !== user.authVersion) return false;
      this.assertAdminEmailAllowed(currentUser.role, currentUser.email, params.traceId);
      await tx.googleOAuthHandoff.create({
        data: {
          codeHash: hashOAuthSecret(handoff),
          intent: 'LOGIN',
          userId: currentUser.id,
          returnTo: safeReturnTo,
          rememberMe: persistence === 'PERSISTENT',
          sessionExpiresAt,
          authVersion: currentUser.authVersion,
          expiresAt: new Date(Date.now() + OAUTH_HANDOFF_MINUTES * 60_000),
        },
      });
      return true;
    });
    if (!created) throw authException(401, 'ACCOUNT_CHANGED', 'Account changed during Google authentication', params.traceId);

    logger.info({ event: 'auth.google.callback_completed', userId: user.id, traceId: params.traceId }, 'auth.google.callback_completed');
    return {
        redirectUrl: this.webOAuthUrl('/auth/google/callback', {
          handoff,
          oauthCookieName: pkceCookieName,
          ...(savedState.intent === 'LOGIN' ? { oauthOrigin: normalizeGoogleOAuthOrigin(savedState.origin) } : {}),
          ...(safeReturnTo ? { returnTo: safeReturnTo } : {}),
        }),
    };
  }

  async exchangeGoogleHandoff(params: {
    handoff: string;
    req: Request;
    traceId: string;
  }): Promise<ApiResponse<any>> {
    const handoff = await this.prisma.googleOAuthHandoff.findUnique({
      where: { codeHash: hashOAuthSecret(params.handoff) },
    });
    const now = new Date();
    if (!handoff || handoff.consumedAt || handoff.expiresAt <= now) {
      throw authException(400, 'OAUTH_INVALID_OR_EXPIRED', 'Google sign-in handoff is invalid or expired', params.traceId);
    }
    if (handoff.authVersion === null || !Number.isInteger(handoff.authVersion) || handoff.authVersion < 0) {
      // Cutover invalidates pre-snapshot in-flight Google handoffs. Account and
      // refresh-token compatibility are handled separately; anonymous OAuth
      // proof must never be allowed to recreate a session after reset/logout.
      throw authException(400, 'OAUTH_INVALID_OR_EXPIRED', 'Google sign-in handoff is invalid or expired', params.traceId);
    }

    const boundIntent = handoff.intent === 'LINK' || handoff.intent === 'REAUTH';
    const currentSession = boundIntent ? await this.requireCurrentSession(params.req, params.traceId) : undefined;
    if (currentSession && (currentSession.userId !== handoff.userId
      || currentSession.authVersion !== handoff.authVersion
      || currentSession.sessionRevision !== handoff.sessionRevision)) {
      throw authException(401, 'ACCOUNT_CHANGED', 'Session changed during Google authentication', params.traceId);
    }

    const result = await this.prisma.$transaction(async (tx) => {
      await lockUserSessions(tx, handoff.userId);
      const claimed = await tx.googleOAuthHandoff.updateMany({
        where: { id: handoff.id, consumedAt: null, expiresAt: { gt: now } },
        data: { consumedAt: now },
      });
      if (claimed.count !== 1) {
        throw authException(409, 'SESSION_CONFLICT', 'Google sign-in handoff was already used', params.traceId);
      }

      const user = await tx.user.findUnique({
        where: { id: handoff.userId },
        select: { id: true, email: true, name: true, username: true, avatar: true, role: true, status: true, authVersion: true },
      }) as (OAuthUser & { authVersion: number }) | null;
      if (!user) throw authException(401, 'SESSION_INVALID', 'Account is unavailable', params.traceId);
      this.assertActiveAccount(user.status, params.traceId);
      this.assertAdminEmailAllowed(user.role, user.email, params.traceId);
      if (user.authVersion !== handoff.authVersion) {
        throw authException(401, 'ACCOUNT_CHANGED', 'Account changed during Google authentication', params.traceId);
      }

      if (handoff.intent === 'LINK') {
        if (!currentSession || !handoff.providerSubject || !handoff.reauthChallengeId) {
          throw authException(401, 'REAUTHENTICATION_INVALID_OR_EXPIRED', 'Recent authentication is required', params.traceId);
        }
        const challenge = await tx.authChallenge.findUnique({ where: { id: handoff.reauthChallengeId } });
        if (!challenge || challenge.purpose !== 'REAUTH' || challenge.consumedAt === null
          || challenge.userId !== user.id || challenge.authVersion !== user.authVersion
          || challenge.sessionRevision !== currentSession.sessionRevision) {
          throw authException(401, 'REAUTHENTICATION_INVALID_OR_EXPIRED', 'Recent authentication is invalid or expired', params.traceId);
        }
        const identity = await tx.googleOAuthIdentity.findUnique({
          where: { provider_providerSubject: { provider: 'GOOGLE', providerSubject: handoff.providerSubject } },
        });
        if (identity && identity.userId !== user.id) return { kind: 'LINK_CONFLICT' as const };
        if (!identity) {
          const emailOwners = await this.findUsersByNormalizedEmail(handoff.providerEmail || '', tx);
          if (emailOwners.length > 1 || (emailOwners.length === 1 && emailOwners[0]?.id !== user.id)) {
            return { kind: 'LINK_CONFLICT' as const };
          }
          await tx.googleOAuthIdentity.create({
            data: { provider: 'GOOGLE', providerSubject: handoff.providerSubject, userId: user.id, email: handoff.providerEmail || user.email },
          });
        }
        if (handoff.providerEmail?.toLowerCase() === user.email.toLowerCase()) {
          await tx.user.update({ where: { id: user.id, emailVerifiedAt: null }, data: { emailVerifiedAt: now } });
        }
        return { kind: 'LINKED' as const, user };
      }

      if (handoff.intent === 'REAUTH') {
        if (!currentSession || !handoff.providerSubject) {
          throw authException(401, 'REAUTHENTICATION_INVALID_OR_EXPIRED', 'Recent authentication is required', params.traceId);
        }
        const identity = await tx.googleOAuthIdentity.findUnique({
          where: { provider_providerSubject: { provider: 'GOOGLE', providerSubject: handoff.providerSubject } },
        });
        if (!identity || identity.userId !== user.id) {
          throw authException(401, 'REAUTHENTICATION_INVALID_OR_EXPIRED', 'Google account is no longer linked', params.traceId);
        }
        const reauthTicket = randomBytes(32).toString('base64url');
        const expiresAt = new Date(now.getTime() + 5 * 60_000);
        await tx.authChallenge.create({
          data: {
            ticketHash: createHash('sha256').update(reauthTicket).digest('hex'),
            purpose: 'REAUTH', email: user.email, userId: user.id,
            authVersion: user.authVersion, sessionRevision: currentSession.sessionRevision,
            expiresAt,
          },
        });
        return { kind: 'REAUTHENTICATED' as const, reauthTicket, expiresAt };
      }

      const persistence = handoff.rememberMe ? 'PERSISTENT' : 'SESSION';
      const sessionExpiresAt = handoff.sessionExpiresAt || new Date(now.getTime() + (persistence === 'PERSISTENT' ? REFRESH_TOKEN_DAYS : 1) * 24 * 60 * 60 * 1000);
      if (sessionExpiresAt <= now) throw authException(401, 'OAUTH_INVALID_OR_EXPIRED', 'Google session handoff has expired', params.traceId);
      const refreshSeconds = Math.max(1, Math.floor((sessionExpiresAt.getTime() - now.getTime()) / 1000));
      const tokens = generateTokenPair(
        { userId: user.id, email: user.email, role: user.role }, getEnv().JWT_SECRET, `${refreshSeconds}s`, `${refreshSeconds}s`,
      );
      await tx.refreshToken.create({
        data: { token: hashRefreshToken(tokens.refreshToken), userId: user.id, expiresAt: sessionExpiresAt, persistence },
      });
      await tx.user.update({ where: { id: user.id }, data: { lastLoginAt: now } });
      return { kind: 'LOGIN' as const, user, tokens, persistence, sessionExpiresAt };
    }).catch((error: unknown) => {
      if (handoff.intent === 'LINK' && this.isUniqueConstraintError(error)) {
        throw authException(409, 'GOOGLE_LINK_CONFLICT', 'Google account is already connected to another account', params.traceId);
      }
      throw error;
    });

    if (result.kind === 'LINK_CONFLICT') {
      throw authException(409, 'GOOGLE_LINK_CONFLICT', 'Google account is already connected to another account', params.traceId);
    }
    if (result.kind === 'LINKED') {
      return {
        success: true, code: 200, message: 'Google account linked',
        data: { linked: true, returnTo: handoff.returnTo ?? '/profile?tab=security' }, trace_id: params.traceId,
      };
    }
    if (result.kind === 'REAUTHENTICATED') {
      return {
        success: true, code: 200, message: 'Google reauthentication completed',
        data: { reauthTicket: result.reauthTicket, expiresAt: result.expiresAt.toISOString() }, trace_id: params.traceId,
      };
    }

    await setSession(result.user.id, { email: result.user.email, role: result.user.role, loginAt: now.toISOString() }, Math.max(1, Math.floor((result.sessionExpiresAt.getTime() - now.getTime()) / 1000)));
    return {
      success: true,
      code: 200,
      message: 'Google sign-in successful',
      data: {
        user: {
          id: result.user.id,
          email: result.user.email,
          name: result.user.name,
          username: result.user.username,
          avatar: result.user.avatar,
          role: result.user.role,
        },
        accessToken: result.tokens.accessToken,
        refreshToken: result.tokens.refreshToken,
        session: { persistence: result.persistence === 'PERSISTENT' ? 'persistent' : 'session', expiresAt: result.sessionExpiresAt.toISOString() },
        returnTo: handoff.returnTo ?? null,
      },
      trace_id: params.traceId,
    };
  }

  private async completeGoogleBoundCallback(params: {
    savedState: any;
    claims: { sub: string; email: string; emailVerified: boolean };
    pkceCookieName: string;
    traceId: string;
  }): Promise<{ redirectUrl: string }> {
    const { savedState, claims, pkceCookieName, traceId } = params;
    if (!savedState.userId || !Number.isInteger(savedState.authVersion) || !savedState.sessionRevision
      || (savedState.intent === 'LINK' && !savedState.reauthChallengeId)) {
      throw authException(400, 'OAUTH_INVALID_OR_EXPIRED', 'Google authorization state is invalid', traceId);
    }

    const handoff = randomBytes(32).toString('base64url');
    const now = new Date();
    const outcome = await this.prisma.$transaction(async (tx) => {
      await lockUserSessions(tx, savedState.userId);
      const user = await tx.user.findUnique({
        where: { id: savedState.userId },
        select: { id: true, email: true, role: true, status: true, authVersion: true },
      });
      if (!user || user.status !== 'ACTIVE' || user.authVersion !== savedState.authVersion) return 'ACCOUNT_CHANGED' as const;
      this.assertAdminEmailAllowed(user.role, user.email, traceId);

      const identity = await tx.googleOAuthIdentity.findUnique({
        where: { provider_providerSubject: { provider: 'GOOGLE', providerSubject: claims.sub } },
      });
      if (savedState.intent === 'REAUTH') {
        if (!identity || identity.userId !== user.id) return 'LINK_CONFLICT' as const;
      } else {
        const challenge = await tx.authChallenge.findUnique({ where: { id: savedState.reauthChallengeId } });
        if (!challenge || challenge.purpose !== 'REAUTH' || challenge.consumedAt === null || challenge.expiresAt <= now
          || challenge.userId !== user.id || challenge.authVersion !== user.authVersion
          || challenge.sessionRevision !== savedState.sessionRevision) return 'ACCOUNT_CHANGED' as const;
        if (identity && identity.userId !== user.id) return 'LINK_CONFLICT' as const;
        if (!identity) {
          const owners = await this.findUsersByNormalizedEmail(claims.email, tx);
          if (owners.length > 1 || (owners.length === 1 && owners[0]?.id !== user.id)) return 'LINK_CONFLICT' as const;
        }
      }

      await tx.googleOAuthHandoff.create({
        data: {
          codeHash: hashOAuthSecret(handoff),
          intent: savedState.intent,
          userId: user.id,
          returnTo: normalizeReturnIntent(savedState.returnTo),
          rememberMe: false,
          sessionExpiresAt: null,
          authVersion: user.authVersion,
          sessionRevision: savedState.sessionRevision,
          reauthChallengeId: savedState.reauthChallengeId,
          providerSubject: claims.sub,
          providerEmail: claims.email,
          expiresAt: new Date(Date.now() + OAUTH_HANDOFF_MINUTES * 60_000),
        },
      });
      return 'HANDOFF' as const;
    });

    if (outcome === 'LINK_CONFLICT') {
      return {
        redirectUrl: savedState.intent === 'LINK'
          ? this.googleOutcomeRedirect('google_link_conflict', savedState.returnTo || '/profile?tab=security')
          : this.googleOutcomeRedirect('google_reauth_failed', savedState.returnTo || '/profile?tab=security'),
      };
    }
    if (outcome !== 'HANDOFF') throw authException(401, 'ACCOUNT_CHANGED', 'Account changed during Google authentication', traceId);

    const returnTo = normalizeReturnIntent(savedState.returnTo) || '/profile?tab=security';
    return {
      redirectUrl: this.webOAuthUrl('/auth/google/callback', {
        handoff,
        oauthCookieName: pkceCookieName,
        ...(savedState.intent === 'LINK' ? { oauthLink: '1' } : { oauthReauth: '1' }),
        returnTo,
      }),
    };
  }

  googleOAuthCapabilities(traceId: string): ApiResponse<{ googleLoginEnabled: boolean; missingConfiguration: string[] }> {
    const env = getEnv();
    const required = ['GOOGLE_CLIENT_ID', 'GOOGLE_CLIENT_SECRET', 'GOOGLE_REDIRECT_URL', 'WEB_APP_URL'] as const;
    const missingConfiguration = required.filter((key) => !env[key]);
    return {
      success: true,
      code: 200,
      message: 'Google sign-in availability fetched',
      data: {
        googleLoginEnabled: missingConfiguration.length === 0,
        missingConfiguration: [...missingConfiguration],
      },
      trace_id: traceId,
    };
  }

  async googleCallbackFailureRedirect(
    reason: 'cancelled' | 'callback_failed',
    state?: string,
  ): Promise<string> {
    let returnTo: string | null = null;
    let intent: GoogleOAuthIntent | null = null;
    let origin: GoogleOAuthOrigin = 'LOGIN';
    if (state && state.length <= 256) {
      const stored = await this.prisma.googleOAuthState.findUnique({ where: { stateHash: hashOAuthSecret(state) } });
      if (stored && stored.expiresAt > new Date()) {
        intent = stored.intent;
        origin = normalizeGoogleOAuthOrigin(stored.origin);
        returnTo = normalizeReturnIntent(stored.returnTo);
      }
      const now = new Date();
      if (stored && !stored.consumedAt && stored.expiresAt > now) {
        const consumed = await this.prisma.googleOAuthState.updateMany({
          where: { id: stored.id, consumedAt: null, expiresAt: { gt: now } },
          data: { consumedAt: now },
        });
        if (consumed.count !== 1) returnTo = null;
      }
    }
    if (intent === 'LINK') {
      const destination = new URL(returnTo || '/profile?tab=security', getEnv().WEB_APP_URL);
      destination.searchParams.set('oauthError', reason === 'cancelled' ? 'google_link_cancelled' : 'google_link_failed');
      return destination.toString();
    }
    if (intent === 'REAUTH') {
      const destination = new URL(returnTo || '/profile?tab=security', getEnv().WEB_APP_URL);
      destination.searchParams.set('oauthError', reason === 'cancelled' ? 'google_reauth_cancelled' : 'google_reauth_failed');
      return destination.toString();
    }
    return this.webOAuthUrl(origin === 'REGISTER' ? '/register' : '/login', { oauthError: reason, ...(returnTo ? { returnTo } : {}) });
  }

  private googleOutcomeRedirect(
    reason: 'existing_account_required' | 'google_link_conflict' | 'google_reauth_failed',
    returnTo: string,
  ): string {
    if (reason === 'existing_account_required') {
      const destination = new URL('/login', getEnv().WEB_APP_URL);
      destination.searchParams.set('oauthError', reason);
      const safeReturnTo = normalizeReturnIntent(returnTo);
      if (safeReturnTo) destination.searchParams.set('returnTo', safeReturnTo);
      return destination.toString();
    }
    const safeReturnTo = normalizeReturnIntent(returnTo) || (reason === 'google_link_conflict' || reason === 'google_reauth_failed' ? '/profile?tab=security' : null);
    if (!safeReturnTo) return this.webOAuthUrl('/login', { oauthError: reason });

    const destination = new URL(safeReturnTo, getEnv().WEB_APP_URL);
    destination.searchParams.set('oauthError', reason);
    return destination.toString();
  }

  // ─── Update Role (Admin) ─────────────────────────────────────────────────────

  // ─── Helpers ──────────────────────────────────────────────────────────────────

  private getGoogleOAuthConfig(traceId: string): { clientId: string; clientSecret: string; redirectUrl: string } {
    const env = getEnv();
    if (!env.GOOGLE_CLIENT_ID || !env.GOOGLE_CLIENT_SECRET || !env.GOOGLE_REDIRECT_URL || !env.WEB_APP_URL) {
      throw authException(503, 'GOOGLE_OAUTH_UNAVAILABLE', 'Google OAuth is not configured', traceId);
    }
    return {
      clientId: env.GOOGLE_CLIENT_ID,
      clientSecret: env.GOOGLE_CLIENT_SECRET,
      redirectUrl: env.GOOGLE_REDIRECT_URL,
    };
  }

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

  private async exchangeGoogleCode(params: {
    code: string;
    codeVerifier: string;
    clientId: string;
    clientSecret: string;
    redirectUrl: string;
    traceId: string;
  }): Promise<string> {
    let response: Response;
    try {
      response = await fetch('https://oauth2.googleapis.com/token', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({
          code: params.code,
          client_id: params.clientId,
          client_secret: params.clientSecret,
          redirect_uri: params.redirectUrl,
          grant_type: 'authorization_code',
          code_verifier: params.codeVerifier,
        }),
        signal: AbortSignal.timeout(5_000),
        redirect: 'error',
      });
    } catch (err) {
      const errorName = err instanceof Error && /^[A-Za-z][A-Za-z0-9]{0,63}$/.test(err.name) ? err.name : undefined;
      logger.warn({ errorName, event: 'auth.google.code_exchange_unavailable', traceId: params.traceId }, 'auth.google.code_exchange_unavailable');
      throw this.oauthException(502, 'Google authorization exchange is unavailable', params.traceId);
    }
    const body = await response.json().catch(() => null) as { id_token?: unknown } | null;
    if (!response.ok || !body || typeof body.id_token !== 'string' || !body.id_token) {
      throw this.oauthException(401, 'Google authorization code is invalid', params.traceId);
    }
    return body.id_token;
  }

  private safeOAuthReturnTo(value: string | undefined): string | null {
    return normalizeReturnIntent(value);
  }

  private findUsersByNormalizedEmail(email: string, client: Pick<PrismaService, 'user'> = this.prisma) {
    return withRetry(() => client.user.findMany({
      where: { email: { equals: email.trim().toLowerCase(), mode: 'insensitive' } },
      take: 2,
    }));
  }

  private isUniqueConstraintError(error: unknown): boolean {
    return !!error && typeof error === 'object' && 'code' in error && error.code === 'P2002';
  }

  private webOAuthUrl(pathname: string, params: Record<string, string>): string {
    const webAppUrl = getEnv().WEB_APP_URL;
    if (!webAppUrl) {
      throw new Error('WEB_APP_URL is required for Google OAuth');
    }
    const url = new URL(pathname, webAppUrl);
    for (const [key, value] of Object.entries(params)) {
      url.searchParams.set(key, value);
    }
    return url.toString();
  }

  private oauthException(code: number, message: string, traceId: string): HttpException {
    const normalized = message.toLowerCase();
    const reason = code >= 500
      ? 'GOOGLE_OAUTH_UNAVAILABLE'
      : normalized.includes('link') && code === 409
        ? 'GOOGLE_LINK_CONFLICT'
        : normalized.includes('existing account')
          ? 'GOOGLE_EXISTING_ACCOUNT'
          : code === 401
            ? 'AUTHENTICATION_REQUIRED'
            : 'OAUTH_INVALID_OR_EXPIRED';
    return authException(code, reason, message, traceId);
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

  private async generateUniqueUsername(email: string): Promise<string> {
    const prefix = email.split('@')[0]
      .toLowerCase()
      .replace(/[^a-z0-9._-]/g, '')
      .slice(0, 20) || 'user';

    const existing = await withRetry(() => this.prisma.user.findUnique({
      where: { username: prefix }, select: { id: true },
    }));

    if (!existing) return prefix;

    const suffix = Math.random().toString(36).slice(2, 6);
    return `${prefix}_${suffix}`;
  }
}
