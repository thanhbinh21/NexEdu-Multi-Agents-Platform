import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  scheduleTransferExpiry,
  shouldCloseCreatorPathCheckout,
  shouldIgnoreCreatorPathOrderPoll,
} from './creator-learning-path-public-detail';

describe('Creator Path transfer expiry', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('runs the expiry callback at the payment deadline', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-04T10:00:00.000Z'));
    const onExpire = vi.fn();
    const cancel = scheduleTransferExpiry('2026-12-04T10:00:02.000Z', onExpire);

    vi.advanceTimersByTime(1_999);
    expect(onExpire).not.toHaveBeenCalled();

    vi.advanceTimersByTime(1);
    expect(onExpire).toHaveBeenCalledTimes(1);

    cancel();
  });

  it('cancels the expiry callback when the transfer countdown is removed', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-04T10:00:00.000Z'));
    const onExpire = vi.fn();
    const cancel = scheduleTransferExpiry('2026-12-04T10:00:02.000Z', onExpire);

    cancel();
    vi.advanceTimersByTime(2_000);

    expect(onExpire).not.toHaveBeenCalled();
  });

  it('treats a passed deadline as expired immediately', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-04T10:00:02.000Z'));
    const onExpire = vi.fn();

    scheduleTransferExpiry('2026-12-04T10:00:01.000Z', onExpire);
    vi.runOnlyPendingTimers();

    expect(onExpire).toHaveBeenCalledTimes(1);
  });

  it('does not schedule a timeout for an invalid payment deadline', () => {
    vi.useFakeTimers();
    const onExpire = vi.fn();

    const cancel = scheduleTransferExpiry('invalid-date', onExpire);
    vi.runAllTimers();

    expect(onExpire).not.toHaveBeenCalled();
    cancel();
  });

  it('closes checkout for a server EXPIRED status', () => {
    expect(shouldCloseCreatorPathCheckout('EXPIRED')).toBe(true);
    expect(shouldCloseCreatorPathCheckout('PENDING')).toBe(false);
    expect(shouldCloseCreatorPathCheckout('COMPLETED')).toBe(false);
  });

  it('ignores a stale pending poll after local expiry but preserves completion', () => {
    expect(shouldIgnoreCreatorPathOrderPoll('PENDING', true)).toBe(true);
    expect(shouldIgnoreCreatorPathOrderPoll('EXPIRED', true)).toBe(false);
    expect(shouldIgnoreCreatorPathOrderPoll('COMPLETED', true)).toBe(false);
    expect(shouldIgnoreCreatorPathOrderPoll('PENDING', false)).toBe(false);
  });
});
