import { Body, Controller, Get, HttpCode, Param, Post, Query, UseGuards } from '@nestjs/common';
import { InternalGuard, InternalScopes, TraceId } from '@lms/nestjs-common';
import { InternalService } from './internal.service';

@Controller('internal')
@UseGuards(InternalGuard)
export class InternalController {
  constructor(private readonly internalService: InternalService) {}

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
