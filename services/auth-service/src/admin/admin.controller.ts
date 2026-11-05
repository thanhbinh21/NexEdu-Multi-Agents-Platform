import { Body, Controller, Get, HttpCode, Param, Patch, Post, Put, Query, Res, UseGuards } from '@nestjs/common';
import type { Response } from 'express';
import { AdminGuard, TraceId, UserId } from '@lms/nestjs-common';
import { CurrentAccountGuard } from '../auth/current-account.guard';
import { AdminService } from './admin.service';

@Controller('admin')
@UseGuards(AdminGuard, CurrentAccountGuard)
export class AdminController {
  constructor(private readonly adminService: AdminService) {}

  @Get('users')
  async listUsers(@Query() query: any, @TraceId() traceId: string) {
    return this.adminService.listUsers(query, traceId);
  }

  @Get('users/:id')
  async getUser(@Param('id') id: string, @TraceId() traceId: string) {
    return this.adminService.getUser(id, traceId);
  }

  @Patch('users/:id/role')
  async updateRole(@Param('id') id: string, @Body() body: any, @UserId() adminId: string, @TraceId() traceId: string) {
    return this.adminService.updateUserRole(id, body, adminId, traceId);
  }

  @Patch('users/:id/status')
  async updateStatus(@Param('id') id: string, @Body() body: any, @UserId() adminId: string, @TraceId() traceId: string) {
    return this.adminService.updateUserStatus(id, body, adminId, traceId);
  }

  @Patch('users/:id/creator-credential')
  async updateCreatorCredential(@Param('id') id: string, @Body() body: any, @UserId() adminId: string, @TraceId() traceId: string) {
    return this.adminService.updateCreatorCredential(id, body, adminId, traceId);
  }

  @Patch('users/:id/password')
  async updatePassword(@Param('id') id: string, @Body() body: any, @UserId() adminId: string, @TraceId() traceId: string) {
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
    const result = await this.adminService.replySupportTicket(id, body, adminId, traceId);
    response.status(result.code);
    return result;
  }
}
