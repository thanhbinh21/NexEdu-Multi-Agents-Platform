import { Body, Controller, HttpException, HttpStatus, Post, Req, UseGuards } from '@nestjs/common';
import { InternalGuard, readHeaderValue } from '@lms/nestjs-common';
import type { ApiResponse } from '@lms/types';
import type { Request } from 'express';
import type { EvidenceEnvelopeInput } from './evidence-normalizer.js';
import { EvidenceIngestionService } from './evidence-ingestion.service.js';

@Controller('internal/evidence')
@UseGuards(InternalGuard)
export class EvidenceController {
  constructor(private readonly ingestion: EvidenceIngestionService) {}

  @Post('ingest')
  async ingest(@Req() request: Request, @Body() body?: EvidenceEnvelopeInput): Promise<ApiResponse<{ id: string; created: boolean }>> {
    const traceId = readHeaderValue(request.headers['x-trace-id']);
    const sourceService = readHeaderValue(request.headers['x-internal-call']);
    if (!sourceService) {
      throw new HttpException(
        { success: false, code: 400, message: 'x-internal-call is required', data: null, trace_id: traceId } satisfies ApiResponse<null>,
        HttpStatus.BAD_REQUEST,
      );
    }

    try {
      const data = await this.ingestion.ingest(body ?? {}, sourceService);
      return { success: true, code: 202, message: 'Evidence accepted', data, trace_id: traceId };
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Invalid evidence payload';
      throw new HttpException(
        { success: false, code: 400, message, data: null, trace_id: traceId } satisfies ApiResponse<null>,
        HttpStatus.BAD_REQUEST,
      );
    }
  }
}
