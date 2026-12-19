import {
  Body,
  Controller,
  Delete,
  Get,
  Header,
  HttpCode,
  HttpException,
  HttpStatus,
  Optional,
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
  aiLearnerPreferenceConfirmV1Schema,
  aiLearnerPreferenceForgetV1Schema,
  aiPreferencesQuerySchema,
  aiProfileBatchSaveV2Schema,
  aiStudySessionCancelV1Schema,
  aiStudySessionFinishV2Schema,
  aiStudySessionHintV1Schema,
  aiStudySessionNextV2Schema,
  aiStudySessionResponseV1Schema,
  aiStudySessionRevealV1Schema,
  aiStudySessionStartRequestSchema,
  aiUnifiedCancelV1Schema,
  aiUnifiedDeleteV1Schema,
  aiUnifiedListQueryV1Schema,
  cancelCompanionTurnRequestSchema,
  acceptCompanionAccountConsentRequestSchema,
  companionContextRefsSchema,
  createCompanionConversationRequestSchema,
  createCompanionRoadmapActionRequestSchema,
  createCompanionTurnRequestSchema,
  prepareCompanionItemEditActionRequestSchema,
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
import { UnifiedWorkspaceService } from './unified-workspace.service.js';
import { StudySessionService } from './study-session.service.js';
import { ChildTaskService } from '../agent-core/child-task.service.js';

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
  if (error instanceof z.ZodError) {
    throw new HttpException(
      {
        success: false,
        code: HttpStatus.BAD_REQUEST,
        message: safeAgentErrorMessage('INVALID_INPUT'),
        data: { reason: 'INVALID_INPUT' },
        trace_id: traceId,
      },
      HttpStatus.BAD_REQUEST,
    );
  }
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

const uuidSchema = z.string().uuid();
const listQuerySchema = z.object({
  cursor: z.string().min(1).max(512).optional(),
  limit: z.union([z.number(), z.string().regex(/^\d+$/u).transform(Number)]).optional(),
  conversationId: uuidSchema.optional(),
  kind: z.string().optional(),
  status: z.string().optional(),
  includeActivity: z.union([z.literal('true'), z.literal('false')]).transform((value) => value === 'true').optional(),
}).strict();

function parseUnifiedListQuery(raw: Record<string, unknown> | undefined) {
  const parsed = listQuerySchema.parse(raw ?? {});
  return aiUnifiedListQueryV1Schema.parse({ schemaVersion: 1, ...parsed });
}

@Controller('internal/learning-companion')
@UseGuards(ServiceTokenGuard, InternalGuard, AiUseGuard)
@InternalScopes('ai:companion:use')
export class CompanionController {
  constructor(
    private readonly companion: CompanionService,
    @Optional() private readonly workspace?: UnifiedWorkspaceService,
    @Optional() private readonly study?: StudySessionService,
    @Optional() private readonly children?: ChildTaskService,
  ) {}

  private requireWorkspace(): UnifiedWorkspaceService {
    if (!this.workspace) throw operatorError('UNAVAILABLE', 503);
    return this.workspace;
  }

  private requireStudy(): StudySessionService {
    if (!this.study) throw operatorError('UNAVAILABLE', 503);
    return this.study;
  }

  private requireChildren(): ChildTaskService {
    if (!this.children) throw operatorError('UNAVAILABLE', 503);
    return this.children;
  }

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

  @Post('consent')
  @Header('Cache-Control', 'private, no-store')
  @ServiceScopes('ai:companion:use' as InternalScope)
  @ServicePurpose('ai:companion:use')
  async acceptAccountConsent(@Req() req: CompanionRequest, @Body() body: unknown) {
    const actor = actorFrom(req);
    try {
      const input = acceptCompanionAccountConsentRequestSchema.parse(body);
      const data = await this.companion.acceptAccountConsent(actor, input);
      return {
        success: true,
        code: HttpStatus.OK,
        message: 'Đã lưu xác nhận sử dụng NexEdu AI cho tài khoản.',
        data,
        trace_id: actor.traceId,
      };
    } catch (error) {
      return mapError(error, actor.traceId);
    }
  }

  @Delete('consent')
  @Header('Cache-Control', 'private, no-store')
  @ServiceScopes('ai:companion:use' as InternalScope)
  @ServicePurpose('ai:companion:use')
  async revokeAccountConsent(@Req() req: CompanionRequest) {
    const actor = actorFrom(req);
    try {
      const data = await this.companion.revokeAccountConsent(actor);
      return {
        success: true,
        code: HttpStatus.OK,
        message: 'Đã thu hồi đồng ý sử dụng NexEdu AI.',
        data,
        trace_id: actor.traceId,
      };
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
    try {
      return {
        success: true,
        code: HttpStatus.OK,
        message: 'Companion capabilities loaded',
        data: await this.companion.capabilities(actor),
        trace_id: actor.traceId,
      };
    } catch (error) {
      return mapError(error, actor.traceId);
    }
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
      const input = z.union([createCompanionRoadmapActionRequestSchema, prepareCompanionItemEditActionRequestSchema]).parse(body);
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

  @Get('history')
  @Header('Cache-Control', 'private, no-store')
  @ServiceScopes('ai:companion:use' as InternalScope)
  @ServicePurpose('ai:companion:use')
  async getUnifiedHistory(@Req() req: CompanionRequest, @Query() query: Record<string, unknown>) {
    const actor = actorFrom(req);
    try {
      const data = await this.requireWorkspace().history(actor, parseUnifiedListQuery(query));
      return { success: true, code: HttpStatus.OK, message: 'Unified AI history loaded', data, trace_id: actor.traceId };
    } catch (error) {
      return mapError(error, actor.traceId);
    }
  }

  @Get('tasks')
  @Header('Cache-Control', 'private, no-store')
  @ServiceScopes('ai:companion:use' as InternalScope)
  @ServicePurpose('ai:companion:use')
  async getUnifiedTasks(@Req() req: CompanionRequest, @Query() query: Record<string, unknown>) {
    const actor = actorFrom(req);
    try {
      const data = await this.requireWorkspace().tasks(actor, parseUnifiedListQuery(query));
      return { success: true, code: HttpStatus.OK, message: 'Unified AI tasks loaded', data, trace_id: actor.traceId };
    } catch (error) {
      return mapError(error, actor.traceId);
    }
  }

  @Post('conversations/:conversationId/sessions')
  @HttpCode(HttpStatus.ACCEPTED)
  @Header('Cache-Control', 'private, no-store')
  @ServiceScopes('ai:companion:use' as InternalScope)
  @ServicePurpose('ai:companion:use')
  async startStudySession(
    @Param('conversationId') conversationId: string,
    @Req() req: CompanionRequest,
    @Body() body: unknown,
  ) {
    const actor = actorFrom(req);
    try {
      const data = await this.requireStudy().start(actor, uuidSchema.parse(conversationId), aiStudySessionStartRequestSchema.parse(body));
      this.companion.notifyJobEnqueued?.();
      return { success: true, code: HttpStatus.ACCEPTED, message: 'Study session started', data, trace_id: actor.traceId };
    } catch (error) {
      return mapError(error, actor.traceId);
    }
  }

  @Get('conversations/:conversationId/sessions/:sessionId')
  @Header('Cache-Control', 'private, no-store')
  @ServiceScopes('ai:companion:use' as InternalScope)
  @ServicePurpose('ai:companion:use')
  async getStudySession(
    @Param('conversationId') conversationId: string,
    @Param('sessionId') sessionId: string,
    @Req() req: CompanionRequest,
  ) {
    const actor = actorFrom(req);
    try {
      const data = await this.requireStudy().get(actor, uuidSchema.parse(conversationId), uuidSchema.parse(sessionId));
      return { success: true, code: HttpStatus.OK, message: 'Study session loaded', data, trace_id: actor.traceId };
    } catch (error) {
      return mapError(error, actor.traceId);
    }
  }

  @Post('conversations/:conversationId/sessions/:sessionId/responses')
  @HttpCode(HttpStatus.ACCEPTED)
  @Header('Cache-Control', 'private, no-store')
  @ServiceScopes('ai:companion:use' as InternalScope)
  @ServicePurpose('ai:companion:use')
  async respondStudySession(
    @Param('conversationId') conversationId: string,
    @Param('sessionId') sessionId: string,
    @Req() req: CompanionRequest,
    @Body() body: unknown,
  ) {
    const actor = actorFrom(req);
    try {
      const data = await this.requireStudy().respond(actor, uuidSchema.parse(conversationId), uuidSchema.parse(sessionId), aiStudySessionResponseV1Schema.parse(body));
      this.companion.notifyJobEnqueued?.();
      return { success: true, code: HttpStatus.ACCEPTED, message: 'Study response accepted', data, trace_id: actor.traceId };
    } catch (error) {
      return mapError(error, actor.traceId);
    }
  }

  @Post('conversations/:conversationId/sessions/:sessionId/hints')
  @HttpCode(HttpStatus.ACCEPTED)
  @Header('Cache-Control', 'private, no-store')
  @ServiceScopes('ai:companion:use' as InternalScope)
  @ServicePurpose('ai:companion:use')
  async hintStudySession(
    @Param('conversationId') conversationId: string,
    @Param('sessionId') sessionId: string,
    @Req() req: CompanionRequest,
    @Body() body: unknown,
  ) {
    const actor = actorFrom(req);
    try {
      const data = await this.requireStudy().hint(actor, uuidSchema.parse(conversationId), uuidSchema.parse(sessionId), aiStudySessionHintV1Schema.parse(body));
      this.companion.notifyJobEnqueued?.();
      return { success: true, code: HttpStatus.ACCEPTED, message: 'Study hint accepted', data, trace_id: actor.traceId };
    } catch (error) {
      return mapError(error, actor.traceId);
    }
  }

  @Post('conversations/:conversationId/sessions/:sessionId/reveal')
  @HttpCode(HttpStatus.ACCEPTED)
  @Header('Cache-Control', 'private, no-store')
  @ServiceScopes('ai:companion:use' as InternalScope)
  @ServicePurpose('ai:companion:use')
  async revealStudySession(
    @Param('conversationId') conversationId: string,
    @Param('sessionId') sessionId: string,
    @Req() req: CompanionRequest,
    @Body() body: unknown,
  ) {
    const actor = actorFrom(req);
    try {
      const data = await this.requireStudy().reveal(actor, uuidSchema.parse(conversationId), uuidSchema.parse(sessionId), aiStudySessionRevealV1Schema.parse(body));
      this.companion.notifyJobEnqueued?.();
      return { success: true, code: HttpStatus.ACCEPTED, message: 'Study reveal accepted', data, trace_id: actor.traceId };
    } catch (error) {
      return mapError(error, actor.traceId);
    }
  }

  @Post('conversations/:conversationId/sessions/:sessionId/next')
  @HttpCode(HttpStatus.ACCEPTED)
  @Header('Cache-Control', 'private, no-store')
  @ServiceScopes('ai:companion:use' as InternalScope)
  @ServicePurpose('ai:companion:use')
  async nextStudySession(
    @Param('conversationId') conversationId: string,
    @Param('sessionId') sessionId: string,
    @Req() req: CompanionRequest,
    @Body() body: unknown,
  ) {
    const actor = actorFrom(req);
    try {
      const data = await this.requireStudy().next(actor, uuidSchema.parse(conversationId), uuidSchema.parse(sessionId), aiStudySessionNextV2Schema.parse(body));
      this.companion.notifyJobEnqueued?.();
      return { success: true, code: HttpStatus.ACCEPTED, message: 'Study next accepted', data, trace_id: actor.traceId };
    } catch (error) {
      return mapError(error, actor.traceId);
    }
  }

  @Post('conversations/:conversationId/sessions/:sessionId/finish')
  @HttpCode(HttpStatus.ACCEPTED)
  @Header('Cache-Control', 'private, no-store')
  @ServiceScopes('ai:companion:use' as InternalScope)
  @ServicePurpose('ai:companion:use')
  async finishStudySession(
    @Param('conversationId') conversationId: string,
    @Param('sessionId') sessionId: string,
    @Req() req: CompanionRequest,
    @Body() body: unknown,
  ) {
    const actor = actorFrom(req);
    try {
      const data = await this.requireStudy().finish(actor, uuidSchema.parse(conversationId), uuidSchema.parse(sessionId), aiStudySessionFinishV2Schema.parse(body));
      this.companion.notifyJobEnqueued?.();
      return { success: true, code: HttpStatus.ACCEPTED, message: 'Study finish accepted', data, trace_id: actor.traceId };
    } catch (error) {
      return mapError(error, actor.traceId);
    }
  }

  @Post('conversations/:conversationId/sessions/:sessionId/cancel')
  @HttpCode(HttpStatus.OK)
  @Header('Cache-Control', 'private, no-store')
  @ServiceScopes('ai:companion:use' as InternalScope)
  @ServicePurpose('ai:companion:use')
  async cancelStudySession(
    @Param('conversationId') conversationId: string,
    @Param('sessionId') sessionId: string,
    @Req() req: CompanionRequest,
    @Body() body: unknown,
  ) {
    const actor = actorFrom(req);
    try {
      const data = await this.requireStudy().cancel(actor, uuidSchema.parse(conversationId), uuidSchema.parse(sessionId), aiStudySessionCancelV1Schema.parse(body));
      return { success: true, code: HttpStatus.OK, message: 'Study session cancelled', data, trace_id: actor.traceId };
    } catch (error) {
      return mapError(error, actor.traceId);
    }
  }

  @Get('conversations/:conversationId/tasks/:taskId')
  @Header('Cache-Control', 'private, no-store')
  @ServiceScopes('ai:companion:use' as InternalScope)
  @ServicePurpose('ai:companion:use')
  async getUnifiedTask(
    @Param('conversationId') conversationId: string,
    @Param('taskId') taskId: string,
    @Req() req: CompanionRequest,
  ) {
    const actor = actorFrom(req);
    try {
      const data = await this.requireChildren().get(actor, uuidSchema.parse(conversationId), uuidSchema.parse(taskId));
      return { success: true, code: HttpStatus.OK, message: 'Unified AI task loaded', data, trace_id: actor.traceId };
    } catch (error) {
      return mapError(error, actor.traceId);
    }
  }

  @Post('conversations/:conversationId/tasks/:taskId/cancel')
  @HttpCode(HttpStatus.OK)
  @Header('Cache-Control', 'private, no-store')
  @ServiceScopes('ai:companion:use' as InternalScope)
  @ServicePurpose('ai:companion:use')
  async cancelUnifiedTask(
    @Param('conversationId') conversationId: string,
    @Param('taskId') taskId: string,
    @Req() req: CompanionRequest,
    @Body() body: unknown,
  ) {
    const actor = actorFrom(req);
    try {
      const data = await this.requireChildren().cancel(actor, uuidSchema.parse(conversationId), uuidSchema.parse(taskId), aiUnifiedCancelV1Schema.parse(body));
      return { success: true, code: HttpStatus.OK, message: 'Unified AI task cancelled', data, trace_id: actor.traceId };
    } catch (error) {
      return mapError(error, actor.traceId);
    }
  }

  @Get('conversations/:conversationId/artifacts/:artifactId')
  @Header('Cache-Control', 'private, no-store')
  @ServiceScopes('ai:companion:use' as InternalScope)
  @ServicePurpose('ai:companion:use')
  async getUnifiedArtifact(
    @Param('conversationId') conversationId: string,
    @Param('artifactId') artifactId: string,
    @Req() req: CompanionRequest,
  ) {
    const actor = actorFrom(req);
    try {
      const data = await this.requireWorkspace().artifact(actor, uuidSchema.parse(conversationId), uuidSchema.parse(artifactId));
      return { success: true, code: HttpStatus.OK, message: 'Unified AI artifact loaded', data, trace_id: actor.traceId };
    } catch (error) {
      return mapError(error, actor.traceId);
    }
  }

  @Delete('conversations/:conversationId/artifacts/:artifactId')
  @Header('Cache-Control', 'private, no-store')
  @ServiceScopes('ai:companion:use' as InternalScope)
  @ServicePurpose('ai:companion:use')
  async deleteUnifiedArtifact(
    @Param('conversationId') conversationId: string,
    @Param('artifactId') artifactId: string,
    @Req() req: CompanionRequest,
    @Body() body: unknown,
  ) {
    const actor = actorFrom(req);
    try {
      const data = await this.requireWorkspace().deleteArtifact(actor, uuidSchema.parse(conversationId), uuidSchema.parse(artifactId), aiUnifiedDeleteV1Schema.parse(body));
      return { success: true, code: HttpStatus.OK, message: 'Unified AI artifact deleted', data, trace_id: actor.traceId };
    } catch (error) {
      return mapError(error, actor.traceId);
    }
  }

  @Get('memories')
  @Header('Cache-Control', 'private, no-store')
  @ServiceScopes('ai:companion:use' as InternalScope)
  @ServicePurpose('ai:companion:use')
  async getMemories(@Req() req: CompanionRequest) {
    const actor = actorFrom(req);
    try {
      const data = await this.requireWorkspace().memories(actor);
      return { success: true, code: HttpStatus.OK, message: 'Learner memories loaded', data, trace_id: actor.traceId };
    } catch (error) {
      return mapError(error, actor.traceId);
    }
  }

  @Delete('memories/:memoryId')
  @Header('Cache-Control', 'private, no-store')
  @ServiceScopes('ai:companion:use' as InternalScope)
  @ServicePurpose('ai:companion:use')
  async forgetMemory(
    @Param('memoryId') memoryId: string,
    @Req() req: CompanionRequest,
    @Body() body: unknown,
  ) {
    const actor = actorFrom(req);
    try {
      const data = await this.requireWorkspace().forgetMemory(actor, uuidSchema.parse(memoryId), aiLearnerPreferenceForgetV1Schema.parse(body).expectedRevision);
      return { success: true, code: HttpStatus.OK, message: 'Study memory forgotten', data, trace_id: actor.traceId };
    } catch (error) {
      return mapError(error, actor.traceId);
    }
  }

  @Get('preferences')
  @Header('Cache-Control', 'private, no-store')
  @ServiceScopes('ai:companion:use' as InternalScope)
  @ServicePurpose('ai:companion:use')
  async getPreferences(@Req() req: CompanionRequest, @Query('schemaVersion') schemaVersionRaw?: string) {
    const actor = actorFrom(req);
    try {
      const query = aiPreferencesQuerySchema.parse({ ...(schemaVersionRaw !== undefined ? { schemaVersion: schemaVersionRaw } : {}) });
      const data = await this.requireWorkspace().preferences(actor, query.schemaVersion === '2' ? 2 : 1);
      return { success: true, code: HttpStatus.OK, message: 'Learner preferences loaded', data, trace_id: actor.traceId };
    } catch (error) {
      return mapError(error, actor.traceId);
    }
  }

  @Post('preferences')
  @HttpCode(HttpStatus.OK)
  @Header('Cache-Control', 'private, no-store')
  @ServiceScopes('ai:companion:use' as InternalScope)
  @ServicePurpose('ai:companion:use')
  async confirmPreference(@Req() req: CompanionRequest, @Body() body: unknown) {
    const actor = actorFrom(req);
    try {
      const parsedBody = body && typeof body === 'object' && (body as { schemaVersion?: unknown }).schemaVersion === 2
        ? aiProfileBatchSaveV2Schema.parse(body)
        : aiLearnerPreferenceConfirmV1Schema.parse(body);
      const data = await this.requireWorkspace().confirmPreference(actor, parsedBody);
      return { success: true, code: HttpStatus.OK, message: 'Learner preference saved', data, trace_id: actor.traceId };
    } catch (error) {
      return mapError(error, actor.traceId);
    }
  }

  @Delete('preferences/:preferenceId')
  @Header('Cache-Control', 'private, no-store')
  @ServiceScopes('ai:companion:use' as InternalScope)
  @ServicePurpose('ai:companion:use')
  async forgetPreference(
    @Param('preferenceId') preferenceId: string,
    @Req() req: CompanionRequest,
    @Body() body: unknown,
  ) {
    const actor = actorFrom(req);
    try {
      const data = await this.requireWorkspace().forgetPreference(actor, uuidSchema.parse(preferenceId), aiLearnerPreferenceForgetV1Schema.parse(body));
      return { success: true, code: HttpStatus.OK, message: 'Learner preference forgotten', data, trace_id: actor.traceId };
    } catch (error) {
      return mapError(error, actor.traceId);
    }
  }
}
