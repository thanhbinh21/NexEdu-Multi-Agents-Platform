import { EventEmitter } from 'node:events';
import { Readable } from 'node:stream';
import { gzipSync } from 'node:zlib';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const { lookup, request } = vi.hoisted(() => ({ lookup: vi.fn(), request: vi.fn() }));
vi.mock('node:dns/promises', () => ({ lookup }));
vi.mock('node:https', () => ({ request }));
import { fetchBounded } from '../../src/http/service-auth';

beforeEach(() => vi.stubGlobal('fetch', vi.fn(() => { throw new Error('Unpinned egress is forbidden in this test'); })));
afterEach(() => { vi.resetAllMocks(); vi.unstubAllGlobals(); });

describe('credential-bearing pinned public HTTPS', () => {
  const options = () => ({ deadlineAt: Date.now() + 2_000, maxRequestBytes: 128, maxResponseBytes: 64,
    pinnedPublicHttps: true });
  const init = { method: 'POST', body: '{"model":"test"}', headers: { authorization: 'Bearer test-key' } };

  it.each(['127.0.0.1', '10.1.2.3', '169.254.169.254', '::1', 'fc00::1'])(
    'rejects all DNS answers before sending credentials when one answer is %s', async (address) => {
      lookup.mockResolvedValue([{ address: '93.184.216.34', family: 4 }, { address, family: address.includes(':') ? 6 : 4 }]);
      await expect(fetchBounded('https://gateway.example.net/v1/chat/completions', init, options())).rejects.toBeDefined();
      expect(lookup).toHaveBeenCalledOnce();
      expect(request).not.toHaveBeenCalled();
    });

  it.each([200, 302])('pins the validated address and sends one bounded POST without following HTTP %i', async (statusCode) => {
    lookup.mockResolvedValue([{ address: '93.184.216.34', family: 4 }]);
    const incoming = Object.assign(Readable.from(['{"ok":true}']), {
      statusCode, headers: { 'content-type': 'application/json', location: 'https://another.example.net/steal' },
    });
    const end = vi.fn();
    request.mockImplementation((_url, config, callback) => {
      expect(config.method).toBe('POST');
      expect(config.headers.authorization).toBe('Bearer test-key');
      const selected = vi.fn();
      config.lookup('gateway.example.net', {}, selected);
      expect(selected).toHaveBeenCalledWith(null, '93.184.216.34', 4);
      const req = Object.assign(new EventEmitter(), { end: end.mockImplementation(() => callback(incoming)) });
      return req;
    });
    const result = await fetchBounded('https://gateway.example.net/v1/chat/completions', init, options());
    expect(result.status).toBe(statusCode);
    expect(await result.json()).toEqual({ ok: true });
    expect(end).toHaveBeenCalledWith(init.body);
    expect(lookup).toHaveBeenCalledOnce();
    expect(request).toHaveBeenCalledOnce();
  });

  it('retains the response byte cap after headers arrive', async () => {
    lookup.mockResolvedValue([{ address: '93.184.216.34', family: 4 }]);
    request.mockImplementation((_url, _config, callback) => Object.assign(new EventEmitter(), {
      end: () => callback(Object.assign(Readable.from(['x'.repeat(65)]), { statusCode: 200, headers: {} })),
    }));
    await expect(fetchBounded('https://gateway.example.net/v1/chat/completions', init, options()))
      .rejects.toMatchObject({ code: 'RESPONSE_TOO_LARGE', responseStarted: true });
  });

  it('consumes pinned HTTPS chunks without retaining the response body and preserves pinning', async () => {
    lookup.mockResolvedValue([{ address: '93.184.216.34', family: 4 }]);
    request.mockImplementation((_url, config, callback) => {
      const selected = vi.fn(); config.lookup('gateway.example.net', {}, selected);
      expect(selected).toHaveBeenCalledWith(null, '93.184.216.34', 4);
      return Object.assign(new EventEmitter(), { end: () => callback(Object.assign(
        Readable.from([Buffer.alloc(40), Buffer.alloc(40)]), { statusCode: 200, headers: { 'content-type': 'text/event-stream' } })) });
    });
    let consumed = 0;
    const response = await fetchBounded('https://gateway.example.net/v1/chat/completions', init, { ...options(),
      streamResponse: { maxResponseBytes: 100, accept: status => status === 200, onChunk: bytes => { consumed += bytes.length; } } });
    expect(consumed).toBe(80);
    expect(await response.text()).toBe('');
    expect(request).toHaveBeenCalledOnce();
  });

  it.each([false, true])('enforces streaming wire/decoded ceilings with gzip=%s', async compressed => {
    lookup.mockResolvedValue([{ address: '93.184.216.34', family: 4 }]);
    const bytes = Buffer.alloc(200, 'x');
    request.mockImplementation((_url, _config, callback) => Object.assign(new EventEmitter(), { end: () => callback(
      Object.assign(Readable.from([compressed ? gzipSync(bytes) : bytes]), { statusCode: 200,
        headers: { 'content-type': 'text/event-stream', ...(compressed ? { 'content-encoding': 'gzip' } : {}) } })) }));
    await expect(fetchBounded('https://gateway.example.net/v1/chat/completions', init, { ...options(),
      streamResponse: { maxResponseBytes: 100, accept: () => true, onChunk: () => {} } }))
      .rejects.toMatchObject({ code: 'RESPONSE_TOO_LARGE', responseStarted: true });
  });
});
