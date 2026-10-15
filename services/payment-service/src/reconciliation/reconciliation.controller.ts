import { Controller, Get, Post, Req, UseGuards } from '@nestjs/common';
import { AdminGuard, readHeaderValue } from '@lms/nestjs-common';
import type { ApiResponse } from '@lms/types';
import type { Request } from 'express';
import { ReconciliationCommandError, ReconciliationService } from './reconciliation.service.js';
import { ActiveAccountGuard } from '../auth/active-account.guard.js';

type ResolveBody = {
  action?: unknown;
  reason?: unknown;
};

@Controller('api/admin/reconciliation')
@UseGuards(AdminGuard, ActiveAccountGuard)
export class ReconciliationController {
  constructor(private readonly reconciliation: ReconciliationService) {}

  @Get()
  async list(@Req() request: Request): Promise<ApiResponse<unknown>> {
    const traceId = readHeaderValue(request.headers['x-trace-id']);
    const status = typeof request.query.status === 'string' ? request.query.status : undefined;
    const limit = Number(request.query.limit || 100);
    const findings = await this.reconciliation.list(status, Number.isFinite(limit) ? limit : 100);
    return { success: true, code: 200, message: 'Reconciliation findings fetched', data: findings, trace_id: traceId };
  }

  @Post('scan')
  async scan(@Req() request: Request): Promise<ApiResponse<unknown>> {
    const traceId = readHeaderValue(request.headers['x-trace-id']);
    try {
      const limit = Number((request.body as { limit?: unknown } | undefined)?.limit || 1000);
      const result = await this.reconciliation.scan(traceId, Number.isFinite(limit) ? limit : 1000);
      return { success: true, code: 200, message: 'Reconciliation scan completed', data: result, trace_id: traceId };
    } catch (error) {
      return failure(error, traceId);
    }
  }

  @Post(':id/resolve')
  async resolve(@Req() request: Request): Promise<ApiResponse<unknown>> {
    const traceId = readHeaderValue(request.headers['x-trace-id']);
    const body = (request.body || {}) as ResolveBody;
    const action = body.action === 'DOCUMENT_EXPECTED' || body.action === 'REPAIR_OWNER' ? body.action : '';
    const reason = typeof body.reason === 'string' ? body.reason.trim() : '';
    const actorId = String((request as Request & { userId?: string }).userId || readHeaderValue(request.headers['x-user-id']));
    if (!action || reason.length < 5 || !actorId) {
      return { success: false, code: 400, message: 'action, reason and admin identity are required', data: null, trace_id: traceId };
    }

    try {
      const result = await this.reconciliation.resolveFinding({ id: request.params.id, action, reason, actorId, traceId });
      return { success: true, code: 200, message: 'Reconciliation finding resolved and verified', data: result, trace_id: traceId };
    } catch (error) {
      return failure(error, traceId);
    }
  }

  @Post(':id/verify')
  async verify(@Req() request: Request): Promise<ApiResponse<unknown>> {
    const traceId = readHeaderValue(request.headers['x-trace-id']);
    try {
      const result = await this.reconciliation.scan(traceId);
      const finding = await this.reconciliation.list(undefined, 500);
      const current = finding.find((item) => item.id === request.params.id) || null;
      return { success: true, code: 200, message: 'Reconciliation post-condition checked', data: { current, scan: result.summary }, trace_id: traceId };
    } catch (error) {
      return failure(error, traceId);
    }
  }
}

function failure(error: unknown, traceId: string): ApiResponse<null> {
  if (error instanceof ReconciliationCommandError) {
    return { success: false, code: error.statusCode, message: error.message, data: null, trace_id: traceId };
  }
  return { success: false, code: 503, message: 'Reconciliation owner snapshot unavailable', data: null, trace_id: traceId };
}
