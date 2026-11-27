/**
 * Shared safe error mapping & query-string helpers for Admin BFF and UI.
 * Complies with Global User-Facing Error & Information Disclosure Policy:
 * never surfaces raw backend messages, stack traces, or internal details.
 */
export function safeAdminErrorMessage(code: number, fallback?: string): string {
  if (code === 401) return 'Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.';
  if (code === 403) return 'Bạn không có quyền thực hiện thao tác này.';
  if (code === 404) return 'Không tìm thấy dữ liệu yêu cầu. Hãy tải lại trang.';
  if (code === 409) return 'Dữ liệu đã thay đổi trước khi bạn lưu. Hãy tải lại phiên bản mới nhất.';
  if (code === 422 || code === 400) return 'Thông tin yêu cầu chưa hợp lệ. Hãy kiểm tra lại các trường dữ liệu.';
  if (code === 429) return 'Bạn thao tác quá nhanh. Vui lòng chờ một lát rồi thử lại.';
  if (code >= 500) return 'Hệ thống đang tạm thời gián đoạn. Vui lòng thử lại sau.';
  return fallback || 'Chưa thể tải dữ liệu. Vui lòng thử lại.';
}

export function buildAdminQueryString(
  params: Record<string, string | number | boolean | null | undefined>,
): string {
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value === undefined || value === null || value === '') continue;
    query.set(key, String(value));
  }
  return query.toString();
}
