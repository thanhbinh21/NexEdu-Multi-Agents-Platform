import { Injectable, HttpException, HttpStatus } from '@nestjs/common';
import bcrypt from 'bcryptjs';
import type { Request } from 'express';
import { createHash } from 'node:crypto';
import { z } from 'zod';
import { logger } from '@lms/logger';
import type { ApiResponse, AuthSecurityHistory, AuthSecurityHistoryItem, AuthSessionList, AuthSessionMethod, AuthSessionRevocation, AuthSessionSummary } from '@lms/types';
import { PrismaService } from '../prisma/prisma.service';
import { generateTokenPair, verifyToken } from '../lib/jwt';
import { deleteSession, setSession, markRefreshTokenRotated, wasRefreshTokenRotated } from '../lib/redis';
import { getEnv } from '../lib/env';
import { writeAuditLog } from '../lib/audit';
import { enqueueAuthSecurityNotificationIntent } from '../notification-outbox/notification-outbox';
import { hasActiveAuthSession, lockUserSessions, revokeAuthSessions } from './session-security';
import { isAdminEmailAllowed } from './admin-email-allowlist';
import { reserveLoginAttempt, clearLoginFailures, claimAuthFailureDiagnostic, recordLoginFailure } from './auth-rate-limit';
import { hashOAuthSecret } from './google-oauth.js';
import { withRetry } from '@lms/db-prisma';
import { randomUUID } from 'node:crypto';
import { authException } from './auth-errors';
import type { Prisma } from '../generated/prisma';

const AUTH_SECURITY_ACTIONS = [
  'USER_LOGIN', 'USER_LOGOUT', 'USER_GOOGLE_LINKED', 'USER_SESSION_REVOKED', 'USER_SESSIONS_REVOKED',
  'USER_REFRESH_REUSE', 'USER_PASSWORD_CHANGED', 'USER_PASSWORD_RESET', 'USER_EMAIL_VERIFIED',
] as const;
const AUTH_SECURITY_METHODS = new Set([
  'PASSWORD', 'GOOGLE', 'REGISTRATION_OTP', 'LEGACY', 'PUBLIC_RESET', 'PASSWORD_SETUP', 'SELF_CHANGE', 'ADMIN_RESET', 'EMAIL_VERIFICATION_OTP',
]);
const DUMMY_PASSWORD_HASH = '$2a$10$yI8zajOaBDef1PKSqi4LoOfD.U2NCZe.XjWaKFhOFqMrFumG5HJ9C';
const REFRESH_TOKEN_DAYS = 7;
const REFRESH_REUSE_GRACE_MS = 10_000;

const loginSchema = z.object({
  email: z.string().trim().toLowerCase().email('Email khong hop le'),
  password: z.string().min(1, 'Vui long nhap mat khau'),
  rememberMe: z.boolean().default(false),
});

const refreshSchema = z.object({
  refreshToken: z.string().min(1, 'Refresh token la bat buoc'),
});

const authListQuerySchema = z.object({
  cursor: z.string().min(1).max(128).optional(),
  limit: z.coerce.number().int().min(1).max(50).default(20),
});
const reauthTicketSchema = z.object({ reauthTicket: z.string().min(32).max(128) });

type IssuedPasswordLogin = {
  user: { id: string; email: string; name: string; username: string | null; avatar: string | null; role: string };
  tokens: ReturnType<typeof generateTokenPair>;
  sessionId: string;
  loginAt: Date;
  persistence: string;
  expiresAt: Date;
  sessionSeconds: number;
};

export type CurrentAuthSession = {
  userId: string;
  email: string;
  role: string;
  status: string;
  password: string;
  passwordSetAt: Date | null;
  emailVerifiedAt: Date | null;
  authVersion: number;
  sessionRevision: string;
  sessionId: string | null;
  accessExpiresAt: number | null;
};

export function deviceLabelFromRequest(req?: Request): string | null {
  if (!req) return null;
  const userAgent = req.headers['user-agent'];
  if (typeof userAgent !== 'string') return null;
  if (userAgent.includes('Edg/')) return 'Edge browser';
  if (userAgent.includes('Firefox/')) return 'Firefox browser';
  if (userAgent.includes('Chrome/')) return 'Chrome browser';
  if (userAgent.includes('Safari/')) return 'Safari browser';
  return null;
}

@Injectable()
export class AuthSessionService {
  constructor(private readonly prisma: PrismaService) {}

  async login(body: any, traceId: string, req?: Request) {
    const parsed = loginSchema.safeParse(body);
    if (!parsed.success) {
      throw authException(HttpStatus.BAD_REQUEST, 'VALIDATION_ERROR', parsed.error.issues[0].message, traceId);
    }

    await reserveLoginAttempt(parsed.data.email, traceId);
    const matchingUsers = await this.findUsersByNormalizedEmail(parsed.data.email);
    const user = matchingUsers[0];

    const isPasswordValid = await bcrypt.compare(parsed.data.password, user?.password || DUMMY_PASSWORD_HASH);
    if (!user || matchingUsers.length > 1 || !isPasswordValid || user.status !== 'ACTIVE') {
      await recordLoginFailure(parsed.data.email, traceId);
      await this.writeAuthFailureDiagnostic(parsed.data.email, 'PASSWORD_LOGIN', 'INVALID_CREDENTIALS', traceId);
      throw authException(HttpStatus.UNAUTHORIZED, 'INVALID_CREDENTIALS', 'Invalid email or password', traceId);
    }
    if (user.role === 'ADMIN' && !isAdminEmailAllowed(user.email)) throw this.adminEmailDenied(traceId);

    const env = getEnv();
    let lockedLoginFailure = false;
    let issued: IssuedPasswordLogin;
    try {
      issued = await withRetry(() => this.prisma.$transaction(async (tx) => {
      await lockUserSessions(tx, user.id);
      const currentUser = await tx.user.findUnique({
        where: { id: user.id },
        select: { id: true, email: true, password: true, name: true, username: true, avatar: true, role: true, status: true },
      });
      if (!currentUser) {
        lockedLoginFailure = true;
        throw authException(HttpStatus.UNAUTHORIZED, 'INVALID_CREDENTIALS', 'Invalid email or password', traceId);
      }
      if (currentUser.status !== 'ACTIVE' || currentUser.password !== user.password) {
        lockedLoginFailure = true;
        await recordLoginFailure(parsed.data.email, traceId);
        throw authException(HttpStatus.UNAUTHORIZED, 'INVALID_CREDENTIALS', 'Invalid email or password', traceId);
      }
      if (currentUser.role === 'ADMIN' && !isAdminEmailAllowed(currentUser.email)) throw this.adminEmailDenied(traceId);
      await clearLoginFailures(currentUser.email, traceId);

      const now = new Date();
      const persistence = parsed.data.rememberMe ? 'PERSISTENT' : 'SESSION';
      const refreshTokenExpiry = new Date(now.getTime() + (parsed.data.rememberMe ? REFRESH_TOKEN_DAYS * 24 * 60 * 60 : 24 * 60 * 60) * 1000);
      const refreshSeconds = Math.max(1, Math.floor((refreshTokenExpiry.getTime() - now.getTime()) / 1000));
      const sessionId = randomUUID();
      const tokens = generateTokenPair(
        { userId: currentUser.id, email: currentUser.email, role: currentUser.role, sid: sessionId }, env.JWT_SECRET, `${refreshSeconds}s`, `${refreshSeconds}s`,
      );
      await tx.authSession.create({
        data: {
          id: sessionId, userId: currentUser.id, method: 'PASSWORD', persistence,
          deviceLabel: req ? deviceLabelFromRequest(req) : null,
          createdAt: now, lastSeenAt: now, expiresAt: refreshTokenExpiry, revokedAt: null,
        },
      });
      await Promise.all([
        tx.user.update({ where: { id: currentUser.id }, data: { lastLoginAt: now } }),
        tx.refreshToken.create({
          data: { token: hashOAuthSecret(tokens.refreshToken), userId: currentUser.id, sessionId, expiresAt: refreshTokenExpiry, persistence },
        }),
        writeAuditLog({
          actorId: currentUser.id, actorRole: currentUser.role, action: 'USER_LOGIN',
          resourceType: 'USER', resourceId: currentUser.id,
          payload: { method: 'PASSWORD', authSecurityEventVersion: 1 }, traceId,
        }, tx),
      ]);
      return { user: currentUser, tokens, sessionId, loginAt: now, persistence, expiresAt: refreshTokenExpiry, sessionSeconds: refreshSeconds };
      }));
    } catch (error) {
      if (lockedLoginFailure) await this.writeAuthFailureDiagnostic(parsed.data.email, 'PASSWORD_LOGIN', 'INVALID_CREDENTIALS', traceId);
      throw error;
    }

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
      throw authException(HttpStatus.BAD_REQUEST, 'VALIDATION_ERROR', parsed.error.issues[0].message, traceId);
    }

    const tokenHash = hashOAuthSecret(parsed.data.refreshToken);
    // Tokens issued before the hash-at-rest rollout were stored verbatim.
    // Accept one such token during the transition and rotate it immediately;
    // all newly persisted tokens remain hashed.
    const storedToken = await this.prisma.refreshToken.findUnique({
      where: { token: tokenHash },
      include: { user: true, session: true },
    }) ?? await this.prisma.refreshToken.findUnique({
      where: { token: parsed.data.refreshToken },
      include: { user: true, session: true },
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
      throw authException(HttpStatus.UNAUTHORIZED, 'SESSION_INVALID', 'Refresh token is invalid or expired', traceId);
    }

    const rotated = await this.prisma.$transaction(async (tx) => {
      await lockUserSessions(tx, storedToken.user.id);
      const currentUser = await tx.user.findUnique({
        where: { id: storedToken.user.id },
        select: { id: true, email: true, role: true, status: true },
      });
      if (!currentUser || currentUser.status !== 'ACTIVE') {
        await revokeAuthSessions(tx, storedToken.user.id, new Date());
        return { kind: 'RESTRICTED' as const, status: currentUser?.status ?? 'DELETED', adminEmailDenied: false };
      }
      let currentToken = await tx.refreshToken.findUnique({
        where: { id: storedToken.id }, include: { session: true },
      });
      if (!currentToken) return { kind: 'INVALID' as const };
      const now = new Date();
      if (currentToken.expiresAt <= now) {
        await tx.refreshToken.deleteMany({ where: { id: currentToken.id, token: currentToken.token } });
        return { kind: 'EXPIRED' as const };
      }

      if (currentUser.role === 'ADMIN' && !isAdminEmailAllowed(currentUser.email)) {
        await revokeAuthSessions(tx, storedToken.user.id, now);
        return { kind: 'RESTRICTED' as const, status: currentUser.status, adminEmailDenied: true };
      }

      let session = currentToken.session;
      if (currentToken.sessionId) {
        const adoptedLegacyReplay = payload.sid == null && currentToken.consumedAt !== null && session?.method === 'LEGACY';
        if (!session || session.userId !== currentUser.id || session.revokedAt || session.expiresAt <= now
          || (payload.sid !== currentToken.sessionId && !adoptedLegacyReplay)) return { kind: 'INVALID' as const };
      } else if (payload.sid) {
        return { kind: 'INVALID' as const };
      }

      let claimed = false;
      if (!currentToken.consumedAt) {
        const consume = await tx.refreshToken.updateMany({
          where: { id: currentToken.id, token: currentToken.token, sessionId: currentToken.sessionId, consumedAt: null, expiresAt: { gt: now } },
          data: { consumedAt: now },
        });
        claimed = consume.count === 1;
        if (!claimed) {
          const latest = await tx.refreshToken.findUnique({ where: { id: currentToken.id }, include: { session: true } });
          if (!latest?.consumedAt || !latest.sessionId) return { kind: 'CONFLICT' as const };
          currentToken = latest;
          session = latest.session;
          if (!session || session.userId !== currentUser.id || session.revokedAt || session.expiresAt <= now
            || (payload.sid !== latest.sessionId && !(payload.sid == null && session.method === 'LEGACY'))) return { kind: 'INVALID' as const };
        }
      }

      if (!claimed) {
        if (!session || !currentToken.sessionId || currentToken.consumedAt === null) return { kind: 'INVALID' as const };
        if (now.getTime() - currentToken.consumedAt.getTime() <= REFRESH_REUSE_GRACE_MS) return { kind: 'GRACE' as const };
        const revoked = await tx.authSession.updateMany({
          where: { id: session.id, userId: currentUser.id, revokedAt: null, expiresAt: { gt: now } },
          data: { revokedAt: now },
        });
        if (revoked.count !== 1) return { kind: 'INVALID' as const };
        const audit = await writeAuditLog({
          actorId: currentUser.id, actorRole: currentUser.role, action: 'USER_REFRESH_REUSE',
          resourceType: 'USER', resourceId: currentUser.id,
          payload: { method: session.method, sessionId: session.id, authSecurityEventVersion: 1 }, traceId,
        }, tx);
        await enqueueAuthSecurityNotificationIntent(tx, {
          eventId: audit.id, recipientUserId: currentUser.id, recipientEmailSnapshot: currentUser.email,
          eventType: 'REFRESH_REUSE', sourceResourceId: currentUser.id, traceId,
        });
        return { kind: 'REUSE' as const };
      }

      const refreshTokenExpiry = currentToken.expiresAt;
      const remainingSeconds = Math.max(1, Math.floor((refreshTokenExpiry.getTime() - now.getTime()) / 1000));
      if (!await markRefreshTokenRotated(tokenHash, remainingSeconds)) {
        throw authException(HttpStatus.SERVICE_UNAVAILABLE, 'RATE_LIMITER_UNAVAILABLE', 'Authentication is temporarily unavailable', traceId);
      }
      const persistence = storedToken.persistence ?? 'SESSION';
      const sessionId = currentToken.sessionId ?? randomUUID();
      if (!currentToken.sessionId) {
        await tx.authSession.create({
          data: {
            id: sessionId, userId: currentUser.id, method: 'LEGACY', persistence, deviceLabel: null,
            createdAt: currentToken.createdAt, lastSeenAt: now, expiresAt: refreshTokenExpiry, revokedAt: null,
          },
        });
        let attached;
        try {
          attached = await tx.refreshToken.updateMany({
            where: { id: currentToken.id, token: currentToken.token, sessionId: null, consumedAt: now },
            data: { sessionId, token: tokenHash },
          });
        } catch (error) {
          if (error && typeof error === 'object' && 'code' in error && error.code === 'P2002') {
            throw authException(HttpStatus.CONFLICT, 'SESSION_CONFLICT', 'Refresh token was rotated by another request', traceId);
          }
          throw error;
        }
        if (attached.count !== 1) throw authException(HttpStatus.CONFLICT, 'SESSION_CONFLICT', 'Refresh token was rotated by another request', traceId);
      } else {
        await tx.authSession.updateMany({
          where: { id: sessionId, revokedAt: null, lastSeenAt: { lt: new Date(now.getTime() - 5 * 60_000) } },
          data: { lastSeenAt: now },
        });
      }
      const nextTokens = generateTokenPair(
        { userId: currentUser.id, email: currentUser.email, role: currentUser.role, sid: sessionId },
        env.JWT_SECRET,
        `${remainingSeconds}s`,
        `${remainingSeconds}s`,
      );

      // Rotation must not silently turn a session-only login into a persistent
      // session. Retain the expiry chosen at login.
      await tx.refreshToken.create({
        data: { token: hashOAuthSecret(nextTokens.refreshToken), userId: currentUser.id, sessionId, expiresAt: refreshTokenExpiry, persistence },
      });

      return { kind: 'ROTATED' as const, tokens: nextTokens, user: currentUser, sessionId, persistence, expiresAt: refreshTokenExpiry, checkedAt: now };
    });

    if (rotated.kind === 'RESTRICTED') {
      await deleteSession(storedToken.user.id);
      if (rotated.adminEmailDenied) throw this.adminEmailDenied(traceId);
      throw authException(HttpStatus.FORBIDDEN, 'ACCOUNT_INACTIVE', 'Account is not active', traceId);
    }
    if (rotated.kind === 'EXPIRED') {
      throw authException(HttpStatus.UNAUTHORIZED, 'SESSION_INVALID', 'Refresh token has expired', traceId);
    }
    if (rotated.kind === 'GRACE' || rotated.kind === 'CONFLICT') {
      throw authException(HttpStatus.CONFLICT, 'SESSION_CONFLICT', 'Refresh token was rotated by another request', traceId);
    }
    if (rotated.kind === 'REUSE' || rotated.kind === 'INVALID') {
      throw authException(HttpStatus.UNAUTHORIZED, 'SESSION_INVALID', 'Refresh token is invalid or revoked', traceId);
    }

    const remainingSessionSeconds = Math.max(1, Math.floor((rotated.expiresAt.getTime() - rotated.checkedAt.getTime()) / 1000));
    await setSession(rotated.user.id, {
      email: rotated.user.email, role: rotated.user.role, refreshedAt: rotated.checkedAt.toISOString(),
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

  private async writeAuthFailureDiagnostic(identifier: string, stage: 'PASSWORD_LOGIN' | 'GOOGLE_CALLBACK', reason: string, traceId: string): Promise<void> {
    const accountKey = await claimAuthFailureDiagnostic(identifier, stage);
    if (!accountKey) return;
    try {
      await writeAuditLog({
        actorId: accountKey, actorRole: 'SYSTEM', action: stage === 'PASSWORD_LOGIN' ? 'AUTH_LOGIN_FAILURE' : 'AUTH_GOOGLE_CALLBACK_FAILURE',
        resourceType: 'AUTH_DIAGNOSTIC', resourceId: accountKey, payload: { stage, reason }, traceId,
      }, this.prisma);
    } catch {
      logger.warn({ event: 'auth.diagnostic.write_failed', stage, reason, traceId }, 'Auth diagnostic could not be persisted');
    }
  }


  findUsersByNormalizedEmail(email: string, client: Pick<PrismaService, 'user'> = this.prisma) {
    return withRetry(() => client.user.findMany({ where: { email: { equals: email.trim().toLowerCase(), mode: 'insensitive' } }, take: 2 }));
  }


  async logout(req: Request, traceId: string) {
    const authorization = req.headers.authorization;
    const token = authorization?.startsWith('Bearer ') ? authorization.slice(7) : '';
    const payload = token ? verifyToken(token, getEnv().JWT_SECRET) : null;
    const request = req as Request & { userId?: string };
    const actorId = request.userId || String(req.headers['x-user-id'] || '');
    if (!payload || payload.type !== 'access' || !actorId || payload.userId !== actorId) {
      throw authException(401, 'SESSION_INVALID', 'Session is invalid or expired', traceId);
    }

    const loggedOut = await this.prisma.$transaction(async (tx) => {
      await lockUserSessions(tx, payload.userId);
      if (!await hasActiveAuthSession(tx, payload.userId, payload.sid)) return false;
      const user = await tx.user.findUnique({ where: { id: payload.userId }, select: { id: true, role: true } });
      if (user) await tx.user.update({ where: { id: user.id }, data: { authVersion: { increment: 1 } } });
      await revokeAuthSessions(tx, payload.userId);
      await tx.passwordResetToken.updateMany({ where: { userId: payload.userId, usedAt: null }, data: { usedAt: new Date() } });
      await tx.authChallenge.updateMany({ where: { userId: payload.userId, consumedAt: null }, data: { consumedAt: new Date() } });
      await tx.googleOAuthState.updateMany({ where: { userId: payload.userId, consumedAt: null }, data: { consumedAt: new Date() } });
      await tx.googleOAuthHandoff.updateMany({ where: { userId: payload.userId, consumedAt: null }, data: { consumedAt: new Date() } });
      if (user) await writeAuditLog({
        actorId: user.id, actorRole: user.role, action: 'USER_LOGOUT', resourceType: 'USER', resourceId: user.id,
        payload: { sessionId: payload.sid ?? null, authSecurityEventVersion: 1 }, traceId,
      }, tx);
      return true;
    });
    if (!loggedOut) throw authException(401, 'SESSION_INVALID', 'Session is invalid or expired', traceId);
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
      where: { id: payload.userId, ...(payload.sid ? {
        authSessions: { some: { id: payload.sid, revokedAt: null, expiresAt: { gt: new Date() } } },
      } : {}) },
      select: { id: true, email: true, name: true, username: true, avatar: true, role: true, status: true, emailVerifiedAt: true },
    });
    if (!user) throw authException(HttpStatus.UNAUTHORIZED, 'SESSION_INVALID', 'Session is invalid or expired', traceId);
    this.assertActiveAccount(user.status, traceId);
    this.assertAdminEmailAllowed(user.role, user.email, traceId);

    return {
      success: true,
      code: 200,
      message: 'Session verified',
      data: {
        user: { id: user.id, email: user.email, name: user.name, username: user.username, avatar: user.avatar,
          role: user.role, emailVerified: Boolean(user.emailVerifiedAt) },
        sessionRevision: createHash('sha256').update(token).digest('hex'),
        currentSessionId: payload.sid ?? null,
      },
      trace_id: traceId,
    } as ApiResponse<any>;
  }

  async listSessions(req: Request, query: unknown, traceId: string): Promise<ApiResponse<AuthSessionList>> {
    const session = await this.requireCurrentSession(req, traceId);
    const parsed = authListQuerySchema.safeParse(query);
    if (!parsed.success) throw authException(400, 'VALIDATION_ERROR', 'Session list query is invalid', traceId);
    const cursor = parsed.data.cursor
      ? await this.prisma.authSession.findFirst({ where: { id: parsed.data.cursor, userId: session.userId }, select: { id: true, createdAt: true } })
      : null;
    if (parsed.data.cursor && !cursor) throw authException(400, 'VALIDATION_ERROR', 'Session list cursor is invalid', traceId);

    const now = new Date();
    const rows = await this.prisma.authSession.findMany({
      where: {
        userId: session.userId, revokedAt: null, expiresAt: { gt: now },
        ...(cursor ? { OR: [{ createdAt: { lt: cursor.createdAt } }, { createdAt: cursor.createdAt, id: { lt: cursor.id } }] } : {}),
      },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: parsed.data.limit + 1,
      select: { id: true, method: true, deviceLabel: true, createdAt: true, lastSeenAt: true, expiresAt: true },
    });
    const hasMore = rows.length > parsed.data.limit;
    const items: AuthSessionSummary[] = rows.slice(0, parsed.data.limit).map((row) => ({
      id: row.id,
      method: (['PASSWORD', 'GOOGLE', 'REGISTRATION_OTP', 'LEGACY'].includes(row.method) ? row.method : 'LEGACY') as AuthSessionMethod,
      deviceLabel: row.deviceLabel ?? 'Unknown device',
      createdAt: row.createdAt.toISOString(),
      lastSeenAt: row.lastSeenAt.toISOString(),
      expiresAt: row.expiresAt.toISOString(),
      isCurrent: row.id === session.sessionId,
    }));
    return {
      success: true, code: 200, message: 'Authentication sessions fetched',
      data: { items, nextCursor: hasMore ? items.at(-1)?.id ?? null : null }, trace_id: traceId,
    };
  }

  async getSecurityHistory(req: Request, query: unknown, traceId: string): Promise<ApiResponse<AuthSecurityHistory>> {
    const session = await this.requireCurrentSession(req, traceId);
    const parsed = authListQuerySchema.safeParse(query);
    if (!parsed.success) throw authException(400, 'VALIDATION_ERROR', 'Security history query is invalid', traceId);
    const scope = { resourceType: 'USER', resourceId: session.userId, action: { in: [...AUTH_SECURITY_ACTIONS] } };
    const cursor = parsed.data.cursor
      ? await this.prisma.auditLog.findFirst({ where: { ...scope, id: parsed.data.cursor }, select: { id: true, createdAt: true } })
      : null;
    if (parsed.data.cursor && !cursor) throw authException(400, 'VALIDATION_ERROR', 'Security history cursor is invalid', traceId);
    const rows = await this.prisma.auditLog.findMany({
      where: {
        ...scope,
        ...(cursor ? { OR: [{ createdAt: { lt: cursor.createdAt } }, { createdAt: cursor.createdAt, id: { lt: cursor.id } }] } : {}),
        createdAt: { gte: new Date(Date.now() - 90 * 24 * 60 * 60_000) },
      },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: parsed.data.limit + 1,
      select: { id: true, action: true, payload: true, createdAt: true },
    });
    const hasMore = rows.length > parsed.data.limit;
    const items: AuthSecurityHistoryItem[] = rows.slice(0, parsed.data.limit).map((row) => {
      const payload = row.payload && typeof row.payload === 'object' && !Array.isArray(row.payload)
        ? row.payload as Record<string, unknown> : {};
      const method = typeof payload.method === 'string' && AUTH_SECURITY_METHODS.has(payload.method) ? payload.method : null;
      return { id: row.id, action: row.action, method, outcome: 'SUCCESS', occurredAt: row.createdAt.toISOString() };
    });
    return {
      success: true, code: 200, message: 'Authentication security history fetched',
      data: { items, nextCursor: hasMore ? items.at(-1)?.id ?? null : null }, trace_id: traceId,
    };
  }

  async revokeSession(req: Request, id: string, body: unknown, traceId: string): Promise<ApiResponse<AuthSessionRevocation>> {
    this.assertTrustedBrowserOrigin(req, traceId);
    const parsed = reauthTicketSchema.safeParse(body);
    if (!parsed.success) throw authException(401, 'REAUTHENTICATION_INVALID_OR_EXPIRED', 'Recent authentication is required', traceId);
    const current = await this.requireCurrentSession(req, traceId);
    const ticketHash = createHash('sha256').update(parsed.data.reauthTicket).digest('hex');
    const result = await this.prisma.$transaction(async (tx) => {
      await lockUserSessions(tx, current.userId);
      const now = new Date();
      if (!await hasActiveAuthSession(tx, current.userId, current.sessionId, now)) return { kind: 'SESSION_INVALID' as const };
      const target = await tx.authSession.findFirst({ where: { id, userId: current.userId } });
      if (!target || target.revokedAt || target.expiresAt <= now) return { kind: 'NOT_FOUND' as const };
      const proof = await this.consumeReauthenticationProof(tx, current, ticketHash, now, traceId);
      if (!proof) return { kind: 'PROOF_INVALID' as const };
      const revoked = await tx.authSession.updateMany({
        where: { id: target.id, userId: current.userId, revokedAt: null, expiresAt: { gt: now } }, data: { revokedAt: now },
      });
      if (revoked.count !== 1) return { kind: 'NOT_FOUND' as const };
      await tx.authChallenge.updateMany({ where: { userId: current.userId, sessionId: target.id, consumedAt: null }, data: { consumedAt: now } });
      await tx.googleOAuthState.updateMany({ where: { userId: current.userId, sessionId: target.id, consumedAt: null }, data: { consumedAt: now } });
      await tx.googleOAuthHandoff.updateMany({ where: { userId: current.userId, sessionId: target.id, consumedAt: null }, data: { consumedAt: now } });
      await writeAuditLog({
        actorId: current.userId, actorRole: proof.role, action: 'USER_SESSION_REVOKED',
        resourceType: 'USER', resourceId: current.userId,
        payload: { method: target.method, sessionId: target.id, authSecurityEventVersion: 1 }, traceId,
      }, tx);
      return { kind: 'REVOKED' as const, currentSessionRevoked: target.id === current.sessionId };
    });
    if (result.kind === 'SESSION_INVALID') throw authException(401, 'SESSION_INVALID', 'Session is invalid or expired', traceId);
    if (result.kind === 'NOT_FOUND') throw authException(404, 'SESSION_INVALID', 'Session was not found', traceId);
    if (result.kind !== 'REVOKED') throw authException(401, 'REAUTHENTICATION_INVALID_OR_EXPIRED', 'Recent authentication is invalid or expired', traceId);
    return {
      success: true, code: 200, message: 'Authentication session revoked',
      data: { revoked: true, currentSessionRevoked: result.currentSessionRevoked, accessResidualSeconds: result.currentSessionRevoked ? this.accessResidualSeconds(current) : 0 }, trace_id: traceId,
    };
  }

  async revokeAllSessions(req: Request, body: unknown, traceId: string): Promise<ApiResponse<AuthSessionRevocation>> {
    this.assertTrustedBrowserOrigin(req, traceId);
    const parsed = reauthTicketSchema.safeParse(body);
    if (!parsed.success) throw authException(401, 'REAUTHENTICATION_INVALID_OR_EXPIRED', 'Recent authentication is required', traceId);
    const current = await this.requireCurrentSession(req, traceId);
    const ticketHash = createHash('sha256').update(parsed.data.reauthTicket).digest('hex');
    const result = await this.prisma.$transaction(async (tx) => {
      await lockUserSessions(tx, current.userId);
      const now = new Date();
      if (!await hasActiveAuthSession(tx, current.userId, current.sessionId, now)) return { kind: 'SESSION_INVALID' as const };
      const proof = await this.consumeReauthenticationProof(tx, current, ticketHash, now, traceId);
      if (!proof) return { kind: 'PROOF_INVALID' as const };
      await tx.user.update({ where: { id: current.userId }, data: { authVersion: { increment: 1 } } });
      await revokeAuthSessions(tx, current.userId, now);
      await tx.passwordResetToken.updateMany({ where: { userId: current.userId, usedAt: null }, data: { usedAt: now } });
      await tx.authChallenge.updateMany({ where: { userId: current.userId, consumedAt: null }, data: { consumedAt: now } });
      await tx.googleOAuthState.updateMany({ where: { userId: current.userId, consumedAt: null }, data: { consumedAt: now } });
      await tx.googleOAuthHandoff.updateMany({ where: { userId: current.userId, consumedAt: null }, data: { consumedAt: now } });
      await writeAuditLog({
        actorId: current.userId, actorRole: proof.role, action: 'USER_SESSIONS_REVOKED',
        resourceType: 'USER', resourceId: current.userId,
        payload: { authSecurityEventVersion: 1 }, traceId,
      }, tx);
      return { kind: 'REVOKED' as const };
    });
    if (result.kind === 'SESSION_INVALID') throw authException(401, 'SESSION_INVALID', 'Session is invalid or expired', traceId);
    if (result.kind !== 'REVOKED') throw authException(401, 'REAUTHENTICATION_INVALID_OR_EXPIRED', 'Recent authentication is invalid or expired', traceId);
    await deleteSession(current.userId);
    return {
      success: true, code: 200, message: 'All authentication sessions revoked',
      data: { revoked: true, currentSessionRevoked: true, accessResidualSeconds: this.accessResidualSeconds(current) }, trace_id: traceId,
    };
  }

  async getSecurityState(req: Request, traceId: string) {
    const session = await this.requireCurrentSession(req, traceId);
    const userId = session.userId;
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

  private accessResidualSeconds(session: CurrentAuthSession): number {
    const now = Math.floor(Date.now() / 1000);
    return Math.max(0, Math.min(15 * 60, (session.accessExpiresAt ?? now + 15 * 60) - now));
  }

  private async consumeReauthenticationProof(
    tx: Prisma.TransactionClient,
    session: CurrentAuthSession,
    ticketHash: string,
    now: Date,
    traceId: string,
  ): Promise<{ role: string; email: string } | null> {
    if (!await hasActiveAuthSession(tx, session.userId, session.sessionId, now)) return null;
    const user = await tx.user.findUnique({
      where: { id: session.userId },
      select: { id: true, email: true, role: true, status: true, authVersion: true },
    });
    const challenge = await tx.authChallenge.findUnique({ where: { ticketHash } });
    if (!user || user.status !== 'ACTIVE' || user.role !== session.role || user.authVersion !== session.authVersion
      || !challenge || challenge.purpose !== 'REAUTH' || challenge.userId !== session.userId
      || challenge.authVersion !== session.authVersion || challenge.sessionRevision !== session.sessionRevision
      || (challenge.sessionId ?? null) !== session.sessionId || challenge.consumedAt || challenge.expiresAt <= now) return null;
    this.assertAdminEmailAllowed(user.role, user.email, traceId);
    const claimed = await tx.authChallenge.updateMany({
      where: {
        id: challenge.id, purpose: 'REAUTH', userId: session.userId,
        authVersion: session.authVersion, sessionRevision: session.sessionRevision, sessionId: session.sessionId,
        consumedAt: null, expiresAt: { gt: now },
      },
      data: { consumedAt: now },
    });
    return claimed.count === 1 ? { role: user.role, email: user.email } : null;
  }

  async requireCurrentSession(req: Request, traceId: string): Promise<CurrentAuthSession> {
    const authorization = req.headers.authorization;
    const token = authorization?.startsWith('Bearer ') ? authorization.slice(7) : '';
    const request = req as Request & { userId?: string };
    const actorId = request.userId || String(req.headers['x-user-id'] || '');
    return (await this.loadCurrentSession(token, actorId, traceId)).session;
  }

  async verifyCurrentAdminActor(accessToken: string, traceId: string): Promise<{ actorId: string; role: 'ADMIN'; active: true }> {
    const current = await this.loadCurrentSession(accessToken, undefined, traceId, true);
    if (current.tokenRole !== 'ADMIN' || current.session.role !== 'ADMIN') {
      throw authException(HttpStatus.FORBIDDEN, 'PERMISSION_DENIED', 'Only a current Admin session is allowed', traceId);
    }
    return { actorId: current.session.userId, role: 'ADMIN', active: true };
  }

  private async loadCurrentSession(
    token: string,
    expectedActorId: string | undefined,
    traceId: string,
    requireLiveSession = false,
  ): Promise<{ session: CurrentAuthSession; tokenRole?: string; sessionId?: string }> {
    const payload = token ? verifyToken(token, getEnv().JWT_SECRET) : null;
    const actorId = expectedActorId === undefined ? payload?.userId : expectedActorId;
    if (!payload || payload.type !== 'access' || !actorId || payload.userId !== actorId || (requireLiveSession && !payload.sid)) {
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
      session: {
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
      },
      tokenRole: payload.role,
      sessionId: payload.sid,
    };
  }

  assertTrustedBrowserOrigin(req: Request, traceId: string): void {
    const origin = req.headers.origin;
    if (!origin) return;
    const configuredWebUrl = getEnv().WEB_APP_URL;
    let trustedOrigin: string;
    try {
      if (!configuredWebUrl) throw new Error('missing web url');
      trustedOrigin = new URL(configuredWebUrl).origin;
      if (new URL(origin).origin !== origin || origin !== trustedOrigin) throw new Error('origin mismatch');
    } catch {
      throw authException(403, 'PERMISSION_DENIED', 'Request origin is not allowed', traceId);
    }
  }

  async optionalCurrentSession(req: Request, traceId: string): Promise<CurrentAuthSession | undefined> {
    if (!req.headers.authorization) return undefined;
    return this.requireCurrentSession(req, traceId);
  }

  assertActiveAccount(status: string, traceId: string): void {
    if (status === 'ACTIVE') return;
    throw authException(HttpStatus.FORBIDDEN, 'ACCOUNT_INACTIVE', 'Account is not active', traceId);
  }

  assertAdminEmailAllowed(role: string, email: string | null | undefined, traceId: string): void {
    if (role === 'ADMIN' && !isAdminEmailAllowed(email)) throw this.adminEmailDenied(traceId);
  }

  private adminEmailDenied(traceId: string): HttpException {
    return authException(HttpStatus.FORBIDDEN, 'ADMIN_NOT_ALLOWED', 'Admin account is not authorized', traceId);
  }

}
