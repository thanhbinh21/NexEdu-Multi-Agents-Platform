import { BadRequestException, Body, Controller, ForbiddenException, Get, HttpCode, Param, Post, Query, UseGuards } from '@nestjs/common';
import { InternalGuard, InternalScopes, TraceId } from '@lms/nestjs-common';
import { authUserIdSchema } from '@lms/types';
import { InternalService } from './internal.service';
import { AdminGrantsService } from '../admin/admin-grants.service';

const paymentReauthOperations = new Set(['PAYOUT_REVEAL_BANK', 'PAYOUT_SETTLE', 'COMMERCIAL_POLICY_APPROVE']);

@Controller('internal')
@UseGuards(InternalGuard)
export class InternalController {
  constructor(
    private readonly internalService: InternalService,
    private readonly adminGrants: AdminGrantsService,
  ) {}

  @Post('admin/grants/check')
  @InternalScopes('auth:admin-grants:read')
  @HttpCode(200)
  async checkAdminGrant(@Body() body: { userId: string; capability: string; scope?: string }, @TraceId() traceId: string) {
    return this.adminGrants.checkCapability(body || { userId: '', capability: '' }, traceId);
  }

  @Post('admin/reauth/consume')
  @InternalScopes('auth:admin-reauth:consume')
  @HttpCode(200)
  async consumeAdminReauth(
    @Body() body: { actorId: string; operation: string; targetId: string; payloadHash: string; reauthToken: string },
    @TraceId() traceId: string,
  ) {
    if (!body || !paymentReauthOperations.has(body.operation)) {
      throw new ForbiddenException({ success: false, code: 403, message: 'Thao tác xác thực lại không được cấp quyền.', data: null, trace_id: traceId });
    }
    return this.adminGrants.consumeReauthProof(body, traceId);
  }

  @Post('admin/ai-reauth/consume')
  @InternalScopes('auth:ai-reauth:consume')
  @HttpCode(200)
  async consumeAiAdminReauth(
    @Body() body: { actorId: string; operation: string; targetId: string; payloadHash: string; reauthToken: string },
    @TraceId() traceId: string,
  ) {
    if (!body || body.operation !== 'ai.features.update' || body.targetId !== 'ai') {
      throw new ForbiddenException({ success: false, code: 403, message: 'Thao tác xác thực lại không được cấp quyền.', data: null, trace_id: traceId });
    }
    return this.adminGrants.consumeReauthProof(body, traceId);
  }

  @Get('system-configs')
  @InternalScopes('auth:config:read')
  async listSystemConfigs(@TraceId() traceId: string) {
    return this.internalService.listSystemConfigs(traceId);
  }

  @Get('system-configs/:key')
  @InternalScopes('auth:config:read')
  async getSystemConfig(@Param('key') key: string, @TraceId() traceId: string) {
    return this.internalService.getSystemConfig(key, traceId);
  }

  @Get('support/tickets/:id/status')
  @InternalScopes('auth:support:read')
  async getSupportTicketStatus(@Param('id') id: string, @TraceId() traceId: string) {
    return this.internalService.getSupportTicketStatus(id, traceId);
  }

  @Get('users/notification-audience')
  @InternalScopes('auth:user:broadcast-read')
  async getNotificationAudience(@Query('audience') audience: string, @TraceId() traceId: string) {
    return this.internalService.getNotificationAudience(audience, traceId);
  }

  @Get('users/:id')
  @InternalScopes('auth:user:read')
  async getUser(@Param('id') id: string, @TraceId() traceId: string) {
    return this.internalService.getUser(id, traceId);
  }

  @Get('accounts/:id/status')
  @InternalScopes('auth:account-status:read')
  async getAccountStatus(@Param('id') rawId: string, @TraceId() traceId: string) {
    const parsedId = authUserIdSchema.safeParse(rawId);
    if (!parsedId.success) throw new BadRequestException('ID tài khoản không hợp lệ');
    return this.internalService.getAccountStatus(parsedId.data, traceId);
  }

  @Get('creators/:id/eligibility')
  @InternalScopes('auth:creator:read')
  async getCreatorEligibility(@Param('id') id: string, @TraceId() traceId: string) {
    return this.internalService.getCreatorEligibility(id, traceId);
  }

  @Get('public-creators')
  @InternalScopes('auth:creator:read')
  async getPublicCreators(@TraceId() traceId: string) {
    return this.internalService.getPublicCreators(traceId);
  }

  @Get('creators/:id/credential-history')
  @InternalScopes('auth:creator:read')
  async getCreatorCredentialHistory(@Param('id') id: string, @TraceId() traceId: string) {
    return this.internalService.getCreatorCredentialHistory(id, traceId);
  }

  @Post('users/batch')
  @InternalScopes('auth:user:read')
  @HttpCode(200)
  async getBatch(@Body() body: any, @TraceId() traceId: string) {
    return this.internalService.getUsersBatch(body, traceId);
  }

  @Get('instructors')
  @InternalScopes('auth:creator:read')
  async getInstructors(@TraceId() traceId: string) {
    return this.internalService.getInstructors(traceId);
  }

  @Get('admins')
  @InternalScopes('auth:user:read')
  async getAdmins(@TraceId() traceId: string) {
    return this.internalService.getAdmins(traceId);
  }

  @Post('audit-logs')
  @InternalScopes('auth:audit:write')
  async createAuditLog(@Body() body: any, @TraceId() traceId: string) {
    return this.internalService.createAuditLog(body, traceId);
  }
}
