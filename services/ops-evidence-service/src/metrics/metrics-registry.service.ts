import { Injectable } from '@nestjs/common';

type GaugeMetricsName = 'anomaly_oldest_age_seconds' | 'anomaly_open_total' | 'anomaly_sweep_last_success_unixtime' | 'evidence_quarantine_active_total' | 'payment_outbox_open_total' | 'payment_outbox_oldest_age_seconds' | 'learning_outbox_open_total' | 'learning_outbox_oldest_age_seconds';
type CounterMetricsName = 'anomaly_sweep_completed_total' | 'anomaly_sweep_failed_total' | 'evidence_duplicate_total' | 'evidence_ingested_total' | 'evidence_quarantined_total' | 'evidence_quarantine_expired_total' | 'evidence_rejected_total' | 'owner_metrics_collection_completed_total' | 'owner_metrics_collection_failed_total';

export type MetricsName = GaugeMetricsName | CounterMetricsName;

@Injectable()
export class MetricsRegistry {
  private readonly counters = new Map<CounterMetricsName, number>();
  private readonly gauges = new Map<Exclude<GaugeMetricsName, 'anomaly_oldest_age_seconds' | 'anomaly_open_total' | 'evidence_quarantine_active_total'>, number>();

  increment(name: CounterMetricsName): void {
    this.counters.set(name, (this.counters.get(name) ?? 0) + 1);
  }

  incrementBy(name: CounterMetricsName, amount: number): void {
    if (!Number.isFinite(amount) || amount <= 0) return;
    this.counters.set(name, (this.counters.get(name) ?? 0) + amount);
  }

  setGauge(name: Exclude<GaugeMetricsName, 'anomaly_oldest_age_seconds' | 'anomaly_open_total' | 'evidence_quarantine_active_total'>, value: number): void {
    this.gauges.set(name, value);
  }

  snapshot(): Array<{ name: MetricsName; value: number }> {
    return [...this.counters.entries(), ...this.gauges.entries()]
      .map(([name, value]) => ({ name, value }))
      .sort((left, right) => left.name.localeCompare(right.name));
  }
}
