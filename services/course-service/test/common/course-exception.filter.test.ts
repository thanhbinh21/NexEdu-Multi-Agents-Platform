import { describe, expect, it, vi } from 'vitest';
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
      message: 'Request body exceeds the Course service limit',
      data: null,
      trace_id: 'oversized-request',
    }, 413);
  });
});
