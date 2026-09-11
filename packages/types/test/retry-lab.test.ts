import { describe, expect, it } from 'vitest';
import { simulateRetryLab } from '../src/retry-lab.js';

describe('simulateRetryLab', () => {
  it('shows a transient failure followed by one successful side effect', () => {
    const result = simulateRetryLab({ attempts: 3, failureMode: 'TRANSIENT', idempotencyEnabled: false });

    expect(result.steps.map((step) => step.result)).toEqual(['FAILED', 'FAILED', 'SUCCEEDED']);
    expect(result.totalSideEffects).toBe(1);
  });

  it('shows duplicate requests are deduplicated only with idempotency', () => {
    const safe = simulateRetryLab({ attempts: 3, failureMode: 'DUPLICATE_REQUEST', idempotencyEnabled: true });
    const unsafe = simulateRetryLab({ attempts: 3, failureMode: 'DUPLICATE_REQUEST', idempotencyEnabled: false });

    expect(safe.steps.map((step) => step.result)).toEqual(['SUCCEEDED', 'DEDUPLICATED', 'DEDUPLICATED']);
    expect(safe.totalSideEffects).toBe(1);
    expect(unsafe.totalSideEffects).toBe(3);
  });

  it('clamps the lab to a safe number of attempts', () => {
    expect(simulateRetryLab({ attempts: 99, failureMode: 'TIMEOUT', idempotencyEnabled: true }).steps).toHaveLength(5);
  });
});
