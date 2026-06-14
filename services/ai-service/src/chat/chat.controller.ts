import {
  Controller,
  Post,
  Get,
  Delete,
  Param,
  Body,
  Query,
  UseGuards,
  Req,
  Res,
  HttpStatus,
  HttpException,
} from '@nestjs/common';
import type { Request, Response } from 'express';
import { AuthGuard } from '../common/guards/auth.guard';
import { UserId } from '../common/decorators/user-id.decorator';
import { TraceId } from '../common/decorators/trace-id.decorator';
import { ChatService } from './chat.service';

@Controller('api/chat')
@UseGuards(AuthGuard)
export class ChatController {
  constructor(private readonly chatService: ChatService) {}

  @Post('conversations')
  async createConversation(
    @Body() body: any,
    @UserId() userId: string,
    @TraceId() traceId: string,
  ) {
    return this.chatService.createConversation(body, userId, traceId);
  }

  @Get('conversations')
  async listConversations(
    @Query() query: any,
    @UserId() userId: string,
    @TraceId() traceId: string,
  ) {
    return this.chatService.listConversations(query, userId, traceId);
  }

  @Get('conversations/:id')
  async getConversation(
    @Param('id') id: string,
    @UserId() userId: string,
    @TraceId() traceId: string,
  ) {
    return this.chatService.getConversation(id, userId, traceId);
  }

  @Delete('conversations/:id')
  async deleteConversation(
    @Param('id') id: string,
    @UserId() userId: string,
    @TraceId() traceId: string,
  ) {
    return this.chatService.deleteConversation(id, userId, traceId);
  }

  @Get('conversations/:id/messages')
  async getMessages(
    @Param('id') id: string,
    @Query() query: any,
    @UserId() userId: string,
    @TraceId() traceId: string,
  ) {
    return this.chatService.getMessages(id, query, userId, traceId);
  }

  @Post('conversations/:id/messages')
  async sendMessage(
    @Param('id') id: string,
    @Body() body: any,
    @UserId() userId: string,
    @TraceId() traceId: string,
    @Req() req: Request,
    @Res() res: Response,
  ) {
    // SSE streaming response — must handle res directly
    return this.chatService.sendMessage(id, body, userId, traceId, req, res);
  }

  @Get('ai-context/:lessonId')
  async getAiContextStatus(
    @Param('lessonId') lessonId: string,
    @UserId() userId: string,
    @TraceId() traceId: string,
  ) {
    return this.chatService.getAiContextStatus(lessonId, userId, traceId);
  }
}
