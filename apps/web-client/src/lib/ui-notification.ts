import type { AuthErrorReason } from '@lms/types';

const authErrorMessages: Partial<Record<AuthErrorReason, string>> = {
  VALIDATION_ERROR: 'Thông tin chưa hợp lệ. Hãy kiểm tra lại rồi thử lại.',
  INVALID_CREDENTIALS: 'Tài khoản hoặc mật khẩu không chính xác.',
  RATE_LIMITED: 'Bạn đã thử quá nhiều lần. Vui lòng chờ một lát rồi thử lại.',
  RATE_LIMITER_UNAVAILABLE: 'Chưa thể xác thực lúc này. Vui lòng thử lại sau.',
  ACCOUNT_INACTIVE: 'Tài khoản hiện không thể sử dụng. Vui lòng liên hệ hỗ trợ.',
  ADMIN_NOT_ALLOWED: 'Tài khoản không có quyền truy cập. Vui lòng liên hệ hỗ trợ.',
};

function tryParseJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

function extractMessage(input: unknown): string | null {
  if (typeof input === 'string') {
    const trimmed = input.trim();
    if (!trimmed) return null;

    if ((trimmed.startsWith('{') && trimmed.endsWith('}')) || (trimmed.startsWith('[') && trimmed.endsWith(']'))) {
      const parsed = tryParseJson(trimmed);
      return extractMessage(parsed) ?? trimmed;
    }

    return trimmed;
  }

  if (input && typeof input === 'object') {
    const record = input as Record<string, unknown>;
    const direct = record.message ?? record.error ?? record.detail;
    const nested = direct ? extractMessage(direct) : null;
    if (nested) return nested;
  }

  return null;
}

export function mapUiErrorMessage(raw: unknown, fallback: string): string {
  const message = extractMessage(raw);
  if (!message) return fallback;

  const lower = message.toLowerCase();
  if (lower.includes('invalid or expired refresh token') || lower.includes('refresh token has expired')) {
    return 'Phiên đăng nhập đã hết hạn, vui lòng đăng nhập lại.';
  }
  if (lower.includes('missing access token') || lower.includes('unauthorized')) {
    return 'Phiên đăng nhập không hợp lệ, vui lòng đăng nhập lại.';
  }
  if (lower.includes('route not found')) {
    return 'Hệ thống đang bận, vui lòng thử lại sau.';
  }

  return fallback;
}

export function mapAuthErrorReason(raw: unknown, fallback: string): string {
  return typeof raw === 'string' && Object.hasOwn(authErrorMessages, raw)
    ? authErrorMessages[raw as AuthErrorReason] ?? fallback
    : fallback;
}

export function mapUiSuccessMessage(raw: unknown, fallback: string): string {
  return extractMessage(raw) ?? fallback;
}
