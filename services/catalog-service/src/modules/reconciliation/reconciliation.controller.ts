import { Body, Controller, Get, Post, Req, UseGuards } from '@nestjs/common';
import { InternalGuard, InternalScopes, readHeaderValue } from '@lms/nestjs-common';
import type { ApiResponse } from '@lms/types';
import type { Request } from '../../common/http.js';
import { PrismaService } from '../../infrastructure/database/prisma.service.js';

type EnrollmentSignalSnapshot = {
  id: string;
  orderId: string;
  userId: string;
  courseId: string;
  courseVersionId: string | null;
  createdAt: string;
};

type RepairBody = {
  orderId?: unknown;
  userId?: unknown;
  courseId?: unknown;
  courseVersionId?: unknown;
  actorId?: unknown;
  reason?: unknown;
  idempotencyKey?: unknown;
  evidenceHash?: unknown;
};

@Controller('internal/reconciliation')
@UseGuards(InternalGuard)
export class ReconciliationController {
  constructor(private readonly prisma: PrismaService) {}

  @Get('enrollment-signals')
  @InternalScopes('course:reconciliation:read')
  async getEnrollmentSignalSnapshot(@Req() request: Request): Promise<ApiResponse<{ items: EnrollmentSignalSnapshot[] } | null>> {
    const traceId = readHeaderValue(request.headers['x-trace-id']);
    const orderIds = parseOrderIds(request.query.orderIds);
    if (orderIds.length === 0) {
      return { success: false, code: 400, message: 'orderIds is required', data: null, trace_id: traceId };
    }

    const rows = await this.prisma.enrollmentSignal.findMany({
      where: { orderId: { in: orderIds } },
      select: { id: true, orderId: true, userId: true, courseId: true, courseVersionId: true, createdAt: true },
      orderBy: { createdAt: 'asc' },
    });

    return {
      success: true,
      code: 200,
      message: 'Course enrollment signal reconciliation snapshot',
      data: { items: rows.map((row) => ({ ...row, createdAt: row.createdAt.toISOString() })) },
      trace_id: traceId,
    };
  }

  @Post('enrollment-signal')
  @InternalScopes('course:reconciliation:repair')
  async repairEnrollmentSignal(@Req() request: Request, @Body() body: RepairBody): Promise<ApiResponse<EnrollmentSignalSnapshot | null>> {
    const traceId = readHeaderValue(request.headers['x-trace-id']);
    const orderId = stringValue(body.orderId);
    const userId = stringValue(body.userId);
    const courseId = stringValue(body.courseId);
    const courseVersionId = stringValue(body.courseVersionId);
    const actorId = stringValue(body.actorId);
    const reason = stringValue(body.reason);
    const idempotencyKey = stringValue(body.idempotencyKey);
    const evidenceHash = stringValue(body.evidenceHash);

    if (!orderId || !userId || !courseId || !courseVersionId || !actorId || reason.length < 5 || !idempotencyKey || !evidenceHash) {
      return { success: false, code: 400, message: 'owner evidence, actor, reason and signal identity are required', data: null, trace_id: traceId };
    }

    const current = await this.prisma.enrollmentSignal.findUnique({ where: { orderId_courseId: { orderId, courseId } } });
    if (current && (current.userId !== userId || current.courseId !== courseId || current.courseVersionId !== courseVersionId)) {
      return { success: false, code: 409, message: 'Existing enrollment signal does not match owner evidence', data: null, trace_id: traceId };
    }

    const signal = current ?? await this.prisma.$transaction(async (tx) => {
      const created = await tx.enrollmentSignal.create({
        data: { orderId, userId, courseId, courseVersionId },
      });
      await tx.course.update({ where: { id: courseId }, data: { enrollmentCount: { increment: 1 } } });
      return created;
    });

    return {
      success: true,
      code: 200,
      message: current ? 'Enrollment signal already applied' : 'Enrollment signal repaired',
      data: { ...signal, createdAt: signal.createdAt.toISOString() },
      trace_id: traceId,
    };
  }
}

function parseOrderIds(value: unknown): string[] {
  const raw = Array.isArray(value) ? value.join(',') : String(value || '');
  return [...new Set(raw.split(',').map((item) => item.trim()).filter(Boolean))].slice(0, 500);
}

function stringValue(value: unknown): string {
  return typeof value === 'string' ? value.trim() : '';
}
