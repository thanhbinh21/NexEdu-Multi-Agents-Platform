import { Body, Controller, Get, HttpCode, HttpException, HttpStatus, Param, Patch, Post, Put, Query, Res, UseGuards } from '@nestjs/common';
import type { Response } from 'express';
import { AdminGuard, TraceId, UserId, hashEvidence } from '@lms/nestjs-common';
import { CurrentAccountGuard } from '../auth/current-account.guard';
import { AdminService } from './admin.service';
import { AdminGrantsService } from './admin-grants.service';

@Controller('admin')
@UseGuards(AdminGuard, CurrentAccountGuard)
export class AdminController {
  constructor(
    private readonly adminService: AdminService,
    private readonly adminGrants: AdminGrantsService,
  ) {}

  private async requireGrantAndReauth(params: {
    adminId: string;
    capability: string;
    operation?: string;
    targetId?: string;
    payloadHash?: string;
    reauthToken?: string;
    traceId: string;
  }) {
    const cap = await this.adminGrants.checkCapability({ userId: params.adminId, capability: params.capability }, params.traceId);
    if (!cap.data.allowed) {
      throw new HttpException(
        { success: false, code: 403, message: 'Tài khoản chưa được cấp quyền cho thao tác này.', data: null, trace_id: params.traceId },
        HttpStatus.FORBIDDEN,
      );
    }
    if (params.operation && params.targetId && params.payloadHash) {
      const token = typeof params.reauthToken === 'string' ? params.reauthToken.trim() : '';
      if (!token) {
        throw new HttpException(
          { success: false, code: 403, message: 'Thao tác nhạy cảm yêu cầu xác thực lại mật khẩu quản trị.', data: null, trace_id: params.traceId },
          HttpStatus.FORBIDDEN,
        );
      }
      const consumed = await this.adminGrants.consumeReauthProof({
        actorId: params.adminId,
        operation: params.operation,
        targetId: params.targetId,
        payloadHash: params.payloadHash,
        reauthToken: token,
      }, params.traceId);
      if (!consumed.data.valid) {
        throw new HttpException(
          { success: false, code: 403, message: 'Mã xác thực lại không hợp lệ, đã hết hạn hoặc không khớp thao tác.', data: null, trace_id: params.traceId },
          HttpStatus.FORBIDDEN,
        );
      }
    }
  }

  @Get('grants')
  async listGrants(@TraceId() traceId: string) {
    return this.adminGrants.listGrants(traceId);
  }

  @Get('grants/me')
  async getMyGrants(@UserId() adminId: string, @TraceId() traceId: string) {
    return this.adminGrants.getMyEffectiveCapabilities(adminId, traceId);
  }

  @Post('grants')
  async createGrant(@Body() body: any, @UserId() adminId: string, @TraceId() traceId: string) {
    await this.requireGrantAndReauth({ adminId, capability: 'config.edit', traceId });
    return this.adminGrants.createGrant(body, adminId, traceId);
  }

  @Post('grants/:id/revoke')
  @HttpCode(200)
  async revokeGrant(@Param('id') id: string, @Body() body: any, @UserId() adminId: string, @TraceId() traceId: string) {
    await this.requireGrantAndReauth({ adminId, capability: 'config.edit', traceId });
    return this.adminGrants.revokeGrant(id, body, adminId, traceId);
  }

  @Post('reauth/verify')
  @HttpCode(200)
  async verifyReauth(@Body() body: any, @UserId() adminId: string, @TraceId() traceId: string) {
    return this.adminGrants.issueReauthProof(body, adminId, traceId);
  }

  @Get('users')
  async listUsers(@Query() query: any, @TraceId() traceId: string) {
    return this.adminService.listUsers(query, traceId);
  }

  @Post('users/export')
  @HttpCode(200)
  async exportUsers(@Body() body: any, @UserId() adminId: string, @TraceId() traceId: string) {
    const includeEmail = Boolean(body?.includeEmail);
    await this.requireGrantAndReauth({
      adminId,
      capability: includeEmail ? 'people.export_pii' : 'people.read',
      traceId,
    });
    if (includeEmail) {
      await this.adminService.precheckExportUsersLimit(body, traceId);
      await this.requireGrantAndReauth({
        adminId,
        capability: 'people.export_pii',
        operation: 'USER_EXPORT_PII',
        targetId: 'users-export',
        payloadHash: hashEvidence({
          role: body?.role ?? null,
          status: body?.status ?? null,
          search: body?.search ?? null,
          includeEmail: true,
        }),
        reauthToken: body?.reauthToken,
        traceId,
      });
    }
    return this.adminService.exportUsers(body, adminId, traceId, includeEmail);
  }

  @Get('users/:id')
  async getUser(@Param('id') id: string, @TraceId() traceId: string) {
    return this.adminService.getUser(id, traceId);
  }

  @Get('users/:id/sessions')
  async listUserSessions(@Param('id') id: string, @TraceId() traceId: string) {
    return this.adminService.listUserSessions(id, traceId);
  }

  @Post('users/:id/sessions/:sessionId/revoke')
  @HttpCode(200)
  async revokeUserSession(
    @Param('id') id: string,
    @Param('sessionId') sessionId: string,
    @Body() body: any,
    @UserId() adminId: string,
    @TraceId() traceId: string,
  ) {
    await this.requireGrantAndReauth({ adminId, capability: 'people.manage', traceId });
    return this.adminService.revokeUserSession(id, sessionId, adminId, body?.reason, traceId);
  }

  @Patch('users/:id/role')
  async updateRole(@Param('id') id: string, @Body() body: any, @UserId() adminId: string, @TraceId() traceId: string) {
    await this.requireGrantAndReauth({ adminId, capability: 'people.manage', traceId });
    return this.adminService.updateUserRole(id, body, adminId, traceId);
  }

  @Patch('users/:id/status')
  async updateStatus(@Param('id') id: string, @Body() body: any, @UserId() adminId: string, @TraceId() traceId: string) {
    await this.requireGrantAndReauth({ adminId, capability: 'people.manage', traceId });
    return this.adminService.updateUserStatus(id, body, adminId, traceId);
  }

  @Patch('users/:id/creator-credential')
  async updateCreatorCredential(@Param('id') id: string, @Body() body: any, @UserId() adminId: string, @TraceId() traceId: string) {
    await this.requireGrantAndReauth({ adminId, capability: 'creator.review', traceId });
    return this.adminService.updateCreatorCredential(id, body, adminId, traceId);
  }

  @Patch('users/:id/password')
  async updatePassword(@Param('id') id: string, @Body() body: any, @UserId() adminId: string, @TraceId() traceId: string) {
    const reason = typeof body?.reason === 'string' ? body.reason.trim() : '';
    if (reason.length < 5) {
      throw new HttpException(
        { success: false, code: 400, message: 'Cần ghi rõ lý do đặt lại mật khẩu (tối thiểu 5 ký tự).', data: null, trace_id: traceId },
        HttpStatus.BAD_REQUEST,
      );
    }
    await this.requireGrantAndReauth({ adminId, capability: 'people.credential.reset', traceId });
    await this.adminService.precheckPasswordResetTarget(id, body, traceId);
    await this.requireGrantAndReauth({
      adminId,
      capability: 'people.credential.reset',
      operation: 'USER_PASSWORD_RESET',
      targetId: id,
      payloadHash: hashEvidence({ userId: id, reason }),
      reauthToken: body?.reauthToken,
      traceId,
    });
    return this.adminService.updateUserPassword(id, body, adminId, traceId);
  }

  @Get('stats')
  async getStats(@TraceId() traceId: string) {
    return this.adminService.getStats(traceId);
  }

  @Get('audit-logs')
  async listAuditLogs(@Query() query: any, @TraceId() traceId: string) {
    return this.adminService.listAuditLogs(query, traceId);
  }

  @Get('system-configs')
  async listSystemConfigs(@TraceId() traceId: string) {
    return this.adminService.listSystemConfigs(traceId);
  }

  @Put('system-configs')
  @HttpCode(200)
  async upsertSystemConfig(@Body() body: any, @UserId() adminId: string, @TraceId() traceId: string) {
    await this.requireGrantAndReauth({ adminId, capability: 'config.edit', traceId });
    return this.adminService.upsertSystemConfig(body, adminId, traceId);
  }

  @Get('support/tickets')
  async listSupportTickets(@Query() query: any, @TraceId() traceId: string) {
    return this.adminService.listSupportTickets(query, traceId);
  }

  @Get('notification-audience')
  async getNotificationAudienceCount(@Query('audience') audience: string, @TraceId() traceId: string) {
    return this.adminService.getNotificationAudienceCount(audience, traceId);
  }

  @Get('support/metrics')
  async getSupportMetrics(@Query() query: any, @TraceId() traceId: string) {
    return this.adminService.getSupportMetrics(query, traceId);
  }

  @Patch('support/tickets/:id')
  async updateSupportTicket(@Param('id') id: string, @Body() body: any, @UserId() adminId: string, @TraceId() traceId: string) {
    await this.requireGrantAndReauth({ adminId, capability: 'support.manage', traceId });
    return this.adminService.updateSupportTicket(id, body, adminId, traceId);
  }

  @Post('support/tickets/:id/replies')
  async replySupportTicket(
    @Param('id') id: string,
    @Body() body: any,
    @UserId() adminId: string,
    @TraceId() traceId: string,
    @Res({ passthrough: true }) response: Response,
  ) {
    await this.requireGrantAndReauth({ adminId, capability: 'support.manage', traceId });
    const result = await this.adminService.replySupportTicket(id, body, adminId, traceId);
    response.status(result.code);
    return result;
  }
}
