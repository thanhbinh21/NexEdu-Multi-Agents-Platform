import { Controller, Get, Header, HttpCode, HttpException, HttpStatus, Param, Post, Query, Req, UseGuards } from '@nestjs/common';
import { aiCapabilitySchema } from '@lms/types';
import { readTraceId, ServicePurpose, ServiceScopes, ServiceTokenGuard, type VerifiedServiceAuth } from '@lms/nestjs-common';
import type { InternalScope } from '@lms/nestjs-common';
import { AiCapabilityError, AiCapabilityService } from './ai-capability.service.js';

type AuthenticatedRequest = { headers: Record<string, string | string[] | undefined>; body: unknown;
  serviceAuth?: VerifiedServiceAuth & { scopes: string[] } };

function traceId(request: AuthenticatedRequest): string {
  return readTraceId(request.headers);
}

function caller(request: AuthenticatedRequest): { issuer: string; scopes: string[] } {
  if (!request.serviceAuth?.issuer || !Array.isArray(request.serviceAuth.scopes)) throw new AiCapabilityError('FORBIDDEN');
  return { issuer: request.serviceAuth.issuer, scopes: request.serviceAuth.scopes };
}

function mapError(error: unknown, request: AuthenticatedRequest): never {
  if (error instanceof AiCapabilityError) {
    throw new HttpException({ success: false, code: error.statusCode, message: error.messageVi,
      data: { reason: error.code }, trace_id: traceId(request) }, error.statusCode);
  }
  throw new HttpException({ success: false, code: HttpStatus.SERVICE_UNAVAILABLE,
    message: 'AI hiện tạm thời không khả dụng. Vui lòng thử lại sau.', data: { reason: 'UNAVAILABLE' }, trace_id: traceId(request) }, HttpStatus.SERVICE_UNAVAILABLE);
}

@Controller('internal/ai')
@UseGuards(ServiceTokenGuard)
export class AiCapabilityController {
  constructor(private readonly ai: AiCapabilityService) {}

  @Get('capability-profiles/:capability')
  @Header('Cache-Control', 'private, no-store')
  @ServiceScopes('ai:capability:read' as InternalScope)
  @ServicePurpose('ai:capability:profile')
  async profile(@Param('capability') capability: string, @Query('operation') operation: 'ANALYSIS' | 'ROADMAP_GENERATION' | undefined,
    @Req() request: AuthenticatedRequest) {
    try {
      const auth = caller(request);
      const data = await this.ai.getCapabilityProfile(capability, auth.scopes, operation);
      return { success: true, code: HttpStatus.OK, message: 'OK', data, trace_id: traceId(request) };
    } catch (error) { return mapError(error, request); }
  }

  @Get('capabilities/:capability/requests/:requestId')
  @Header('Cache-Control', 'private, no-store')
  @ServiceScopes('ai:capability:read' as InternalScope)
  @ServicePurpose('ai:capability:get')
  async get(@Param('capability') capability: string, @Param('requestId') requestId: string, @Req() request: AuthenticatedRequest) {
    try {
      const auth = caller(request);
      const data = await this.ai.getCapabilityRequest(auth.issuer, capability, requestId, auth.scopes);
      return { success: true, code: HttpStatus.OK, message: 'OK', data, trace_id: traceId(request) };
    } catch (error) { return mapError(error, request); }
  }

  @Post('capabilities/:capability/requests')
  @HttpCode(HttpStatus.OK)
  @ServiceScopes('ai:capability:submit' as InternalScope)
  @ServicePurpose('ai:capability:submit')
  async submit(@Param('capability') capabilityValue: string, @Req() request: AuthenticatedRequest) {
    try {
      const capability = aiCapabilitySchema.safeParse(capabilityValue);
      if (!capability.success) throw new AiCapabilityError('INVALID_INPUT');
      const auth = caller(request);
      const body = request.body as { purpose?: unknown };
      if (body?.purpose !== capability.data) throw new AiCapabilityError('FORBIDDEN');
      const data = await this.ai.submitCapability(auth.issuer, request.body, auth.scopes);
      return { success: true, code: HttpStatus.OK, message: 'OK', data, trace_id: traceId(request) };
    } catch (error) { return mapError(error, request); }
  }
}
