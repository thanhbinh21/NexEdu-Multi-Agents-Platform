'use server';

import { getServerAdminSession } from '@/lib/auth/admin-server-session';
import type { ApiResponse } from '@/lib/server/api-client';
import type {
  AdminTechnicalMonitoringDto,
  TechnicalMonitoringMode,
} from './types';

const CACHE_TTL_MS = 15_000;
const PROBE_TIMEOUT_MS = 1_000;
const OVERALL_TIMEOUT_MS = 2_000;
const MAX_BODY_BYTES = 64 * 1024;
const LOOPBACK_HOSTS = new Set(['127.0.0.1', 'localhost', '[::1]']);

const PROMQL_RPS_PER_MIN = 'sum(rate(http_server_request_duration_seconds_count[5m])) * 60';
const PROMQL_P95_MS = 'histogram_quantile(0.95, sum by (le) (rate(http_server_request_duration_seconds_bucket[5m]))) * 1000';
const PROMQL_ERROR_PCT = '((sum(rate(http_server_request_duration_seconds_count{http_response_status_code=~"5.."}[5m])) or 0 * (sum(rate(http_server_request_duration_seconds_count[5m])) > 0)) / (sum(rate(http_server_request_duration_seconds_count[5m])) > 0)) * 100';
const PROMQL_ACTIVE_SERVICES = 'count(nexedu_service_process_heartbeat)';
const PROMQL_COLLECTOR_UP = 'max(up{job="nexedu-otel"})';
const PROMQL_LATEST_SNAPSHOT = 'max(nexedu_telemetry_snapshot_last_success_seconds)';

let cachedSnapshot: { expiresAt: number; data: AdminTechnicalMonitoringDto } | null = null;

export async function clearTechnicalMonitoringCache(): Promise<void> {
  cachedSnapshot = null;
}

function resolveMonitoringMode(raw: string | undefined): TechnicalMonitoringMode {
  const normalized = raw?.trim().toLowerCase();
  if (normalized === 'development') return 'development';
  if (normalized === 'observability') return 'observability';
  return 'unknown';
}

function resolveLoopbackBase(raw: string | undefined, fallback: string): string {
  const candidate = raw?.trim() || fallback;
  try {
    const parsed = new URL(candidate);
    if (
      (parsed.protocol === 'http:' || parsed.protocol === 'https:') &&
      LOOPBACK_HOSTS.has(parsed.hostname.toLowerCase()) &&
      !parsed.username &&
      !parsed.password &&
      !parsed.search &&
      !parsed.hash &&
      parsed.pathname === '/'
    ) {
      return parsed.origin;
    }
  } catch {
    // Ignore invalid override and use safe loopback default.
  }
  return new URL(fallback).origin;
}

async function readBoundedText(response: Response): Promise<string | null> {
  const reader = response.body?.getReader();
  if (!reader) {
    const text = await response.text();
    return Buffer.byteLength(text, 'utf8') <= MAX_BODY_BYTES ? text : null;
  }
  const chunks: Uint8Array[] = [];
  let total = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    if (!value) continue;
    total += value.byteLength;
    if (total > MAX_BODY_BYTES) {
      await reader.cancel().catch(() => undefined);
      return null;
    }
    chunks.push(value);
  }
  return Buffer.concat(chunks).toString('utf8');
}

async function boundedProbeJson(url: string, overallSignal: AbortSignal): Promise<{ ok: boolean; json?: unknown }> {
  const probeController = new AbortController();
  const timer = setTimeout(() => probeController.abort(), PROBE_TIMEOUT_MS);
  const onOverallAbort = () => probeController.abort();
  if (overallSignal.aborted) {
    clearTimeout(timer);
    return { ok: false };
  }
  overallSignal.addEventListener('abort', onOverallAbort, { once: true });
  try {
    const response = await fetch(url, {
      method: 'GET',
      redirect: 'error',
      cache: 'no-store',
      signal: probeController.signal,
    });
    if (!response.ok) return { ok: false };
    const text = await readBoundedText(response);
    if (text === null) return { ok: false };
    return { ok: true, json: JSON.parse(text) as unknown };
  } catch {
    return { ok: false };
  } finally {
    clearTimeout(timer);
    overallSignal.removeEventListener('abort', onOverallAbort);
  }
}

function parsePrometheusScalar(payload: unknown): number | null {
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) return null;
  const record = payload as { status?: unknown; data?: { resultType?: unknown; result?: unknown[] } };
  if (record.status !== 'success' || !Array.isArray(record.data?.result) || record.data.result.length === 0) {
    return null;
  }
  const first = record.data.result[0] as { value?: [unknown, unknown] } | undefined;
  const raw = first?.value?.[1];
  const num = typeof raw === 'string' || typeof raw === 'number' ? Number(raw) : Number.NaN;
  return Number.isFinite(num) ? num : null;
}

async function queryPrometheusScalar(
  prometheusBase: string,
  promql: string,
  overallSignal: AbortSignal,
): Promise<{ reachable: boolean; value: number | null }> {
  const url = `${prometheusBase}/api/v1/query?query=${encodeURIComponent(promql)}`;
  const res = await boundedProbeJson(url, overallSignal);
  if (!res.ok) return { reachable: false, value: null };
  return { reachable: true, value: parsePrometheusScalar(res.json) };
}

function roundMetric(value: number | null, digits = 1): number | null {
  if (value === null || !Number.isFinite(value)) return null;
  const factor = 10 ** digits;
  return Math.round(value * factor) / factor;
}

export async function getAdminTechnicalMonitoringAction(options?: {
  forceRefresh?: boolean;
}): Promise<ApiResponse<AdminTechnicalMonitoringDto>> {
  // Always verify current ADMIN role before touching cache, mode, or monitoring probes.
  const session = await getServerAdminSession();
  if (session.status !== 'authenticated') {
    const code = session.status === 'forbidden' ? 403 : 401;
    return {
      success: false,
      code,
      message: code === 403
        ? 'Bạn không có quyền truy cập thông tin giám sát kỹ thuật.'
        : 'Phiên quản trị đã hết hạn. Vui lòng đăng nhập lại.',
      data: null,
      trace_id: '',
    };
  }

  const nowMs = Date.now();
  const checkedAt = new Date(nowMs).toISOString();
  const mode = resolveMonitoringMode(process.env.NEXEDU_MONITORING_MODE);

  if (mode === 'development') {
    return {
      success: true,
      code: 200,
      message: 'Giám sát kỹ thuật đang tắt theo chế độ Development mặc định.',
      data: {
        mode,
        status: 'DISABLED',
        statusLabel: 'Disabled',
        summary: 'Chế độ Development mặc định đang bật: không chạy collector, Prometheus hoặc probes giám sát.',
        requestsPerMinute: null,
        p95LatencyMs: null,
        errorRatePct: null,
        activeServices: null,
        freshnessAt: null,
        staleSeconds: null,
        grafanaHref: null,
        grafanaReachable: null,
        prometheusReachable: null,
        checkedAt,
      },
      trace_id: '',
    };
  }

  if (mode === 'unknown') {
    return {
      success: true,
      code: 200,
      message: 'Chưa xác định chế độ giám sát kỹ thuật.',
      data: {
        mode,
        status: 'UNKNOWN',
        statusLabel: 'Chưa xác định',
        summary: 'Không nhận diện được ý định khởi chạy giám sát từ tiến trình hiện tại; không thực hiện truy vấn ngoài.',
        requestsPerMinute: null,
        p95LatencyMs: null,
        errorRatePct: null,
        activeServices: null,
        freshnessAt: null,
        staleSeconds: null,
        grafanaHref: null,
        grafanaReachable: null,
        prometheusReachable: null,
        checkedAt,
      },
      trace_id: '',
    };
  }

  if (!options?.forceRefresh && cachedSnapshot && cachedSnapshot.expiresAt > nowMs) {
    return {
      success: true,
      code: 200,
      message: 'Đã tải trạng thái giám sát kỹ thuật.',
      data: cachedSnapshot.data,
      trace_id: '',
    };
  }

  const grafanaBase = resolveLoopbackBase(process.env.NEXEDU_GRAFANA_URL, 'http://127.0.0.1:3031');
  const prometheusBase = resolveLoopbackBase(process.env.NEXEDU_PROMETHEUS_URL, 'http://127.0.0.1:9090');
  const grafanaHref = `${grafanaBase}/d/nexedu-foundation/nexedu-technical-monitoring`;

  const overallController = new AbortController();
  const overallTimer = setTimeout(() => overallController.abort(), OVERALL_TIMEOUT_MS);

  try {
    // Two bounded batches of <= 4 concurrent probes inside the 2s overall timeout budget.
    const [grafanaRes, rpsRes, p95Res, errorRes] = await Promise.all([
      boundedProbeJson(`${grafanaBase}/api/health`, overallController.signal),
      queryPrometheusScalar(prometheusBase, PROMQL_RPS_PER_MIN, overallController.signal),
      queryPrometheusScalar(prometheusBase, PROMQL_P95_MS, overallController.signal),
      queryPrometheusScalar(prometheusBase, PROMQL_ERROR_PCT, overallController.signal),
    ]);

    const [activeRes, collectorRes, snapshotRes] = await Promise.all([
      queryPrometheusScalar(prometheusBase, PROMQL_ACTIVE_SERVICES, overallController.signal),
      queryPrometheusScalar(prometheusBase, PROMQL_COLLECTOR_UP, overallController.signal),
      queryPrometheusScalar(prometheusBase, PROMQL_LATEST_SNAPSHOT, overallController.signal),
    ]);

    const grafanaReachable = grafanaRes.ok;
    const prometheusReachable = rpsRes.reachable || p95Res.reachable || errorRes.reachable || collectorRes.reachable;
    const collectorUp = collectorRes.value === 1;

    const freshnessEpochSeconds = snapshotRes.value !== null && snapshotRes.value > 0 ? snapshotRes.value : null;
    const freshnessAt = freshnessEpochSeconds !== null ? new Date(freshnessEpochSeconds * 1_000).toISOString() : null;
    const staleSeconds = freshnessEpochSeconds !== null ? Math.max(0, Math.floor(nowMs / 1_000 - freshnessEpochSeconds)) : null;

    let status: AdminTechnicalMonitoringDto['status'] = 'DEGRADED';
    let statusLabel = 'Gián đoạn';
    let summary = 'Một phần hệ thống giám sát chưa phản hồi hoặc dữ liệu thu thập bị gián đoạn.';

    if (!prometheusReachable && !grafanaReachable) {
      status = 'UNKNOWN';
      statusLabel = 'Chưa xác định';
      summary = 'Chế độ giám sát đang bật nhưng chưa kết nối được tới lớp thu thập số liệu.';
    } else if (prometheusReachable && grafanaReachable && collectorUp) {
      status = 'OPERATIONAL';
      statusLabel = 'Hoạt động';
      summary = 'Hệ thống thu thập số liệu và bảng điều khiển kỹ thuật đang hoạt động.';
    } else if (prometheusReachable && !collectorUp) {
      status = 'DEGRADED';
      statusLabel = 'Gián đoạn';
      summary = 'Bộ thu thập telemetry hiện không khả dụng; các dịch vụ nghiệp vụ vẫn vận hành độc lập.';
    } else if (!grafanaReachable && prometheusReachable) {
      status = 'DEGRADED';
      statusLabel = 'Gián đoạn';
      summary = 'Số liệu Prometheus khả dụng nhưng giao diện Grafana hiện chưa phản hồi.';
    }

    const dto: AdminTechnicalMonitoringDto = {
      mode,
      status,
      statusLabel,
      summary,
      requestsPerMinute: roundMetric(rpsRes.value, 1),
      p95LatencyMs: roundMetric(p95Res.value, 0),
      errorRatePct: roundMetric(errorRes.value, 2),
      activeServices: activeRes.value !== null ? Math.round(activeRes.value) : null,
      freshnessAt,
      staleSeconds,
      grafanaHref,
      grafanaReachable,
      prometheusReachable,
      checkedAt,
    };

    cachedSnapshot = { expiresAt: nowMs + CACHE_TTL_MS, data: dto };

    return {
      success: true,
      code: 200,
      message: 'Đã tải trạng thái giám sát kỹ thuật.',
      data: dto,
      trace_id: '',
    };
  } finally {
    clearTimeout(overallTimer);
  }
}
