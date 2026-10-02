import { Controller, Get, Req, UseGuards } from '@nestjs/common';
import { InternalGuard, InternalScopes, readHeaderValue } from '@lms/nestjs-common';
import type { ApiResponse } from '@lms/types';
import type { Request } from '../common/http.js';
import { PrismaService } from '../prisma/prisma.service.js';

type EnrollmentSnapshot = {
  id: string;
  userId: string;
  courseId: string;
  courseVersionId: string | null;
  orderId: string;
  enrolledAt: string;
  revokedAt: string | null;
};

@Controller('internal/reconciliation')
@UseGuards(InternalGuard)
export class ReconciliationController {
  constructor(private readonly prisma: PrismaService) {}

  @Get('enrollments')
  @InternalScopes('learning:reconciliation:read')
  async getEnrollmentSnapshot(@Req() request: Request): Promise<ApiResponse<{ items: EnrollmentSnapshot[] } | null>> {
    const traceId = readHeaderValue(request.headers['x-trace-id']);
    const orderIds = parseOrderIds(request.query.orderIds);
    if (orderIds.length === 0) {
      return { success: false, code: 400, message: 'orderIds is required', data: null, trace_id: traceId };
    }

    const rows = await this.prisma.enrollment.findMany({
      where: { orderId: { in: orderIds } },
      select: {
        id: true,
        userId: true,
        courseId: true,
        courseVersionId: true,
        orderId: true,
        enrolledAt: true,
        revokedAt: true,
      },
      orderBy: { enrolledAt: 'asc' },
    });

    return {
      success: true,
      code: 200,
      message: 'Learning enrollment reconciliation snapshot',
      data: {
        items: rows.map((row) => ({
          ...row,
          enrolledAt: row.enrolledAt.toISOString(),
          revokedAt: row.revokedAt?.toISOString() ?? null,
        })),
      },
      trace_id: traceId,
    };
  }
}

function parseOrderIds(value: unknown): string[] {
  const raw = Array.isArray(value) ? value.join(',') : String(value || '');
  return [...new Set(raw.split(',').map((item) => item.trim()).filter(Boolean))].slice(0, 500);
}
