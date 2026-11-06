const googleOAuthErrors: Record<string, string> = {
  cancelled: 'Bạn đã hủy đăng nhập Google. Bạn có thể tiếp tục bằng email hoặc thử lại.',
  callback_failed: 'Không thể hoàn tất đăng nhập Google. Bạn có thể thử lại hoặc dùng email.',
  existing_account_required: 'Email Google này đã có tài khoản NEXEDU. Hãy đăng nhập bằng email và mật khẩu trước, rồi mở Hồ sơ → Bảo mật để liên kết Google. NEXEDU không tự gộp tài khoản.',
  creator_invitation_required: 'Email này đang có lời mời Creator. Hãy nhập mã trong email để tạo tài khoản trước; sau đó liên kết Google trong Hồ sơ → Bảo mật.',
  google_link_cancelled: 'Bạn đã hủy liên kết Google. Tài khoản hiện tại vẫn được giữ nguyên.',
  google_link_failed: 'Không thể hoàn tất liên kết Google. Tài khoản hiện tại vẫn được giữ nguyên; hãy thử lại sau.',
  google_link_conflict: 'Tài khoản Google này đã liên kết với tài khoản NEXEDU khác. Hãy đăng nhập bằng tài khoản đó để tiếp tục; NEXEDU không tự chuyển liên kết.',
  google_reauth_failed: 'Không thể xác nhận lại bằng Google. Tài khoản hiện tại vẫn được giữ nguyên; hãy thử lại.',
};

export function googleOAuthErrorMessage(error: string | null): string | null {
  return error ? googleOAuthErrors[error] ?? null : null;
}

export function googleOAuthSuccessMessage(status: string | null): string | null {
  return status === 'google_linked'
    ? 'Tài khoản Google đã liên kết với tài khoản NEXEDU hiện tại. Lịch sử học tập và quyền truy cập vẫn được giữ nguyên.'
    : null;
}
