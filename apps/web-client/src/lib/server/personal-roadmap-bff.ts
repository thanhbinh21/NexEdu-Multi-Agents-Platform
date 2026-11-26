import { NextResponse, type NextRequest } from 'next/server';
import { callApi, type ApiResponse } from '@/lib/server/api-client';

const PRIVATE_HEADERS = { 'Cache-Control': 'no-store, private', Vary: 'Cookie, Origin' };
const MAX_BODY_BYTES = 512 * 1024;

function error(status: number, message: string) {
  return NextResponse.json({ success: false, code: status, message, data: null, trace_id: '' }, {
    status,
    headers: PRIVATE_HEADERS,
  });
}

export function validatePersonalMutation(request: NextRequest): NextResponse | null {
  if (request.headers.get('sec-fetch-site')?.toLowerCase() === 'cross-site') {
    return error(403, 'Cross-site personal roadmap requests are not allowed.');
  }
  const origin = request.headers.get('origin');
  if (!origin || origin !== request.nextUrl.origin) return error(403, 'A same-origin request is required.');
  if (request.headers.get('content-type')?.split(';', 1)[0]?.trim().toLowerCase() !== 'application/json') {
    return error(400, 'A JSON request body is required.');
  }
  const contentLength = Number(request.headers.get('content-length'));
  if (Number.isFinite(contentLength) && contentLength > MAX_BODY_BYTES) return error(413, 'Request body exceeds the personal roadmap limit.');
  return null;
}

export async function readPersonalJson<T>(request: NextRequest, maxBytes = MAX_BODY_BYTES): Promise<{ data: T } | { response: NextResponse }> {
  const chunks: Uint8Array[] = [];
  let bytes = 0;
  const reader = request.body?.getReader();
  if (!reader) return { response: error(400, 'A JSON request body is required.') };
  try {
    while (true) {
      const result = await reader.read();
      if (result.done) break;
      bytes += result.value.byteLength;
      if (bytes > maxBytes) {
        await reader.cancel();
        return { response: error(413, 'Request body exceeds the allowed limit.') };
      }
      chunks.push(result.value);
    }
  } catch {
    return { response: error(400, 'Unable to read the JSON request body.') };
  }

  try {
    const body = new Uint8Array(bytes);
    let offset = 0;
    for (const chunk of chunks) {
      body.set(chunk, offset);
      offset += chunk.byteLength;
    }
    return { data: JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(body)) as T };
  } catch {
    return { response: error(400, 'Malformed JSON request body.') };
  }
}

export async function proxyPersonalApi<T>(
  request: NextRequest,
  path: string,
  method: 'GET' | 'POST' | 'PUT' | 'PATCH',
  body?: unknown,
  timeoutMs?: number,
): Promise<NextResponse<ApiResponse<T>>> {
  const expectedUserId = request.headers.get('x-expected-user-id') ?? undefined;
  const result = await callApi<T>(path, {
    method,
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  }, true, undefined, expectedUserId, timeoutMs);
  return NextResponse.json(result, { status: result.code, headers: PRIVATE_HEADERS });
}

export function encodePathId(id: string): string {
  return encodeURIComponent(id);
}
