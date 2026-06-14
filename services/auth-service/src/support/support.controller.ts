import { Controller, Get, Post, Param, Body, UseGuards } from '@nestjs/common';
import { AuthGuard } from '../common/guards/auth.guard';
import { UserId } from '../common/decorators/user-id.decorator';
import { UserRole } from '../common/decorators/user-role.decorator';
import { TraceId } from '../common/decorators/trace-id.decorator';
import { SupportService } from './support.service';

@Controller('support')
@UseGuards(AuthGuard)
export class SupportController {
  constructor(private readonly supportService: SupportService) {}

  @Post('tickets')
  async create(@Body() body: any, @UserId() userId: string, @TraceId() traceId: string) {
    return this.supportService.create(body, userId, traceId);
  }

  @Get('tickets/my')
  async listMy(@UserId() userId: string, @TraceId() traceId: string) {
    return this.supportService.listMy(userId, traceId);
  }

  @Get('tickets/:id')
  async get(
    @Param('id') id: string,
    @UserId() userId: string,
    @UserRole() userRole: string,
    @TraceId() traceId: string,
  ) {
    return this.supportService.get(id, userId, userRole, traceId);
  }

  @Post('tickets/:id/replies')
  async reply(
    @Param('id') id: string,
    @Body() body: any,
    @UserId() userId: string,
    @UserRole() userRole: string,
    @TraceId() traceId: string,
  ) {
    return this.supportService.reply(id, body, userId, userRole, traceId);
  }
}
