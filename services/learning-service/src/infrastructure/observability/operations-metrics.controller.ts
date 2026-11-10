import { Controller, Get, Req, UseGuards } from '@nestjs/common';
import { InternalGuard, InternalScopes, readHeaderValue } from '@lms/nestjs-common';
import type { ApiResponse } from '@lms/types';
import type { Request } from 'express';
import { PrismaService } from '../../prisma/prisma.service.js';

type OwnerMetric = {
  name: 'outbox_open_total' | 'outbox_pending_total' | 'outbox_processing_total' | 'outbox_failed_total' | 'outbox_oldest_age_seconds';
  value: number;
};

const OPEN_OUTBOX_STATUSES = ['PENDING', 'PROCESSING', 'FAILED'] as const;

@Controller('internal/ops-metrics')
@UseGuards(InternalGuard)
export class OperationsMetricsController {
  constructor(private readonly prisma: PrismaService) {}

  @Get('outbox')
  @InternalScopes('learning:ops-metrics:read')
  async outbox(@Req() request: Request, now = new Date()): Promise<ApiResponse<OwnerMetric[]>> {
    const where = { status: { in: [...OPEN_OUTBOX_STATUSES] } };
    const [openCount, oldest, byStatus] = await Promise.all([
      this.prisma.outboxEvent.count({ where }),
      this.prisma.outboxEvent.findFirst({ where, orderBy: { createdAt: 'asc' }, select: { createdAt: true } }),
      this.prisma.outboxEvent.groupBy({ by: ['status'], _count: { id: true } }),
    ]);
    const count = (status: string) => byStatus.find((item) => item.status === status)?._count.id || 0;
    const oldestAgeSeconds = oldest
      ? Math.max(0, Math.floor((now.getTime() - oldest.createdAt.getTime()) / 1_000))
      : 0;
    return {
      success: true,
      code: 200,
      message: 'Owner outbox metrics',
      data: [
        { name: 'outbox_open_total', value: openCount },
        { name: 'outbox_pending_total', value: count('PENDING') },
        { name: 'outbox_processing_total', value: count('PROCESSING') },
        { name: 'outbox_failed_total', value: count('FAILED') },
        { name: 'outbox_oldest_age_seconds', value: oldestAgeSeconds },
      ],
      trace_id: readHeaderValue(request.headers['x-trace-id']),
    };
  }
}
