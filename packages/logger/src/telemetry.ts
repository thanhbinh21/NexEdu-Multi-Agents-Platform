import { diag, DiagLogLevel, metrics } from '@opentelemetry/api';
import { isIP } from 'node:net';
import { setGlobalErrorHandler, W3CTraceContextPropagator } from '@opentelemetry/core';
import { OTLPTraceExporter } from '@opentelemetry/exporter-trace-otlp-http';
import { OTLPMetricExporter } from '@opentelemetry/exporter-metrics-otlp-http';
import { resourceFromAttributes } from '@opentelemetry/resources';
import { createAllowListAttributesProcessor, PeriodicExportingMetricReader } from '@opentelemetry/sdk-metrics';
import { NodeSDK } from '@opentelemetry/sdk-node';
import { BatchSpanProcessor, ParentBasedSampler, TraceIdRatioBasedSampler } from '@opentelemetry/sdk-trace';

const SERVICES = new Set(['auth-service', 'catalog-service', 'learning-service', 'payment-service', 'platform-service', 'ai-service', 'catalog-enrollment-worker', 'catalog-transcription-worker', 'ai-dispatcher', 'ai-worker']);
const ROLES = new Set(['api', 'combined', 'enrollment-worker', 'transcription-worker', 'dispatcher', 'worker']);
let failureReported = false;
function exportFailure(): void {
  if (failureReported) return;
  failureReported = true;
  try { process.stderr.write('{"event":"telemetry.failure","code":"TELEMETRY_EXPORT_FAILED"}\n'); } catch { /* Diagnostics never fail a business operation. */ }
}

function privateEndpoint(value: string | undefined): URL | undefined {
  if (!value) return;
  try {
    const endpoint = new URL(value);
    const host = endpoint.hostname;
    const ip = host.replace(/^\[|\]$/g, '');
    const privateHost = ['localhost', 'otel-collector', 'opentelemetry-collector', '[::1]'].includes(host)
      || (isIP(ip) === 4 && (/^127\./.test(ip) || /^10\./.test(ip) || /^192\.168\./.test(ip) || /^172\.(1[6-9]|2\d|3[01])\./.test(ip)))
      || (isIP(ip) === 6 && /^f[cd]/i.test(ip));
    if (privateHost && ['http:', 'https:'].includes(endpoint.protocol)
      && endpoint.pathname === '/' && !endpoint.username && !endpoint.password && !endpoint.search && !endpoint.hash) return endpoint;
  } catch { /* Invalid configuration disables telemetry without disclosing its value. */ }
}

let sdk: NodeSDK | undefined;
let spans: BatchSpanProcessor | undefined;
let reader: PeriodicExportingMetricReader | undefined;
// The HTTP agent connects only to the read-only SSH socket mount in remote mode.
const remote = process.env.NODE_ENV === 'production' && process.env.MONITORING_MODE === 'remote';
const transport = remote ? { httpAgentOptions: { socketPath: '/run/nexedu-obs/otlp.sock', keepAlive: false } } : {};
const endpoint = privateEndpoint(remote ? 'http://127.0.0.1:4318' : process.env.OTEL_EXPORTER_OTLP_ENDPOINT);
const enabled = endpoint && process.env.OTEL_SDK_DISABLED?.toLowerCase() !== 'true';
if (!enabled) {
  try { process.stderr.write('{"event":"telemetry.disabled","code":"TELEMETRY_DISABLED"}\n'); } catch { /* Logging availability does not gate startup. */ }
}
try {
  setGlobalErrorHandler(exportFailure);
  // SDK diagnostics can contain exporter URLs and errors; discard their arguments.
  const safeDiagnostics = { error: exportFailure, warn() {}, info() {}, debug() {}, verbose() {} };
  const logLevel = process.env.OTEL_LOG_LEVEL;
  // NodeSDK otherwise installs an unsanitized console logger from this variable.
  delete process.env.OTEL_LOG_LEVEL;
  try {
    diag.setLogger(safeDiagnostics, { logLevel: DiagLogLevel.ERROR, suppressOverrideMessage: true });
    if (enabled) {
      const base = endpoint!.href.replace(/\/$/, '');
      spans = new BatchSpanProcessor({ exporter: new OTLPTraceExporter({ ...transport, url: `${base}/v1/traces`, timeoutMillis: 1000 }),
        maxQueueSize: 512, maxExportBatchSize: 128, scheduledDelayMillis: 1000, exportTimeoutMillis: 2000,
      });
      reader = new PeriodicExportingMetricReader({
        exporter: new OTLPMetricExporter({ ...transport, url: `${base}/v1/metrics`, timeoutMillis: 1000, concurrencyLimit: 1 }),
        exportIntervalMillis: 10000, exportTimeoutMillis: 2000,
      });
    }
    const service = process.env.OTEL_SERVICE_NAME || '';
    const role = process.env.NEXEDU_PROCESS_ROLE || 'api';
    sdk = new NodeSDK({
      resource: resourceFromAttributes({ ...(remote ? { deployment_environment: 'production' } : {}), 'service.name': SERVICES.has(service) ? service : 'nexedu', 'service.role': ROLES.has(role) ? role : 'api' }),
      autoDetectResources: false, resourceDetectors: [], instrumentations: [], logRecordProcessors: [],
      textMapPropagator: new W3CTraceContextPropagator(),
      sampler: new ParentBasedSampler({ root: new TraceIdRatioBasedSampler(
        process.env.NODE_ENV === 'development' && process.env.OTEL_TRACES_SAMPLER_ARG === '1' ? 1 : 0.1,
      ) }),
      spanLimits: { attributeCountLimit: 16, attributeValueLengthLimit: 160, eventCountLimit: 0, linkCountLimit: 1 },
      spanProcessors: spans ? [spans] : [], metricReaders: reader ? [reader] : [],
      views: [{ instrumentName: '*', attributesProcessors: [createAllowListAttributesProcessor([
        'service', 'role', 'http.request.method', 'http.route', 'http.response.status_code',
        'dependency', 'capability', 'outcome', 'effect', 'code', 'project_alias', 'version',
        'consumer_group', 'topic', 'provider_alias', 'state',
      ])], aggregationCardinalityLimit: 256 }],
    });
    sdk.start();
    if (enabled) {
      const runtimeMeter = metrics.getMeter('nexedu.runtime');
      runtimeMeter.createObservableGauge('nexedu.service.process_heartbeat', {
        unit: '{process}', description: 'One sample per active service process while telemetry export is running.',
      }).addCallback((result) => result.observe(1));
      runtimeMeter.createObservableCounter('nexedu.process.cpu.time', {
        unit: 's', description: 'Cumulative process CPU time (user + system) in seconds.',
      }).addCallback((result) => {
        const usage = process.cpuUsage();
        result.observe((usage.user + usage.system) / 1_000_000);
      });
      runtimeMeter.createObservableGauge('nexedu.process.memory.rss', {
        unit: 'By', description: 'Resident set size memory of the service process in bytes.',
      }).addCallback((result) => result.observe(process.memoryUsage().rss));
    }
  } finally {
    if (logLevel !== undefined) process.env.OTEL_LOG_LEVEL = logLevel;
  }
} catch { exportFailure(); }

async function bounded(operation: () => Promise<unknown>): Promise<void> {
  let timeout: ReturnType<typeof setTimeout> | undefined;
  try {
    await Promise.race([
      Promise.resolve().then(operation),
      new Promise<void>((resolve) => { timeout = setTimeout(() => { exportFailure(); resolve(); }, 3000); }),
    ]);
  } catch { exportFailure(); }
  finally { if (timeout) clearTimeout(timeout); }
}

/** Called by the process lifecycle owner; this preload registers no signal handlers. */
export async function flushTelemetry(): Promise<void> {
  if (!sdk) return;
  await bounded(() => Promise.all([spans?.forceFlush(), reader?.forceFlush()]));
}

let shutdown: Promise<void> | undefined;
export function shutdownTelemetry(): Promise<void> {
  return shutdown ??= sdk ? bounded(() => sdk!.shutdown()) : Promise.resolve();
}
