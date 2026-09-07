import { Injectable, HttpException, HttpStatus } from '@nestjs/common';
import { logger } from '@lms/logger';
import type { ApiResponse } from '@lms/types';
import { PrismaService } from '../prisma/prisma.service';
import { writeAuditLog } from '../lib/audit';

@Injectable()
export class InternalService {
  constructor(private readonly prisma: PrismaService) {}

  async getUser(id: string, traceId: string) {
    const user = await this.prisma.user.findUnique({
      where: { id },
      select: { id: true, email: true, name: true, username: true, role: true },
    });
    if (!user) {
      throw new HttpException(
        { success: false, code: 404, message: 'User not found', data: null, trace_id: traceId } as ApiResponse<null>,
        HttpStatus.NOT_FOUND,
      );
    }
    return { success: true, code: 200, message: 'OK', data: user, trace_id: traceId } as ApiResponse<any>;
  }

  async getCreatorEligibility(id: string, traceId: string) {
    const user = await this.prisma.user.findUnique({ where: { id }, select: { id: true, role: true, status: true } });
    if (!user) {
      throw new HttpException(
        { success: false, code: 404, message: 'User not found', data: null, trace_id: traceId } as ApiResponse<null>,
        HttpStatus.NOT_FOUND,
      );
    }
    const application = await this.prisma.instructorRequest.findFirst({
      where: { userId: id }, orderBy: { createdAt: 'desc' }, select: { status: true, id: true },
    });
    const creatorRole = String(user.role) === 'CREATOR' || String(user.role) === 'INSTRUCTOR';
    return {
      success: true,
      code: 200,
      message: 'OK',
      data: {
        eligible: creatorRole && user.status === 'ACTIVE' && application?.status === 'approved',
        role: user.role,
        applicationStatus: application?.status || 'not_submitted',
        applicationId: application?.id || null,
      },
      trace_id: traceId,
    } as ApiResponse<any>;
  }

  async getUsersBatch(body: any, traceId: string) {
    const { userIds } = body as { userIds?: string[] };
    if (!userIds || !Array.isArray(userIds) || userIds.length === 0) {
      throw new HttpException(
        { success: false, code: 400, message: 'userIds array is required', data: null, trace_id: traceId } as ApiResponse<null>,
        HttpStatus.BAD_REQUEST,
      );
    }

    const limitedIds = userIds.slice(0, 100);
    const users = await this.prisma.user.findMany({
      where: { id: { in: limitedIds } },
      select: { id: true, name: true, email: true, username: true, role: true },
    });

    const usersMap: Record<string, { name: string; email: string; username: string | null; role: string }> = {};
    for (const user of users) {
      usersMap[user.id] = { name: user.name, email: user.email, username: user.username, role: user.role };
    }

    return { success: true, code: 200, message: 'OK', data: { users: usersMap }, trace_id: traceId } as ApiResponse<any>;
  }

  async getInstructors(traceId: string) {
    const instructors = await this.prisma.user.findMany({
      where: { role: { in: ['CREATOR', 'INSTRUCTOR'] as any } },
      select: { id: true, name: true, email: true, username: true, role: true },
      orderBy: { name: 'asc' },
    });
    return { success: true, code: 200, message: 'OK', data: { users: instructors }, trace_id: traceId } as ApiResponse<any>;
  }

  async getAdmins(traceId: string) {
    const admins = await this.prisma.user.findMany({
      where: { role: 'ADMIN', status: 'ACTIVE' },
      select: { id: true, name: true, email: true, username: true, role: true },
      orderBy: { name: 'asc' },
      take: 100,
    });
    return { success: true, code: 200, message: 'OK', data: { users: admins }, trace_id: traceId } as ApiResponse<any>;
  }

  async createAuditLog(body: any, traceId: string) {
    try {
      await writeAuditLog({ ...body, traceId }, this.prisma);
      return { success: true, code: 201, message: 'Audit log created', data: null, trace_id: traceId } as ApiResponse<null>;
    } catch (error) {
      logger.error({ error, traceId }, 'createAuditLog internal error');
      throw new HttpException(
        { success: false, code: 500, message: 'Failed to create audit log', data: null, trace_id: traceId } as ApiResponse<null>,
        HttpStatus.INTERNAL_SERVER_ERROR,
      );
    }
  }
}
