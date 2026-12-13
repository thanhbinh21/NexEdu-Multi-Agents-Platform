import { uploadAuthenticatedMedia } from '@/lib/server/api-client';
import { projectPrivateUploadReceipt } from '@/lib/learning/lesson-media-delivery';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

const privateHeaders = { 'Cache-Control': 'private, no-store, max-age=0', Vary: 'Cookie', 'X-Content-Type-Options': 'nosniff' };
const fail = (status: number, message: string) => Response.json({ success: false, code: status, message, data: null, trace_id: '' }, { status, headers: privateHeaders });

export async function PUT(request: Request, context: { params: Promise<{ mediaId: string }> }) {
  const { mediaId } = await context.params;
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(mediaId)) return fail(400, 'Invalid media request');
  const expectedOrigin = process.env.APP_ORIGIN || new URL(request.url).origin;
  if (request.headers.get('origin') !== expectedOrigin || request.headers.get('sec-fetch-site')?.toLowerCase() === 'cross-site') {
    return fail(403, 'Same-origin upload required');
  }
  const length = request.headers.get('content-length');
  if (length !== null && (!/^\d+$/.test(length) || Number(length) > 100 * 1024 * 1024)) return fail(413, 'File exceeds the upload limit');
  if (!request.body) return fail(400, 'Empty upload body');
  try {
    const upstream = await uploadAuthenticatedMedia(mediaId, request);
    const reader = upstream.body?.getReader();
    if (!reader) return fail(503, 'Upload outcome is unknown; verify the same media asset before retrying');
    const chunks: Uint8Array[] = [];
    let size = 0;
    try {
      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        size += value.length;
        if (size > 8192) throw new Error('Invalid upload receipt');
        chunks.push(value);
      }
    } finally {
      await reader.cancel().catch(() => undefined);
    }
    const buffer = new Uint8Array(size);
    let offset = 0;
    for (const chunk of chunks) { buffer.set(chunk, offset); offset += chunk.length; }
    const receipt = projectPrivateUploadReceipt(mediaId, upstream.status, JSON.parse(new TextDecoder().decode(buffer)));
    return Response.json(receipt, { status: receipt.code, headers: privateHeaders });
  } catch {
    return fail(503, 'Upload outcome is unknown; verify the same media asset before retrying');
  }
}
