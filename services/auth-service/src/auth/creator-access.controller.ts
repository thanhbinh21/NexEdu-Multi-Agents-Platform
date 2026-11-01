import { Body, Controller, Get, HttpCode, Param, Post, Query, UseGuards } from '@nestjs/common';
import { AdminGuard, TraceId, UserId } from '@lms/nestjs-common';
import { CurrentAccountGuard } from './current-account.guard';
import { CreatorAccessService } from './creator-access.service';

@Controller('creator')
export class CreatorAccessController {
  constructor(private readonly service: CreatorAccessService) {}

  @Post('access-requests')
  @HttpCode(202)
  submitRequest(@Body() body: unknown, @TraceId() traceId: string) {
    return this.service.submitRequest(body, traceId);
  }

  @Post('invitations/validate')
  @HttpCode(200)
  validateInvitation(@Body() body: unknown, @TraceId() traceId: string) {
    return this.service.validateInvitation(body, traceId);
  }
}

@Controller('admin/creator/access-requests')
@UseGuards(AdminGuard, CurrentAccountGuard)
export class AdminCreatorAccessController {
  constructor(private readonly service: CreatorAccessService) {}

  @Get()
  list(@Query() query: unknown, @TraceId() traceId: string) {
    return this.service.listRequests(query, traceId);
  }

  @Post(':id/approve')
  @HttpCode(200)
  approve(@Param('id') id: string, @UserId() adminId: string, @TraceId() traceId: string) {
    return this.service.approve(id, adminId, traceId);
  }

  @Post(':id/reject')
  @HttpCode(200)
  reject(@Param('id') id: string, @Body() body: { reason?: unknown }, @UserId() adminId: string, @TraceId() traceId: string) {
    return this.service.reject(id, adminId, body?.reason, traceId);
  }

  @Post(':id/revoke')
  @HttpCode(200)
  revoke(@Param('id') id: string, @UserId() adminId: string, @TraceId() traceId: string) {
    return this.service.revoke(id, adminId, traceId);
  }

  @Post(':id/reissue')
  @HttpCode(200)
  reissue(@Param('id') id: string, @UserId() adminId: string, @TraceId() traceId: string) {
    return this.service.reissue(id, adminId, traceId);
  }
}
