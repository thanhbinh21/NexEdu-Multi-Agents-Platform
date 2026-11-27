import { describe, expect, it, vi } from 'vitest';
import { UploadController } from '../../src/upload/upload.controller.js';

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((done) => { resolve = done; });
  return { promise, resolve };
}

function response() {
  const res: any = { headers: new Map<string, string>(), locals: { userId: 'creator-1', userRole: 'CREATOR' } };
  res.setHeader = vi.fn((name: string, value: string) => res.headers.set(name, value));
  res.status = vi.fn((status: number) => { res.statusCode = status; return res; });
  res.json = vi.fn((body: unknown) => { res.body = body; return res; });
  return res;
}

describe('UploadController completion capacity', () => {
  it('admits one confirmUpload operation and returns a retryable 503 for the next', async () => {
    const pending = deferred<any>();
    const confirmUpload = vi.fn(() => pending.promise);
    const controller = new UploadController({} as any, { confirmUpload } as any);
    const req: any = { body: { mediaId: '11111111-1111-4111-8111-111111111111' }, headers: { 'x-trace-id': 'confirm-cap' } };
    const activeResponse = response();
    const active = controller.confirmUpload(req, activeResponse);
    await vi.waitFor(() => expect(confirmUpload).toHaveBeenCalledOnce());

    const busyResponse = response();
    await controller.confirmUpload(req, busyResponse);
    expect(busyResponse.status).toHaveBeenCalledWith(503);
    expect(busyResponse.headers.get('Retry-After')).toBe('1');
    expect(confirmUpload).toHaveBeenCalledOnce();

    pending.resolve({ success: true, code: 200, message: 'Upload confirmed', data: null, trace_id: 'confirm-cap' });
    await active;
    expect(activeResponse.status).toHaveBeenCalledWith(200);
  });
});
