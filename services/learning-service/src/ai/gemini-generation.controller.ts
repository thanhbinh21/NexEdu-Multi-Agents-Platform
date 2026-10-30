import { Body, Controller, HttpException, Post, UseGuards } from '@nestjs/common';
import { createErrorResponse, createSuccessResponse } from '@lms/types';
import { InternalGuard, InternalScopes, TraceId, type InternalScope } from '@lms/nestjs-common';
import { z } from 'zod';
import { GeminiGenerationService } from './gemini-generation.service.js';

const requestSchema = z.object({
  prompt: z.string().trim().min(1).max(24_000),
  schema: z.record(z.unknown()),
  model: z.string().trim().min(1).max(120).optional(),
  maxOutputTokens: z.number().int().min(1).max(2_000).optional(),
  requestId: z.string().uuid().optional(),
}).strict();

@Controller('internal/ai/metadata')
@UseGuards(InternalGuard)
export class GeminiGenerationController {
  constructor(private readonly generation: GeminiGenerationService) {}

  @Post('generate')
  @InternalScopes('learning:ai:metadata' as InternalScope)
  async generate(@Body() body: unknown, @TraceId() traceId: string) {
    const parsed = requestSchema.safeParse(body);
    if (!parsed.success) throw new HttpException(createErrorResponse('Invalid Gemini generation request', 400, traceId), 400);
    const properties = parsed.data.schema.properties;
    const fields = properties && typeof properties === 'object' && !Array.isArray(properties) ? Object.keys(properties) : [];
    const purpose = fields.length > 0 && fields.every(field => ['courseTitle', 'sectionTitles'].includes(field))
      ? 'creator-metadata-titles' : 'creator-metadata';
    try {
      const result = await this.generation.generate({ ...parsed.data, purpose }, traceId);
      return createSuccessResponse(result, 'Gemini generation completed', traceId);
    } catch {
      throw new HttpException(createErrorResponse('Gemini generation unavailable', 503, traceId), 503);
    }
  }
}
