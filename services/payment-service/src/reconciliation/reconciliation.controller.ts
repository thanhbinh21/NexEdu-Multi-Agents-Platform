import { Controller, Get, Post, Req, Res, UseGuards } from '@nestjs/common';
import { AdminGuard, readHeaderValue, verifyAdminCapability } from '@lms/nestjs-common';
import type { ApiResponse } from '@lms/types';
import type { Request, Response } from 'express';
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

  private async ensureReconcileCapability(request: Request, response: Response, traceId: string) {
    const actorId = String((request as Request & { userId?: string }).userId || response.locals?.userId || readHeaderValue(request.headers['x-user-id']));
    const cap = await verifyAdminCapability({ caller: 'payment-service', userId: actorId, capability: 'finance.reconcile', traceId });
    if (!cap.allowed) {
      response.status(cap.code).json({ success: false, code: cap.code, message: cap.message, data: null, trace_id: traceId });
      return null;
    }
    return actorId;
  }

  @Get()
  async list(@Req() request: Request, @Res() response: Response): Promise<Response> {
    const traceId = readHeaderValue(request.headers['x-trace-id']);
    if (!(await this.ensureReconcileCapability(request, response, traceId))) return response;
    const status = typeof request.query.status === 'string' ? request.query.status : undefined;
    const limit = Number(request.query.limit || 100);
    const findings = await this.reconciliation.list(status, Number.isFinite(limit) ? limit : 100);
    return response.status(200).json({ success: true, code: 200, message: 'Đã tải danh sách đối soát.', data: findings, trace_id: traceId });
  }

  @Post('scan')
  async scan(@Req() request: Request, @Res() response: Response): Promise<Response> {
    const traceId = readHeaderValue(request.headers['x-trace-id']);
    if (!(await this.ensureReconcileCapability(request, response, traceId))) return response;
    try {
      const body = (request.body || {}) as { limit?: unknown; cursor?: { createdAt?: unknown; id?: unknown } };
      const limit = Number(body.limit || 1000);
      const cursor = body.cursor && typeof body.cursor.createdAt === 'string' && typeof body.cursor.id === 'string'
        ? { createdAt: body.cursor.createdAt, id: body.cursor.id }
        : undefined;
      const result = await this.reconciliation.scan(traceId, Number.isFinite(limit) ? limit : 1000, cursor);
      return response.status(200).json({ success: true, code: 200, message: 'Đã hoàn tất quét đối soát.', data: result, trace_id: traceId });
    } catch (error) {
      return response.status(503).json(failure(error, traceId));
    }
  }

  @Post(':id/resolve')
  async resolve(@Req() request: Request, @Res() response: Response): Promise<Response> {
    const traceId = readHeaderValue(request.headers['x-trace-id']);
    const actorId = await this.ensureReconcileCapability(request, response, traceId);
    if (!actorId) return response;
    const body = (request.body || {}) as ResolveBody;
    const action = body.action === 'DOCUMENT_EXPECTED' || body.action === 'REPAIR_OWNER' ? body.action : '';
    const reason = typeof body.reason === 'string' ? body.reason.trim() : '';
    if (!action || reason.length < 5) {
      return response.status(400).json({ success: false, code: 400, message: 'Vui lòng kiểm tra thao tác, lý do xử lý và tài khoản quản trị.', data: null, trace_id: traceId });
    }

    try {
      const result = await this.reconciliation.resolveFinding({ id: request.params.id, action, reason, actorId, traceId });
      return response.status(200).json({ success: true, code: 200, message: 'Đã xử lý mục đối soát và kiểm tra lại trạng thái.', data: result, trace_id: traceId });
    } catch (error) {
      const failed = failure(error, traceId);
      return response.status(failed.code).json(failed);
    }
  }

  @Post(':id/verify')
  async verify(@Req() request: Request, @Res() response: Response): Promise<Response> {
    const traceId = readHeaderValue(request.headers['x-trace-id']);
    const actorId = await this.ensureReconcileCapability(request, response, traceId);
    if (!actorId) return response;
    try {
      const result = await this.reconciliation.verifyFinding(request.params.id, actorId, traceId);
      return response.status(200).json({ success: true, code: 200, message: 'Đã kiểm tra lại trạng thái đối soát.', data: result, trace_id: traceId });
    } catch (error) {
      const failed = failure(error, traceId);
      return response.status(failed.code).json(failed);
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
