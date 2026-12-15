import { describe, expect, it } from 'vitest';
import {
  getCreatorEarningPayoutBreakdown,
  getCreatorEarningStatusLabel,
  getCreatorPayoutAmountIssue,
  getCreatorPayoutAmountMaximum,
  getCreatorPayoutHistoryDescription,
  getCreatorPayoutStatusLabel,
  getPayoutSimulationPresentation,
  getPayoutAvailabilityHint,
  isIncludedInNetEarnings,
} from './creator-earnings';

describe('Creator earnings presentation', () => {
  it('allows payout amounts from the minimum through the inclusive available maximum', () => {
    expect(getCreatorPayoutAmountIssue(50_000, 50_000, 500_000, 900_000)).toBeNull();
    expect(getCreatorPayoutAmountMaximum(500_000, 900_000)).toBe(500_000);
    expect(getCreatorPayoutAmountIssue(500_000, 50_000, 900_000, 500_000)).toBeNull();
    expect(getCreatorPayoutAmountMaximum(900_000, 500_000)).toBe(500_000);
  });

  it('rejects payout values below the minimum or above either upper bound', () => {
    expect(getCreatorPayoutAmountIssue(49_999, 50_000, 900_000, 900_000)).toBe('BELOW_MINIMUM');
    expect(getCreatorPayoutAmountIssue(500_001, 50_000, 500_000, 900_000)).toBe('ABOVE_CAP');
    expect(getCreatorPayoutAmountIssue(300_001, 50_000, 900_000, 300_000)).toBe('ABOVE_BALANCE');
    expect(getCreatorPayoutAmountIssue(50_000.5, 50_000, 900_000, 900_000)).toBe('INVALID');
  });

  it('excludes refunded earning rows from retained net projections', () => {
    expect(isIncludedInNetEarnings({ status: 'REFUNDED' })).toBe(false);
    expect(isIncludedInNetEarnings({ status: 'AVAILABLE', orderStatus: 'COMPLETED' })).toBe(true);
    expect(isIncludedInNetEarnings({ status: 'WITHDRAWN', orderStatus: 'REFUNDED' })).toBe(false);
  });

  it('does not promise withdrawals when payout is disabled or unknown', () => {
    const disabledHint = getPayoutAvailabilityHint('DISABLED', 500_000);
    expect(disabledHint).toContain('chưa thể rút');
    expect(disabledHint.toLowerCase()).not.toMatch(/đã thanh toán|đã rút|paid|withdrawn/);
    expect(getPayoutAvailabilityHint('UNAVAILABLE', 500_000)).toContain('Không kiểm tra được');
  });

  it('describes enabled payout with the available balance state', () => {
    expect(getPayoutAvailabilityHint('ENABLED', 0)).toContain('Cần số dư khả dụng');
    expect(getPayoutAvailabilityHint('ENABLED', 500_000)).toContain('admin xử lý');
  });

  it('shows the original net split across currently available, reserved, and withdrawn amounts', () => {
    expect(getCreatorEarningPayoutBreakdown({
      status: 'AVAILABLE', orderStatus: 'COMPLETED', netAmount: 140_000, reservedAmount: 50_000, withdrawnAmount: 20_000,
    })).toEqual({ netAmount: 140_000, availableAmount: 70_000, reservedAmount: 50_000, withdrawnAmount: 20_000 });
    expect(getCreatorEarningPayoutBreakdown({
      status: 'AVAILABLE', orderStatus: 'COMPLETED', netAmount: 140_000, reservedAmount: 140_000, withdrawnAmount: 0,
    }).availableAmount).toBe(0);
    expect(getCreatorEarningPayoutBreakdown({
      status: 'HELD', orderStatus: 'COMPLETED', netAmount: 140_000, reservedAmount: 0, withdrawnAmount: 0,
    }).availableAmount).toBe(0);
  });

  it('keeps the established analytics label for a payout in progress', () => {
    expect(getCreatorEarningStatusLabel({
      status: 'AVAILABLE', payoutStatus: 'PENDING', netAmount: 100_000, reservedAmount: 100_000, withdrawnAmount: 0,
    })).toBe('Payout đang xử lý');
    expect(getCreatorEarningStatusLabel({
      status: 'WITHDRAWN', orderStatus: 'REFUNDED', netAmount: 100_000, reservedAmount: 0, withdrawnAmount: 100_000,
    })).toBe('Đơn đã hoàn sau payout');
  });

  it('labels a legacy HELD earning as historical', () => {
    expect(getCreatorEarningStatusLabel({
      status: 'HELD', netAmount: 100_000, reservedAmount: 0, withdrawnAmount: 0,
    })).toBe('Thu nhập lịch sử: đã tạm giữ');
  });

  it('describes transfer uncertainty and distinguishes simulated from real payouts', () => {
    expect(getCreatorPayoutStatusLabel('APPROVED', 'UNKNOWN')).toBe('Chờ đối soát');
    expect(getCreatorPayoutStatusLabel('APPROVED', 'IN_PROGRESS')).toBe('Đang xử lý chuyển khoản');
    expect(getCreatorPayoutStatusLabel('APPROVED', 'VERIFIED_SENT')).toBe('Đã xác minh chuyển khoản, chờ tất toán');
    expect(getCreatorPayoutStatusLabel('APPROVED', undefined)).toBe('Đã duyệt, chờ chuyển khoản');
    expect(getCreatorPayoutStatusLabel('PAID', 'SETTLED')).toBe('Đã chi');
    expect(getCreatorPayoutStatusLabel('PAID', 'SETTLED', true)).toBe('Đã mô phỏng chi trả');
    expect(getCreatorPayoutStatusLabel('PENDING', undefined)).toBe('Chờ duyệt');
    expect(getCreatorPayoutStatusLabel('REJECTED', undefined)).toContain('liên hệ hỗ trợ');
  });

  it('discloses that simulated payouts did not transfer real money', () => {
    expect(getPayoutSimulationPresentation('PAID', true)).toEqual({
      statusLabel: 'Đã mô phỏng chi trả',
      noTransferMessage: 'Không có giao dịch chuyển tiền thật nào được thực hiện.',
    });
    expect(getPayoutSimulationPresentation('PAID', false)).toBeNull();
    expect(getPayoutSimulationPresentation('APPROVED', true)).toBeNull();
  });

  it('labels the capped payout history and separates its key dates', () => {
    expect(getCreatorPayoutHistoryDescription(49)).toContain('ngày tạo và ngày chi');
    expect(getCreatorPayoutHistoryDescription(50)).toContain('50 yêu cầu gần nhất');
  });
});
