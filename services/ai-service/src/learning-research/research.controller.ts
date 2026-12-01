import {
  Body,
  Controller,
  Get,
  Header,
  HttpCode,
  HttpException,
  HttpStatus,
  Inject,
  Param,
  Post,
  Query,
  Req,
  Res,
  UseGuards,
} from '@nestjs/common';
import {
  InternalGuard,
  InternalScopes,
  ServicePurpose,
  ServiceScopes,
  ServiceTokenGuard,
  readTraceId,
  type InternalScope,
} from '@lms/nestjs-common';
import {
  AgentRuntimeError,
  safeAgentErrorMessage,
  safeAgentErrorReason,
  safeAgentStatusCode,
} from '../agent-core/agent-runtime.error.js';
import { ResearchTaskService } from './research-task.service.js';
import { AiUseGuard } from '../integrations/auth/ai-use.guard.js';
import { ResearchPdfRendererService } from './report/research-pdf-renderer.service.js';

type ResearchRequest = {
  headers: Record<string, string | string[] | undefined>;
  body?: unknown;
};

type ResearchPdfResponse = {
  status(code: number): ResearchPdfResponse;
  setHeader(name: string, value: string): ResearchPdfResponse;
  send(body: Buffer): unknown;
};

function actorFrom(req: ResearchRequest): { userId: string; traceId: string } {
  const userId =
    (req.headers['x-user-id'] as string) ||
    ((req.body as Record<string, unknown>)?.actorId as string) ||
    '';
  const traceId = readTraceId(req.headers);
  if (!userId) {
    throw new HttpException(
      {
        success: false,
        code: 401,
        message: 'Bạn cần đăng nhập để sử dụng tính năng này.',
        data: { reason: 'UNAUTHENTICATED' },
        trace_id: traceId,
      },
      401,
    );
  }
  return { userId, traceId };
}

function mapError(error: unknown, traceId: string): never {
  if (error instanceof AgentRuntimeError) {
    const status = error.statusCode ?? safeAgentStatusCode(error.code);
    const reason = safeAgentErrorReason(error.code);
    throw new HttpException(
      {
        success: false,
        code: status,
        message: safeAgentErrorMessage(reason),
        data: { reason },
        trace_id: traceId,
      },
      status,
    );
  }
  const status =
    typeof (error as { status?: unknown })?.status === 'number'
      ? (error as { status: number }).status
      : HttpStatus.SERVICE_UNAVAILABLE;
  const rawCode =
    typeof (error as { code?: unknown })?.code === 'string'
      ? (error as { code: string }).code
      : 'UNAVAILABLE';
  const reason = safeAgentErrorReason(rawCode);
  throw new HttpException(
    {
      success: false,
      code: status,
      message: safeAgentErrorMessage(reason),
      data: { reason },
      trace_id: traceId,
    },
    status,
  );
}

@Controller('internal')
@UseGuards(ServiceTokenGuard, InternalGuard, AiUseGuard)
@InternalScopes('ai:companion:use')
export class ResearchController {
  constructor(
    @Inject(ResearchTaskService) private readonly researchTasks: ResearchTaskService,
    @Inject(ResearchPdfRendererService)
    private readonly pdfRenderer: ResearchPdfRendererService = new ResearchPdfRendererService(),
  ) {}

  @Get('learning-companion/research/capabilities')
  @Header('Cache-Control', 'private, no-store')
  @ServiceScopes('ai:companion:use' as InternalScope)
  @ServicePurpose('ai:companion:use')
  async getResearchCapabilities(@Req() req: ResearchRequest) {
    const actor = actorFrom(req);
    try {
      const data = await this.researchTasks.getCapabilities(actor.userId);
      return {
        success: true,
        code: HttpStatus.OK,
        message: 'Đã tải thông tin hỗ trợ nghiên cứu công nghệ.',
        data,
        trace_id: actor.traceId,
      };
    } catch (error) {
      return mapError(error, actor.traceId);
    }
  }

  @Post('learning-companion/conversations/:conversationId/research')
  @HttpCode(HttpStatus.ACCEPTED)
  @Header('Cache-Control', 'private, no-store')
  @ServiceScopes('ai:companion:use' as InternalScope)
  @ServicePurpose('ai:companion:use')
  async startConversationResearch(
    @Req() req: ResearchRequest,
    @Param('conversationId') conversationId: string,
    @Body() body: unknown,
  ) {
    const actor = actorFrom(req);
    try {
      const data = await this.researchTasks.startResearch(actor.userId, body, {
        conversationId,
        traceId: actor.traceId,
      });
      return {
        success: true,
        code: HttpStatus.ACCEPTED,
        message: 'Đã tiếp nhận yêu cầu nghiên cứu sâu.',
        data,
        trace_id: actor.traceId,
      };
    } catch (error) {
      return mapError(error, actor.traceId);
    }
  }

  @Get('learning-companion/conversations/:conversationId/research')
  @Header('Cache-Control', 'private, no-store')
  @ServiceScopes('ai:companion:use' as InternalScope)
  @ServicePurpose('ai:companion:use')
  async listConversationResearch(
    @Req() req: ResearchRequest,
    @Param('conversationId') conversationId: string,
    @Query('cursor') cursor?: string,
  ) {
    const actor = actorFrom(req);
    try {
      const data = await this.researchTasks.listResearchTasks(actor.userId, conversationId, cursor);
      return {
        success: true,
        code: HttpStatus.OK,
        message: 'Đã tải danh sách nghiên cứu sâu.',
        data,
        trace_id: actor.traceId,
      };
    } catch (error) {
      return mapError(error, actor.traceId);
    }
  }

  @Get('learning-companion/conversations/:conversationId/research/:researchTaskId/report.pdf')
  @ServiceScopes('ai:companion:use' as InternalScope)
  @ServicePurpose('ai:companion:use')
  async getConversationResearchPdf(
    @Req() req: ResearchRequest,
    @Param('conversationId') conversationId: string,
    @Param('researchTaskId') researchTaskId: string,
    @Res() res: ResearchPdfResponse,
  ) {
    const actor = actorFrom(req);
    try {
      const source = await this.researchTasks.getResearchTaskForPdf(actor.userId, researchTaskId, conversationId);
      const { buffer, filename } = await this.pdfRenderer.renderReportPdf(source);
      return res
        .status(HttpStatus.OK)
        .setHeader('Content-Type', 'application/pdf')
        .setHeader('Content-Disposition', `attachment; filename="${filename}"`)
        .setHeader('Cache-Control', 'private, no-store')
        .setHeader('X-Content-Type-Options', 'nosniff')
        .send(buffer);
    } catch (error) {
      return mapError(error, actor.traceId);
    }
  }

  @Get('learning-companion/conversations/:conversationId/research/:researchTaskId')
  @Header('Cache-Control', 'private, no-store')
  @ServiceScopes('ai:companion:use' as InternalScope)
  @ServicePurpose('ai:companion:use')
  async getConversationResearch(
    @Req() req: ResearchRequest,
    @Param('conversationId') conversationId: string,
    @Param('researchTaskId') researchTaskId: string,
  ) {
    const actor = actorFrom(req);
    try {
      const data = await this.researchTasks.getResearchTask(actor.userId, researchTaskId, conversationId);
      return {
        success: true,
        code: HttpStatus.OK,
        message: 'Đã tải kết quả nghiên cứu sâu.',
        data,
        trace_id: actor.traceId,
      };
    } catch (error) {
      return mapError(error, actor.traceId);
    }
  }

  @Post('learning-companion/conversations/:conversationId/research/:researchTaskId/cancel')
  @HttpCode(HttpStatus.OK)
  @Header('Cache-Control', 'private, no-store')
  @ServiceScopes('ai:companion:use' as InternalScope)
  @ServicePurpose('ai:companion:use')
  async cancelConversationResearch(
    @Req() req: ResearchRequest,
    @Param('conversationId') conversationId: string,
    @Param('researchTaskId') researchTaskId: string,
    @Body() body: unknown,
  ) {
    const actor = actorFrom(req);
    try {
      const data = await this.researchTasks.cancelResearchTask(
        actor.userId,
        researchTaskId,
        body,
        conversationId,
      );
      return {
        success: true,
        code: HttpStatus.OK,
        message: 'Đã cập nhật trạng thái dừng nghiên cứu sâu.',
        data,
        trace_id: actor.traceId,
      };
    } catch (error) {
      return mapError(error, actor.traceId);
    }
  }

  /** Standalone research entry points (no conversationId / parentRequestId required). */
  @Get('learning-research/tasks')
  @Header('Cache-Control', 'private, no-store')
  @ServiceScopes('ai:companion:use' as InternalScope)
  @ServicePurpose('ai:companion:use')
  async listStandaloneResearch(
    @Req() req: ResearchRequest,
    @Query('cursor') cursor?: string,
  ) {
    const actor = actorFrom(req);
    try {
      const data = await this.researchTasks.listResearchTasks(actor.userId, undefined, cursor);
      return {
        success: true,
        code: HttpStatus.OK,
        message: 'Đã tải danh sách nghiên cứu công nghệ.',
        data,
        trace_id: actor.traceId,
      };
    } catch (error) {
      return mapError(error, actor.traceId);
    }
  }

  @Post('learning-research/tasks')
  @HttpCode(HttpStatus.ACCEPTED)
  @Header('Cache-Control', 'private, no-store')
  @ServiceScopes('ai:companion:use' as InternalScope)
  @ServicePurpose('ai:companion:use')
  async startStandaloneResearch(@Req() req: ResearchRequest, @Body() body: unknown) {
    const actor = actorFrom(req);
    try {
      const data = await this.researchTasks.startResearch(actor.userId, body, {
        traceId: actor.traceId,
      });
      return {
        success: true,
        code: HttpStatus.ACCEPTED,
        message: 'Đã tiếp nhận yêu cầu nghiên cứu công nghệ.',
        data,
        trace_id: actor.traceId,
      };
    } catch (error) {
      return mapError(error, actor.traceId);
    }
  }

  @Get('learning-research/tasks/:researchTaskId/report.pdf')
  @ServiceScopes('ai:companion:use' as InternalScope)
  @ServicePurpose('ai:companion:use')
  async getStandaloneResearchPdf(
    @Req() req: ResearchRequest,
    @Param('researchTaskId') researchTaskId: string,
    @Res() res: ResearchPdfResponse,
  ) {
    const actor = actorFrom(req);
    try {
      const source = await this.researchTasks.getResearchTaskForPdf(actor.userId, researchTaskId);
      const { buffer, filename } = await this.pdfRenderer.renderReportPdf(source);
      return res
        .status(HttpStatus.OK)
        .setHeader('Content-Type', 'application/pdf')
        .setHeader('Content-Disposition', `attachment; filename="${filename}"`)
        .setHeader('Cache-Control', 'private, no-store')
        .setHeader('X-Content-Type-Options', 'nosniff')
        .send(buffer);
    } catch (error) {
      return mapError(error, actor.traceId);
    }
  }

  @Get('learning-research/tasks/:researchTaskId')
  @Header('Cache-Control', 'private, no-store')
  @ServiceScopes('ai:companion:use' as InternalScope)
  @ServicePurpose('ai:companion:use')
  async getStandaloneResearch(
    @Req() req: ResearchRequest,
    @Param('researchTaskId') researchTaskId: string,
  ) {
    const actor = actorFrom(req);
    try {
      const data = await this.researchTasks.getResearchTask(actor.userId, researchTaskId);
      return {
        success: true,
        code: HttpStatus.OK,
        message: 'Đã tải trạng thái nghiên cứu công nghệ.',
        data,
        trace_id: actor.traceId,
      };
    } catch (error) {
      return mapError(error, actor.traceId);
    }
  }

  @Post('learning-research/tasks/:researchTaskId/cancel')
  @HttpCode(HttpStatus.OK)
  @Header('Cache-Control', 'private, no-store')
  @ServiceScopes('ai:companion:use' as InternalScope)
  @ServicePurpose('ai:companion:use')
  async cancelStandaloneResearch(
    @Req() req: ResearchRequest,
    @Param('researchTaskId') researchTaskId: string,
    @Body() body: unknown,
  ) {
    const actor = actorFrom(req);
    try {
      const data = await this.researchTasks.cancelResearchTask(actor.userId, researchTaskId, body);
      return {
        success: true,
        code: HttpStatus.OK,
        message: 'Đã cập nhật trạng thái dừng nghiên cứu công nghệ.',
        data,
        trace_id: actor.traceId,
      };
    } catch (error) {
      return mapError(error, actor.traceId);
    }
  }
}
