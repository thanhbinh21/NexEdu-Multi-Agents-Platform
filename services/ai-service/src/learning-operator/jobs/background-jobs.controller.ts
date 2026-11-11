import { Body, Controller, HttpCode, HttpException, HttpStatus, Param, Post, Req, UseGuards } from '@nestjs/common';
import { readTraceId, InternalGuard, InternalScopes, ServicePurpose, ServiceScopes, ServiceTokenGuard } from '@lms/nestjs-common';
import type { InternalScope } from '@lms/nestjs-common';
import type { ApiResponse } from '@lms/types';
import { AgentRuntimeError, safeAgentErrorMessage, safeAgentErrorReason, safeAgentStatusCode } from '../../agent-core/agent-runtime.error.js';
import { BackgroundJobRecoveryService } from './background-job-recovery.service.js';

type ReplayRequest = { headers: Record<string, string | string[] | undefined> };
type ReplayResult = { jobId: string; targetId: string; targetRevision: number; deliveryRevision: number; status: 'RETRY_WAIT' };

function bearerToken(headers: ReplayRequest['headers']): string | undefined {
  const value = headers.authorization;
  if (typeof value !== 'string' || value.length > 8_200) return undefined;
  const match = /^Bearer ([A-Za-z0-9._~+/-]+=*)$/u.exec(value);
  return match?.[1];
}

function mappedError(error: unknown, traceId: string): never {
  const status = error instanceof AgentRuntimeError ? error.statusCode ?? safeAgentStatusCode(error.code)
    : HttpStatus.SERVICE_UNAVAILABLE;
  const code = error instanceof AgentRuntimeError ? safeAgentErrorReason(error.code) : 'UNAVAILABLE';
  const body: ApiResponse<null> = { success: false, code: status, message: safeAgentErrorMessage(code), data: null, trace_id: traceId };
  throw new HttpException(body, status);
}

@Controller('internal/ai/background-jobs')
@UseGuards(ServiceTokenGuard, InternalGuard)
@ServiceScopes('ai:jobs:replay' as InternalScope)
@ServicePurpose('ai-background-job-replay')
@InternalScopes('ai:jobs:replay' as InternalScope)
export class BackgroundJobsController {
  constructor(private readonly recovery: BackgroundJobRecoveryService) {}

  @Post(':id/replay')
  @HttpCode(HttpStatus.ACCEPTED)
  async replay(@Param('id') id: string, @Body() body: unknown, @Req() request: ReplayRequest) {
    const traceId = readTraceId(request.headers);
    const token = bearerToken(request.headers);
    if (!token) mappedError(new AgentRuntimeError('FORBIDDEN', 403), traceId);
    try {
      const data = await this.recovery.replay(id, body, token, traceId);
      return { success: true, code: HttpStatus.ACCEPTED, message: 'Đã ghi nhận yêu cầu khôi phục tác vụ.', data, trace_id: traceId };
    } catch (error) { mappedError(error, traceId); }
  }
}
