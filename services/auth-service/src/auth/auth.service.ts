import { Injectable, HttpException, HttpStatus } from '@nestjs/common';
import type { Request } from 'express';
import bcrypt from 'bcryptjs';
import axios from 'axios';
import { z } from 'zod';
import { logger } from '@lms/logger';
import type { ApiResponse } from '@lms/types';
import { PrismaService } from '../prisma/prisma.service';
import { generateTokenPair, verifyToken } from '../lib/jwt';
import { setSession, deleteSession } from '../lib/redis';
import { getEnv } from '../lib/env';
import { writeAuditLog } from '../lib/audit';
import { withRetry } from '@lms/db-prisma';

// ─── Schemas ────────────────────────────────────────────────────────────────────

const registerSchema = z.object({
  email: z.string().email('Email không hợp lệ'),
  password: z.string().min(8, 'Mật khẩu tối thiểu 8 ký tự'),
  name: z.string().min(2, 'Tên tối thiểu 2 ký tự'),
});

const loginSchema = z.object({
  email: z.string().email('Email khong hop le'),
  password: z.string().min(1, 'Vui long nhap mat khau'),
});

const refreshSchema = z.object({
  refreshToken: z.string().min(1, 'Refresh token la bat buoc'),
});

const forgotPasswordSchema = z.object({
  email: z.string().email('Email không hợp lệ'),
});

const resetPasswordSchema = z.object({
  token: z.string().min(1, 'Reset token là bắt buộc'),
  newPassword: z.string().min(8, 'Mật khẩu tối thiểu 8 ký tự'),
});

// ─── Constants ──────────────────────────────────────────────────────────────────

const BCRYPT_SALT_ROUNDS = 10;
const REFRESH_TOKEN_DAYS = 7;
const RESET_TOKEN_MINUTES = 15;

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

    const existingUser = await withRetry(() => this.prisma.user.findUnique({ where: { email: parsed.data.email } }));
    if (existingUser) {
      throw new HttpException(
        { success: false, code: 409, message: 'Email đã được đăng ký', data: null, trace_id: traceId } as ApiResponse<null>,
        HttpStatus.CONFLICT,
      );
    }

    const hashedPassword = await bcrypt.hash(parsed.data.password, BCRYPT_SALT_ROUNDS);
    const username = await this.generateUniqueUsername(parsed.data.email);

    const user = await withRetry(() => this.prisma.user.create({
      data: {
        email: parsed.data.email, password: hashedPassword, name: parsed.data.name,
        username, role: 'STUDENT', sourceType: 'CREDENTIALS',
      },
      select: { id: true, email: true, name: true, username: true, role: true, createdAt: true },
    }));

    const env = getEnv();
    const tokens = generateTokenPair({ userId: user.id, email: user.email, role: user.role }, env.JWT_SECRET);

    const refreshTokenExpiry = new Date();
    refreshTokenExpiry.setDate(refreshTokenExpiry.getDate() + REFRESH_TOKEN_DAYS);

    await withRetry(() => this.prisma.refreshToken.create({
      data: { token: tokens.refreshToken, userId: user.id, expiresAt: refreshTokenExpiry },
    }));

    await setSession(user.id, { email: user.email, role: user.role, loginAt: new Date().toISOString() });

    logger.info({ userId: user.id, email: user.email }, 'User registered successfully');

    return {
      success: true, code: 201, message: 'Đăng ký thành công',
      data: {
        user: { id: user.id, email: user.email, name: user.name, username: user.username, role: user.role },
        accessToken: tokens.accessToken, refreshToken: tokens.refreshToken,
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

    const user = await withRetry(() => this.prisma.user.findUnique({
      where: { email: parsed.data.email },
      select: { id: true, email: true, password: true, name: true, username: true, role: true, status: true },
    }));

    if (!user) {
      throw new HttpException(
        { success: false, code: 401, message: 'Invalid email or password', data: null, trace_id: traceId } as ApiResponse<null>,
        HttpStatus.UNAUTHORIZED,
      );
    }

    this.assertActiveAccount(user.status, traceId);

    const isPasswordValid = await bcrypt.compare(parsed.data.password, user.password);
    if (!isPasswordValid) {
      throw new HttpException(
        { success: false, code: 401, message: 'Invalid email or password', data: null, trace_id: traceId } as ApiResponse<null>,
        HttpStatus.UNAUTHORIZED,
      );
    }

    const env = getEnv();
    const tokens = generateTokenPair({ userId: user.id, email: user.email, role: user.role }, env.JWT_SECRET);

    const refreshTokenExpiry = new Date();
    refreshTokenExpiry.setDate(refreshTokenExpiry.getDate() + REFRESH_TOKEN_DAYS);

    await withRetry(() => this.prisma.$transaction([
      this.prisma.user.update({ where: { id: user.id }, data: { lastLoginAt: new Date() } }),
      this.prisma.refreshToken.create({
        data: { token: tokens.refreshToken, userId: user.id, expiresAt: refreshTokenExpiry },
      }),
    ]));

    await setSession(user.id, { email: user.email, role: user.role, loginAt: new Date().toISOString() });

    logger.info({ userId: user.id, email: user.email }, 'User logged in successfully');

    return {
      success: true, code: 200, message: 'Đăng nhập thành công',
      data: {
        user: { id: user.id, email: user.email, name: user.name, username: user.username ?? null, role: user.role },
        accessToken: tokens.accessToken, refreshToken: tokens.refreshToken,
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

    const storedToken = await this.prisma.refreshToken.findUnique({
      where: { token: parsed.data.refreshToken },
      include: { user: true },
    });

    if (!storedToken) {
      throw new HttpException(
        { success: false, code: 401, message: 'Refresh token not found or revoked', data: null, trace_id: traceId } as ApiResponse<null>,
        HttpStatus.UNAUTHORIZED,
      );
    }

    if (storedToken.user.status !== 'ACTIVE') {
      await this.prisma.refreshToken.deleteMany({ where: { userId: storedToken.user.id } });
      await deleteSession(storedToken.user.id);
      this.assertActiveAccount(storedToken.user.status, traceId);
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

    if (storedToken.expiresAt < new Date()) {
      await this.prisma.refreshToken.deleteMany({ where: { id: storedToken.id } });
      throw new HttpException(
        { success: false, code: 401, message: 'Refresh token has expired', data: null, trace_id: traceId } as ApiResponse<null>,
        HttpStatus.UNAUTHORIZED,
      );
    }

    const rotated = await this.prisma.$transaction(async (tx) => {
      const deleted = await tx.refreshToken.deleteMany({
        where: { id: storedToken.id, token: parsed.data.refreshToken },
      });
      if (deleted.count === 0) return null;

      const nextTokens = generateTokenPair(
        { userId: storedToken.user.id, email: storedToken.user.email, role: storedToken.user.role },
        env.JWT_SECRET,
      );

      const refreshTokenExpiry = new Date();
      refreshTokenExpiry.setDate(refreshTokenExpiry.getDate() + REFRESH_TOKEN_DAYS);

      await tx.refreshToken.create({
        data: { token: nextTokens.refreshToken, userId: storedToken.user.id, expiresAt: refreshTokenExpiry },
      });

      return nextTokens;
    });

    if (!rotated) {
      throw new HttpException(
        { success: false, code: 409, message: 'Refresh token already rotated — concurrent refresh detected', data: null, trace_id: traceId } as ApiResponse<null>,
        HttpStatus.CONFLICT,
      );
    }

    await setSession(storedToken.user.id, {
      email: storedToken.user.email, role: storedToken.user.role, refreshedAt: new Date().toISOString(),
    });

    logger.info({ userId: storedToken.user.id }, 'Token refreshed successfully');

    return {
      success: true, code: 200, message: 'Token refreshed successfully',
      data: { accessToken: rotated.accessToken, refreshToken: rotated.refreshToken },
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
    const user = await withRetry(() => this.prisma.user.findUnique({ where: { email } }));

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
              'Content-Type': 'application/json',
              'x-internal-call': 'auth-service',
              'x-internal-secret': env.INTERNAL_SERVICE_SECRET,
              'x-trace-id': traceId,
            },
          },
        );
        logger.info({ userId: user.id }, 'Password reset email accepted for delivery');
      } catch (err) {
        await withRetry(() => this.prisma.passwordResetToken.updateMany({
          where: { tokenHash, usedAt: null },
          data: { usedAt: new Date() },
        }));
        logger.error({ err, userId: user.id, traceId }, 'Password reset email delivery failed');
      }
    } else {
      logger.info({ traceId }, 'Password reset requested for unknown or inactive email (non-enumerated)');
    }

    // Generic non-enumerating response
    return {
      success: true,
      code: 200,
      message: 'Nếu email tồn tại trong hệ thống, hướng dẫn đặt lại mật khẩu đã được gửi.',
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

      await tx.user.update({
        where: { id: resetRecord.userId },
        data: { password: hashedPassword },
      });

      // Revoke all existing sessions and refresh tokens
      await tx.refreshToken.deleteMany({
        where: { userId: resetRecord.userId },
      });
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

  // ─── Update Role (Admin) ─────────────────────────────────────────────────────

  // ─── Helpers ──────────────────────────────────────────────────────────────────

  private assertActiveAccount(status: string, traceId: string): void {
    if (status === 'ACTIVE') return;
    throw new HttpException(
      { success: false, code: 403, message: 'Account is not active', data: null, trace_id: traceId } as ApiResponse<null>,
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
