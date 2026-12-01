import { Body, Controller, Delete, Get, Header, HttpException, HttpStatus, Param, Post, Req, UseGuards } from '@nestjs/common';
import { readTraceId, InternalGuard, InternalScopes, ServicePurpose, ServiceScopes, ServiceTokenGuard } from '@lms/nestjs-common';
import type { InternalScope } from '@lms/nestjs-common';
import { AgentRuntimeError, safeAgentErrorMessage, safeAgentErrorReason, safeAgentStatusCode } from './agent-runtime.error.js';
import { AgentWorkspaceDraftService } from './agent-workspace-draft.service.js';
import { AiUseGuard } from '../integrations/auth/ai-use.guard.js';

type DraftRequest = { headers: Record<string, string | string[] | undefined> };
type DraftMode = 'COMPANION' | 'OPERATOR';

function actorFrom(req: DraftRequest) {
  const userId = typeof req.headers['x-user-id'] === 'string' ? req.headers['x-user-id'] : '';
  if (!userId) throw new HttpException({ success: false, code: 401, message: 'Unauthenticated', data: { reason: 'UNAUTHENTICATED' },
    trace_id: readTraceId(req.headers) }, 401);
  return { userId, userRole: typeof req.headers['x-user-role'] === 'string' ? req.headers['x-user-role'] : '', traceId: readTraceId(req.headers) };
}

function rethrowSafe(error: unknown, traceId: string): never {
  if (error instanceof HttpException) throw error;
  const runtimeError = error instanceof AgentRuntimeError ? error : undefined;
  const rawCode = runtimeError?.code ?? 'UNAVAILABLE';
  const status = runtimeError?.statusCode ?? safeAgentStatusCode(rawCode);
  const reason = safeAgentErrorReason(rawCode);
  throw new HttpException({ success: false, code: status, message: safeAgentErrorMessage(reason), data: { reason }, trace_id: traceId }, status);
}

@Controller('internal/agent-workspace/drafts')
@UseGuards(ServiceTokenGuard, InternalGuard, AiUseGuard)
export class AgentWorkspaceDraftController {
  constructor(private readonly drafts: AgentWorkspaceDraftService) {}

  private async get(mode: DraftMode, req: DraftRequest) {
    const actor = actorFrom(req);
    try {
      const data = await this.drafts.get(actor, mode);
      return { success: true, code: HttpStatus.OK, message: 'Bản nháp đã được tải.', data, trace_id: actor.traceId };
    } catch (error) { rethrowSafe(error, actor.traceId); }
  }

  private async save(mode: DraftMode, req: DraftRequest, body: unknown) {
    const actor = actorFrom(req);
    try {
      const data = await this.drafts.save(actor, mode, body);
      return { success: true, code: HttpStatus.OK, message: 'Bản nháp đã được lưu.', data, trace_id: actor.traceId };
    } catch (error) { rethrowSafe(error, actor.traceId); }
  }

  private async remove(mode: DraftMode, req: DraftRequest, body: unknown) {
    const actor = actorFrom(req);
    try {
      const data = await this.drafts.remove(actor, mode, body);
      return { success: true, code: HttpStatus.OK, message: 'Bản nháp đã được xóa.', data, trace_id: actor.traceId };
    } catch (error) { rethrowSafe(error, actor.traceId); }
  }

  @Get('companion')
  @Header('Cache-Control', 'private, no-store')
  @InternalScopes('ai:companion:use')
  @ServiceScopes('ai:companion:use' as InternalScope)
  @ServicePurpose('ai:companion:use')
  getCompanion(@Req() req: DraftRequest) { return this.get('COMPANION', req); }

  @Post('companion')
  @Header('Cache-Control', 'private, no-store')
  @InternalScopes('ai:companion:use')
  @ServiceScopes('ai:companion:use' as InternalScope)
  @ServicePurpose('ai:companion:use')
  saveCompanion(@Req() req: DraftRequest, @Body() body: unknown) { return this.save('COMPANION', req, body); }

  @Delete('companion')
  @Header('Cache-Control', 'private, no-store')
  @InternalScopes('ai:companion:use')
  @ServiceScopes('ai:companion:use' as InternalScope)
  @ServicePurpose('ai:companion:use')
  deleteCompanion(@Req() req: DraftRequest, @Body() body: unknown) { return this.remove('COMPANION', req, body); }

  @Get('operator')
  @Header('Cache-Control', 'private, no-store')
  @InternalScopes('ai:operator:use')
  @ServiceScopes('ai:operator:use' as InternalScope)
  @ServicePurpose('ai:operator:use')
  getOperator(@Req() req: DraftRequest) { return this.get('OPERATOR', req); }

  @Post('operator')
  @Header('Cache-Control', 'private, no-store')
  @InternalScopes('ai:operator:use')
  @ServiceScopes('ai:operator:use' as InternalScope)
  @ServicePurpose('ai:operator:use')
  saveOperator(@Req() req: DraftRequest, @Body() body: unknown) { return this.save('OPERATOR', req, body); }

  @Delete('operator')
  @Header('Cache-Control', 'private, no-store')
  @InternalScopes('ai:operator:use')
  @ServiceScopes('ai:operator:use' as InternalScope)
  @ServicePurpose('ai:operator:use')
  deleteOperator(@Req() req: DraftRequest, @Body() body: unknown) { return this.remove('OPERATOR', req, body); }
}
