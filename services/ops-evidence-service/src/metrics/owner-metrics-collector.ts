import { Injectable, OnApplicationShutdown, OnModuleInit } from '@nestjs/common';
import { logger } from '@lms/logger';
import { MetricsRegistry } from './metrics-registry.service.js';

const INTERVAL_MS = 60_000;
type Owner = 'payment' | 'learning';
type OwnerMetric = { name: string; value: number };

export function isOwnerMetricsCollectorEnabled(env: NodeJS.ProcessEnv): boolean {
  return env.ENABLE_OWNER_METRICS_COLLECTOR === 'true'
    && Boolean(env.PAYMENT_SERVICE_URL)
    && Boolean(env.LEARNING_SERVICE_URL)
    && Boolean(env.INTERNAL_SERVICE_SECRET);
}

@Injectable()
export class OwnerMetricsCollector implements OnModuleInit, OnApplicationShutdown {
  private timer: NodeJS.Timeout | null = null;
  constructor(private readonly metrics: MetricsRegistry) {}
  onModuleInit(): void {
    if (!isOwnerMetricsCollectorEnabled(process.env)) return;
    void this.runOnce();
    this.timer = setInterval(() => void this.runOnce(), INTERVAL_MS);
  }
  onApplicationShutdown(): void { if (this.timer) clearInterval(this.timer); }
  async runOnce(): Promise<void> {
    try {
      await Promise.all([this.collect('payment', process.env.PAYMENT_SERVICE_URL!), this.collect('learning', process.env.LEARNING_SERVICE_URL!)]);
      this.metrics.increment('owner_metrics_collection_completed_total');
    } catch (error) { this.metrics.increment('owner_metrics_collection_failed_total'); logger.warn({ error }, '[ops-evidence-service] owner metrics collection failed'); }
  }
  private async collect(owner: Owner, baseUrl: string): Promise<void> {
    const response = await fetch(`${baseUrl.replace(/\/$/, '')}/internal/ops-metrics/outbox`, { headers: { 'x-internal-secret': process.env.INTERNAL_SERVICE_SECRET! }, signal: AbortSignal.timeout(5_000) });
    if (!response.ok) throw new Error(`${owner} owner metrics returned ${response.status}`);
    const body = await response.json() as { success?: boolean; data?: OwnerMetric[] };
    if (!body.success || !Array.isArray(body.data)) throw new Error(`${owner} owner metrics response is invalid`);
    for (const metric of body.data) {
      if (!Number.isFinite(metric.value)) continue;
      if (metric.name === 'outbox_open_total') this.metrics.setGauge(`${owner}_outbox_open_total`, metric.value);
      if (metric.name === 'outbox_oldest_age_seconds') this.metrics.setGauge(`${owner}_outbox_oldest_age_seconds`, metric.value);
    }
  }
}
