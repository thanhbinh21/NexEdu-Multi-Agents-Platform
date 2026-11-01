/** Maps Creator-facing failures to approved recovery guidance; backend messages stay server-side. */
export function safeCreatorActionError(code: number | undefined, fallback: string): string {
  if (code === 401) return 'Phiên đăng nhập đã hết hạn. Hãy đăng nhập lại rồi thử tiếp.';
  if (code === 403) return 'Tài khoản hiện chưa có quyền thực hiện thao tác này.';
  if (code === 404) return 'Nội dung không còn khả dụng. Hãy tải lại trang.';
  if (code === 409) return 'Dữ liệu vừa thay đổi. Hãy tải lại trước khi thử lại.';
  if (code === 413 || code === 415 || code === 422) return 'Dữ liệu hoặc tệp chưa đáp ứng yêu cầu. Hãy kiểm tra lại rồi thử tiếp.';
  if (code === 429) return 'Bạn thao tác quá nhanh. Hãy chờ một chút rồi thử lại.';
  if (code !== undefined && code >= 500) return 'Dịch vụ tạm thời chưa xử lý được yêu cầu. Hãy thử lại sau.';
  return fallback;
}

export function safeCreatorPublishBlocker(code: string): string {
  if (code === 'CREATOR_REVIEW_REQUIRED') return 'Hoàn tất xác minh và kích hoạt quyền Creator trước khi xuất bản.';
  if (code === 'PUBLISH_INPUT_INVALID' || code === 'PUBLISH_CONTRACT_INVALID') return 'Thông tin xuất bản chưa hợp lệ. Hãy kiểm tra lại các trường bắt buộc.';
  if (code === 'COURSE_CONTENT_NOT_READY') return 'Nội dung còn thiếu điều kiện bắt buộc. Hãy kiểm tra các bước trong biểu mẫu.';
  return 'Nội dung chưa đủ điều kiện xuất bản. Hãy kiểm tra lại các mục bắt buộc.';
}
