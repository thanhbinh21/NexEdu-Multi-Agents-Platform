import { Controller, Get, HttpStatus, Req, Res } from '@nestjs/common';
import { PrismaService } from '../infrastructure/prisma/prisma.service.js';
import { AiCapabilityService } from '../capabilities/ai-capability.service.js';

type HealthRequest = { headers: Record<string, string | string[] | undefined> };
type HealthResponse = { status(code: number): HealthResponse };

function traceId(request: HealthRequest): string {
  const value = request.headers['x-trace-id'];
  return Array.isArray(value) ? value[0] || '' : typeof value === 'string' ? value : '';
}

@Controller()
export class HealthController {
  constructor(private readonly prisma: PrismaService, private readonly ai: AiCapabilityService) {}

  @Get(['healthz', 'livez'])
  live(@Req() request: HealthRequest) {
    return {
      success: true,
      code: HttpStatus.OK,
      message: 'OK',
      data: { service: 'ai-service' },
      trace_id: traceId(request),
    };
  }

  @Get('readyz')
  async ready(@Req() request: HealthRequest, @Res({ passthrough: true }) response: HealthResponse) {
    const trace = traceId(request);
    try {
      const rows = await this.prisma.$queryRaw<Array<{ ready: boolean }>>`SELECT "generation" > 0 AND "epoch" > 0 AND "state" IN ('ACTIVE', 'DRAINING', 'FROZEN') AS ready FROM public.ai_runtime_authorities WHERE "id" = 'ai'`;
      if (!rows[0]?.ready) throw new Error('AI_SCHEMA_NOT_READY');
      return {
        success: true,
        code: HttpStatus.OK,
        message: 'Ready',
        data: { service: 'ai-service', ready: true },
        trace_id: trace,
      };
    } catch {
      response.status(HttpStatus.SERVICE_UNAVAILABLE);
      return {
        success: false,
        code: HttpStatus.SERVICE_UNAVAILABLE,
        message: 'Service is not ready',
        data: { service: 'ai-service', ready: false },
        trace_id: trace,
      };
    }
  }

  @Get('capabilities')
  async capabilities(@Req() request: HealthRequest) {
    const capabilities = await this.ai.getRuntimeCapabilities();
    return {
      success: true,
      code: HttpStatus.OK,
      message: 'OK',
      data: capabilities,
      trace_id: traceId(request),
    };
  }
}
