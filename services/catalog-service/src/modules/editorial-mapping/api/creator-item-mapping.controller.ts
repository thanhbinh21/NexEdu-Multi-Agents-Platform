import { ConflictException, Controller, Get, Param, Post, Put, Req, Res, UseGuards } from '@nestjs/common';
import { AuthGuard, RoleGuard, Roles } from '@lms/nestjs-common';
import { logger } from '@lms/logger';
import type { ApiResponse } from '@lms/types';
import { ActiveAccountGuard } from '../../../auth/active-account.guard.js';
import type { Request, Response } from '../../../common/http.js';
import { CreatorItemMappingError, CreatorItemMappingService } from '../application/creator-item-mapping.service.js';
import { RoadmapError } from '../../roadmap-catalog/application/roadmap.service.js';

function actorId(req: Request): string {
  const value = req.headers['x-user-id'];
  return req.user?.userId || (Array.isArray(value) ? value[0] : value) || '';
}

function traceId(req: Request): string {
  const value = req.headers['x-trace-id'];
  return Array.isArray(value) ? value[0] || '' : value || '';
}

function send<T>(res: Response, trace: string, status: number, data: T | null, message: string): Response {
  const body: ApiResponse<T> = { success: status < 400, code: status, message, data, trace_id: trace };
  return res.status(status).json(body);
}

@Controller()
export class CreatorItemMappingController {
  constructor(private readonly itemMappings: CreatorItemMappingService) {}

  @Get('api/creator/roadmap/resources')
  @UseGuards(AuthGuard, ActiveAccountGuard, RoleGuard)
  @Roles('CREATOR')
  async listResources(@Req() req: Request, @Res() res: Response): Promise<Response> {
    const courseId = typeof req.query.courseId === 'string' ? req.query.courseId : '';
    const courseVersionId = typeof req.query.courseVersionId === 'string' ? req.query.courseVersionId : '';
    if (!courseId || !courseVersionId) {
      return send(res, traceId(req), 400, null, 'courseId and courseVersionId are required');
    }
    try {
      return send(
        res,
        traceId(req),
        200,
        await this.itemMappings.listResources(actorId(req), courseId, courseVersionId),
        'Creator roadmap resources loaded',
      );
    } catch (error) {
      return this.handleError(error, req, res);
    }
  }

  @Get('api/creator/roadmap/mappings')
  @UseGuards(AuthGuard, ActiveAccountGuard, RoleGuard)
  @Roles('CREATOR')
  async listCreator(@Req() req: Request, @Res() res: Response): Promise<Response> {
    const version = req.query.courseVersionId;
    if (version !== undefined && typeof version !== 'string') {
      return send(res, traceId(req), 400, null, 'courseVersionId must be a string');
    }
    try {
      const data = await this.itemMappings.listCreator(actorId(req), version as string | undefined);
      return send(res, traceId(req), 200, data, 'Creator roadmap mappings loaded');
    } catch (error) {
      return this.handleError(error, req, res);
    }
  }

  @Post('api/creator/roadmap/mappings')
  @UseGuards(AuthGuard, ActiveAccountGuard, RoleGuard)
  @Roles('CREATOR')
  async createProposal(@Req() req: Request, @Res() res: Response): Promise<Response> {
    try {
      const result = await this.itemMappings.createProposal(actorId(req), req.body, traceId(req));
      return send(res, traceId(req), 201, result, 'Roadmap item mapping proposed');
    } catch (error) {
      return this.handleError(error, req, res);
    }
  }

  @Put('api/creator/roadmap/mappings/:id')
  @UseGuards(AuthGuard, ActiveAccountGuard, RoleGuard)
  @Roles('CREATOR')
  async updateProposal(@Param('id') id: string, @Req() req: Request, @Res() res: Response): Promise<Response> {
    try {
      const result = await this.itemMappings.updateProposal(actorId(req), id, req.body, traceId(req));
      return send(res, traceId(req), 200, result, 'Roadmap item mapping updated');
    } catch (error) {
      return this.handleError(error, req, res);
    }
  }

  @Post('api/creator/roadmap/mappings/:id/withdraw')
  @UseGuards(AuthGuard, ActiveAccountGuard, RoleGuard)
  @Roles('CREATOR')
  async withdrawProposal(@Param('id') id: string, @Req() req: Request, @Res() res: Response): Promise<Response> {
    try {
      const result = await this.itemMappings.withdrawProposal(actorId(req), id, req.body, false, traceId(req));
      return send(res, traceId(req), 200, result, 'Roadmap item mapping withdrawn');
    } catch (error) {
      return this.handleError(error, req, res);
    }
  }

  @Get('api/admin/roadmap-mappings')
  @UseGuards(AuthGuard, ActiveAccountGuard, RoleGuard)
  @Roles('ADMIN')
  async listAdmin(@Req() req: Request, @Res() res: Response): Promise<Response> {
    const status = req.query.status;
    if (
      status !== undefined &&
      !['PROPOSED', 'APPROVED', 'CHANGES_REQUESTED', 'REJECTED', 'WITHDRAWN'].includes(String(status))
    ) {
      return send(res, traceId(req), 400, null, 'status is invalid');
    }
    try {
      const data = await this.itemMappings.listAdmin(status as string | undefined);
      return send(res, traceId(req), 200, data, 'Admin roadmap mappings loaded');
    } catch (error) {
      return this.handleError(error, req, res);
    }
  }

  @Post('api/admin/roadmap-mappings/:id/review')
  @UseGuards(AuthGuard, ActiveAccountGuard, RoleGuard)
  @Roles('ADMIN')
  async reviewProposal(@Param('id') id: string, @Req() req: Request, @Res() res: Response): Promise<Response> {
    try {
      const result = await this.itemMappings.reviewProposal(actorId(req), id, req.body, traceId(req));
      return send(res, traceId(req), 200, result, 'Roadmap item mapping review recorded');
    } catch (error) {
      return this.handleError(error, req, res);
    }
  }

  private handleError(error: unknown, req: Request, res: Response): Response {
    const trace = traceId(req);
    if (error instanceof CreatorItemMappingError) {
      return send(res, trace, error.statusCode, null, `${error.code}: ${error.message}`);
    }
    if (error instanceof RoadmapError) {
      return send(res, trace, error.statusCode, null, `${error.code}: ${error.message}`);
    }
    if (error instanceof ConflictException) {
      return send(res, trace, 409, null, 'COMMAND_REUSED: Command ID conflicts with an existing command.');
    }
    logger.error({ traceId: trace, errorName: error instanceof Error ? error.name : 'UnknownError' }, 'Creator item mapping request failed unexpectedly');
    return send(res, trace, 503, null, 'Creator item mapping service temporarily unavailable. Please retry later.');
  }
}
