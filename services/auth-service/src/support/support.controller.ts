import { Controller, Get, Post, Param, Body, UseGuards, Res } from '@nestjs/common';
import type { Response } from 'express';
import { AuthGuard, TraceId, UserId, UserRole } from '@lms/nestjs-common';
import { SupportService } from './support.service';
import { CurrentAccountGuard } from '../auth/current-account.guard';

@Controller('support')
@UseGuards(AuthGuard, CurrentAccountGuard)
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
    @Res({ passthrough: true }) response: Response,
  ) {
    const result = await this.supportService.reply(id, body, userId, userRole, traceId);
    response.status(result.code);
    return result;
  }
}
