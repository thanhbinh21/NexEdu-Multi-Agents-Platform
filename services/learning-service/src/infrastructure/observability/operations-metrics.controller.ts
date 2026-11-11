import { Controller, Get, Req, UseGuards } from '@nestjs/common';
import { InternalGuard, InternalScopes, readHeaderValue } from '@lms/nestjs-common';
import type { ApiResponse } from '@lms/types';
import type { Request } from 'express';
import { PrismaService } from '../../prisma/prisma.service.js';
import { refreshLearningOutboxMetrics } from './outbox-metrics.js';

type OwnerMetric = {
  name: 'outbox_open_total' | 'outbox_pending_total' | 'outbox_processing_total' | 'outbox_failed_total' | 'outbox_oldest_age_seconds';
  value: number;
};

@Controller('internal/ops-metrics')
@UseGuards(InternalGuard)
export class OperationsMetricsController {
  constructor(private readonly prisma: PrismaService) {}

  @Get('outbox')
  @InternalScopes('learning:ops-metrics:read')
  async outbox(@Req() request: Request, now = new Date()): Promise<ApiResponse<OwnerMetric[]>> {
    const snapshot = await refreshLearningOutboxMetrics(this.prisma, now);
    return {
      success: true,
      code: 200,
      message: 'Owner outbox metrics',
      data: [
        { name: 'outbox_open_total', value: snapshot.pending + snapshot.processing + snapshot.failed },
        { name: 'outbox_pending_total', value: snapshot.pending },
        { name: 'outbox_processing_total', value: snapshot.processing },
        { name: 'outbox_failed_total', value: snapshot.failed },
        { name: 'outbox_oldest_age_seconds', value: snapshot.oldestAgeSeconds },
      ],
      trace_id: readHeaderValue(request.headers['x-trace-id']),
    };
  }
}
