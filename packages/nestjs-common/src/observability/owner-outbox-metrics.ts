import { metrics, type Meter } from '@opentelemetry/api';

export interface OwnerOutboxSnapshot {
  pending: number;
  processing: number;
  failed: number;
  oldestAgeSeconds: number;
}

export function createOwnerOutboxMetricRecorder(meter: Meter = metrics.getMeter('nexedu.owner')) {
  const open = meter.createGauge('nexedu.owner.outbox.open', { unit: '{event}' });
  const pending = meter.createGauge('nexedu.owner.outbox.pending', { unit: '{event}' });
  const processing = meter.createGauge('nexedu.owner.outbox.processing', { unit: '{event}' });
  const failed = meter.createGauge('nexedu.owner.outbox.failed', { unit: '{event}' });
  const oldestAge = meter.createGauge('nexedu.owner.outbox.oldest_age', { unit: 's' });
  const lastSuccess = meter.createGauge('nexedu.telemetry.snapshot.last_success', { unit: 's' });

  return (snapshot: OwnerOutboxSnapshot): void => {
    open.record(snapshot.pending + snapshot.processing + snapshot.failed);
    pending.record(snapshot.pending);
    processing.record(snapshot.processing);
    failed.record(snapshot.failed);
    oldestAge.record(snapshot.oldestAgeSeconds);
    lastSuccess.record(Math.floor(Date.now() / 1_000), { capability: 'outbox' });
  };
}

export const recordOwnerOutboxMetrics = createOwnerOutboxMetricRecorder();

export function createOwnerOutboxPublishFailureCounter(meter: Meter = metrics.getMeter('nexedu.owner')) {
  const counter = meter.createCounter('nexedu.owner.outbox.publish_failed', { unit: '{event}' });
  return (): void => counter.add(1);
}

export const recordOwnerOutboxPublishFailure = createOwnerOutboxPublishFailureCounter();

export function createServiceReadinessRecorder(meter: Meter = metrics.getMeter('nexedu.owner')) {
  const readyGauge = meter.createGauge('nexedu.service.ready', { unit: '{service}' });
  const lastSuccess = meter.createGauge('nexedu.telemetry.snapshot.last_success', { unit: 's' });

  return (ready: boolean, capability = 'readiness'): void => {
    readyGauge.record(ready ? 1 : 0, { capability });
    lastSuccess.record(Math.floor(Date.now() / 1_000), { capability });
  };
}

export const recordServiceReadiness = createServiceReadinessRecorder();

export function getObservabilityMeter(name: string): Meter {
  return metrics.getMeter(name);
}
