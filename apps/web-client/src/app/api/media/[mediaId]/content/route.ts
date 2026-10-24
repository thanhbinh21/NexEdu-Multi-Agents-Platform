import { fetchAuthenticatedMedia } from '@/lib/server/api-client';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

const privateHeaders = { 'Cache-Control': 'private, no-store, max-age=0', Vary: 'Cookie', 'X-Content-Type-Options': 'nosniff' };

export async function GET(request: Request, context: { params: Promise<{ mediaId: string }> }) {
  const { mediaId } = await context.params;
  const range = request.headers.get('range');
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(mediaId)
    || (range !== null && (range.length > 64 || !/^bytes=(?:\d+-\d*|-\d+)$/.test(range)))) {
    return Response.json({ success: false, code: 400, message: 'Invalid media request', data: null, trace_id: '' }, { status: 400, headers: privateHeaders });
  }
  try {
    const upstream = await fetchAuthenticatedMedia(mediaId, range, request.signal);
    if (upstream.status >= 500) {
      await upstream.body?.cancel().catch(() => undefined);
      return Response.json({ success: false, code: 503, message: 'Media delivery unavailable; retry after the service recovers', data: null, trace_id: upstream.headers.get('x-trace-id') || '' }, { status: 503, headers: privateHeaders });
    }
    const headers = new Headers(privateHeaders);
    for (const name of ['content-type', 'content-length', 'content-range', 'accept-ranges', 'content-disposition', 'x-trace-id']) {
      const value = upstream.headers.get(name);
      if (value) headers.set(name, value);
    }
    return new Response(upstream.body, { status: upstream.status, headers });
  } catch {
    return Response.json({ success: false, code: 503, message: 'Media delivery unavailable; retry after the service recovers', data: null, trace_id: '' }, { status: 503, headers: privateHeaders });
  }
}
