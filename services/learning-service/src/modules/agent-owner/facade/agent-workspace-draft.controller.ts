import { randomUUID } from 'node:crypto';
import { Body, Controller, Delete, Get, Header, Param, Post, Req, Res, UseGuards } from '@nestjs/common';
import { AuthGuard } from '@lms/nestjs-common';
import { z } from 'zod';
import { agentWorkspaceDraftViewSchema, deleteAgentWorkspaceDraftInputSchema, saveAgentWorkspaceDraftInputSchema } from '@lms/types';
import { AgentAccountGuard } from '../../../common/auth/active-account.guard.js';
import { readHeaderValue, type Request, type Response } from '../../../common/http.js';
import { AgentAiClient } from '../clients/ai-service-client.js';
import { AgentAiClientError } from '../clients/ai-service-client.js';
import { handleFacadeError } from './agent-facade.controller.js';
import { AgentQualificationGuard } from './qualification-guard.js';

type DraftMode = 'companion' | 'operator';
const modeSchema = z.enum(['companion', 'operator']);

function authFor(mode: DraftMode) {
  return mode === 'companion' ? { scope: 'ai:companion:use', purpose: 'ai:companion:use' }
    : { scope: 'ai:operator:use', purpose: 'ai:operator:use' };
}

@Controller('api/agent-workspace/drafts')
@UseGuards(AuthGuard, AgentAccountGuard, AgentQualificationGuard)
export class AgentWorkspaceDraftFacadeController {
  constructor(private readonly ai: AgentAiClient) {}

  private async relay(req: Request, mode: DraftMode, method: 'GET' | 'POST' | 'DELETE', body?: unknown, requestId: string = randomUUID()) {
    const userId = req.user?.userId ?? readHeaderValue(req.headers['x-user-id']);
    const userRole = req.user?.userRole ?? readHeaderValue(req.headers['x-user-role']);
    if (!userId) throw new Error('UNAUTHENTICATED');
    const traceId = readHeaderValue(req.headers['x-trace-id']);
    const auth = authFor(mode);
    return this.ai.request({ method, path: `/internal/agent-workspace/drafts/${mode}`, requestId,
      purpose: auth.purpose, scope: auth.scope, ...(body === undefined ? {} : { body }), actor: { userId, userRole, traceId } });
  }

  @Get(':mode')
  @Header('Cache-Control', 'private, no-store')
  async get(@Req() req: Request, @Param('mode') routeMode: string, @Res() res: Response) {
    const traceId = readHeaderValue(req.headers['x-trace-id']);
    try {
      const mode = modeSchema.parse(routeMode);
      const value = await this.relay(req, mode, 'GET');
      let data;
      try { data = agentWorkspaceDraftViewSchema.nullable().parse(value); } catch { throw new AgentAiClientError('UNAVAILABLE', 503); }
      if (data && data.mode !== mode.toUpperCase()) throw new AgentAiClientError('UNAVAILABLE', 503);
      return res.status(200).json({ success: true, code: 200, message: 'Bản nháp đã được tải.', data, trace_id: traceId });
    } catch (error) { handleFacadeError(error, traceId); }
  }

  @Post(':mode')
  @Header('Cache-Control', 'private, no-store')
  async save(@Req() req: Request, @Param('mode') routeMode: string, @Body() body: unknown, @Res() res: Response) {
    const traceId = readHeaderValue(req.headers['x-trace-id']);
    try {
      const mode = modeSchema.parse(routeMode);
      const input = saveAgentWorkspaceDraftInputSchema.parse(body);
      if (input.content.mode !== mode.toUpperCase()) throw new z.ZodError([]);
      const value = await this.relay(req, mode, 'POST', input, input.requestId);
      let data;
      try { data = agentWorkspaceDraftViewSchema.parse(value); } catch { throw new AgentAiClientError('UNAVAILABLE', 503); }
      if (data.mode !== mode.toUpperCase()) throw new AgentAiClientError('UNAVAILABLE', 503);
      return res.status(200).json({ success: true, code: 200, message: 'Bản nháp đã được lưu.', data, trace_id: traceId });
    } catch (error) { handleFacadeError(error, traceId); }
  }

  @Delete(':mode')
  @Header('Cache-Control', 'private, no-store')
  async remove(@Req() req: Request, @Param('mode') routeMode: string, @Body() body: unknown, @Res() res: Response) {
    const traceId = readHeaderValue(req.headers['x-trace-id']);
    try {
      const mode = modeSchema.parse(routeMode);
      const input = deleteAgentWorkspaceDraftInputSchema.parse(body);
      const value = await this.relay(req, mode, 'DELETE', input, input.requestId);
      let data;
      try { data = agentWorkspaceDraftViewSchema.parse(value); } catch { throw new AgentAiClientError('UNAVAILABLE', 503); }
      if (data.mode !== mode.toUpperCase()) throw new AgentAiClientError('UNAVAILABLE', 503);
      return res.status(200).json({ success: true, code: 200, message: 'Bản nháp đã được xóa.', data, trace_id: traceId });
    } catch (error) { handleFacadeError(error, traceId); }
  }
}
