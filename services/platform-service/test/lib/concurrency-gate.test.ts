import { describe, expect, it } from 'vitest';
import { ConcurrencyGate } from '../../src/lib/concurrency-gate.js';

describe('ConcurrencyGate', () => {
  it('bounds each lane independently and allows admission in an open sibling lane', () => {
    const mediaReads = new ConcurrencyGate(1);
    const mailCritical = new ConcurrencyGate(2);
    const heldMediaRead = mediaReads.tryAcquire();

    expect(heldMediaRead).toBeTypeOf('function');
    expect(mediaReads.tryAcquire()).toBeNull();
    expect(mailCritical.tryAcquire()).toBeTypeOf('function');
    expect(mailCritical.tryAcquire()).toBeTypeOf('function');
    expect(mailCritical.tryAcquire()).toBeNull();

    heldMediaRead!();
    expect(mediaReads.tryAcquire()).toBeTypeOf('function');
  });

  it('makes release idempotent', () => {
    const gate = new ConcurrencyGate(1);
    const release = gate.tryAcquire()!;
    release();
    release();
    expect(gate.tryAcquire()).toBeTypeOf('function');
  });
});
