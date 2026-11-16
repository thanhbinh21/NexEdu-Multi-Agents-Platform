import { Body, Controller, Get, HttpException, Param, Post, Req, UseGuards } from '@nestjs/common';
import { AuthGuard, CreatorGuard, InternalGuard, InternalScopes, TraceId, UserId, UserRole } from '@lms/nestjs-common';
import { createErrorResponse, createSuccessResponse } from '@lms/types';
import { z } from 'zod';
import { PrismaService } from '../../../prisma/prisma.service.js';
import { ActiveAccountGuard } from '../../../common/auth/active-account.guard.js';

const retrievalDefinitionSchema = z.object({
  key: z.string().trim().regex(/^[A-Z0-9_:-]{3,160}$/),
  version: z.string().trim().min(1).max(120),
  goalId: z.enum(['FOUNDATION', 'INTERVIEW', 'TECHNOLOGY_UPDATE']).optional(),
  claimKey: z.string().trim().min(2).max(160).optional(),
  skillKey: z.string().trim().min(2).max(160),
  prompt: z.string().trim().min(5).max(5000),
  expectedAnswer: z.string().trim().min(1).max(10000),
  sourceId: z.string().trim().min(1).max(200),
});

function isAdmin(role: string) {
  return role.toUpperCase() === 'ADMIN';
}

@Controller()
export class RetrievalDefinitionController {
  constructor(private readonly prisma: PrismaService) {}

  @Get('api/creator/retrieval-definitions')
  @UseGuards(AuthGuard, ActiveAccountGuard, CreatorGuard)
  async list(@UserId() userId: string, @UserRole() userRole: string, @TraceId() traceId: string) {
    const definitions = await this.prisma.retrievalDefinition.findMany({
      where: isAdmin(userRole) ? undefined : { createdBy: userId },
      orderBy: { updatedAt: 'desc' },
      take: 200,
    });
    return createSuccessResponse(definitions, 'Retrieval definitions retrieved', traceId);
  }

  @Post('api/creator/retrieval-definitions')
  @UseGuards(AuthGuard, ActiveAccountGuard, CreatorGuard)
  async create(@Body() body: unknown, @UserId() userId: string, @TraceId() traceId: string) {
    const parsed = retrievalDefinitionSchema.safeParse(body);
    if (!parsed.success) throw new HttpException(createErrorResponse(parsed.error.errors[0]?.message || 'Invalid retrieval definition', 400, traceId), 400);
    const input = parsed.data;
    const existing = await this.prisma.retrievalDefinition.findUnique({ where: { key_version: { key: input.key, version: input.version } } });
    if (existing) throw new HttpException(createErrorResponse('Retrieval definition key/version đã tồn tại; hãy tạo version mới', 409, traceId), 409);
    const definition = await this.prisma.retrievalDefinition.create({
      data: { ...input, sourceType: 'GOAL_PACK', itemVersion: input.version, purpose: 'DELAYED_RECALL', status: 'DRAFT', createdBy: userId },
    });
    return createSuccessResponse(definition, 'Retrieval definition draft created', traceId, 201);
  }

  @Post('api/creator/retrieval-definitions/:id/publish')
  @UseGuards(AuthGuard, ActiveAccountGuard, CreatorGuard)
  async publish(@Param('id') id: string, @UserId() userId: string, @UserRole() userRole: string, @TraceId() traceId: string) {
    const definition = await this.prisma.retrievalDefinition.findUnique({ where: { id } });
    if (!definition) throw new HttpException(createErrorResponse('Retrieval definition not found', 404, traceId), 404);
    if (!isAdmin(userRole) && definition.createdBy !== userId) throw new HttpException(createErrorResponse('Creator chỉ được publish definition của mình', 403, traceId), 403);
    if (definition.status !== 'DRAFT') throw new HttpException(createErrorResponse('Published retrieval definition is immutable', 409, traceId), 409);
    const published = await this.prisma.retrievalDefinition.update({ where: { id }, data: { status: 'PUBLISHED' } });
    return createSuccessResponse(published, 'Retrieval definition published', traceId);
  }

  @Get('internal/retrieval-definitions/:id')
  @UseGuards(InternalGuard)
  @InternalScopes('learning:retrieval-definition:read')
  async getInternal(@Param('id') id: string, @TraceId() traceId: string) {
    const definition = await this.prisma.retrievalDefinition.findUnique({ where: { id } });
    if (!definition) throw new HttpException(createErrorResponse('Retrieval definition not found', 404, traceId), 404);
    return createSuccessResponse(definition, 'Retrieval definition retrieved', traceId);
  }
}
