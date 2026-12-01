export function practicalReviewMessage(action: 'load' | 'submit', code?: number, _ownerMessage?: string) {
  if (action === 'load') {
    if (code === 401) return 'Phiên đăng nhập đã hết hạn. Hãy đăng nhập lại rồi tải hàng chờ.';
    if (code === 403) return 'Tài khoản hiện không có quyền xem hàng chờ review.';
    return 'Chưa tải được hàng chờ review. Hãy thử tải lại.';
  }
  if (code === 401) return 'Phiên đăng nhập đã hết hạn. Hãy đăng nhập lại trước khi lưu review.';
  if (code === 403) return 'Tài khoản hiện không có quyền review bài nộp này.';
  if (code === 409) return 'Bài nộp đã thay đổi. Hãy tải lại hàng chờ để tiếp tục review.';
  return 'Chưa lưu được review. Ghi chú đang mở được giữ lại; hãy thử lại.';
}
