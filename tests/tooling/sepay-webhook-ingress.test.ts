import { afterEach, describe, expect, it, vi } from 'vitest';
import { createServer, type Server } from 'node:http';
import { once } from 'node:events';
import { createSePayWebhookIngress } from '../../scripts/development/sepay-webhook-ingress.mjs';

const servers: Server[] = [];
async function listen(server: Server) {
  servers.push(server);
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  return `http://127.0.0.1:${(server.address() as { port: number }).port}`;
}
afterEach(async () => { vi.restoreAllMocks(); await Promise.all(servers.splice(0).map(server => new Promise<void>(resolve => { server.closeAllConnections(); server.close(() => resolve()); }))); });

describe('SePay callback-only Development ingress', () => {
  it('denies all other routes and methods without reaching Kong', async () => {
    let forwarded = 0;
    const gateway = await listen(createServer((_req, res) => { forwarded++; res.end('{}'); }));
    const ingress = await listen(createSePayWebhookIngress(gateway));
    for (const path of ['/auth/login', '/internal/orders', '/payment/internal/orders', '/payment/api/sepay/webhook?x=1', '/payment/api/sepay/%77ebhook']) {
      expect((await fetch(ingress + path, { method: 'POST' })).status).toBe(404);
    }
    expect((await fetch(ingress + '/payment/api/sepay/webhook')).status).toBe(404);
    expect(forwarded).toBe(0);
  });

  it('forwards the exact signed bytes and drops client identity and authorization headers', async () => {
    let received: { body: string; headers: Record<string, unknown> } | undefined;
    const gateway = await listen(createServer(async (req, res) => {
      const chunks: Buffer[] = [];
      for await (const chunk of req) chunks.push(Buffer.from(chunk));
      received = { body: Buffer.concat(chunks).toString('utf8'), headers: req.headers };
      res.writeHead(200, { 'content-type': 'application/json' }); res.end('{"success":true}');
    }));
    const ingress = await listen(createSePayWebhookIngress(gateway));
    const body = '{ "content": "thử nghiệm", "id": 1 }';
    const response = await fetch(ingress + '/payment/api/sepay/webhook', { method: 'POST', body, headers: {
      'content-type': 'application/json', 'x-sepay-signature': 'sha256=' + 'a'.repeat(64), 'x-sepay-timestamp': '1795800000',
      'x-user-id': 'forged-admin', authorization: 'Bearer forged', cookie: 'session=private',
    } });
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ success: true });
    expect(received?.body).toBe(body);
    expect(received?.headers['x-sepay-timestamp']).toBe('1795800000');
    expect(received?.headers).not.toHaveProperty('x-user-id');
    expect(received?.headers).not.toHaveProperty('authorization');
    expect(received?.headers).not.toHaveProperty('cookie');
  });

  it('rejects missing signing headers and oversized payloads before forwarding', async () => {
    let forwarded = 0;
    const gateway = await listen(createServer((_req, res) => { forwarded++; res.end('{}'); }));
    const ingress = await listen(createSePayWebhookIngress(gateway));
    expect((await fetch(ingress + '/payment/api/sepay/webhook', { method: 'POST', body: '{}' })).status).toBe(401);
    expect((await fetch(ingress + '/payment/api/sepay/webhook', { method: 'POST', body: 'x'.repeat(131_073), headers: { 'x-sepay-signature': 'sha256=' + 'a'.repeat(64), 'x-sepay-timestamp': '1795800000' } })).status).toBe(413);
    expect(forwarded).toBe(0);
  });

  it('bounds forwarding globally and recovers after the one-minute window', async () => {
    let forwarded = 0;
    let now = 100_000;
    vi.spyOn(Date, 'now').mockImplementation(() => now);
    const gateway = await listen(createServer((_req, res) => { forwarded++; res.end('{"success":true}'); }));
    const ingress = await listen(createSePayWebhookIngress(gateway));
    const send = () => fetch(ingress + '/payment/api/sepay/webhook', { method: 'POST', body: '{}', headers: { 'x-sepay-signature': 'sha256=' + 'a'.repeat(64), 'x-sepay-timestamp': '1795800000' } });
    for (let i = 0; i < 60; i++) expect((await send()).status).toBe(200);
    expect((await send()).status).toBe(429);
    expect(forwarded).toBe(60);
    now += 60_001;
    expect((await send()).status).toBe(200);
    expect(forwarded).toBe(61);
  });

  it('hides upstream diagnostics and only acknowledges a bounded valid owner success', async () => {
    let status = 503;
    let body = 'private gateway diagnosis';
    const gateway = await listen(createServer((_req, res) => { res.writeHead(status); res.end(body); }));
    const ingress = await listen(createSePayWebhookIngress(gateway));
    const send = () => fetch(ingress + '/payment/api/sepay/webhook', { method: 'POST', body: '{}', headers: { 'x-sepay-signature': 'sha256=' + 'a'.repeat(64), 'x-sepay-timestamp': '1795800000' } });
    let response = await send();
    expect(response.status).toBe(503);
    expect(await response.json()).toEqual({ success: false });
    status = 200;
    for (const invalid of ['not json', '{}', '{"success":false}', 'x'.repeat(4097)]) {
      body = invalid;
      response = await send();
      expect(response.status).toBe(502);
      expect(await response.json()).toEqual({ success: false });
    }
    body = '{"success":true,"private":"owner diagnostic"}';
    response = await send();
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ success: true });
  });
});
