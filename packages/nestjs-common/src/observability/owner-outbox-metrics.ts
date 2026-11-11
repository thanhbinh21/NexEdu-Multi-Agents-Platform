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

  return (snapshot: OwnerOutboxSnapshot): void => {
    open.record(snapshot.pending + snapshot.processing + snapshot.failed);
    pending.record(snapshot.pending);
    processing.record(snapshot.processing);
    failed.record(snapshot.failed);
    oldestAge.record(snapshot.oldestAgeSeconds);
  };
}

export const recordOwnerOutboxMetrics = createOwnerOutboxMetricRecorder();

export function createOwnerOutboxPublishFailureCounter(meter: Meter = metrics.getMeter('nexedu.owner')) {
  const counter = meter.createCounter('nexedu.owner.outbox.publish_failed', { unit: '{event}' });
  return (): void => counter.add(1);
}

export const recordOwnerOutboxPublishFailure = createOwnerOutboxPublishFailureCounter();
