import {
  Body,
  Controller,
  Delete,
  Get,
  Header,
  HttpException,
  HttpStatus,
  Param,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { z } from 'zod';
import {
  readTraceId,
  InternalGuard,
  InternalScopes,
  ServicePurpose,
  ServiceScopes,
  ServiceTokenGuard,
} from '@lms/nestjs-common';
import type { InternalScope } from '@lms/nestjs-common';
import {
  cancelCompanionTurnRequestSchema,
  companionContextRefsSchema,
  createCompanionConversationRequestSchema,
  createCompanionRoadmapActionRequestSchema,
  createCompanionTurnRequestSchema,
  updateCompanionConversationConsentRequestSchema,
  recoverCompanionRoadmapActionRequestSchema,
  revealCompanionPracticeRequestSchema,
  selectComposedActionV1Schema,
  type OwnerAdmission,
} from '@lms/types';
import {
  AgentRuntimeError,
  safeAgentErrorMessage,
  safeAgentErrorReason,
  safeAgentStatusCode,
} from '../agent-core/agent-runtime.error.js';
import { operatorError, type TaskActor } from '../learning-operator/operator-task.service.js';
import { CompanionService } from './companion.service.js';
import { AiUseGuard } from '../integrations/auth/ai-use.guard.js';

type CompanionRequest = {
  headers: Record<string, string | string[] | undefined>;
  body?: unknown;
};

function actorFrom(req: CompanionRequest): TaskActor {
  const userId =
    (req.headers['x-user-id'] as string) ||
    ((req.body as Record<string, unknown>)?.actorId as string) ||
    '';
  const userRole = (req.headers['x-user-role'] as string) || 'learner';
  const traceId = readTraceId(req.headers);
  if (!userId) throw operatorError('UNAUTHENTICATED', 401);
  return { userId, userRole, traceId };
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
  const status = typeof (error as { status?: unknown })?.status === 'number'
    ? ((error as { status: number }).status)
    : HttpStatus.SERVICE_UNAVAILABLE;
  const rawCode = typeof (error as { code?: unknown })?.code === 'string'
    ? ((error as { code: string }).code)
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

@Controller('internal/learning-companion')
@UseGuards(ServiceTokenGuard, InternalGuard, AiUseGuard)
@InternalScopes('ai:companion:use')
export class CompanionController {
  constructor(private readonly companion: CompanionService) {}

  @Post('contexts/resolve')
  @Header('Cache-Control', 'private, no-store')
  @ServiceScopes('ai:companion:use' as InternalScope)
  @ServicePurpose('ai:companion:use')
  async resolveContexts(@Req() req: CompanionRequest, @Body() body: unknown) {
    const actor = actorFrom(req);
    try {
      const parsed = z.object({ refs: companionContextRefsSchema }).strict().safeParse(body);
      if (!parsed.success) throw new AgentRuntimeError('INVALID_INPUT', 400);
      const input = parsed.data;
      const data = await this.companion.resolveContexts(actor, input.refs);
      return { success: true, code: HttpStatus.OK, message: 'Đã kiểm tra nguồn học tập.', data, trace_id: actor.traceId };
    } catch (error) {
      return mapError(error, actor.traceId);
    }
  }

  @Get('capabilities')
  @Header('Cache-Control', 'private, no-store')
  @ServiceScopes('ai:companion:use' as InternalScope)
  @ServicePurpose('ai:companion:use')
  async capabilities(@Req() req: CompanionRequest) {
    const actor = actorFrom(req);
    return {
      success: true,
      code: HttpStatus.OK,
      message: 'Companion capabilities loaded',
      data: await this.companion.capabilities(actor),
      trace_id: actor.traceId,
    };
  }

  @Get('conversations')
  @Header('Cache-Control', 'private, no-store')
  @ServiceScopes('ai:companion:use' as InternalScope)
  @ServicePurpose('ai:companion:use')
  async listConversations(
    @Req() req: CompanionRequest,
    @Query('cursor') cursor?: string,
    @Query('limit') limit?: string,
  ) {
    const actor = actorFrom(req);
    try {
      const data = await this.companion.listConversations(actor, cursor, limit);
      return {
        success: true,
        code: HttpStatus.OK,
        message: 'Companion conversations listed',
        data,
        trace_id: actor.traceId,
      };
    } catch (error) {
      return mapError(error, actor.traceId);
    }
  }

  @Post('conversations')
  @Header('Cache-Control', 'private, no-store')
  @ServiceScopes('ai:companion:use' as InternalScope)
  @ServicePurpose('ai:companion:use')
  async createConversation(@Req() req: CompanionRequest, @Body() body: unknown) {
    const actor = actorFrom(req);
    try {
      const input = createCompanionConversationRequestSchema.parse(body);
      const data = await this.companion.createConversation(actor, input);
      return {
        success: true,
        code: HttpStatus.CREATED,
        message: 'Companion conversation created',
        data,
        trace_id: actor.traceId,
      };
    } catch (error) {
      return mapError(error, actor.traceId);
    }
  }

  @Get('conversations/:conversationId')
  @Header('Cache-Control', 'private, no-store')
  @ServiceScopes('ai:companion:use' as InternalScope)
  @ServicePurpose('ai:companion:use')
  async getConversation(
    @Param('conversationId') conversationId: string,
    @Req() req: CompanionRequest,
    @Query('cursor') cursor?: string,
    @Query('limit') limit?: string,
  ) {
    const actor = actorFrom(req);
    try {
      const data = await this.companion.getConversation(actor, conversationId, cursor, limit);
      return {
        success: true,
        code: HttpStatus.OK,
        message: 'Companion conversation loaded',
        data,
        trace_id: actor.traceId,
      };
    } catch (error) {
      return mapError(error, actor.traceId);
    }
  }

  @Delete('conversations/:conversationId')
  @Header('Cache-Control', 'private, no-store')
  @ServiceScopes('ai:companion:use' as InternalScope)
  @ServicePurpose('ai:companion:use')
  async deleteConversation(
    @Param('conversationId') conversationId: string,
    @Req() req: CompanionRequest,
  ) {
    const actor = actorFrom(req);
    try {
      const data = await this.companion.deleteConversation(actor, conversationId);
      return {
        success: true,
        code: HttpStatus.OK,
        message: 'Companion conversation deleted',
        data,
        trace_id: actor.traceId,
      };
    } catch (error) {
      return mapError(error, actor.traceId);
    }
  }

  @Post('conversations/:conversationId/turns')
  @Header('Cache-Control', 'private, no-store')
  @ServiceScopes('ai:companion:use' as InternalScope)
  @ServicePurpose('ai:companion:use')
  async createTurn(
    @Param('conversationId') conversationId: string,
    @Req() req: CompanionRequest,
    @Body() body: unknown,
  ) {
    const actor = actorFrom(req);
    try {
      const input = createCompanionTurnRequestSchema.parse(body);
      const data = await this.companion.createTurn(actor, conversationId, input);
      return {
        success: true,
        code: HttpStatus.CREATED,
        message: 'Companion turn created',
        data,
        trace_id: actor.traceId,
      };
    } catch (error) {
      return mapError(error, actor.traceId);
    }
  }

  @Post('conversations/:conversationId/consent')
  @Header('Cache-Control', 'private, no-store')
  @ServiceScopes('ai:companion:use' as InternalScope)
  @ServicePurpose('ai:companion:use')
  async updateConversationConsent(
    @Param('conversationId') conversationId: string,
    @Req() req: CompanionRequest,
    @Body() body: unknown,
  ) {
    const actor = actorFrom(req);
    try {
      const input = updateCompanionConversationConsentRequestSchema.parse(body);
      const data = await this.companion.updateConversationConsent(actor, conversationId, input);
      return { success: true, code: HttpStatus.OK, message: 'Đã cập nhật phạm vi đồng ý cho hội thoại.', data, trace_id: actor.traceId };
    } catch (error) {
      return mapError(error, actor.traceId);
    }
  }

  @Get('conversations/:conversationId/turns')
  @Header('Cache-Control', 'private, no-store')
  @ServiceScopes('ai:companion:use' as InternalScope)
  @ServicePurpose('ai:companion:use')
  async getTurnByRequest(@Param('conversationId') conversationId: string, @Req() req: CompanionRequest, @Query() query: unknown) {
    const actor = actorFrom(req);
    try {
      const { requestId } = z.object({ requestId: z.string().uuid() }).strict().parse(query);
      const data = await this.companion.getTurnByRequest(actor, z.string().uuid().parse(conversationId), requestId);
      return { success: true, code: HttpStatus.OK, message: 'Đã tìm thấy câu hỏi.', data, trace_id: actor.traceId };
    } catch (error) {
      return mapError(error, actor.traceId);
    }
  }

  @Get('conversations/:conversationId/turns/:turnId')
  @Header('Cache-Control', 'private, no-store')
  @ServiceScopes('ai:companion:use' as InternalScope)
  @ServicePurpose('ai:companion:use')
  async getTurn(
    @Param('conversationId') conversationId: string,
    @Param('turnId') turnId: string,
    @Req() req: CompanionRequest,
  ) {
    const actor = actorFrom(req);
    try {
      const data = await this.companion.getTurn(actor, conversationId, turnId);
      return {
        success: true,
        code: HttpStatus.OK,
        message: 'Companion turn loaded',
        data,
        trace_id: actor.traceId,
      };
    } catch (error) {
      return mapError(error, actor.traceId);
    }
  }

  @Post('conversations/:conversationId/turns/:turnId/cancel')
  @Header('Cache-Control', 'private, no-store')
  @ServiceScopes('ai:companion:use' as InternalScope)
  @ServicePurpose('ai:companion:use')
  async cancelTurn(
    @Param('conversationId') conversationId: string,
    @Param('turnId') turnId: string,
    @Req() req: CompanionRequest,
    @Body() body: unknown,
  ) {
    const actor = actorFrom(req);
    try {
      const input = cancelCompanionTurnRequestSchema.parse(body);
      const data = await this.companion.cancelTurn(actor, conversationId, turnId, input);
      return {
        success: true,
        code: HttpStatus.OK,
        message: 'Companion turn cancelled',
        data,
        trace_id: actor.traceId,
      };
    } catch (error) {
      return mapError(error, actor.traceId);
    }
  }

  @Post('conversations/:conversationId/actions/roadmap/select')
  @Header('Cache-Control', 'private, no-store')
  @ServiceScopes('ai:companion:use' as InternalScope)
  @ServicePurpose('ai:companion:use')
  async selectComposedAction(
    @Param('conversationId') conversationId: string,
    @Req() req: CompanionRequest,
    @Body() body: unknown,
  ) {
    const actor = actorFrom(req);
    try {
      const input = selectComposedActionV1Schema.parse(body);
      const data = await this.companion.selectComposedAction(actor, conversationId, input);
      return { success: true, code: HttpStatus.OK, message: 'Đã chọn lộ trình. Hãy kiểm tra và xác nhận thay đổi.', data, trace_id: actor.traceId };
    } catch (error) {
      return mapError(error, actor.traceId);
    }
  }

  @Post('conversations/:conversationId/actions/roadmap/prepare')
  @Header('Cache-Control', 'private, no-store')
  @ServiceScopes('ai:companion:use' as InternalScope)
  @ServicePurpose('ai:companion:use')
  async prepareRoadmapAction(
    @Param('conversationId') conversationId: string,
    @Req() req: CompanionRequest,
    @Body() body: unknown,
  ) {
    const actor = actorFrom(req);
    try {
      const input = createCompanionRoadmapActionRequestSchema.parse(body);
      const data = await this.companion.prepareRoadmapAction(actor, conversationId, input);
      return {
        success: true,
        code: HttpStatus.OK,
        message: 'Companion roadmap action prepared',
        data,
        trace_id: actor.traceId,
      };
    } catch (error) {
      return mapError(error, actor.traceId);
    }
  }

  @Post('conversations/:conversationId/actions/roadmap/bind')
  @Header('Cache-Control', 'private, no-store')
  @ServiceScopes('ai:companion:use' as InternalScope)
  @ServicePurpose('ai:companion:use')
  async bindRoadmapAction(
    @Param('conversationId') conversationId: string,
    @Req() req: CompanionRequest,
    @Body() body: { requestId: string; rawAdmission: OwnerAdmission },
  ) {
    const actor = actorFrom(req);
    try {
      const data = await this.companion.bindAdmittedRoadmapAction(
        actor,
        conversationId,
        body.requestId,
        body.rawAdmission,
      );
      return {
        success: true,
        code: HttpStatus.CREATED,
        message: 'Companion roadmap action bound',
        data,
        trace_id: actor.traceId,
      };
    } catch (error) {
      return mapError(error, actor.traceId);
    }
  }

  @Post('conversations/:conversationId/actions/roadmap/recover')
  @Header('Cache-Control', 'private, no-store')
  @ServiceScopes('ai:companion:use' as InternalScope)
  @ServicePurpose('ai:companion:use')
  async recoverRoadmapAction(
    @Param('conversationId') conversationId: string,
    @Req() req: CompanionRequest,
    @Body() body: unknown,
  ) {
    const actor = actorFrom(req);
    try {
      const input = recoverCompanionRoadmapActionRequestSchema.parse(body);
      const data = await this.companion.recoverRoadmapAction(actor, conversationId, input);
      return {
        success: true,
        code: HttpStatus.OK,
        message: 'Companion roadmap action recovered',
        data,
        trace_id: actor.traceId,
      };
    } catch (error) {
      return mapError(error, actor.traceId);
    }
  }

  @Post('conversations/:conversationId/practice/:turnId/reveal')
  @Header('Cache-Control', 'private, no-store')
  @ServiceScopes('ai:companion:use' as InternalScope)
  @ServicePurpose('ai:companion:use')
  async revealPractice(
    @Param('conversationId') conversationId: string,
    @Param('turnId') turnId: string,
    @Req() req: CompanionRequest,
    @Body() body: unknown,
  ) {
    const actor = actorFrom(req);
    try {
      const input = revealCompanionPracticeRequestSchema.parse(body);
      const data = await this.companion.revealCompanionPractice(actor, conversationId, turnId, input);
      return {
        success: true,
        code: HttpStatus.OK,
        message: 'Companion practice revealed',
        data,
        trace_id: actor.traceId,
      };
    } catch (error) {
      return mapError(error, actor.traceId);
    }
  }

  @Post('attachment-authorization')
  @Header('Cache-Control', 'private, no-store')
  @ServiceScopes('ai:companion:use' as InternalScope)
  @ServicePurpose('ai:companion:use')
  async authorizeAttachment(
    @Req() req: CompanionRequest,
    @Body() body: {
      ownerId: string;
      conversationId: string;
      requestId?: string;
      attachmentId?: string;
      operation: 'INIT' | 'UPLOAD' | 'READ' | 'INFER';
    },
  ) {
    const trace = readTraceId(req.headers);
    try {
      const data = await this.companion.authorizeAttachment(body);
      return {
        success: true,
        code: HttpStatus.OK,
        message: 'Attachment authorized',
        data,
        trace_id: trace,
      };
    } catch (error) {
      return mapError(error, trace);
    }
  }
}
