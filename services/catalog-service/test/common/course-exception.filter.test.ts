import { describe, expect, it, vi } from 'vitest';
import { BadRequestException, HttpException, NotFoundException } from '@nestjs/common';
import { logger } from '@lms/logger';
import { CourseExceptionFilter } from '../../src/common/filters/course-exception.filter.js';

describe('CourseExceptionFilter', () => {
  it('returns an ApiResponse 413 for an oversized parsed request body', () => {
    const reply = vi.fn();
    const filter = new CourseExceptionFilter({ httpAdapter: { reply } } as never);
    const request = { headers: { 'x-trace-id': 'oversized-request' }, method: 'POST', url: '/api/admin/foundation-packs' };
    const exception = Object.assign(new Error('request entity too large'), { status: 413, type: 'entity.too.large' });

    filter.catch(exception, {
      switchToHttp: () => ({ getRequest: () => request, getResponse: () => ({}) }),
    } as never);

    expect(reply).toHaveBeenCalledWith({}, {
      success: false,
      code: 413,
      message: 'Yêu cầu có dung lượng quá lớn. Hãy giảm kích thước rồi thử lại.',
      data: null,
      trace_id: 'oversized-request',
    }, 413);
  });

  it('masks enveloped 5xx errors and logs only trace, status, and method', () => {
    const reply = vi.fn();
    const log = vi.spyOn(logger, 'error').mockImplementation(() => undefined);
    const response = {};
    const request = { headers: { 'x-trace-id': '11111111-1111-4111-8111-111111111111' }, method: 'POST', url: '/payment?token=private' };
    const filter = new CourseExceptionFilter({ httpAdapter: { reply } } as never);

    try {
      filter.catch(new HttpException({
        success: false, code: 503, message: 'provider secret', data: { password: 'private' }, trace_id: 'internal-trace',
      }, 503), {
        switchToHttp: () => ({ getRequest: () => request, getResponse: () => response }),
      } as never);

      expect(reply).toHaveBeenCalledWith(response, {
        success: false, code: 503, message: 'Không thể hoàn tất yêu cầu lúc này. Vui lòng thử lại sau.',
        data: null, trace_id: '11111111-1111-4111-8111-111111111111',
      }, 503);
      expect(log).toHaveBeenCalledWith({ errorCode: 'REQUEST_FAILED', traceId: '11111111-1111-4111-8111-111111111111', statusCode: 503, method: 'POST' }, 'REQUEST_FAILED');
      expect(JSON.stringify(reply.mock.calls)).not.toMatch(/provider|secret|password|private|internal-trace/);
      expect(JSON.stringify(log.mock.calls)).not.toMatch(/provider|secret|password|private|payment\?/);
    } finally {
      log.mockRestore();
    }
  });

  it('does not expose internal paths in not-found errors', () => {
    const reply = vi.fn();
    const response = {};
    const request = { headers: { 'x-trace-id': 'missing-route' }, method: 'GET', url: '/internal/private-route?token=private' };
    const filter = new CourseExceptionFilter({ httpAdapter: { reply } } as never);

    filter.catch(new NotFoundException(), {
      switchToHttp: () => ({ getRequest: () => request, getResponse: () => response }),
    } as never);

    expect(reply).toHaveBeenCalledWith(response, {
      success: false, code: 404, message: 'Không tìm thấy nội dung bạn yêu cầu. Hãy kiểm tra lại rồi thử lại.',
      data: null, trace_id: 'missing-route',
    }, 404);
    expect(JSON.stringify(reply.mock.calls)).not.toMatch(/internal|private|token/);
  });

  it('preserves an unstructured client error status without echoing its exception text', () => {
    const reply = vi.fn();
    const response = {};
    const request = { headers: { 'x-trace-id': 'invalid-request' }, method: 'POST', url: '/api/private' };
    const filter = new CourseExceptionFilter({ httpAdapter: { reply } } as never);

    filter.catch(new BadRequestException('database schema detail'), {
      switchToHttp: () => ({ getRequest: () => request, getResponse: () => response }),
    } as never);

    expect(reply).toHaveBeenCalledWith(response, {
      success: false, code: 400, message: 'Yêu cầu không thể xử lý. Hãy kiểm tra lại thông tin rồi thử lại.',
      data: null, trace_id: 'invalid-request',
    }, 400);
    expect(JSON.stringify(reply.mock.calls)).not.toMatch(/database|schema|detail/);
  });
});
