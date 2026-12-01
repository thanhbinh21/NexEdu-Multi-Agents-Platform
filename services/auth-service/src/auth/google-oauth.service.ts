import { Injectable, HttpException } from '@nestjs/common';
import bcrypt from 'bcryptjs';
import type { Request } from 'express';
import axios from 'axios';
import { z } from 'zod';
import { logger } from '@lms/logger';
import { googleOAuthPkceCookieName, normalizeGoogleOAuthOrigin, normalizeReturnIntent, type ApiResponse, type GoogleOAuthOrigin } from '@lms/types';
import { internalHeaders } from '@lms/nestjs-common';
import { PrismaService } from '../prisma/prisma.service';
import { generateTokenPair } from '../lib/jwt';
import { setSession } from '../lib/redis';
import { getEnv } from '../lib/env';
import { writeAuditLog } from '../lib/audit';
import { enqueueAuthSecurityNotificationIntent } from '../notification-outbox/notification-outbox';
import { withRetry } from '@lms/db-prisma';
import { randomBytes, randomUUID, createHash } from 'node:crypto';
import { createGoogleAuthorizationRequest, hashOAuthSecret, verifyGoogleIdToken } from './google-oauth.js';
import { authException } from './auth-errors';
import { claimAuthFailureDiagnostic } from './auth-rate-limit';
import { AuthSessionService, deviceLabelFromRequest, type CurrentAuthSession } from './session.service';
import { hasActiveAuthSession, lockUserSessions } from './session-security';

const BCRYPT_SALT_ROUNDS = 10;
const REFRESH_TOKEN_DAYS = 7;
const OAUTH_STATE_MINUTES = 10;
const OAUTH_HANDOFF_MINUTES = 2;
type GoogleOAuthIntent = 'LOGIN' | 'LINK' | 'REAUTH';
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
export class GoogleOAuthService {
  constructor(private readonly prisma: PrismaService, private readonly sessions: AuthSessionService) {}

  async startGoogleAuthorization(params: {
    intent: GoogleOAuthIntent;
    origin?: unknown;
    userId?: string;
    returnTo?: string;
    rememberMe?: boolean;
    authVersion?: number;
    sessionRevision?: string;
    sessionId?: string | null;
    reauthChallengeId?: string;
    traceId: string;
  }): Promise<{ authorizationUrl: string; codeVerifier: string; pkceCookieName: string }> {
    const config = this.getGoogleOAuthConfig(params.traceId);
    if (params.intent !== 'LOGIN') {
      if (!params.userId || !Number.isInteger(params.authVersion) || !params.sessionRevision) {
        throw authException(401, 'AUTHENTICATION_REQUIRED', 'Authentication is required', params.traceId);
      }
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
    const stateData = {
        stateHash: hashOAuthSecret(request.state),
        nonceHash: hashOAuthSecret(request.nonce),
        codeVerifierHash: hashOAuthSecret(request.codeVerifier),
        intent: params.intent,
        origin: params.intent === 'LOGIN' ? normalizeGoogleOAuthOrigin(params.origin) : 'LOGIN',
        userId: params.intent === 'LOGIN' ? null : params.userId,
        sessionId: params.intent === 'LOGIN' ? null : params.sessionId ?? null,
        returnTo: this.safeOAuthReturnTo(params.returnTo),
        rememberMe: params.intent === 'LOGIN' && persistence === 'PERSISTENT',
        sessionExpiresAt,
        authVersion: params.intent === 'LOGIN' ? null : params.authVersion,
        sessionRevision: params.intent === 'LOGIN' ? null : params.sessionRevision,
        reauthChallengeId: params.intent === 'LINK' ? params.reauthChallengeId : null,
        expiresAt,
      };
    if (params.intent === 'LOGIN') {
      await this.prisma.googleOAuthState.create({ data: stateData });
    } else {
      await this.prisma.$transaction(async (tx) => {
        await lockUserSessions(tx, params.userId!);
        const user = await tx.user.findUnique({
          where: { id: params.userId! },
          select: { id: true, email: true, role: true, status: true, authVersion: true },
        });
        if (!user || user.status !== 'ACTIVE' || user.authVersion !== params.authVersion
          || !await hasActiveAuthSession(tx, user.id, params.sessionId)) {
          throw authException(401, 'SESSION_INVALID', 'Session is invalid or expired', params.traceId);
        }
        this.sessions.assertAdminEmailAllowed(user.role, user.email, params.traceId);
        if (params.intent === 'LINK') {
          const challenge = await tx.authChallenge.findUnique({ where: { id: params.reauthChallengeId! } });
          if (!challenge || challenge.purpose !== 'REAUTH' || !challenge.consumedAt || challenge.expiresAt <= new Date()
            || challenge.userId !== user.id || challenge.authVersion !== user.authVersion
            || challenge.sessionRevision !== params.sessionRevision || (challenge.sessionId ?? null) !== (params.sessionId ?? null)) {
            throw authException(401, 'REAUTHENTICATION_INVALID_OR_EXPIRED', 'Recent authentication is invalid or expired', params.traceId);
          }
        }
        await tx.googleOAuthState.create({ data: stateData });
      });
    }

    logger.info({ event: 'auth.google.authorization_started', intent: params.intent, userId: params.userId, traceId: params.traceId }, 'auth.google.authorization_started');
    return { authorizationUrl: request.authorizationUrl, codeVerifier: request.codeVerifier, pkceCookieName };
  }

  rejectLegacyGoogleLink(traceId: string): never {
    throw authException(405, 'PERMISSION_DENIED', 'Use a recent reauthentication before linking Google', traceId);
  }

  async startGoogleLink(req: Request, body: unknown, traceId: string) {
    this.sessions.assertTrustedBrowserOrigin(req, traceId);
    const parsed = z.object({ reauthTicket: z.string().min(32).max(128), returnTo: z.string().max(2000).optional() }).safeParse(body);
    if (!parsed.success) throw authException(401, 'REAUTHENTICATION_INVALID_OR_EXPIRED', 'Recent authentication is required', traceId);
    const session = await this.sessions.requireCurrentSession(req, traceId);
    const ticketHash = createHash('sha256').update(parsed.data.reauthTicket).digest('hex');
    const proof = await this.prisma.$transaction(async (tx) => {
      await lockUserSessions(tx, session.userId);
      const user = await tx.user.findUnique({
        where: { id: session.userId },
        select: { id: true, status: true, authVersion: true, email: true, role: true },
      });
      const challenge = await tx.authChallenge.findUnique({ where: { ticketHash } });
      const now = new Date();
      if (!user || user.status !== 'ACTIVE' || user.authVersion !== session.authVersion || !challenge
        || !await hasActiveAuthSession(tx, session.userId, session.sessionId, now)
        || challenge.purpose !== 'REAUTH' || challenge.userId !== session.userId
        || challenge.authVersion !== session.authVersion || challenge.sessionRevision !== session.sessionRevision
        || (challenge.sessionId ?? null) !== session.sessionId
        || challenge.consumedAt || challenge.expiresAt <= now) return null;
      const claimed = await tx.authChallenge.updateMany({
        where: {
          id: challenge.id, purpose: 'REAUTH', userId: session.userId,
          authVersion: session.authVersion, sessionRevision: session.sessionRevision, sessionId: session.sessionId,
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
      sessionId: session.sessionId, reauthChallengeId: proof.challengeId, traceId,
    });
    return {
      success: true, code: 200, message: 'Google linking started',
      data: start, trace_id: traceId,
    } as ApiResponse<typeof start>;
  }

  async startGoogleReauthentication(req: Request, body: unknown, traceId: string) {
    this.sessions.assertTrustedBrowserOrigin(req, traceId);
    const parsed = z.object({ returnTo: z.string().max(2000).optional() }).safeParse(body || {});
    if (!parsed.success) throw authException(400, 'VALIDATION_ERROR', 'Invalid return destination', traceId);
    const session = await this.sessions.requireCurrentSession(req, traceId);
    const identity = await this.prisma.googleOAuthIdentity.findUnique({
      where: { provider_userId: { provider: 'GOOGLE', userId: session.userId } },
      select: { id: true },
    });
    if (!identity) throw authException(409, 'GOOGLE_LINK_CONFLICT', 'A linked Google account is required', traceId);
    const start = await this.startGoogleAuthorization({
      intent: 'REAUTH', userId: session.userId, returnTo: parsed.data.returnTo,
      authVersion: session.authVersion, sessionRevision: session.sessionRevision, sessionId: session.sessionId, traceId,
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
        this.sessions.assertActiveAccount(identityUser.status, params.traceId);
        this.sessions.assertAdminEmailAllowed(identityUser.role, identityUser.email, params.traceId);
        if (claims.emailVerified && identityUser.email.toLowerCase() === claims.email.toLowerCase()) {
          await tx.user.updateMany({ where: { id: identityUser.id, emailVerifiedAt: null }, data: { emailVerifiedAt: new Date() } });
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
      this.sessions.assertAdminEmailAllowed(currentUser.role, currentUser.email, params.traceId);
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
    if (!handoff || handoff.consumedAt || handoff.expiresAt <= new Date()) {
      throw authException(400, 'OAUTH_INVALID_OR_EXPIRED', 'Google sign-in handoff is invalid or expired', params.traceId);
    }
    if (handoff.authVersion === null || !Number.isInteger(handoff.authVersion) || handoff.authVersion < 0) {
      // Cutover invalidates pre-snapshot in-flight Google handoffs. Account and
      // refresh-token compatibility are handled separately; anonymous OAuth
      // proof must never be allowed to recreate a session after reset/logout.
      throw authException(400, 'OAUTH_INVALID_OR_EXPIRED', 'Google sign-in handoff is invalid or expired', params.traceId);
    }

    const boundIntent = handoff.intent === 'LINK' || handoff.intent === 'REAUTH';
    const currentSession = boundIntent ? await this.sessions.requireCurrentSession(params.req, params.traceId) : undefined;
    if (currentSession && (currentSession.userId !== handoff.userId
      || currentSession.authVersion !== handoff.authVersion
      || currentSession.sessionRevision !== handoff.sessionRevision
      || currentSession.sessionId !== (handoff.sessionId ?? null))) {
      throw authException(401, 'ACCOUNT_CHANGED', 'Session changed during Google authentication', params.traceId);
    }

    const result = await this.prisma.$transaction(async (tx) => {
      await lockUserSessions(tx, handoff.userId);
      const now = new Date();
      if (handoff.expiresAt <= now) {
        throw authException(400, 'OAUTH_INVALID_OR_EXPIRED', 'Google sign-in handoff is invalid or expired', params.traceId);
      }
      if (currentSession && !await hasActiveAuthSession(tx, currentSession.userId, handoff.sessionId, now)) {
        throw authException(401, 'SESSION_INVALID', 'Session is invalid or expired', params.traceId);
      }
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
      this.sessions.assertActiveAccount(user.status, params.traceId);
      this.sessions.assertAdminEmailAllowed(user.role, user.email, params.traceId);
      if (user.authVersion !== handoff.authVersion) {
        throw authException(401, 'ACCOUNT_CHANGED', 'Account changed during Google authentication', params.traceId);
      }

      if (handoff.intent === 'LINK') {
        if (!currentSession || !handoff.providerSubject || !handoff.reauthChallengeId) {
          throw authException(401, 'REAUTHENTICATION_INVALID_OR_EXPIRED', 'Recent authentication is required', params.traceId);
        }
        const challenge = await tx.authChallenge.findUnique({ where: { id: handoff.reauthChallengeId } });
        if (!challenge || challenge.purpose !== 'REAUTH' || challenge.consumedAt === null || challenge.expiresAt <= new Date()
          || challenge.userId !== user.id || challenge.authVersion !== user.authVersion
          || challenge.sessionRevision !== currentSession.sessionRevision
          || (challenge.sessionId ?? null) !== currentSession.sessionId) {
          throw authException(401, 'REAUTHENTICATION_INVALID_OR_EXPIRED', 'Recent authentication is invalid or expired', params.traceId);
        }
        const identity = await tx.googleOAuthIdentity.findUnique({
          where: { provider_providerSubject: { provider: 'GOOGLE', providerSubject: handoff.providerSubject } },
        });
        if (identity && identity.userId !== user.id) return { kind: 'LINK_CONFLICT' as const };
        const linkedNew = !identity;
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
          await tx.user.updateMany({ where: { id: user.id, emailVerifiedAt: null }, data: { emailVerifiedAt: now } });
        }
        if (linkedNew) {
          const audit = await writeAuditLog({
            actorId: user.id, actorRole: user.role, action: 'USER_GOOGLE_LINKED',
            resourceType: 'USER', resourceId: user.id,
            payload: { method: 'GOOGLE', sessionId: currentSession.sessionId, authSecurityEventVersion: 1 }, traceId: params.traceId,
          }, tx);
          await enqueueAuthSecurityNotificationIntent(tx, {
            eventId: audit.id, recipientUserId: user.id, recipientEmailSnapshot: user.email,
            eventType: 'GOOGLE_LINKED', sourceResourceId: user.id, traceId: params.traceId,
          });
        }
        return { kind: 'LINKED' as const, user, linkedNew };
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
            authVersion: user.authVersion, sessionRevision: currentSession.sessionRevision, sessionId: currentSession.sessionId,
            expiresAt,
          },
        });
        return { kind: 'REAUTHENTICATED' as const, reauthTicket, expiresAt };
      }

      const persistence = handoff.rememberMe ? 'PERSISTENT' : 'SESSION';
      const sessionExpiresAt = handoff.sessionExpiresAt || new Date(now.getTime() + (persistence === 'PERSISTENT' ? REFRESH_TOKEN_DAYS : 1) * 24 * 60 * 60 * 1000);
      if (sessionExpiresAt <= now) throw authException(401, 'OAUTH_INVALID_OR_EXPIRED', 'Google session handoff has expired', params.traceId);
      const refreshSeconds = Math.max(1, Math.floor((sessionExpiresAt.getTime() - now.getTime()) / 1000));
      const sessionId = randomUUID();
      const tokens = generateTokenPair(
        { userId: user.id, email: user.email, role: user.role, sid: sessionId }, getEnv().JWT_SECRET, `${refreshSeconds}s`, `${refreshSeconds}s`,
      );
      await tx.authSession.create({
        data: {
          id: sessionId, userId: user.id, method: 'GOOGLE', persistence, deviceLabel: deviceLabelFromRequest(params.req),
          createdAt: now, lastSeenAt: now, expiresAt: sessionExpiresAt, revokedAt: null,
        },
      });
      await tx.refreshToken.create({
        data: { token: hashOAuthSecret(tokens.refreshToken), userId: user.id, sessionId, expiresAt: sessionExpiresAt, persistence },
      });
      await tx.user.update({ where: { id: user.id }, data: { lastLoginAt: now } });
      await writeAuditLog({
        actorId: user.id, actorRole: user.role, action: 'USER_LOGIN', resourceType: 'USER', resourceId: user.id,
        payload: { method: 'GOOGLE', authSecurityEventVersion: 1 }, traceId: params.traceId,
      }, tx);
      return { kind: 'LOGIN' as const, user, tokens, sessionId, persistence, sessionExpiresAt, loginAt: now, sessionSeconds: refreshSeconds };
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

    await setSession(result.user.id, { email: result.user.email, role: result.user.role, loginAt: result.loginAt.toISOString() }, result.sessionSeconds);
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
    const outcome = await this.prisma.$transaction(async (tx) => {
      await lockUserSessions(tx, savedState.userId);
      const now = new Date();
      const user = await tx.user.findUnique({
        where: { id: savedState.userId },
        select: { id: true, email: true, role: true, status: true, authVersion: true },
      });
      if (!user || user.status !== 'ACTIVE' || user.authVersion !== savedState.authVersion) return 'ACCOUNT_CHANGED' as const;
      if (!await hasActiveAuthSession(tx, user.id, savedState.sessionId, now)) return 'ACCOUNT_CHANGED' as const;
      this.sessions.assertAdminEmailAllowed(user.role, user.email, traceId);

      const identity = await tx.googleOAuthIdentity.findUnique({
        where: { provider_providerSubject: { provider: 'GOOGLE', providerSubject: claims.sub } },
      });
      if (savedState.intent === 'REAUTH') {
        if (!identity || identity.userId !== user.id) return 'LINK_CONFLICT' as const;
      } else {
        const challenge = await tx.authChallenge.findUnique({ where: { id: savedState.reauthChallengeId } });
        if (!challenge || challenge.purpose !== 'REAUTH' || challenge.consumedAt === null || challenge.expiresAt <= now
          || challenge.userId !== user.id || challenge.authVersion !== user.authVersion
          || challenge.sessionRevision !== savedState.sessionRevision
          || (challenge.sessionId ?? null) !== (savedState.sessionId ?? null)) return 'ACCOUNT_CHANGED' as const;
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
          sessionId: savedState.sessionId ?? null,
          returnTo: normalizeReturnIntent(savedState.returnTo),
          rememberMe: false,
          sessionExpiresAt: null,
          authVersion: user.authVersion,
          sessionRevision: savedState.sessionRevision,
          reauthChallengeId: savedState.reauthChallengeId,
          providerSubject: claims.sub,
          providerEmail: claims.emailVerified ? claims.email : null,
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

  googleOAuthCapabilities(traceId: string): ApiResponse<{ googleLoginEnabled: boolean }> {
    const env = getEnv();
    const required = ['GOOGLE_CLIENT_ID', 'GOOGLE_CLIENT_SECRET', 'GOOGLE_REDIRECT_URL', 'WEB_APP_URL'] as const;
    const missingConfiguration = required.filter((key) => !env[key]);
    return {
      success: true,
      code: 200,
      message: 'Google sign-in availability fetched',
      data: {
        googleLoginEnabled: missingConfiguration.length === 0,
      },
      trace_id: traceId,
    };
  }

  async googleCallbackFailureRedirect(
    reason: 'cancelled' | 'callback_failed',
    state?: string,
    traceId = '',
  ): Promise<string> {
    const stored = state && state.length <= 256
      ? await this.prisma.googleOAuthState.findUnique({ where: { stateHash: hashOAuthSecret(state) } })
      : null;
    const diagnosticIdentifier = stored?.userId && (stored.intent === 'LINK' || stored.intent === 'REAUTH')
      ? stored.userId
      : 'anonymous-google-callback';
    await this.writeAuthFailureDiagnostic(
      diagnosticIdentifier, 'GOOGLE_CALLBACK', reason === 'cancelled' ? 'OAUTH_CANCELLED' : 'OAUTH_CALLBACK_FAILED', traceId,
    );
    let returnTo: string | null = null;
    let intent: GoogleOAuthIntent | null = null;
    let origin: GoogleOAuthOrigin = 'LOGIN';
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
  }}
