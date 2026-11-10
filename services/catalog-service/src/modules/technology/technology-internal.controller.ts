import crypto from 'node:crypto';
import { Body, Controller, Post, Req, Res, UseGuards } from '@nestjs/common';
import { z } from 'zod';
import type { Request, Response } from '../../common/http.js';
import type { ApiResponse } from '@lms/types';
import { InternalGuard } from '@lms/nestjs-common';
import { TechnologyIngestionService } from './technology-ingestion.service.js';
import { TechnologyRetentionService } from './technology-retention.service.js';

const refreshBodySchema = z.object({
  sourceKey: z.string().trim().optional(),
});

const cleanupBodySchema = z.object({
  dryRun: z.boolean().optional(),
});

@Controller('internal/technology')
export class TechnologyInternalController {
  constructor(
    private readonly ingestion: TechnologyIngestionService,
    private readonly retention: TechnologyRetentionService,
  ) {}

  @Post('refresh')
  @UseGuards(InternalGuard)
  async refresh(@Body() body: unknown, @Req() req: Request, @Res() res: Response) {
    const traceId = (req.headers['x-trace-id'] as string) || crypto.randomUUID();
    const parsed = refreshBodySchema.safeParse(body || {});
    if (!parsed.success) {
      return res.status(400).json({
        success: false,
        code: 400,
        message: parsed.error.issues[0]?.message || 'Invalid payload',
        data: null,
        trace_id: traceId,
      });
    }

    try {
      const result = await this.ingestion.refresh(parsed.data.sourceKey);
      const response: ApiResponse<unknown> = {
        success: true,
        code: 200,
        message: 'Technology radar refresh completed',
        data: result,
        trace_id: traceId,
      };
      return res.status(200).json(response);
    } catch (error) {
      return res.status(500).json({
        success: false,
        code: 500,
        message: error instanceof Error ? error.message : 'Refresh error',
        data: null,
        trace_id: traceId,
      });
    }
  }

  @Post('cleanup')
  @UseGuards(InternalGuard)
  async cleanup(@Body() body: unknown, @Req() req: Request, @Res() res: Response) {
    const traceId = (req.headers['x-trace-id'] as string) || crypto.randomUUID();
    const parsed = cleanupBodySchema.safeParse(body || {});
    if (!parsed.success) {
      return res.status(400).json({
        success: false,
        code: 400,
        message: parsed.error.issues[0]?.message || 'Invalid payload',
        data: null,
        trace_id: traceId,
      });
    }

    try {
      const result = await this.retention.cleanup({ dryRun: parsed.data.dryRun });
      const response: ApiResponse<unknown> = {
        success: true,
        code: 200,
        message: 'Technology radar retention cleanup completed',
        data: result,
        trace_id: traceId,
      };
      return res.status(200).json(response);
    } catch (error) {
      return res.status(500).json({
        success: false,
        code: 500,
        message: error instanceof Error ? error.message : 'Cleanup error',
        data: null,
        trace_id: traceId,
      });
    }
  }
}
