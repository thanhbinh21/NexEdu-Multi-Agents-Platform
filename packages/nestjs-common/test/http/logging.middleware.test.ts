import { EventEmitter } from 'node:events';
import { createRequire } from 'node:module';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { context, logs, metrics, propagation, SpanKind, trace } from '@opentelemetry/api';
import { LoggingMiddleware } from '../../src/middleware/logging.middleware';

const require = createRequire(new URL('../../../logger/package.json', import.meta.url));
const { NodeSDK } = require('@opentelemetry/sdk-node');
const { InMemorySpanExporter, SimpleSpanProcessor, AlwaysOnSampler } = require('@opentelemetry/sdk-trace');
const { W3CTraceContextPropagator } = require('@opentelemetry/core');
const exporter = new InMemorySpanExporter();
const sdk = new NodeSDK({ autoDetectResources: false, metricReaders: [], logRecordProcessors: [], sampler: new AlwaysOnSampler(),
  spanProcessors: [new SimpleSpanProcessor({ exporter })], textMapPropagator: new W3CTraceContextPropagator() });
beforeAll(() => sdk.start());
afterAll(async () => { await sdk.shutdown(); context.disable(); trace.disable(); metrics.disable(); propagation.disable(); logs.disable(); });

describe('HTTP server telemetry', () => {
  it('continues W3C context, ends once at finish, and excludes URL and arbitrary headers', async () => {
    exporter.reset();
    const req: any = { method: 'GET', url: '/users/private-id?secret=private-token', headers: {
      traceparent: '00-12345678901234567890123456789012-1234567890123456-01',
      tracestate: 'vendor=value', authorization: 'private-token', 'x-trace-id': '5cbf5ac7-3f07-4bcc-94bf-64cc147b4f3c',
    } };
    const res: any = Object.assign(new EventEmitter(), { statusCode: 503 });
    let activeTrace: string | undefined;
    new LoggingMiddleware().use(req, res, () => {
      activeTrace = trace.getSpan(context.active())?.spanContext().traceId;
      req.route = { path: '/users/:id' };
    });
    expect(activeTrace).toBe('12345678901234567890123456789012');
    expect(exporter.getFinishedSpans()).toHaveLength(0);
    res.emit('finish'); res.emit('close');
    await Promise.resolve();
    const spans = exporter.getFinishedSpans();
    expect(spans).toHaveLength(1);
    expect(spans[0]).toMatchObject({ kind: SpanKind.SERVER, name: 'GET /users/:id', status: { code: 2 },
      attributes: { 'http.route': '/users/:id', 'http.response.status_code': 503, 'nexedu.trace_id': '5cbf5ac7-3f07-4bcc-94bf-64cc147b4f3c' } });
    expect(spans[0].parentSpanContext.spanId).toBe('1234567890123456');
    expect(JSON.stringify(spans[0].attributes)).not.toMatch(/private-id|private-token|authorization|secret/);
    expect(spans[0].duration[0] * 1e9 + spans[0].duration[1]).toBeGreaterThan(0);
  });

  it('ends aborted requests without recording the URL or raw exception', async () => {
    exporter.reset();
    const req: any = { method: 'UNTRUSTED-METHOD', headers: {}, url: '/private-token' };
    const res: any = Object.assign(new EventEmitter(), { statusCode: 200 });
    new LoggingMiddleware().use(req, res, vi.fn());
    res.emit('close');
    await Promise.resolve();
    expect(exporter.getFinishedSpans()[0]).toMatchObject({ name: '_OTHER unmatched', status: { code: 2 },
      attributes: { 'http.request.method': '_OTHER', 'http.route': 'unmatched', 'error.type': 'REQUEST_ABORTED' } });
  });
});
