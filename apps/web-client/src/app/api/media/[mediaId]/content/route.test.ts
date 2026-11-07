import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fetchAuthenticatedMedia } from '@/lib/server/api-client';
import { GET } from './route';

vi.mock('@/lib/server/api-client', () => ({ fetchAuthenticatedMedia: vi.fn() }));

const fetchMediaMock = vi.mocked(fetchAuthenticatedMedia);

describe('authenticated media content route', () => {
  beforeEach(() => vi.resetAllMocks());

  it('sanitizes upstream authorization errors while preserving status and trace ID', async () => {
    const providerUrl = 'https://storage.example/private/video.mp4?signature=secret';
    fetchMediaMock.mockResolvedValue(new Response(JSON.stringify({
      success: false,
      code: 403,
      message: `Enrollment authorization unavailable at ${providerUrl}`,
      data: { storageUrl: providerUrl },
      trace_id: 'upstream-untrusted-value',
    }), {
      status: 403,
      headers: { 'content-type': 'application/json', 'x-trace-id': 'trace-media-denied' },
    }));

    const response = await GET(
      new Request('https://nexedu.test/api/media/12345678-1234-1234-1234-123456789012/content'),
      { params: Promise.resolve({ mediaId: '12345678-1234-1234-1234-123456789012' }) },
    );

    expect(response.status).toBe(403);
    expect(response.headers.get('cache-control')).toContain('no-store');
    const body = await response.json();
    expect(body).toEqual({
      success: false,
      code: 403,
      message: 'Bạn chưa có quyền xem video này.',
      data: null,
      trace_id: 'trace-media-denied',
    });
    expect(JSON.stringify(body)).not.toContain(providerUrl);
  });

  it('replaces internal delivery diagnostics on upstream failures', async () => {
    fetchMediaMock.mockResolvedValue(new Response(JSON.stringify({
      success: false,
      code: 503,
      message: 'Cloudinary request failed for private key cloudinary/video/authenticated/private-asset',
      data: { stack: 'provider credentials unavailable' },
      trace_id: 'trace-media-provider',
    }), { status: 503, headers: { 'content-type': 'application/json' } }));

    const mediaId = '12345678-1234-1234-1234-123456789012';
    const response = await GET(
      new Request(`https://nexedu.test/api/media/${mediaId}/content`),
      { params: Promise.resolve({ mediaId }) },
    );

    expect(response.status).toBe(503);
    const body = await response.json();
    expect(body).toEqual({
      success: false,
      code: 503,
      message: 'Video tạm thời chưa phát được. Vui lòng thử lại sau.',
      data: null,
      trace_id: '',
    });
    expect(JSON.stringify(body)).not.toMatch(/Cloudinary|private-asset|credentials|stack/i);
  });

  it('streams authorized byte ranges and keeps range headers intact', async () => {
    fetchMediaMock.mockResolvedValue(new Response('video-fragment', {
      status: 206,
      headers: {
        'content-type': 'video/mp4',
        'content-range': 'bytes 0-13/100',
        'content-length': '14',
        'accept-ranges': 'bytes',
      },
    }));
    const mediaId = '12345678-1234-1234-1234-123456789012';

    const response = await GET(
      new Request(`https://nexedu.test/api/media/${mediaId}/content`, { headers: { Range: 'bytes=0-13' } }),
      { params: Promise.resolve({ mediaId }) },
    );

    expect(fetchMediaMock).toHaveBeenCalledWith(mediaId, 'bytes=0-13', expect.any(AbortSignal));
    expect(response.status).toBe(206);
    expect(response.headers.get('content-range')).toBe('bytes 0-13/100');
    expect(response.headers.get('accept-ranges')).toBe('bytes');
    expect(await response.text()).toBe('video-fragment');
  });
});
