import { Controller, Delete, Get, HttpCode, Post, Put, Req, UseGuards } from '@nestjs/common';
import { Request } from 'express';
import { z } from 'zod';
import { AuthGuard } from '../common/guards/auth.guard';
import { CommunityService } from './community.service';
import { UserId } from '../common/decorators/user-id.decorator';
import { UserRole } from '../common/decorators/user-role.decorator';
import { TraceId } from '../common/decorators/trace-id.decorator';
import { respond, rethrowHttpException } from '../common/http';
import { logger } from '@lms/logger';

const listPostsQuerySchema = z.object({
  limit: z.coerce.number().int().min(1).max(50).default(20),
  cursor: z.string().optional(),
});

const postBodySchema = z.object({
  content: z.string().trim().min(1).max(3000),
  imageUrl: z.string().url().optional().nullable(),
});

const updatePostBodySchema = z.object({
  content: z.string().trim().min(1).max(3000).optional(),
  imageUrl: z.string().url().nullable().optional(),
});

@Controller('api/community')
@UseGuards(AuthGuard)
export class CommunityController {
  constructor(private readonly communityService: CommunityService) {}

  @Get('posts')
  async listPosts(
    @UserId() userId: string,
    @TraceId() traceId: string,
    @Req() req: Request,
  ) {
    try {
      const query = listPostsQuerySchema.parse(req.query);
      const result = await this.communityService.listPosts(userId, query, traceId);
      return respond(200, result);
    } catch (err) {
      rethrowHttpException(err);
      if (err instanceof z.ZodError) {
        return respond(400, { success: false, code: 400, message: err.errors[0]?.message, data: null, trace_id: traceId });
      }
      logger.error({ err, userId, traceId }, 'listPosts failed');
      return respond(500, { success: false, code: 500, message: 'Loi he thong', data: null, trace_id: traceId });
    }
  }

  @Post('posts')
  async createPost(
    @UserId() userId: string,
    @TraceId() traceId: string,
    @Req() req: Request,
  ) {
    try {
      const { content, imageUrl } = postBodySchema.parse(req.body ?? {});
      const result = await this.communityService.createPost(userId, content, imageUrl, traceId);
      return respond(201, result);
    } catch (err) {
      rethrowHttpException(err);
      if (err instanceof z.ZodError) {
        return respond(400, { success: false, code: 400, message: err.errors[0]?.message, data: null, trace_id: traceId });
      }
      logger.error({ err, userId, traceId }, 'createPost failed');
      return respond(500, { success: false, code: 500, message: 'Loi he thong', data: null, trace_id: traceId });
    }
  }

  @Post('posts/:postId/comments')
  async commentPost(
    @UserId() userId: string,
    @TraceId() traceId: string,
    @Req() req: Request,
  ) {
    const { postId } = req.params;
    try {
      const { content, imageUrl } = postBodySchema.parse(req.body ?? {});
      const result = await this.communityService.commentPost(userId, postId, content, imageUrl, traceId);
      return respond(201, result);
    } catch (err) {
      rethrowHttpException(err);
      if (err instanceof z.ZodError) {
        return respond(400, { success: false, code: 400, message: err.errors[0]?.message, data: null, trace_id: traceId });
      }
      logger.error({ err, userId, postId, traceId }, 'commentPost failed');
      return respond(500, { success: false, code: 500, message: 'Loi he thong', data: null, trace_id: traceId });
    }
  }

  @Post('posts/:postId/react')
  @HttpCode(200)
  async reactPost(
    @UserId() userId: string,
    @TraceId() traceId: string,
    @Req() req: Request,
  ) {
    const { postId } = req.params;
    try {
      const result = await this.communityService.reactPost(userId, postId, traceId);
      return respond(200, result);
    } catch (err) {
      rethrowHttpException(err);
      logger.error({ err, userId, postId, traceId }, 'reactPost failed');
      return respond(500, { success: false, code: 500, message: 'Loi he thong', data: null, trace_id: traceId });
    }
  }

  @Put('posts/:postId')
  async updatePost(
    @UserId() userId: string,
    @UserRole() userRole: string,
    @TraceId() traceId: string,
    @Req() req: Request,
  ) {
    const { postId } = req.params;
    try {
      const { content, imageUrl } = updatePostBodySchema.parse(req.body ?? {});
      const result = await this.communityService.updatePost(userId, userRole, postId, content, imageUrl, traceId);
      return respond(200, result);
    } catch (err) {
      rethrowHttpException(err);
      if (err instanceof z.ZodError) {
        return respond(400, { success: false, code: 400, message: err.errors[0]?.message, data: null, trace_id: traceId });
      }
      logger.error({ err, userId, postId, traceId }, 'updatePost failed');
      return respond(500, { success: false, code: 500, message: 'Loi he thong', data: null, trace_id: traceId });
    }
  }

  @Delete('posts/:postId')
  async deletePost(
    @UserId() userId: string,
    @UserRole() userRole: string,
    @TraceId() traceId: string,
    @Req() req: Request,
  ) {
    const { postId } = req.params;
    try {
      const result = await this.communityService.deletePost(userId, userRole, postId, traceId);
      return respond(200, result);
    } catch (err) {
      rethrowHttpException(err);
      logger.error({ err, userId, postId, traceId }, 'deletePost failed');
      return respond(500, { success: false, code: 500, message: 'Loi he thong', data: null, trace_id: traceId });
    }
  }
}
