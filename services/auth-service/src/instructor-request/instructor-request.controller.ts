import { Controller, Get, Post, Put, Param, Body, Query, UseGuards } from '@nestjs/common';
import { AdminGuard, AuthGuard, TraceId, UserId } from '@lms/nestjs-common';
import { InstructorRequestService } from './instructor-request.service';
import { CurrentAccountGuard } from '../auth/current-account.guard';

@Controller()
export class InstructorRequestController {
  constructor(private readonly service: InstructorRequestService) {}

  @Post(['instructor/request', 'creator/application'])
  @UseGuards(AuthGuard)
  async create(@Body() body: any, @UserId() userId: string, @TraceId() traceId: string) {
    return this.service.create(body, userId, traceId);
  }

  @Get(['instructor/my-request', 'creator/application/me'])
  @UseGuards(AuthGuard, CurrentAccountGuard)
  async getMyRequest(@UserId() userId: string, @TraceId() traceId: string) {
    return this.service.getMyRequest(userId, traceId);
  }

  @Get(['admin/instructor/requests/stats', 'admin/creator/applications/stats'])
  @UseGuards(AdminGuard, CurrentAccountGuard)
  async getStats(@Query() query: any, @TraceId() traceId: string) {
    return this.service.getStats(query, traceId);
  }

  @Get(['admin/instructor/requests', 'admin/creator/applications'])
  @UseGuards(AdminGuard, CurrentAccountGuard)
  async list(@Query() query: any, @TraceId() traceId: string) {
    return this.service.list(query, traceId);
  }

  @Get(['admin/instructor/requests/:id', 'admin/creator/applications/:id'])
  @UseGuards(AdminGuard, CurrentAccountGuard)
  async getById(@Param('id') id: string, @TraceId() traceId: string) {
    return this.service.getById(id, traceId);
  }

  @Put(['admin/instructor/approve/:id', 'admin/creator/applications/:id/approve'])
  @UseGuards(AdminGuard, CurrentAccountGuard)
  async approve(@Param('id') id: string, @Body() body: any, @UserId() adminId: string, @TraceId() traceId: string) {
    return this.service.approve(id, body, adminId, traceId);
  }

  @Put(['admin/instructor/reject/:id', 'admin/creator/applications/:id/reject'])
  @UseGuards(AdminGuard, CurrentAccountGuard)
  async reject(@Param('id') id: string, @Body() body: any, @UserId() adminId: string, @TraceId() traceId: string) {
    return this.service.reject(id, body, adminId, traceId);
  }
}
