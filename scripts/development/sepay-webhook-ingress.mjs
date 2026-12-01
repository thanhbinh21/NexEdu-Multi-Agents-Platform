import { createServer, request } from 'node:http';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const callbackPath = '/payment/api/sepay/webhook';
const maxBodyBytes = 128 * 1024;

/** Expose this callback-only listener to the tunnel, never the entire Gateway. */
export function createSePayWebhookIngress(gateway = 'http://127.0.0.1:8000') {
  const upstream = new URL(callbackPath, gateway);
  if (upstream.protocol !== 'http:' || !['127.0.0.1', 'localhost'].includes(upstream.hostname)) {
    throw new Error('SePay ingress requires the local Development Gateway');
  }
  let windowStartedAt = Date.now();
  let forwardedCount = 0;
  const server = createServer((req, res) => {
    const reply = (status) => {
      if (!res.headersSent) res.writeHead(status, { 'content-type': 'application/json', 'cache-control': 'no-store' });
      res.end('{"success":false}');
    };
    if (req.method !== 'POST' || req.url !== callbackPath) return reply(404);
    const signature = req.headers['x-sepay-signature'];
    const timestamp = req.headers['x-sepay-timestamp'];
    if (typeof signature !== 'string' || !/^sha256=[a-f0-9]{64}$/.test(signature)
      || typeof timestamp !== 'string' || !/^\d{1,16}$/.test(timestamp)) return reply(401);
    if (Number(req.headers['content-length']) > maxBodyBytes) return reply(413);

    const chunks = [];
    let bytes = 0;
    let oversized = false;
    req.on('data', chunk => {
      bytes += chunk.length;
      if (bytes > maxBodyBytes) {
        if (!oversized) reply(413);
        oversized = true;
        chunks.length = 0;
        return;
      }
      if (!oversized) chunks.push(chunk);
    });
    req.on('error', () => reply(400));
    req.on('end', () => {
      if (oversized || res.writableEnded) return;
      if (Date.now() - windowStartedAt >= 60_000) {
        windowStartedAt = Date.now();
        forwardedCount = 0;
      }
      if (forwardedCount >= 60) return reply(429);
      forwardedCount++;
      const body = Buffer.concat(chunks);
      const forwarded = request(upstream, { method: 'POST', timeout: 10_000, headers: {
        'content-type': 'application/json',
        'content-length': body.length,
        'x-sepay-signature': signature,
        'x-sepay-timestamp': timestamp,
      } }, incoming => {
        const status = incoming.statusCode ?? 502;
        if (status < 200 || status >= 300) {
          incoming.resume();
          return reply(status);
        }
        const acknowledgement = [];
        let responseBytes = 0;
        incoming.on('data', chunk => {
          responseBytes += chunk.length;
          if (responseBytes > 4096) {
            reply(502);
            incoming.destroy();
          } else acknowledgement.push(chunk);
        });
        incoming.on('error', () => { if (!res.writableEnded) reply(502); });
        incoming.on('end', () => {
          if (res.writableEnded) return;
          try {
            if (JSON.parse(Buffer.concat(acknowledgement).toString('utf8')).success !== true) return reply(502);
          } catch { return reply(502); }
          res.writeHead(200, { 'content-type': 'application/json', 'cache-control': 'no-store' });
          res.end('{"success":true}');
        });
      });
      forwarded.on('timeout', () => forwarded.destroy());
      forwarded.on('error', () => { if (!res.writableEnded) reply(502); });
      res.on('close', () => { if (!res.writableFinished) forwarded.destroy(); });
      forwarded.end(body);
    });
  });
  server.requestTimeout = 15_000;
  server.headersTimeout = 5_000;
  server.maxConnections = 32;
  return server;
}

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  if (process.env.NODE_ENV !== 'development') throw new Error('SePay ingress is Development-only');
  const port = Number(process.env.NEXEDU_SEPAY_INGRESS_PORT || 8788);
  if (!Number.isInteger(port) || port < 1024 || port > 65535) throw new Error('Invalid SePay ingress port');
  createSePayWebhookIngress().listen(port, '127.0.0.1', () => {
    process.stdout.write(`SePay callback-only Development ingress listening on 127.0.0.1:${port}\n`);
  });
}
