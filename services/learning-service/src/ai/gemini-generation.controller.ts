import { AI_POLICY } from './ai-policy.js';
import { Body, Controller, HttpException, Post, UseGuards } from '@nestjs/common';
import { createErrorResponse, createSuccessResponse } from '@lms/types';
import { InternalGuard, InternalScopes, TraceId, type InternalScope } from '@lms/nestjs-common';
import { z } from 'zod';
import { GeminiGenerationService } from './gemini-generation.service.js';

const requestSchema = z.object({
  prompt: z.string().trim().min(1).max(24_000),
  schema: z.record(z.unknown()),
  model: z.enum(AI_POLICY.geminiModels).optional(),
  maxOutputTokens: z.number().int().min(1).max(2_000).optional(),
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
    if (parsed.data.model && parsed.data.model !== AI_POLICY.geminiTasks[purpose]) {
      throw new HttpException(createErrorResponse('Model does not match the metadata task policy', 400, traceId), 400);
    }
    try {
      const result = await this.generation.generate({ ...parsed.data, purpose });
      return createSuccessResponse(result, 'Gemini generation completed', traceId);
    } catch {
      throw new HttpException(createErrorResponse('Gemini generation unavailable', 503, traceId), 503);
    }
  }
}
