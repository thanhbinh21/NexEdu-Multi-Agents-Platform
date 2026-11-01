import { Body, Controller, Get, Header, HttpException, Param, Post, Req, Res, UseGuards } from '@nestjs/common';
import {
  ownerAdmissionRequestSchema,
  ownerConfirmRequestSchema,
  ownerExecuteRequestSchema,
  ownerInvalidateRequestSchema,
  ownerPrepareRequestSchema,
  ownerResolveContextRequestSchema,
  ownerTaskLocatorSchema,
  type ApiResponse,
} from '@lms/types';
import { RequireUserIntent, ServicePurpose, ServiceScopes, ServiceTokenGuard, type VerifiedUserIntent } from '@lms/nestjs-common';
import { z } from 'zod';
import { PersonalRoadmapError } from '../roadmap/personal-roadmap-command.js';
import { operatorError, type TaskActor } from '../learning-operator/operator-task.service.js';
import { readHeaderValue, type Request, type Response } from '../common/http.js';
import { AgentOwnerService } from './agent-owner.service.js';

type AgentOwnerRequest = Request & { userIntent?: VerifiedUserIntent };

@Controller('internal/agent-owner')
@UseGuards(ServiceTokenGuard)
export class AgentOwnerController {
  constructor(private readonly owners: AgentOwnerService) {}

  private actor(req: AgentOwnerRequest) { return { traceId: readHeaderValue(req.headers['x-trace-id']) }; }
  private intent(req: AgentOwnerRequest): VerifiedUserIntent {
    if (!req.userIntent) throw operatorError('UNAUTHENTICATED', 401);
    return req.userIntent;
  }
  private boundedBody(raw: unknown) {
    if (Buffer.byteLength(JSON.stringify(raw ?? null), 'utf8') > 65_536) throw operatorError('INVALID_INPUT', 413);
    return raw;
  }

  private async run<T>(req: AgentOwnerRequest, res: Response, status: number, operation: () => Promise<T>) {
    const traceId = readHeaderValue(req.headers['x-trace-id']);
    try {
      const data = await operation();
      const body: ApiResponse<T> = { success: true, code: status, message: 'Yêu cầu nội bộ đã hoàn tất.', data, trace_id: traceId };
      return res.status(status).json(body);
    } catch (error) {
      const code = error instanceof PersonalRoadmapError ? error.statusCode
        : error instanceof z.ZodError ? 400 : error instanceof HttpException ? error.getStatus() : 503;
      const reason = error instanceof PersonalRoadmapError ? error.code
        : error instanceof z.ZodError ? 'INVALID_INPUT'
          : error instanceof HttpException ? code === 401 ? 'UNAUTHENTICATED' : code === 403 ? 'FORBIDDEN' : 'UNAVAILABLE'
            : 'UNAVAILABLE';
      const body: ApiResponse<{ reason: string }> = {
        success: false, code, message: 'Yêu cầu nội bộ chưa thể hoàn tất; hãy kiểm tra trạng thái trước khi thử lại.',
        data: { reason }, trace_id: traceId,
      };
      return res.status(code).json(body);
    }
  }

  @Post('tasks/admit') @Header('Cache-Control', 'private, no-store')
  @ServiceScopes('agent-owner:admit') @ServicePurpose('agent-owner:admit') @RequireUserIntent()
  admit(@Req() req: AgentOwnerRequest, @Res() res: Response, @Body() raw: unknown) {
    return this.run(req, res, 202, () => this.owners.admit(this.intent(req), ownerAdmissionRequestSchema.parse(this.boundedBody(raw))));
  }

  @Post('tasks/:taskId/prepare') @Header('Cache-Control', 'private, no-store')
  @ServiceScopes('agent-owner:prepare') @ServicePurpose('agent-owner:prepare')
  prepare(@Param('taskId') taskId: string, @Req() req: AgentOwnerRequest, @Res() res: Response, @Body() raw: unknown) {
    return this.run(req, res, 200, () => {
      const input = ownerPrepareRequestSchema.parse(this.boundedBody(raw));
      if (input.taskId !== taskId) throw operatorError('INVALID_INPUT', 400);
      return this.owners.prepare(this.actor(req), input);
    });
  }

  @Post('tasks/:taskId/confirm') @Header('Cache-Control', 'private, no-store')
  @ServiceScopes('agent-owner:confirm') @ServicePurpose('agent-owner:confirm') @RequireUserIntent()
  confirm(@Param('taskId') taskId: string, @Req() req: AgentOwnerRequest, @Res() res: Response, @Body() raw: unknown) {
    return this.run(req, res, 200, () => {
      const input = ownerConfirmRequestSchema.parse(this.boundedBody(raw));
      if (input.taskId !== taskId) throw operatorError('INVALID_INPUT', 400);
      return this.owners.confirm(this.intent(req), input);
    });
  }

  @Post('tasks/:taskId/execute') @Header('Cache-Control', 'private, no-store')
  @ServiceScopes('agent-owner:execute') @ServicePurpose('agent-owner:execute')
  execute(@Param('taskId') taskId: string, @Req() req: AgentOwnerRequest, @Res() res: Response, @Body() raw: unknown) {
    return this.run(req, res, 200, () => {
      const input = ownerExecuteRequestSchema.parse(this.boundedBody(raw));
      if (input.taskId !== taskId) throw operatorError('INVALID_INPUT', 400);
      return this.owners.execute(this.actor(req), input);
    });
  }

  @Get('tasks/:taskId/commands/:commandId') @Header('Cache-Control', 'private, no-store')
  @ServiceScopes('agent-owner:receipt') @ServicePurpose('agent-owner:receipt')
  receipt(@Param('taskId') taskId: string, @Param('commandId') commandId: string, @Req() req: AgentOwnerRequest, @Res() res: Response) {
    return this.run(req, res, 200, () => this.owners.receipt(this.actor(req), ownerTaskLocatorSchema.parse({ taskId, commandId })));
  }

  @Get('tasks/:taskId/commands/:commandId/readback') @Header('Cache-Control', 'private, no-store')
  @ServiceScopes('agent-owner:readback') @ServicePurpose('agent-owner:readback')
  readback(@Param('taskId') taskId: string, @Param('commandId') commandId: string, @Req() req: AgentOwnerRequest, @Res() res: Response) {
    return this.run(req, res, 200, () => this.owners.readback(this.actor(req), ownerTaskLocatorSchema.parse({ taskId, commandId })));
  }

  @Post('tasks/:taskId/invalidate') @Header('Cache-Control', 'private, no-store')
  @ServiceScopes('agent-owner:invalidate') @ServicePurpose('agent-owner:invalidate') @RequireUserIntent()
  invalidate(@Param('taskId') taskId: string, @Req() req: AgentOwnerRequest, @Res() res: Response, @Body() raw: unknown) {
    return this.run(req, res, 200, () => {
      const input = ownerInvalidateRequestSchema.parse(this.boundedBody(raw));
      if (input.taskId !== taskId) throw operatorError('INVALID_INPUT', 400);
      return this.owners.invalidate(this.intent(req), input);
    });
  }

  @Post('contexts/resolve') @Header('Cache-Control', 'private, no-store')
  @ServiceScopes('agent-owner:context') @ServicePurpose('agent-owner:context')
  resolveContext(@Req() req: AgentOwnerRequest, @Res() res: Response, @Body() raw: unknown) {
    return this.run(req, res, 200, () => this.owners.resolveContext(this.actor(req), ownerResolveContextRequestSchema.parse(this.boundedBody(raw))));
  }

  @Post('roadmaps/query') @Header('Cache-Control', 'private, no-store')
  @ServiceScopes('agent-owner:context') @ServicePurpose('agent-owner:context')
  queryRoadmaps(@Req() req: AgentOwnerRequest, @Res() res: Response, @Body() raw: unknown) {
    const input = z.object({ actorId: z.string().min(1).max(120) }).parse(this.boundedBody(raw));
    const actor: TaskActor = { userId: input.actorId, userRole: 'learner', traceId: readHeaderValue(req.headers['x-trace-id']) };
    return this.run(req, res, 200, () => this.owners.queryUserRoadmaps(actor));
  }

  @Post('roadmaps/detail') @Header('Cache-Control', 'private, no-store')
  @ServiceScopes('agent-owner:context') @ServicePurpose('agent-owner:context')
  getRoadmapDetail(@Req() req: AgentOwnerRequest, @Res() res: Response, @Body() raw: unknown) {
    const input = z.object({ actorId: z.string().min(1).max(120), roadmapId: z.string().uuid() }).parse(this.boundedBody(raw));
    const actor: TaskActor = { userId: input.actorId, userRole: 'learner', traceId: readHeaderValue(req.headers['x-trace-id']) };
    return this.run(req, res, 200, () => this.owners.getRoadmapDetail(actor, input.roadmapId));
  }
}
