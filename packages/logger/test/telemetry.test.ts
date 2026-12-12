import { afterEach, describe, expect, it, vi } from 'vitest';
import { context, diag, logs, metrics, propagation, ROOT_CONTEXT, trace } from '@opentelemetry/api';
import { shutdownTelemetry } from '../src/index';

const exported = vi.hoisted(() => ({ spans: [] as any[], metricData: [] as any[], metricExports: 0, traceConstructed: 0, metricConstructed: 0, fail: false, hang: false }));
vi.mock('@opentelemetry/exporter-trace-otlp-http', () => ({
  OTLPTraceExporter: class {
    constructor() { exported.traceConstructed++; }
    export(spans: any[], callback: (result: any) => void) {
      exported.spans.push(...spans);
      callback(exported.fail ? { code: 1, error: new Error('secret exporter endpoint') } : { code: 0 });
    }
    shutdown() { return exported.hang ? new Promise(() => {}) : Promise.resolve(); }
  },
}));
vi.mock('@opentelemetry/exporter-metrics-otlp-http', () => ({
  OTLPMetricExporter: class {
    constructor() { exported.metricConstructed++; }
    export(data: unknown, callback: (result: any) => void) { exported.metricData.push(data); exported.metricExports++; callback({ code: 0 }); }
    shutdown() { return Promise.resolve(); }
    forceFlush() { return Promise.resolve(); }
    selectAggregationTemporality() { return 1; }
  },
}));

let telemetry: typeof import('../src/telemetry');
afterEach(async () => {
  await telemetry?.shutdownTelemetry();
  context.disable(); trace.disable(); metrics.disable(); propagation.disable(); logs.disable(); diag.disable();
  vi.useRealTimers();
  vi.unstubAllEnvs(); vi.restoreAllMocks(); vi.resetModules();
  exported.spans = []; exported.metricData = []; exported.metricExports = 0; exported.traceConstructed = 0; exported.metricConstructed = 0; exported.fail = false; exported.hang = false;
});

describe('telemetry preload', () => {
  it('exposes a lazy logger lifecycle API for CommonJS service builds', async () => {
    vi.stubEnv('OTEL_EXPORTER_OTLP_ENDPOINT', '');
    await shutdownTelemetry();
    expect(exported.traceConstructed).toBe(0);
    expect(exported.metricConstructed).toBe(0);
  });

  it('constructs no exporters without an explicit endpoint and lifecycle calls remain safe', async () => {
    vi.stubEnv('OTEL_EXPORTER_OTLP_ENDPOINT', '');
    telemetry = await import('../src/telemetry');
    await telemetry.flushTelemetry();
    await telemetry.shutdownTelemetry();
    expect(exported.traceConstructed).toBe(0);
    expect(exported.metricConstructed).toBe(0);
    const remote = propagation.extract(ROOT_CONTEXT, { traceparent: '00-12345678901234567890123456789012-1234567890123456-01', tracestate: 'vendor=value' });
    await context.with(remote, async () => {
      await Promise.resolve();
      const carrier: Record<string, string> = {};
      propagation.inject(context.active(), carrier);
      expect(carrier).toEqual({ traceparent: '00-12345678901234567890123456789012-1234567890123456-01', tracestate: 'vendor=value' });
    });
  });

  it.each(['https://public.example/v1', 'http://user:secret@localhost:4318', 'http://localhost:4318?token=secret',
    'http://localhost:4318/v1', 'http://10.attacker.example:4318', 'http://127.attacker.example:4318'])(
    'does not export to an unsafe endpoint %s', async (endpoint) => {
      vi.stubEnv('OTEL_EXPORTER_OTLP_ENDPOINT', endpoint);
      telemetry = await import('../src/telemetry');
      expect(exported.traceConstructed).toBe(0);
      expect(exported.metricConstructed).toBe(0);
    },
  );

  it('tags remote samples even with no network endpoint configured', async () => {
    vi.stubEnv('NODE_ENV', 'production');
    vi.stubEnv('MONITORING_MODE', 'remote');
    vi.stubEnv('OTEL_EXPORTER_OTLP_ENDPOINT', '');
    vi.stubEnv('OTEL_SDK_DISABLED', 'false');
    telemetry = await import('../src/telemetry');
    await telemetry.flushTelemetry();
    expect(exported.metricData[0]?.resource.attributes.deployment_environment).toBe('production');
  });

  it('exports manually recorded spans and metrics without process/env attributes or raw exporter errors', async () => {
    vi.stubEnv('NODE_ENV', 'development');
    vi.stubEnv('OTEL_EXPORTER_OTLP_ENDPOINT', 'http://otel-collector:4318');
    vi.stubEnv('OTEL_SERVICE_NAME', 'learning-service');
    vi.stubEnv('OTEL_TRACES_SAMPLER_ARG', '1');
    vi.stubEnv('OTEL_RESOURCE_ATTRIBUTES', 'secret=private-token');
    const diagnostic = vi.spyOn(process.stderr, 'write').mockImplementation(() => true);
    telemetry = await import('../src/telemetry');
    trace.getTracer('test').startSpan('bounded.operation').end();
    metrics.getMeter('test').createCounter('bounded.operations').add(1, {
      outcome: 'success',
      effect: 'not_sent',
      consumer_group: 'learning-group',
      topic: 'enrollment.created',
      provider_alias: 'deepseek-v4',
      state: 'settled',
      actor_id: 'private-actor',
    });
    await telemetry.flushTelemetry();
    expect(exported.spans).toHaveLength(1);
    expect(exported.spans[0].resource.attributes).toMatchObject({ 'service.name': 'learning-service', 'service.role': 'api' });
    expect(JSON.stringify(exported.spans[0].resource.attributes)).not.toMatch(/private-token|process\.|host\./);
    expect(exported.metricExports).toBeGreaterThan(0);
    const serializedMetrics = JSON.stringify(exported.metricData);
    expect(serializedMetrics).toContain('nexedu.service.process_heartbeat');
    expect(serializedMetrics).toContain('nexedu.process.cpu.time');
    expect(serializedMetrics).toContain('nexedu.process.memory.rss');
    expect(serializedMetrics).not.toContain('private-actor');
    expect(serializedMetrics).toContain('success');
    expect(serializedMetrics).toContain('not_sent');
    expect(serializedMetrics).toContain('learning-group');
    expect(serializedMetrics).toContain('enrollment.created');
    expect(serializedMetrics).toContain('deepseek-v4');
    expect(serializedMetrics).toContain('settled');
    exported.fail = true;
    trace.getTracer('test').startSpan('bounded.failure').end();
    await expect(telemetry.flushTelemetry()).resolves.toBeUndefined();
    expect(diagnostic.mock.calls.flat().join('')).toContain('TELEMETRY_EXPORT_FAILED');
    expect(diagnostic.mock.calls.flat().join('')).not.toContain('secret exporter endpoint');
  });

  it('returns from a hung exporter shutdown within the three-second lifecycle budget', async () => {
    vi.stubEnv('OTEL_EXPORTER_OTLP_ENDPOINT', 'http://otel-collector:4318');
    vi.spyOn(process.stderr, 'write').mockImplementation(() => true);
    telemetry = await import('../src/telemetry');
    vi.useFakeTimers();
    exported.hang = true;
    let returned = false;
    const closing = telemetry.shutdownTelemetry().then(() => { returned = true; });
    await vi.advanceTimersByTimeAsync(3000);
    expect(returned).toBe(true);
    await closing;
  });
});
