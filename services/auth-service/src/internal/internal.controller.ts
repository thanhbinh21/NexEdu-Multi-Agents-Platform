import { Body, Controller, Get, HttpCode, Param, Post, UseGuards } from '@nestjs/common';
import { InternalGuard, TraceId } from '@lms/nestjs-common';
import { InternalService } from './internal.service';

@Controller('internal')
@UseGuards(InternalGuard)
export class InternalController {
  constructor(private readonly internalService: InternalService) {}

  @Get('users/:id')
  async getUser(@Param('id') id: string, @TraceId() traceId: string) {
    return this.internalService.getUser(id, traceId);
  }

  @Get('creators/:id/eligibility')
  async getCreatorEligibility(@Param('id') id: string, @TraceId() traceId: string) {
    return this.internalService.getCreatorEligibility(id, traceId);
  }

  @Post('users/batch')
  @HttpCode(200)
  async getBatch(@Body() body: any, @TraceId() traceId: string) {
    return this.internalService.getUsersBatch(body, traceId);
  }

  @Get('instructors')
  async getInstructors(@TraceId() traceId: string) {
    return this.internalService.getInstructors(traceId);
  }

  @Get('admins')
  async getAdmins(@TraceId() traceId: string) {
    return this.internalService.getAdmins(traceId);
  }

  @Post('audit-logs')
  async createAuditLog(@Body() body: any, @TraceId() traceId: string) {
    return this.internalService.createAuditLog(body, traceId);
  }
}
