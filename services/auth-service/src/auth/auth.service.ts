import { Injectable, HttpException, HttpStatus } from '@nestjs/common';
import crypto from 'node:crypto';
import type { Request } from 'express';
import bcrypt from 'bcryptjs';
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

const updateRoleSchema = z.object({
  userId: z.string().min(1, 'userId is required'),
  role: z.enum(['STUDENT', 'INSTRUCTOR', 'ADMIN']),
});

// ─── Constants ──────────────────────────────────────────────────────────────────

const BCRYPT_SALT_ROUNDS = 10;
const REFRESH_TOKEN_DAYS = 7;

function readHeaderValue(value: string | string[] | undefined): string {
  if (Array.isArray(value)) return value[0] || '';
  return value || '';
}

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
      select: { id: true, email: true, password: true, name: true, username: true, role: true },
    }));

    if (!user) {
      throw new HttpException(
        { success: false, code: 401, message: 'Invalid email or password', data: null, trace_id: traceId } as ApiResponse<null>,
        HttpStatus.UNAUTHORIZED,
      );
    }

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

  async becomeEducator(req: Request, traceId: string) {
    const actorId = readHeaderValue(req.headers['x-user-id'] as string | string[] | undefined);
    if (!actorId) {
      throw new HttpException(
        { success: false, code: 401, message: 'Unauthorized - missing x-user-id header', data: null, trace_id: traceId } as ApiResponse<null>,
        HttpStatus.UNAUTHORIZED,
      );
    }

    const currentUser = await this.prisma.user.findUnique({
      where: { id: actorId }, select: { id: true, email: true, name: true, role: true },
    });

    if (!currentUser) {
      throw new HttpException(
        { success: false, code: 404, message: 'User not found', data: null, trace_id: traceId } as ApiResponse<null>,
        HttpStatus.NOT_FOUND,
      );
    }

    if (currentUser.role === 'INSTRUCTOR') {
      throw new HttpException(
        { success: false, code: 400, message: 'User is already an instructor', data: null, trace_id: traceId } as ApiResponse<null>,
        HttpStatus.BAD_REQUEST,
      );
    }

    if (currentUser.role === 'ADMIN') {
      throw new HttpException(
        { success: false, code: 400, message: 'Admin account cannot use become-educator endpoint', data: null, trace_id: traceId } as ApiResponse<null>,
        HttpStatus.BAD_REQUEST,
      );
    }

    const upgradedAt = new Date();
    const env = getEnv();
    const nextTokens = generateTokenPair(
      { userId: currentUser.id, email: currentUser.email, role: 'INSTRUCTOR' },
      env.JWT_SECRET,
    );

    const refreshTokenExpiry = new Date(upgradedAt);
    refreshTokenExpiry.setDate(refreshTokenExpiry.getDate() + REFRESH_TOKEN_DAYS);

    await this.prisma.$transaction(async (tx) => {
      await tx.user.update({ where: { id: actorId }, data: { role: 'INSTRUCTOR' } });
      await tx.$executeRaw`UPDATE "users" SET "became_instructor_at" = ${upgradedAt} WHERE "id" = ${actorId}`;
      await tx.refreshToken.deleteMany({ where: { userId: actorId } });
      await tx.refreshToken.create({
        data: { token: nextTokens.refreshToken, userId: actorId, expiresAt: refreshTokenExpiry },
      });
    });

    await setSession(actorId, { email: currentUser.email, role: 'INSTRUCTOR', upgradedAt: upgradedAt.toISOString() });

    logger.info({ actorId, previousRole: currentUser.role, newRole: 'INSTRUCTOR', traceId, timestamp: upgradedAt.toISOString() }, 'Become educator role change audit');

    await writeAuditLog({
      actorId, actorRole: 'STUDENT', action: 'BECOME_INSTRUCTOR',
      resourceType: 'USER', resourceId: actorId, targetLabel: currentUser.email,
      payload: { previousRole: currentUser.role, nextRole: 'INSTRUCTOR' }, traceId,
    }, this.prisma);

    // Note: becomeEducator originally sets x-refresh-token header.
    // In NestJS we return the data and let the controller/interceptor handle it.
    // The response shape is preserved.
    return {
      success: true, code: 200, message: 'User upgraded to instructor successfully',
      data: {
        user: { id: currentUser.id, email: currentUser.email, name: currentUser.name, role: 'INSTRUCTOR' as const },
        accessToken: nextTokens.accessToken,
        refreshToken: nextTokens.refreshToken,
      },
      trace_id: traceId,
    } as ApiResponse<any>;
  }

  // ─── Update Role (Admin) ─────────────────────────────────────────────────────

  async updateRole(body: any, traceId: string) {
    const parsed = updateRoleSchema.safeParse(body);
    if (!parsed.success) {
      throw new HttpException(
        { success: false, code: 400, message: parsed.error.errors[0].message, data: null, trace_id: traceId } as ApiResponse<null>,
        HttpStatus.BAD_REQUEST,
      );
    }

    try {
      const user = await this.prisma.user.update({
        where: { id: parsed.data.userId },
        data: { role: parsed.data.role },
        select: { id: true, email: true, name: true, role: true },
      });

      logger.info({ userId: user.id, role: user.role }, 'User role updated successfully');

      return {
        success: true, code: 200, message: 'User role updated successfully',
        data: user, trace_id: traceId,
      } as ApiResponse<any>;
    } catch (error: any) {
      if (error?.code === 'P2025') {
        throw new HttpException(
          { success: false, code: 404, message: 'User not found', data: null, trace_id: traceId } as ApiResponse<null>,
          HttpStatus.NOT_FOUND,
        );
      }
      throw error;
    }
  }

  // ─── Helpers ──────────────────────────────────────────────────────────────────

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
