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
import { setSession, deleteSession } from '../lib/redis';
import { getEnv } from '../lib/env';
import { writeAuditLog } from '../lib/audit';
import { lockUserSessions, updatePasswordAndRevokeSessions } from './session-security';
import { isAdminEmailAllowed } from './admin-email-allowlist';
import { withRetry } from '@lms/db-prisma';
import { randomBytes } from 'node:crypto';
import {
  createGoogleAuthorizationRequest,
  hashOAuthSecret,
  verifyGoogleIdToken,
} from './google-oauth.js';

// ─── Schemas ────────────────────────────────────────────────────────────────────

const registerSchema = z.object({
  accountType: z.enum(['LEARNER', 'CREATOR']).default('LEARNER'),
  email: z.string().trim().toLowerCase().email('Email không hợp lệ'),
  password: z.string().min(8, 'Mật khẩu tối thiểu 8 ký tự'),
  name: z.string().min(2, 'Tên tối thiểu 2 ký tự'),
});

const loginSchema = z.object({
  email: z.string().trim().toLowerCase().email('Email khong hop le'),
  password: z.string().min(1, 'Vui long nhap mat khau'),
  rememberMe: z.boolean().default(true),
});

const refreshSchema = z.object({
  refreshToken: z.string().min(1, 'Refresh token la bat buoc'),
});

const forgotPasswordSchema = z.object({
  email: z.string().trim().toLowerCase().email('Email không hợp lệ'),
});

const avatarSchema = z.object({
  avatarUrl: z.string().trim().url().max(2_000).refine((value) => ['http:', 'https:'].includes(new URL(value).protocol), 'Avatar URL must use http or https').nullable(),
});

const resetPasswordSchema = z.object({
  token: z.string().min(1, 'Reset token là bắt buộc'),
  newPassword: z.string().min(8, 'Mật khẩu tối thiểu 8 ký tự'),
});

// ─── Constants ──────────────────────────────────────────────────────────────────

const BCRYPT_SALT_ROUNDS = 10;
function hashRefreshToken(rawToken: string): string {
  return hashOAuthSecret(rawToken);
}
const REFRESH_TOKEN_DAYS = 7;
const RESET_TOKEN_MINUTES = 15;
const OAUTH_STATE_MINUTES = 10;
const OAUTH_HANDOFF_MINUTES = 2;

type GoogleOAuthIntent = 'LOGIN' | 'LINK';

type OAuthUser = {
  id: string;
  email: string;
  name: string;
  username: string | null;
  avatar: string | null;
  role: 'LEARNER' | 'CREATOR' | 'ADMIN' | 'STUDENT' | 'INSTRUCTOR';
  status: string;
};

@Injectable()
export class AuthService {
  constructor(private readonly prisma: PrismaService) {}

  // ─── Register ─────────────────────────────────────────────────────────────────

  async register(body: any, traceId: string) {
    const parsed = registerSchema.safeParse(body);
    if (!parsed.success) {
      throw new HttpException(
        { success: false, code: 400, message: parsed.error.errors[0].message, data: null, trace_id: traceId } as ApiResponse<null>,
        HttpStatus.BAD_REQUEST,
      );
    }

    const matchingUsers = await this.findUsersByNormalizedEmail(parsed.data.email);
    if (matchingUsers.length > 0) {
      throw new HttpException(
        { success: false, code: 409, message: 'Email đã được đăng ký', data: null, trace_id: traceId } as ApiResponse<null>,
        HttpStatus.CONFLICT,
      );
    }

    const hashedPassword = await bcrypt.hash(parsed.data.password, BCRYPT_SALT_ROUNDS);
    const username = await this.generateUniqueUsername(parsed.data.email);

    let user;
    try {
      user = await withRetry(() => this.prisma.user.create({
        data: {
          email: parsed.data.email, password: hashedPassword, name: parsed.data.name,
          username, role: parsed.data.accountType, sourceType: 'CREDENTIALS',
        },
        select: { id: true, email: true, name: true, username: true, avatar: true, role: true, createdAt: true },
      }));
    } catch (error) {
      if (this.isUniqueConstraintError(error)) {
        throw new HttpException(
          { success: false, code: 409, message: 'Email hoặc tên người dùng đã được sử dụng', data: null, trace_id: traceId } as ApiResponse<null>,
          HttpStatus.CONFLICT,
        );
      }
      throw error;
    }

    const env = getEnv();
    const issued = await withRetry(() => this.prisma.$transaction(async (tx) => {
      await lockUserSessions(tx, user.id);
      const currentUser = await tx.user.findUnique({
        where: { id: user.id },
        select: { id: true, email: true, password: true, name: true, username: true, avatar: true, role: true, status: true },
      });
      if (!currentUser || currentUser.password !== hashedPassword) {
        throw new HttpException(
          { success: false, code: 401, message: 'Registration account credentials changed before session creation', data: null, trace_id: traceId } as ApiResponse<null>,
          HttpStatus.UNAUTHORIZED,
        );
      }
      this.assertActiveAccount(currentUser.status, traceId);

      const tokens = generateTokenPair({ userId: currentUser.id, email: currentUser.email, role: currentUser.role }, env.JWT_SECRET);
      const loginAt = new Date();
      const refreshTokenExpiry = new Date(loginAt);
      refreshTokenExpiry.setDate(refreshTokenExpiry.getDate() + REFRESH_TOKEN_DAYS);
      await tx.refreshToken.create({
        data: { token: hashRefreshToken(tokens.refreshToken), userId: currentUser.id, expiresAt: refreshTokenExpiry },
      });
      return { user: currentUser, tokens, loginAt };
    }));

    await setSession(issued.user.id, { email: issued.user.email, role: issued.user.role, loginAt: issued.loginAt.toISOString() });

    logger.info({ userId: user.id }, 'User registered successfully');

    return {
      success: true, code: 201, message: 'Đăng ký thành công',
      data: {
        user: { id: issued.user.id, email: issued.user.email, name: issued.user.name, username: issued.user.username, avatar: issued.user.avatar, role: issued.user.role },
        accessToken: issued.tokens.accessToken, refreshToken: issued.tokens.refreshToken,
      },
      trace_id: traceId,
    } as ApiResponse<any>;
  }

  // ─── Login ────────────────────────────────────────────────────────────────────

  async login(body: any, traceId: string) {
    const parsed = loginSchema.safeParse(body);
    if (!parsed.success) {
      throw new HttpException(
        { success: false, code: 400, message: parsed.error.errors[0].message, data: null, trace_id: traceId } as ApiResponse<null>,
        HttpStatus.BAD_REQUEST,
      );
    }

    const matchingUsers = await this.findUsersByNormalizedEmail(parsed.data.email);
    if (matchingUsers.length > 1) {
      throw new HttpException(
        { success: false, code: 409, message: 'Email đang khớp nhiều hồ sơ. Vui lòng liên hệ hỗ trợ để xác minh tài khoản.', data: null, trace_id: traceId } as ApiResponse<null>,
        HttpStatus.CONFLICT,
      );
    }
    const user = matchingUsers[0];

    if (!user) {
      throw new HttpException(
        { success: false, code: 401, message: 'Invalid email or password', data: null, trace_id: traceId } as ApiResponse<null>,
        HttpStatus.UNAUTHORIZED,
      );
    }

    this.assertActiveAccount(user.status, traceId);
    this.assertAdminEmailAllowed(user.role, user.email, traceId);

    const isPasswordValid = await bcrypt.compare(parsed.data.password, user.password);
    if (!isPasswordValid) {
      throw new HttpException(
        { success: false, code: 401, message: 'Invalid email or password', data: null, trace_id: traceId } as ApiResponse<null>,
        HttpStatus.UNAUTHORIZED,
      );
    }

    const env = getEnv();
    const issued = await withRetry(() => this.prisma.$transaction(async (tx) => {
      await lockUserSessions(tx, user.id);
      const currentUser = await tx.user.findUnique({
        where: { id: user.id },
        select: { id: true, email: true, password: true, name: true, username: true, avatar: true, role: true, status: true },
      });
      if (!currentUser) {
        throw new HttpException(
          { success: false, code: 401, message: 'Invalid email or password', data: null, trace_id: traceId } as ApiResponse<null>,
          HttpStatus.UNAUTHORIZED,
        );
      }
      this.assertActiveAccount(currentUser.status, traceId);
      this.assertAdminEmailAllowed(currentUser.role, currentUser.email, traceId);
      if (currentUser.password !== user.password) {
        throw new HttpException(
          { success: false, code: 401, message: 'Invalid email or password', data: null, trace_id: traceId } as ApiResponse<null>,
          HttpStatus.UNAUTHORIZED,
        );
      }

      const tokens = generateTokenPair({ userId: currentUser.id, email: currentUser.email, role: currentUser.role }, env.JWT_SECRET);
      const refreshTokenExpiry = new Date();
      refreshTokenExpiry.setDate(refreshTokenExpiry.getDate() + (parsed.data.rememberMe ? REFRESH_TOKEN_DAYS : 1));
      const now = new Date();
      await tx.user.update({ where: { id: currentUser.id }, data: { lastLoginAt: now } });
      await tx.refreshToken.create({
        data: { token: hashRefreshToken(tokens.refreshToken), userId: currentUser.id, expiresAt: refreshTokenExpiry },
      });
      return { user: currentUser, tokens, loginAt: now };
    }));

    await setSession(issued.user.id, { email: issued.user.email, role: issued.user.role, loginAt: issued.loginAt.toISOString() }, parsed.data.rememberMe ? REFRESH_TOKEN_DAYS * 24 * 60 * 60 : 24 * 60 * 60);

    logger.info({ userId: issued.user.id }, 'User logged in successfully');

    return {
      success: true, code: 200, message: 'Đăng nhập thành công',
      data: {
        user: { id: issued.user.id, email: issued.user.email, name: issued.user.name, username: issued.user.username ?? null, avatar: issued.user.avatar, role: issued.user.role },
        accessToken: issued.tokens.accessToken, refreshToken: issued.tokens.refreshToken,
      },
      trace_id: traceId,
    } as ApiResponse<any>;
  }

  // ─── Refresh ──────────────────────────────────────────────────────────────────

  async refresh(body: any, traceId: string) {
    const parsed = refreshSchema.safeParse(body);
    if (!parsed.success) {
      throw new HttpException(
        { success: false, code: 400, message: parsed.error.errors[0].message, data: null, trace_id: traceId } as ApiResponse<null>,
        HttpStatus.BAD_REQUEST,
      );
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
      throw new HttpException(
        { success: false, code: 401, message: 'Refresh token not found or revoked', data: null, trace_id: traceId } as ApiResponse<null>,
        HttpStatus.UNAUTHORIZED,
      );
    }

    const env = getEnv();
    const payload = verifyToken(parsed.data.refreshToken, env.JWT_SECRET);

    if (!payload || payload.type !== 'refresh' || payload.userId !== storedToken.user.id) {
      await this.prisma.refreshToken.deleteMany({ where: { id: storedToken.id } });
      throw new HttpException(
        { success: false, code: 401, message: 'Invalid or expired refresh token', data: null, trace_id: traceId } as ApiResponse<null>,
        HttpStatus.UNAUTHORIZED,
      );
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
      if (storedToken.expiresAt <= new Date()) {
        await tx.refreshToken.deleteMany({ where: { id: storedToken.id, token: storedToken.token } });
        return { kind: 'EXPIRED' as const };
      }

      if (currentUser.role === 'ADMIN' && !isAdminEmailAllowed(currentUser.email)) {
        await tx.refreshToken.deleteMany({ where: { userId: storedToken.user.id } });
        return { kind: 'RESTRICTED' as const, status: currentUser.status, adminEmailDenied: true };
      }

      const deleted = await tx.refreshToken.deleteMany({ where: { id: storedToken.id, token: storedToken.token } });
      if (deleted.count === 0) return { kind: 'ALREADY_ROTATED' as const };

      const nextTokens = generateTokenPair(
        { userId: currentUser.id, email: currentUser.email, role: currentUser.role },
        env.JWT_SECRET,
      );

      // Rotation must not silently turn a session-only login into a persistent
      // session. Retain the expiry chosen at login.
      const refreshTokenExpiry = storedToken.expiresAt;

      await tx.refreshToken.create({
        data: { token: hashRefreshToken(nextTokens.refreshToken), userId: currentUser.id, expiresAt: refreshTokenExpiry },
      });

      return { kind: 'ROTATED' as const, tokens: nextTokens, user: currentUser };
    });

    if (rotated.kind === 'RESTRICTED') {
      await deleteSession(storedToken.user.id);
      if (rotated.adminEmailDenied) throw this.adminEmailDenied(traceId);
      this.assertActiveAccount(rotated.status, traceId);
      return;
    }
    if (rotated.kind === 'EXPIRED') {
      throw new HttpException(
        { success: false, code: 401, message: 'Refresh token has expired', data: null, trace_id: traceId } as ApiResponse<null>,
        HttpStatus.UNAUTHORIZED,
      );
    }
    if (rotated.kind === 'ALREADY_ROTATED') {
      throw new HttpException(
        { success: false, code: 409, message: 'Refresh token already rotated — concurrent refresh detected', data: null, trace_id: traceId } as ApiResponse<null>,
        HttpStatus.CONFLICT,
      );
    }

    const remainingSessionSeconds = Math.max(1, Math.floor((storedToken.expiresAt.getTime() - now.getTime()) / 1000));
    await setSession(rotated.user.id, {
      email: rotated.user.email, role: rotated.user.role, refreshedAt: new Date().toISOString(),
    }, remainingSessionSeconds);

    logger.info({ userId: rotated.user.id }, 'Token refreshed successfully');

    return {
      success: true, code: 200, message: 'Token refreshed successfully',
      data: { accessToken: rotated.tokens.accessToken, refreshToken: rotated.tokens.refreshToken },
      trace_id: traceId,
    } as ApiResponse<any>;
  }

  // ─── Logout ───────────────────────────────────────────────────────────────────

  async logout(req: Request, traceId: string) {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      throw new HttpException(
        { success: false, code: 401, message: 'Missing or invalid Authorization header', data: null, trace_id: traceId } as ApiResponse<null>,
        HttpStatus.UNAUTHORIZED,
      );
    }

    const token = authHeader.split(' ')[1];
    const env = getEnv();
    const payload = verifyToken(token, env.JWT_SECRET);

    if (!payload) {
      throw new HttpException(
        { success: false, code: 401, message: 'Invalid or expired token', data: null, trace_id: traceId } as ApiResponse<null>,
        HttpStatus.UNAUTHORIZED,
      );
    }

    await this.prisma.refreshToken.deleteMany({ where: { userId: payload.userId } });
    await deleteSession(payload.userId);

    logger.info({ userId: payload.userId }, 'User logged out successfully');

    return {
      success: true, code: 200, message: 'Logout successful', data: null, trace_id: traceId,
    } as ApiResponse<null>;
  }

  // ─── Become Educator ──────────────────────────────────────────────────────────

  async becomeEducator(_req: Request, traceId: string): Promise<never> {
    throw new HttpException(
      { success: false, code: 403, message: 'Instructor role requires an approved instructor request or a documented admin override', data: null, trace_id: traceId } as ApiResponse<null>,
      HttpStatus.FORBIDDEN,
    );
  }

  async updateAvatar(req: Request, body: { avatarUrl?: string | null }, traceId: string) {
    const parsed = avatarSchema.safeParse({ avatarUrl: body?.avatarUrl ?? null });
    if (!parsed.success) {
      throw new HttpException(
        { success: false, code: 400, message: parsed.error.issues[0]?.message || 'Invalid avatar URL', data: null, trace_id: traceId } as ApiResponse<null>,
        HttpStatus.BAD_REQUEST,
      );
    }

    const userId = (req as Request & { userId?: string }).userId || String(req.headers['x-user-id'] || '');
    if (!userId) {
      throw new HttpException(
        { success: false, code: 401, message: 'User identity is required', data: null, trace_id: traceId } as ApiResponse<null>,
        HttpStatus.UNAUTHORIZED,
      );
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
    if (!parsed.success) {
      throw new HttpException(
        { success: false, code: 400, message: parsed.error.errors[0].message, data: null, trace_id: traceId } as ApiResponse<null>,
        HttpStatus.BAD_REQUEST,
      );
    }

    const { email } = parsed.data;
    const matchingUsers = await this.findUsersByNormalizedEmail(email);
    const user = matchingUsers.length === 1 ? matchingUsers[0] : null;

    if (user && user.status === 'ACTIVE') {
      const crypto = await import('node:crypto');
      const rawToken = crypto.randomBytes(32).toString('hex');
      const tokenHash = crypto.createHash('sha256').update(rawToken).digest('hex');

      const expiresAt = new Date();
      expiresAt.setMinutes(expiresAt.getMinutes() + RESET_TOKEN_MINUTES);

      await withRetry(() => this.prisma.$transaction(async (tx) => {
        await tx.passwordResetToken.updateMany({
          where: { userId: user.id, usedAt: null },
          data: { usedAt: new Date() },
        });
        await tx.passwordResetToken.create({
          data: { tokenHash, userId: user.id, expiresAt },
        });
      }));

      try {
        const env = getEnv();
        const notificationServiceUrl = (env.NOTIFICATION_SERVICE_URL || 'http://localhost:3005').replace(/\/$/, '');
        await axios.post(
          `${notificationServiceUrl}/internal/password-reset-email`,
          { email, token: rawToken, expiresInMinutes: RESET_TOKEN_MINUTES },
          {
            timeout: 5_000,
            headers: {
              ...internalHeaders('auth-service', traceId, env.INTERNAL_SERVICE_SECRET),
              'Content-Type': 'application/json',
            },
          },
        );
        logger.info({ userId: user.id }, 'Password reset email accepted for delivery');
      } catch (err) {
        await withRetry(() => this.prisma.passwordResetToken.updateMany({
          where: { tokenHash, usedAt: null },
          data: { usedAt: new Date() },
        }));
        const providerError = typeof err === 'object' && err !== null
          ? err as { code?: unknown; response?: { status?: unknown } }
          : {};
        const errorCode = typeof providerError.code === 'string' && /^[A-Z0-9_]{1,64}$/.test(providerError.code)
          ? providerError.code
          : undefined;
        const httpStatus = typeof providerError.response?.status === 'number' && Number.isInteger(providerError.response.status)
          ? providerError.response.status
          : undefined;
        logger.error({ httpStatus, errorCode, userId: user.id, traceId }, 'Password reset email delivery failed');
      }
    } else {
      logger.info({ traceId }, 'Password reset requested for unknown or inactive email (non-enumerated)');
    }

    // Generic non-enumerating response
    return {
      success: true,
      code: 200,
      message: 'Yêu cầu đặt lại mật khẩu đã được tiếp nhận. Kiểm tra email; nếu chưa nhận được hướng dẫn, thử lại sau.',
      data: null,
      trace_id: traceId,
    } as ApiResponse<null>;
  }

  async confirmPasswordReset(body: any, traceId: string) {
    const parsed = resetPasswordSchema.safeParse(body);
    if (!parsed.success) {
      throw new HttpException(
        { success: false, code: 400, message: parsed.error.errors[0].message, data: null, trace_id: traceId } as ApiResponse<null>,
        HttpStatus.BAD_REQUEST,
      );
    }

    const { token, newPassword } = parsed.data;
    const crypto = await import('node:crypto');
    const tokenHash = crypto.createHash('sha256').update(token).digest('hex');

    const resetRecord = await withRetry(() => this.prisma.passwordResetToken.findUnique({
      where: { tokenHash },
      include: { user: true },
    }));

    if (!resetRecord || resetRecord.usedAt !== null || resetRecord.expiresAt < new Date()) {
      throw new HttpException(
        { success: false, code: 400, message: 'Token đặt lại mật khẩu không hợp lệ hoặc đã hết hạn', data: null, trace_id: traceId } as ApiResponse<null>,
        HttpStatus.BAD_REQUEST,
      );
    }

    const hashedPassword = await bcrypt.hash(newPassword, BCRYPT_SALT_ROUNDS);

    await withRetry(() => this.prisma.$transaction(async (tx) => {
      const claimed = await tx.passwordResetToken.updateMany({
        where: { id: resetRecord.id, usedAt: null, expiresAt: { gt: new Date() } },
        data: { usedAt: new Date() },
      });
      if (claimed.count !== 1) {
        throw new HttpException(
          { success: false, code: 400, message: 'Token đặt lại mật khẩu không hợp lệ hoặc đã hết hạn', data: null, trace_id: traceId } as ApiResponse<null>,
          HttpStatus.BAD_REQUEST,
        );
      }

      const user = await updatePasswordAndRevokeSessions(tx, {
        userId: resetRecord.userId,
        hashedPassword,
        lockAlreadyHeld: false,
        audit: (currentUser) => ({
          actorId: currentUser.id,
          actorRole: currentUser.role,
          action: 'USER_PASSWORD_RESET',
          targetLabel: currentUser.id,
          payload: { passwordReset: true, method: 'PUBLIC_RESET' },
          traceId,
        }),
      });
      if (!user) throw new HttpException(
        { success: false, code: 400, message: 'Password reset target no longer exists', data: null, trace_id: traceId } as ApiResponse<null>,
        HttpStatus.BAD_REQUEST,
      );
    }));

    await deleteSession(resetRecord.userId);

    logger.info({ userId: resetRecord.userId }, 'Password reset successfully confirmed and sessions revoked');

    return {
      success: true,
      code: 200,
      message: 'Đặt lại mật khẩu thành công. Vui lòng đăng nhập bằng mật khẩu mới.',
      data: null,
      trace_id: traceId,
    } as ApiResponse<null>;
  }

  // ─── Google OAuth ────────────────────────────────────────────────────────────

  async startGoogleAuthorization(params: {
    intent: GoogleOAuthIntent;
    origin?: unknown;
    userId?: string;
    returnTo?: string;
    traceId: string;
  }): Promise<{ authorizationUrl: string; codeVerifier: string; pkceCookieName: string }> {
    const config = this.getGoogleOAuthConfig(params.traceId);
    if (params.intent === 'LINK') {
      if (!params.userId) {
        throw this.oauthException(401, 'Authentication is required to link a Google account', params.traceId);
      }
      const user = await this.prisma.user.findUnique({ where: { id: params.userId } }) as OAuthUser | null;
      if (!user) throw this.oauthException(404, 'User not found', params.traceId);
      this.assertActiveAccount(user.status, params.traceId);
    }

    const request = createGoogleAuthorizationRequest({
      clientId: config.clientId,
      redirectUrl: config.redirectUrl,
    });
    const pkceCookieName = googleOAuthPkceCookieName(request.state);
    if (!pkceCookieName) throw this.oauthException(500, 'Google authorization state is invalid', params.traceId);
    const expiresAt = new Date(Date.now() + OAUTH_STATE_MINUTES * 60_000);
    await this.prisma.googleOAuthState.create({
      data: {
        stateHash: hashOAuthSecret(request.state),
        nonceHash: hashOAuthSecret(request.nonce),
        codeVerifierHash: hashOAuthSecret(request.codeVerifier),
        intent: params.intent,
        origin: params.intent === 'LOGIN' ? normalizeGoogleOAuthOrigin(params.origin) : 'LOGIN',
        userId: params.intent === 'LINK' ? params.userId : null,
        returnTo: this.safeOAuthReturnTo(params.returnTo),
        expiresAt,
      },
    });

    logger.info({ event: 'auth.google.authorization_started', intent: params.intent, userId: params.userId, traceId: params.traceId }, 'auth.google.authorization_started');
    return { authorizationUrl: request.authorizationUrl, codeVerifier: request.codeVerifier, pkceCookieName };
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

    const resolveIdentity = () => this.prisma.$transaction(async (tx) => {
      const existingIdentity = await tx.googleOAuthIdentity.findUnique({
        where: { provider_providerSubject: { provider: 'GOOGLE', providerSubject: claims.sub } },
      });

      if (existingIdentity) {
        if (savedState.intent === 'LINK' && existingIdentity.userId !== savedState.userId) {
          return { kind: 'LINK_CONFLICT' as const };
        }
        const identityUser = await tx.user.findUnique({ where: { id: existingIdentity.userId } }) as OAuthUser | null;
        if (!identityUser) throw this.oauthException(404, 'Linked user not found', params.traceId);
        this.assertActiveAccount(identityUser.status, params.traceId);
        this.assertAdminEmailAllowed(identityUser.role, identityUser.email, params.traceId);
        return { kind: 'USER' as const, user: identityUser };
      }

      if (savedState.intent === 'LINK') {
        if (!savedState.userId) throw this.oauthException(400, 'Google link state is invalid', params.traceId);
        const target = await tx.user.findUnique({ where: { id: savedState.userId } }) as OAuthUser | null;
        if (!target) throw this.oauthException(404, 'User not found', params.traceId);
        this.assertActiveAccount(target.status, params.traceId);
        this.assertAdminEmailAllowed(target.role, target.email, params.traceId);
        const emailOwners = await this.findUsersByNormalizedEmail(claims.email, tx);
        if (emailOwners.length > 1 || (emailOwners.length === 1 && emailOwners[0]?.id !== target.id)) return { kind: 'LINK_CONFLICT' as const };
        await tx.googleOAuthIdentity.create({
          data: { provider: 'GOOGLE', providerSubject: claims.sub, userId: target.id, email: claims.email },
        });
        return { kind: 'USER' as const, user: target };
      }

      const emailOwners = await this.findUsersByNormalizedEmail(claims.email, tx);
      if (emailOwners.length > 0) return { kind: 'EXISTING_ACCOUNT' as const };

      const created = await tx.user.create({
        data: {
          email: claims.email,
          password: await bcrypt.hash(randomBytes(32).toString('hex'), BCRYPT_SALT_ROUNDS),
          name: claims.name?.trim().slice(0, 200) || claims.email.split('@')[0] || 'Google user',
          username: await this.generateUniqueUsername(claims.email),
          role: 'LEARNER',
          sourceType: 'GOOGLE',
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
    if (resolution.kind === 'LINK_CONFLICT') {
      return { redirectUrl: this.googleOutcomeRedirect('google_link_conflict', savedState.returnTo || '/profile?tab=security') };
    }
    const user = resolution.user;

    const handoff = randomBytes(32).toString('base64url');
    await this.prisma.googleOAuthHandoff.create({
      data: {
        codeHash: hashOAuthSecret(handoff),
        userId: user.id,
        returnTo: safeReturnTo,
        expiresAt: new Date(Date.now() + OAUTH_HANDOFF_MINUTES * 60_000),
      },
    });

    logger.info({ event: 'auth.google.callback_completed', userId: user.id, traceId: params.traceId }, 'auth.google.callback_completed');
    return {
        redirectUrl: this.webOAuthUrl('/auth/google/callback', {
          handoff,
          oauthCookieName: pkceCookieName,
          ...(savedState.intent === 'LOGIN' ? { oauthOrigin: normalizeGoogleOAuthOrigin(savedState.origin) } : {}),
          ...(savedState.intent === 'LINK' ? { oauthLink: '1' } : {}),
          ...(safeReturnTo ? { returnTo: safeReturnTo } : {}),
        }),
    };
  }

  async exchangeGoogleHandoff(params: {
    handoff: string;
    traceId: string;
  }): Promise<ApiResponse<{
    user: { id: string; email: string; name: string; username: string | null; avatar: string | null; role: string };
    accessToken: string;
    refreshToken: string;
    returnTo: string | null;
  }>> {
    const handoff = await this.prisma.googleOAuthHandoff.findUnique({
      where: { codeHash: hashOAuthSecret(params.handoff) },
    });
    const now = new Date();
    if (!handoff || handoff.consumedAt || handoff.expiresAt <= now) {
      throw this.oauthException(400, 'Google sign-in handoff is invalid or expired', params.traceId);
    }

    const result = await this.prisma.$transaction(async (tx) => {
      const claimed = await tx.googleOAuthHandoff.updateMany({
        where: { id: handoff.id, consumedAt: null, expiresAt: { gt: now } },
        data: { consumedAt: now },
      });
      if (claimed.count !== 1) {
        throw this.oauthException(409, 'Google sign-in handoff was already used', params.traceId);
      }
      await lockUserSessions(tx, handoff.userId);
      const user = await tx.user.findUnique({ where: { id: handoff.userId } }) as OAuthUser | null;
      if (!user) throw this.oauthException(404, 'User not found', params.traceId);
      this.assertActiveAccount(user.status, params.traceId);
      this.assertAdminEmailAllowed(user.role, user.email, params.traceId);

      const tokens = generateTokenPair({ userId: user.id, email: user.email, role: user.role }, getEnv().JWT_SECRET);
      const refreshTokenExpiry = new Date();
      refreshTokenExpiry.setDate(refreshTokenExpiry.getDate() + REFRESH_TOKEN_DAYS);
      await tx.refreshToken.create({ data: { token: hashRefreshToken(tokens.refreshToken), userId: user.id, expiresAt: refreshTokenExpiry } });
      await tx.user.update({ where: { id: user.id }, data: { lastLoginAt: now } });
      return { user, tokens };
    });

    await setSession(result.user.id, { email: result.user.email, role: result.user.role, loginAt: now.toISOString() });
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
        returnTo: handoff.returnTo ?? null,
      },
      trace_id: params.traceId,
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
    return this.webOAuthUrl(origin === 'REGISTER' ? '/register' : '/login', { oauthError: reason, ...(returnTo ? { returnTo } : {}) });
  }

  private googleOutcomeRedirect(
    reason: 'existing_account_required' | 'google_link_conflict',
    returnTo: string,
  ): string {
    if (reason === 'existing_account_required') {
      const destination = new URL('/login', getEnv().WEB_APP_URL);
      destination.searchParams.set('oauthError', reason);
      const safeReturnTo = normalizeReturnIntent(returnTo);
      if (safeReturnTo) destination.searchParams.set('returnTo', safeReturnTo);
      return destination.toString();
    }
    const safeReturnTo = normalizeReturnIntent(returnTo) || (reason === 'google_link_conflict' ? '/profile?tab=security' : null);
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
      throw new HttpException(
        { success: false, code: 503, message: 'Google OAuth is not configured', data: null, trace_id: traceId } as ApiResponse<null>,
        HttpStatus.SERVICE_UNAVAILABLE,
      );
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
      });
    } catch (err) {
      logger.warn({ err, event: 'auth.google.code_exchange_unavailable', traceId: params.traceId }, 'auth.google.code_exchange_unavailable');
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
    return new HttpException(
      { success: false, code, message, data: null, trace_id: traceId } as ApiResponse<null>,
      code,
    );
  }

  private assertActiveAccount(status: string, traceId: string): void {
    if (status === 'ACTIVE') return;
    throw new HttpException(
      { success: false, code: 403, message: 'Account is not active', data: null, trace_id: traceId } as ApiResponse<null>,
      HttpStatus.FORBIDDEN,
    );
  }

  private assertAdminEmailAllowed(role: string, email: string | null | undefined, traceId: string): void {
    if (role === 'ADMIN' && !isAdminEmailAllowed(email)) throw this.adminEmailDenied(traceId);
  }

  private adminEmailDenied(traceId: string): HttpException {
    return new HttpException(
      { success: false, code: 403, message: 'Admin account is not authorized', data: null, trace_id: traceId } as ApiResponse<null>,
      HttpStatus.FORBIDDEN,
    );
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
