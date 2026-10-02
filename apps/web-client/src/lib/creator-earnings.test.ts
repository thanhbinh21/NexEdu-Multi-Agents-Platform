import { describe, expect, it } from 'vitest';
import { getPayoutAvailabilityHint, isIncludedInNetEarnings } from './creator-earnings';

describe('Creator earnings presentation', () => {
  it('excludes refunded earning rows from retained net projections', () => {
    expect(isIncludedInNetEarnings({ status: 'REFUNDED' })).toBe(false);
    expect(isIncludedInNetEarnings({ status: 'AVAILABLE', orderStatus: 'COMPLETED' })).toBe(true);
    expect(isIncludedInNetEarnings({ status: 'WITHDRAWN', orderStatus: 'REFUNDED' })).toBe(false);
  });

  it('does not promise withdrawals when payout is disabled or unknown', () => {
    expect(getPayoutAvailabilityHint('DISABLED', 500_000)).toContain('chưa thể rút');
    expect(getPayoutAvailabilityHint('UNAVAILABLE', 500_000)).toContain('Không kiểm tra được');
  });

  it('describes enabled payout with the available balance state', () => {
    expect(getPayoutAvailabilityHint('ENABLED', 0)).toContain('Cần số dư khả dụng');
    expect(getPayoutAvailabilityHint('ENABLED', 500_000)).toContain('admin xử lý');
  });
});
