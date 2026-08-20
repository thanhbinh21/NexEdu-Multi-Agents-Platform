import { Controller, Get, Req, UseGuards } from '@nestjs/common';
import { InternalGuard, readHeaderValue } from '@lms/nestjs-common';
import type { ApiResponse } from '@lms/types';
import type { Request } from 'express';
import { MetricsRegistry, type MetricsName } from './metrics-registry.service.js';
import { PrismaService } from '../prisma/prisma.service.js';

@Controller('internal/metrics')
@UseGuards(InternalGuard)
export class MetricsController {
  constructor(private readonly metrics: MetricsRegistry, private readonly prisma: PrismaService) {}

  @Get()
  async snapshot(@Req() request: Request, now = new Date()): Promise<ApiResponse<Array<{ name: MetricsName; value: number }>>> {
    const [openCount, oldest, quarantineActive] = await Promise.all([
      this.prisma.anomaly.count({ where: { state: 'OPEN' } }),
      this.prisma.anomaly.findFirst({ where: { state: 'OPEN' }, orderBy: { firstSeenAt: 'asc' }, select: { firstSeenAt: true } }),
      this.prisma.kafkaQuarantine.count({ where: { state: 'ACTIVE' } }),
    ]);
    const oldestAgeSeconds = oldest ? Math.max(0, Math.floor((now.getTime() - oldest.firstSeenAt.getTime()) / 1_000)) : 0;
    const data = [
      ...this.metrics.snapshot(),
      { name: 'anomaly_open_total' as const, value: openCount },
      { name: 'anomaly_oldest_age_seconds' as const, value: oldestAgeSeconds },
      { name: 'evidence_quarantine_active_total' as const, value: quarantineActive },
    ].sort((left, right) => left.name.localeCompare(right.name));
    return {
      success: true,
      code: 200,
      message: 'Metrics snapshot',
      data,
      trace_id: readHeaderValue(request.headers['x-trace-id']),
    };
  }
}
