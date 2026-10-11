export type PayoutCapabilityState = 'CHECKING' | 'UNAVAILABLE' | 'ENABLED' | 'DISABLED';

export function isIncludedInNetEarnings(earning: { status: string; orderStatus?: string | null }): boolean {
  return earning.status.trim().toUpperCase() !== 'REFUNDED'
    && earning.orderStatus?.trim().toUpperCase() !== 'REFUNDED';
}

export function getPayoutAvailabilityHint(
  state: PayoutCapabilityState,
  availableBalance: number | null,
): string {
  if (state === 'CHECKING') return 'Đang kiểm tra trạng thái rút tiền.';
  if (state === 'UNAVAILABLE') return 'Không kiểm tra được khả năng rút tiền. Hãy mở Kênh thanh toán để xem trạng thái mới nhất.';
  if (state === 'DISABLED') return 'Payout chưa được bật. Thu nhập vẫn được ghi nhận, nhưng hiện chưa thể rút.';
  if (availableBalance === null) return 'Payout đang bật, nhưng chưa tải được số dư. Hãy kiểm tra Kênh thanh toán.';
  if (availableBalance <= 0) return 'Payout đang bật. Cần số dư khả dụng và hồ sơ ngân hàng để gửi yêu cầu.';
  return 'Payout đang bật. Yêu cầu cần hồ sơ ngân hàng và chờ admin xử lý.';
}
