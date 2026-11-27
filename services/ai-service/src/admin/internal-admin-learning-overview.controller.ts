import { Controller, Get, Header, Req, Res, UseGuards } from '@nestjs/common';
import { AdminGuard, InternalGuard, InternalScopes, readHeaderValue, verifyAdminCapability } from '@lms/nestjs-common';
import { logger } from '@lms/logger';
import { PrismaService } from '../infrastructure/prisma/prisma.service.js';
import { readAdminLearningOverview } from './admin-learning-overview.js';

interface AdminOverviewRequest {
  headers: Record<string, string | string[] | undefined>;
  userId?: string;
}

interface AdminOverviewResponse {
  status(code: number): AdminOverviewResponse;
  json<T>(body: T): T;
}

@Controller('internal/admin')
@UseGuards(InternalGuard, AdminGuard)
export class InternalAdminLearningOverviewController {
  constructor(private readonly prisma: PrismaService) {}

  @Get('learning-overview')
  @Header('Cache-Control', 'private, no-store')
  @InternalScopes('ai:admin-learning:read')
  async getLearningOverview(@Req() req: AdminOverviewRequest, @Res() res: AdminOverviewResponse) {
    const traceId = readHeaderValue(req.headers['x-trace-id']);
    const userId = (req.userId || readHeaderValue(req.headers['x-user-id'])).trim();
    const capability = await verifyAdminCapability({ caller: 'ai-service', userId, capability: 'ai.read', traceId });
    if (!capability.allowed) {
      return res.status(capability.code).json({
        success: false,
        code: capability.code,
        message: capability.message,
        data: null,
        trace_id: traceId,
      });
    }

    try {
      const data = await readAdminLearningOverview(this.prisma);
      return res.status(200).json({
        success: true,
        code: 200,
        message: 'Loaded AI and Agent overview.',
        data,
        trace_id: traceId,
      });
    } catch {
      logger.warn({ event: 'admin.ai_learning_overview_unavailable', traceId }, 'AI and Agent overview query failed');
      return res.status(503).json({
        success: false,
        code: 503,
        message: 'AI overview is temporarily unavailable.',
        data: null,
        trace_id: traceId,
      });
    }
  }
}
