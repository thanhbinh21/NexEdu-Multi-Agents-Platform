import { HttpException } from '@nestjs/common';
import type { ApiResponse, AuthErrorData, AuthErrorReason } from '@lms/types';

const messages: Record<AuthErrorReason, string> = {
  VALIDATION_ERROR: 'Thông tin chưa hợp lệ. Hãy kiểm tra lại rồi thử lại.',
  INVALID_CREDENTIALS: 'Email hoặc mật khẩu không chính xác.',
  EMAIL_ALREADY_REGISTERED: 'Email này đã được đăng ký. Hãy đăng nhập hoặc đặt lại mật khẩu.',
  VERIFICATION_INVALID_OR_EXPIRED: 'Mã xác minh không hợp lệ hoặc đã hết hạn. Hãy kiểm tra mã hoặc yêu cầu mã mới.',
  RATE_LIMITED: 'Bạn đã thử quá nhiều lần. Vui lòng chờ một lát rồi thử lại.',
  RATE_LIMITER_UNAVAILABLE: 'Chưa thể xác thực lúc này. Vui lòng thử lại sau.',
  ACCOUNT_INACTIVE: 'Tài khoản hiện không thể sử dụng. Vui lòng liên hệ hỗ trợ.',
  ADMIN_NOT_ALLOWED: 'Tài khoản không có quyền truy cập. Vui lòng liên hệ hỗ trợ.',
  PASSWORD_POLICY_VIOLATION: 'Mật khẩu chưa đáp ứng yêu cầu. Hãy kiểm tra hướng dẫn và chọn mật khẩu khác.',
  PASSWORD_ALREADY_SET: 'Bạn đã thiết lập mật khẩu. Hãy dùng chức năng đổi mật khẩu.',
  PASSWORD_NOT_SET: 'Hãy thiết lập mật khẩu qua email hoặc xác nhận lại bằng Google để tiếp tục.',
  ACCOUNT_AUTHORIZATION_UNAVAILABLE: 'Chưa thể xác nhận quyền truy cập. Vui lòng thử lại sau.',
  CURRENT_PASSWORD_INVALID: 'Mật khẩu hiện tại không chính xác. Hãy kiểm tra rồi thử lại.',
  PASSWORD_RESET_INVALID_OR_EXPIRED: 'Liên kết không hợp lệ hoặc đã hết hạn. Hãy yêu cầu liên kết mới.',
  REAUTHENTICATION_INVALID_OR_EXPIRED: 'Hãy xác nhận lại danh tính rồi tiếp tục thao tác.',
  GOOGLE_LINK_CONFLICT: 'Google này đã liên kết với tài khoản khác. Hãy dùng tài khoản đó để đăng nhập.',
  GOOGLE_EXISTING_ACCOUNT: 'Hãy đăng nhập bằng email và mật khẩu trước, rồi vào Hồ sơ → Bảo mật để liên kết Google. Tài khoản không tự động được gộp.',
  GOOGLE_OAUTH_UNAVAILABLE: 'Hiện chưa thể tiếp tục với Google. Bạn có thể dùng email hoặc thử lại sau.',
  SESSION_INVALID: 'Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.',
  ACCOUNT_CHANGED: 'Tài khoản đã thay đổi. Vui lòng đăng nhập lại để tiếp tục.',
  CREATOR_PROFILE_REQUIRED: 'Hãy mở hồ sơ Creator đầy đủ trong danh sách ứng viên để duyệt hoặc cấp lại lời mời.',
  AUTHENTICATION_REQUIRED: 'Vui lòng đăng nhập để tiếp tục.',
  PERMISSION_DENIED: 'Bạn không có quyền thực hiện thao tác này.',
  OAUTH_INVALID_OR_EXPIRED: 'Lượt xác thực Google không hợp lệ hoặc đã hết hạn. Hãy bắt đầu lại.',
  SESSION_CONFLICT: 'Một lượt xác thực khác đang diễn ra. Vui lòng chờ một lát rồi thử lại.',
};

export function authException(
  status: number,
  reason: AuthErrorReason,
  _message: string,
  traceId: string,
  details: Omit<AuthErrorData, 'reason'> = {},
): HttpException {
  const response: ApiResponse<AuthErrorData> = {
    success: false,
    code: status,
    message: messages[reason] ?? 'Không thể hoàn tất xác thực. Vui lòng thử lại.',
    data: { reason, ...details },
    trace_id: traceId,
  };
  return new HttpException(response, status);
}
