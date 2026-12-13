import { afterEach, expect, it, vi } from 'vitest';
import { uploadAuthenticatedMedia } from '@/lib/server/api-client';
import { PUT } from './route';

vi.mock('@/lib/server/api-client', () => ({ uploadAuthenticatedMedia: vi.fn() }));

const mediaId = '42c7a20a-48f9-4e94-b9d7-e502cf01d65b';
const origin = 'https://nexedu.example';
const internal = 'http://web-client:3000';

afterEach(() => {
  vi.unstubAllEnvs();
  vi.resetAllMocks();
});

function upload(headers: Record<string, string>) {
  const request = new Request(internal + '/api/media/' + mediaId + '/upload', {
    method: 'PUT', body: 'file', headers,
  });
  return PUT(request, { params: Promise.resolve({ mediaId }) });
}

it('accepts the public site behind the proxy and keeps direct development uploads working', async () => {
  vi.mocked(uploadAuthenticatedMedia).mockImplementation(async (id, request) => {
    expect(await request.text()).toBe('file');
    return Response.json({ success: true, data: { mediaId: id, size: 4 } });
  });
  vi.stubEnv('APP_ORIGIN', origin);
  expect((await upload({ origin })).status).toBe(200);
  vi.stubEnv('APP_ORIGIN', undefined);
  expect((await upload({ origin: internal })).status).toBe(200);
  expect(uploadAuthenticatedMedia).toHaveBeenCalledTimes(2);
});

it.each<Record<string, string>>([
  {},
  { origin: internal },
  { origin: 'http://nexedu.example' },
  { origin: 'https://other.example', 'x-forwarded-host': 'other.example' },
  { origin, 'sec-fetch-site': 'cross-site' },
])('rejects missing or conflicting origin evidence before forwarding bytes (%#)', async headers => {
  vi.stubEnv('APP_ORIGIN', origin);
  expect((await upload(headers)).status).toBe(403);
  expect(uploadAuthenticatedMedia).not.toHaveBeenCalled();
});

it('rejects oversized requests before forwarding bytes', async () => {
  vi.stubEnv('APP_ORIGIN', origin);
  expect((await upload({ origin, 'content-length': String(100 * 1024 * 1024 + 1) })).status).toBe(413);
  expect(uploadAuthenticatedMedia).not.toHaveBeenCalled();
});
