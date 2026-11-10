import { Controller, Get, Param, Req, Res } from '@nestjs/common';
import type { ApiResponse } from '@lms/types';
import type { Request, Response } from '../../../common/http.js';
import { RoadmapService } from '../../roadmap-catalog/application/roadmap.service.js';
import {
  CreatorResourceResolver,
  CreatorResourceResolverError,
} from '../application/creator-resource-resolver.js';

function traceId(req: Request): string {
  const value = req.headers['x-trace-id'];
  return Array.isArray(value) ? value[0] || '' : value || '';
}

function send<T>(res: Response, trace: string, status: number, data: T | null, message: string): Response {
  const body: ApiResponse<T> = { success: status < 400, code: status, message, data, trace_id: trace };
  return res.status(status).json(body);
}

@Controller()
export class CreatorResourceController {
  constructor(
    private readonly roadmapService: RoadmapService,
    private readonly resolver: CreatorResourceResolver,
  ) {}

  @Get('api/public/creator-resources/:resourceId')
  async getPublicResource(
    @Param('resourceId') resourceId: string,
    @Req() req: Request,
    @Res() res: Response,
  ): Promise<Response> {
    const trace = traceId(req);
    try {
      const snapshot = await this.roadmapService.getInternalSnapshot();
      const dataset = snapshot.dataset;
      const resource = dataset.resources.find((r) => r.id === resourceId);
      if (!resource) {
        return send(res, trace, 404, null, 'Creator resource not found');
      }

      const hasPlacement = dataset.itemResourceMappings.some(
        (m) => m.resourceId === resourceId && m.status === 'REVIEWED',
      );
      if (!hasPlacement) {
        return send(res, trace, 404, null, 'Creator resource has no active reviewed placements');
      }

      const selector = resource.courseSelector ?? resource.premiumSelector;
      if (!selector) {
        return send(res, trace, 404, null, 'Resource selector not found');
      }

      const source = dataset.sources.find((s) => s.id === resource.sourceId);
      const rightsSummary = source?.useBasis || undefined;

      const resolution = await this.resolver.resolveCreatorResource(
        selector,
        { mode: 'DISCOVERY', rightsSummary },
        trace,
      );

      if (resolution.publicView.availability === 'UNVERIFIED') {
        return send(res, trace, 503, null, 'Creator resource eligibility verification temporarily unavailable');
      }

      return send(res, trace, 200, resolution.publicView, 'Creator resource public view fetched');
    } catch (error) {
      if (error instanceof CreatorResourceResolverError) {
        return send(res, trace, error.statusCode, null, error.message);
      }
      return send(res, trace, 503, null, 'Creator resource public view unavailable');
    }
  }

  @Get('api/public/creator-resources/:resourceId/preview')
  async getPublicResourcePreview(
    @Param('resourceId') resourceId: string,
    @Req() req: Request,
    @Res() res: Response,
  ): Promise<Response> {
    const trace = traceId(req);
    try {
      const snapshot = await this.roadmapService.getInternalSnapshot();
      const dataset = snapshot.dataset;
      const resource = dataset.resources.find((r) => r.id === resourceId);
      if (!resource) {
        return send(res, trace, 404, null, 'Creator resource not found');
      }

      const hasPlacement = dataset.itemResourceMappings.some(
        (m) => m.resourceId === resourceId && m.status === 'REVIEWED',
      );
      if (!hasPlacement) {
        return send(res, trace, 404, null, 'Creator resource has no active reviewed placements');
      }

      const selector = resource.courseSelector ?? resource.premiumSelector;
      if (!selector) {
        return send(res, trace, 404, null, 'Resource selector not found');
      }

      const source = dataset.sources.find((s) => s.id === resource.sourceId);
      const rightsSummary = source?.useBasis || undefined;

      const resolution = await this.resolver.resolveCreatorResource(
        selector,
        { mode: 'PREVIEW', rightsSummary },
        trace,
      );

      return send(res, trace, 200, resolution.preview, 'Creator resource preview fetched');
    } catch (error) {
      if (error instanceof CreatorResourceResolverError) {
        return send(res, trace, error.statusCode, null, error.message);
      }
      return send(res, trace, 503, null, 'Creator resource preview unavailable');
    }
  }
}
