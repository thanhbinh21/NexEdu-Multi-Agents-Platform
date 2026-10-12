import { afterEach, describe, expect, it, vi } from 'vitest';
import { callApi } from './api-client';

it('normalizes a timeout while reading the response body into a recoverable API error', async () => {
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ status: 200, text: async () => { throw new DOMException('Body timeout', 'TimeoutError'); } }));
  await expect(callApi('/course/api/public/roadmaps')).resolves.toMatchObject({ success: false, code: 503, data: null });
});

const unavailableMessage = 'Dịch vụ đang tạm thời không khả dụng. Vui lòng thử lại.';

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('callApi response contract', () => {
  it('normalizes a gateway JSON error that is not an ApiResponse envelope', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(
      JSON.stringify({ message: 'An invalid response was received from the upstream server', request_id: 'gateway-request' }),
      { status: 502, headers: { 'Content-Type': 'application/json' } },
    )));

    await expect(callApi('/course/api/public/learning-paths')).resolves.toEqual({
      success: false,
      code: 502,
      message: unavailableMessage,
      data: null,
      trace_id: '',
    });
  });

  it.each([
    { status: 502, body: 'An invalid response was received from the upstream server' },
    { status: 503, body: '<html>upstream unavailable</html>' },
  ])('normalizes a non-JSON gateway body and keeps HTTP $status', async ({ status, body }) => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(body, { status })));

    await expect(callApi('/course/api/public/learning-paths')).resolves.toEqual({
      success: false,
      code: status,
      message: unavailableMessage,
      data: null,
      trace_id: '',
    });
  });

  it('preserves a valid owner ApiResponse error and its domain message', async () => {
    const domainError = {
      success: false,
      code: 409,
      message: 'Bản nháp đã thay đổi ở tab khác.',
      data: null,
      trace_id: 'trace-123',
    };
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(
      JSON.stringify(domainError),
      { status: 409, headers: { 'Content-Type': 'application/json' } },
    )));

    await expect(callApi('/course/api/instructor/courses/1', { method: 'GET' })).resolves.toEqual(domainError);
  });
});
