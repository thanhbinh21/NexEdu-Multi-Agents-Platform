import { Body, Controller, Get, HttpException, HttpStatus, Param, Patch, Post, Query, Req, UseGuards } from '@nestjs/common';
import { AdminGuard, readHeaderValue } from '@lms/nestjs-common';
import type { ApiResponse } from '@lms/types';
import type { Request } from 'express';
import { z } from 'zod';
import { AnomalyService } from './anomaly.service.js';

const querySchema = z.object({
  state: z.enum(['OPEN', 'RESOLVED']).optional(),
  page: z.coerce.number().int().min(1).max(1_000).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

const assignmentSchema = z.object({
  assigneeUserId: z.string().trim().min(1).max(128).nullable(),
});

@Controller('ops/api/anomalies')
@UseGuards(AdminGuard)
export class AnomalyController {
  constructor(private readonly anomalies: AnomalyService) {}

  @Get()
  async list(
    @Req() request: Request,
    @Query() query: unknown,
  ): Promise<ApiResponse<Awaited<ReturnType<AnomalyService['list']>>>> {
    const traceId = readHeaderValue(request.headers['x-trace-id']);
    const parsed = querySchema.safeParse(query);
    if (!parsed.success) {
      throw new HttpException(
        { success: false, code: 400, message: 'Invalid anomaly queue query', data: null, trace_id: traceId } satisfies ApiResponse<null>,
        HttpStatus.BAD_REQUEST,
      );
    }

    try {
      const data = await this.anomalies.list(parsed.data);
      return { success: true, code: 200, message: 'Anomalies fetched', data, trace_id: traceId };
    } catch {
      throw new HttpException(
        { success: false, code: 500, message: 'Unable to fetch anomalies', data: null, trace_id: traceId } satisfies ApiResponse<null>,
        HttpStatus.INTERNAL_SERVER_ERROR,
      );
    }
  }

  @Patch(':id/assignment')
  async assign(
    @Req() request: Request & { userId?: string },
    @Param('id') anomalyId: string,
    @Body() body: unknown,
  ): Promise<ApiResponse<{ id: string; assignedToUserId: string | null }>> {
    const traceId = readHeaderValue(request.headers['x-trace-id']);
    const parsed = assignmentSchema.safeParse(body);
    if (!parsed.success || !anomalyId.trim()) {
      throw new HttpException(
        { success: false, code: 400, message: 'Invalid anomaly assignment', data: null, trace_id: traceId } satisfies ApiResponse<null>,
        HttpStatus.BAD_REQUEST,
      );
    }
    if (!request.userId) {
      throw new HttpException(
        { success: false, code: 401, message: 'Unauthorized', data: null, trace_id: traceId } satisfies ApiResponse<null>,
        HttpStatus.UNAUTHORIZED,
      );
    }

    try {
      const data = await this.anomalies.assign(anomalyId, parsed.data.assigneeUserId, request.userId);
      return { success: true, code: 200, message: 'Anomaly assignment updated', data, trace_id: traceId };
    } catch {
      throw new HttpException(
        { success: false, code: 500, message: 'Unable to update anomaly assignment', data: null, trace_id: traceId } satisfies ApiResponse<null>,
        HttpStatus.INTERNAL_SERVER_ERROR,
      );
    }
  }

  @Get(':id/timeline')
  async timeline(
    @Req() request: Request,
    @Param('id') anomalyId: string,
  ): Promise<ApiResponse<Exclude<Awaited<ReturnType<AnomalyService['timeline']>>, null>>> {
    const traceId = readHeaderValue(request.headers['x-trace-id']);
    const data = await this.anomalies.timeline(anomalyId);
    if (!data) {
      throw new HttpException(
        { success: false, code: 404, message: 'Anomaly not found', data: null, trace_id: traceId } satisfies ApiResponse<null>,
        HttpStatus.NOT_FOUND,
      );
    }
    return { success: true, code: 200, message: 'Anomaly timeline', data, trace_id: traceId };
  }

  @Post(':id/repair-preview')
  async previewRepair(
    @Req() request: Request & { userId?: string },
    @Param('id') anomalyId: string,
  ): Promise<ApiResponse<Exclude<Awaited<ReturnType<AnomalyService['previewRepair']>>, null>>> {
    const traceId = readHeaderValue(request.headers['x-trace-id']);
    if (!anomalyId.trim() || anomalyId.length > 128) {
      throw new HttpException(
        { success: false, code: 400, message: 'Invalid anomaly identifier', data: null, trace_id: traceId } satisfies ApiResponse<null>,
        HttpStatus.BAD_REQUEST,
      );
    }
    if (!request.userId) {
      throw new HttpException(
        { success: false, code: 401, message: 'Unauthorized', data: null, trace_id: traceId } satisfies ApiResponse<null>,
        HttpStatus.UNAUTHORIZED,
      );
    }
    try {
      const data = await this.anomalies.previewRepair(anomalyId, request.userId, traceId || null);
      if (!data) {
        throw new HttpException(
          { success: false, code: 404, message: 'Anomaly not found', data: null, trace_id: traceId } satisfies ApiResponse<null>,
          HttpStatus.NOT_FOUND,
        );
      }
      return { success: true, code: 200, message: 'Repair preview generated', data, trace_id: traceId };
    } catch (error) {
      if (error instanceof HttpException) throw error;
      throw new HttpException(
        { success: false, code: 500, message: 'Unable to generate repair preview', data: null, trace_id: traceId } satisfies ApiResponse<null>,
        HttpStatus.INTERNAL_SERVER_ERROR,
      );
    }
  }
}
