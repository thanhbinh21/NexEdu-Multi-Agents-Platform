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
    return { success: true, code: 200, message: 'Đã tải danh sách đối soát.', data: findings, trace_id: traceId };
  }

  @Post('scan')
  async scan(@Req() request: Request): Promise<ApiResponse<unknown>> {
    const traceId = readHeaderValue(request.headers['x-trace-id']);
    try {
      const limit = Number((request.body as { limit?: unknown } | undefined)?.limit || 1000);
      const result = await this.reconciliation.scan(traceId, Number.isFinite(limit) ? limit : 1000);
      return { success: true, code: 200, message: 'Đã hoàn tất quét đối soát.', data: result, trace_id: traceId };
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
      return { success: false, code: 400, message: 'Vui lòng kiểm tra thao tác, lý do xử lý và tài khoản quản trị.', data: null, trace_id: traceId };
    }

    try {
      const result = await this.reconciliation.resolveFinding({ id: request.params.id, action, reason, actorId, traceId });
      return { success: true, code: 200, message: 'Đã xử lý mục đối soát và kiểm tra lại trạng thái.', data: result, trace_id: traceId };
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
      return { success: true, code: 200, message: 'Đã kiểm tra lại trạng thái đối soát.', data: { current, scan: result.summary }, trace_id: traceId };
    } catch (error) {
      return failure(error, traceId);
    }
  }
}

const failure = toReconciliationFailureResponse;

export function toReconciliationFailureResponse(error: unknown, traceId: string): ApiResponse<null> {
  if (error instanceof ReconciliationCommandError) {
    const allowedStatuses = [400, 404, 409, 503] as const;
    const statusCode = allowedStatuses.includes(error.statusCode as typeof allowedStatuses[number]) ? error.statusCode : 503;
    const message = statusCode === 400
      ? 'Thông tin xử lý chưa hợp lệ. Hãy kiểm tra lại rồi thử lại.'
      : statusCode === 404
        ? 'Không tìm thấy mục đối soát.'
        : statusCode === 409
          ? 'Mục đối soát đã thay đổi hoặc chưa đủ điều kiện. Hãy tải lại rồi thử lại.'
          : 'Chưa tải được dữ liệu đối soát. Hãy thử lại sau.';
    return { success: false, code: statusCode, message, data: null, trace_id: traceId };
  }
  return { success: false, code: 503, message: 'Chưa tải được dữ liệu đối soát. Hãy thử lại sau.', data: null, trace_id: traceId };
}
