export type PayoutCapabilityState = 'CHECKING' | 'UNAVAILABLE' | 'ENABLED' | 'DISABLED';

type CreatorEarningPayoutFields = {
  status: string;
  orderStatus?: string | null;
  payoutStatus?: string | null;
  netAmount: number;
  reservedAmount: number;
  withdrawnAmount: number;
};

export type CreatorPayoutAmountIssue = 'INVALID' | 'BELOW_MINIMUM' | 'ABOVE_CAP' | 'ABOVE_BALANCE';

export function getCreatorPayoutAmountMaximum(availableBalance: number, payoutMaximum: number): number {
  return Math.max(0, Math.floor(Math.min(availableBalance, payoutMaximum)));
}

export function getCreatorPayoutAmountIssue(
  amount: number,
  minimumAmount: number,
  payoutMaximum: number,
  availableBalance: number,
): CreatorPayoutAmountIssue | null {
  if (!Number.isFinite(amount) || !Number.isInteger(amount)) return 'INVALID';
  if (amount < minimumAmount) return 'BELOW_MINIMUM';
  if (amount > payoutMaximum) return 'ABOVE_CAP';
  if (amount > availableBalance) return 'ABOVE_BALANCE';
  return null;
}

export function isIncludedInNetEarnings(earning: { status: string; orderStatus?: string | null }): boolean {
  return earning.status.trim().toUpperCase() !== 'REFUNDED'
    && earning.orderStatus?.trim().toUpperCase() !== 'REFUNDED';
}

export function getCreatorEarningPayoutBreakdown(earning: CreatorEarningPayoutFields) {
  const { netAmount, reservedAmount, withdrawnAmount } = earning;
  const availableAmount = earning.status === 'AVAILABLE' && earning.orderStatus !== 'REFUNDED'
    ? Math.max(0, netAmount - reservedAmount - withdrawnAmount)
    : 0;
  return { netAmount, availableAmount, reservedAmount, withdrawnAmount };
}

export function getCreatorEarningStatusLabel(earning: CreatorEarningPayoutFields): string {
  const payout = getCreatorEarningPayoutBreakdown(earning);
  if (earning.orderStatus === 'REFUNDED' || earning.status === 'REFUNDED') {
    return earning.status === 'WITHDRAWN' || payout.withdrawnAmount > 0
      ? 'Đơn đã hoàn sau payout'
      : 'Đơn đã hoàn';
  }
  if (earning.payoutStatus === 'PENDING') return 'Payout đang xử lý';
  if (earning.status === 'WITHDRAWN' || (payout.netAmount > 0 && payout.withdrawnAmount >= payout.netAmount)) return 'Đã chi';
  if (payout.withdrawnAmount > 0) return 'Đã chi một phần';
  if (payout.reservedAmount > 0) {
    return earning.payoutStatus === 'APPROVED' ? 'Đã duyệt, đang giữ tiền' : 'Đang chờ xử lý, tiền đang giữ';
  }
  if (earning.payoutStatus === 'REJECTED') return 'Yêu cầu bị từ chối, số dư đã trả về';
  if (earning.status === 'AVAILABLE') return 'Thu nhập khả dụng';
  if (earning.status === 'HELD') return 'Thu nhập lịch sử: đã tạm giữ';
  if (earning.status === 'PENDING') return 'Đang chờ ghi nhận';
  return 'Đang cập nhật';
}

export function getPayoutSimulationPresentation(status: string, simulation?: boolean) {
  if (status !== 'PAID' || simulation !== true) return null;
  return {
    statusLabel: 'Đã mô phỏng chi trả',
    noTransferMessage: 'Không có giao dịch chuyển tiền thật nào được thực hiện.',
  };
}

export function getCreatorPayoutStatusLabel(status: string, attemptStatus?: string, simulation?: boolean): string {
  if (status === 'PAID') return getPayoutSimulationPresentation(status, simulation)?.statusLabel ?? 'Đã chi';
  if (status === 'PENDING') return 'Chờ duyệt';
  if (status === 'REJECTED') return 'Đã từ chối. Hãy kiểm tra thông tin nhận tiền và liên hệ hỗ trợ trước khi gửi lại.';
  if (status !== 'APPROVED') return 'Đang cập nhật';
  if (attemptStatus === 'IN_PROGRESS') return 'Đang xử lý chuyển khoản';
  if (attemptStatus === 'UNKNOWN') return 'Chờ đối soát';
  if (attemptStatus === 'VERIFIED_SENT') return 'Đã xác minh chuyển khoản, chờ tất toán';
  if (attemptStatus === 'FAILED') return 'Lần chuyển trước chưa được gửi, tiền vẫn đang giữ';
  if (attemptStatus === 'SETTLED') return 'Lần chuyển đã tất toán';
  return 'Đã duyệt, chờ chuyển khoản';
}

export function getCreatorPayoutHistoryDescription(count: number | null): string {
  if (count !== null && count >= 50) return '50 yêu cầu gần nhất. Ngày tạo và ngày chi được hiển thị riêng.';
  return 'Theo dõi trạng thái xử lý, ngày tạo và ngày chi của yêu cầu.';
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
