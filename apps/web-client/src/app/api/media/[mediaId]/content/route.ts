import { fetchAuthenticatedMedia } from '@/lib/server/api-client';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

const privateHeaders = { 'Cache-Control': 'private, no-store, max-age=0', Vary: 'Cookie', 'X-Content-Type-Options': 'nosniff' };

function mediaDeliveryErrorMessage(status: number): string {
  switch (status) {
    case 400: return 'Yêu cầu phát video không hợp lệ. Vui lòng tải lại trang và thử lại.';
    case 401: return 'Vui lòng đăng nhập để tiếp tục học.';
    case 403: return 'Bạn chưa có quyền xem video này.';
    case 404: return 'Video hiện không khả dụng.';
    case 409: return 'Video này không thể phát theo yêu cầu hiện tại.';
    case 413: return 'Video vượt quá giới hạn phát.';
    case 416: return 'Vị trí phát không hợp lệ. Vui lòng tải lại video.';
    case 429: return 'Bạn thao tác quá nhanh. Vui lòng thử lại sau.';
    default: return status >= 500
      ? 'Video tạm thời chưa phát được. Vui lòng thử lại sau.'
      : 'Không thể phát video lúc này.';
  }
}

function trustedTraceId(value: string | null): string {
  return value && /^[A-Za-z0-9._:-]{1,128}$/.test(value) ? value : '';
}

export async function GET(request: Request, context: { params: Promise<{ mediaId: string }> }) {
  const { mediaId } = await context.params;
  const range = request.headers.get('range');
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(mediaId)
    || (range !== null && (range.length > 64 || !/^bytes=(?:\d+-\d*|-\d+)$/.test(range)))) {
    return Response.json({ success: false, code: 400, message: 'Yêu cầu phát video không hợp lệ. Vui lòng tải lại trang và thử lại.', data: null, trace_id: '' }, { status: 400, headers: privateHeaders });
  }
  try {
    const upstream = await fetchAuthenticatedMedia(mediaId, range, request.signal);
    if (upstream.status !== 200 && upstream.status !== 206) {
      await upstream.body?.cancel().catch(() => undefined);
      const traceId = trustedTraceId(upstream.headers.get('x-trace-id'));
      const headers = new Headers(privateHeaders);
      if (upstream.status === 416) {
        const contentRange = upstream.headers.get('content-range');
        if (contentRange && /^bytes \*\/\d+$/.test(contentRange)) headers.set('Content-Range', contentRange);
      }
      return Response.json({
        success: false,
        code: upstream.status,
        message: mediaDeliveryErrorMessage(upstream.status),
        data: null,
        trace_id: traceId,
      }, { status: upstream.status, headers });
    }
    const headers = new Headers(privateHeaders);
    for (const name of ['content-type', 'content-length', 'content-range', 'accept-ranges']) {
      const value = upstream.headers.get(name);
      if (value) headers.set(name, value);
    }
    return new Response(upstream.body, { status: upstream.status, headers });
  } catch {
    return Response.json({ success: false, code: 503, message: mediaDeliveryErrorMessage(503), data: null, trace_id: '' }, { status: 503, headers: privateHeaders });
  }
}
