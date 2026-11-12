import {
  BadRequestException,
  Body,
  Controller,
  HttpCode,
  Post,
  Req,
  Res,
} from '@nestjs/common';
import type { ApiResponse, CreatorResourceAccessView } from '@lms/types';
import type { Request, Response } from '../../../common/http.js';
import { CreatorResourceAccessService } from './creator-resource-access.service.js';

function actor(req: Request): { userId?: string; role?: string } {
  const userIdHeader = req.headers['x-user-id'];
  const userId = req.user?.userId || (Array.isArray(userIdHeader) ? userIdHeader[0] : userIdHeader) || undefined;
  const roleHeader = req.headers['x-user-role'];
  const role = req.user?.userRole || (Array.isArray(roleHeader) ? roleHeader[0] : roleHeader) || undefined;
  return { userId: userId || undefined, role: role || undefined };
}

function traceId(req: Request): string {
  const value = req.headers['x-trace-id'];
  return Array.isArray(value) ? value[0] || '' : value || '';
}

@Controller()
export class CreatorResourceAccessController {
  constructor(private readonly service: CreatorResourceAccessService) {}

  @Post('api/resource-access/resolve')
  @HttpCode(200)
  async resolveAccess(
    @Req() req: Request,
    @Res() res: Response,
    @Body() body: unknown,
  ): Promise<Response> {
    const trace = traceId(req);
    try {
      const views = await this.service.resolveResourceAccess(actor(req), body, trace);
      const envelope: ApiResponse<CreatorResourceAccessView[]> = {
        success: true,
        code: 200,
        message: 'Resource access resolved',
        data: views,
        trace_id: trace,
      };
      return res.status(200).json(envelope);
    } catch (err) {
      if (err instanceof BadRequestException) {
        const envelope: ApiResponse<null> = {
          success: false,
          code: 400,
          message: err.message,
          data: null,
          trace_id: trace,
        };
        return res.status(400).json(envelope);
      }
      const envelope: ApiResponse<null> = {
        success: false,
        code: 500,
        message: 'Internal server error resolving resource access',
        data: null,
        trace_id: trace,
      };
      return res.status(500).json(envelope);
    }
  }
}
