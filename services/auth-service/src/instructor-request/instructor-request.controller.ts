import { Controller, Get, Post, Put, Param, Body, Query, UseGuards } from '@nestjs/common';
import { AuthGuard } from '../common/guards/auth.guard';
import { AdminGuard } from '../common/guards/admin.guard';
import { UserId } from '../common/decorators/user-id.decorator';
import { TraceId } from '../common/decorators/trace-id.decorator';
import { InstructorRequestService } from './instructor-request.service';

@Controller()
export class InstructorRequestController {
  constructor(private readonly service: InstructorRequestService) {}

  @Post('instructor/request')
  @UseGuards(AuthGuard)
  async create(@Body() body: any, @UserId() userId: string, @TraceId() traceId: string) {
    return this.service.create(body, userId, traceId);
  }

  @Get('instructor/my-request')
  @UseGuards(AuthGuard)
  async getMyRequest(@UserId() userId: string, @TraceId() traceId: string) {
    return this.service.getMyRequest(userId, traceId);
  }

  @Get('admin/instructor/requests/stats')
  @UseGuards(AdminGuard)
  async getStats(@TraceId() traceId: string) {
    return this.service.getStats(traceId);
  }

  @Get('admin/instructor/requests')
  @UseGuards(AdminGuard)
  async list(@Query() query: any, @TraceId() traceId: string) {
    return this.service.list(query, traceId);
  }

  @Get('admin/instructor/requests/:id')
  @UseGuards(AdminGuard)
  async getById(@Param('id') id: string, @TraceId() traceId: string) {
    return this.service.getById(id, traceId);
  }

  @Put('admin/instructor/approve/:id')
  @UseGuards(AdminGuard)
  async approve(@Param('id') id: string, @Body() body: any, @UserId() adminId: string, @TraceId() traceId: string) {
    return this.service.approve(id, body, adminId, traceId);
  }

  @Put('admin/instructor/reject/:id')
  @UseGuards(AdminGuard)
  async reject(@Param('id') id: string, @Body() body: any, @UserId() adminId: string, @TraceId() traceId: string) {
    return this.service.reject(id, body, adminId, traceId);
  }
}
