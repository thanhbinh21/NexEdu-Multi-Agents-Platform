import { describe, expect, it } from 'vitest';
import { mapAuthErrorReason, mapUiErrorMessage } from './ui-notification';

describe('mapAuthErrorReason', () => {
  it('keeps login throttling and invalid credentials distinct, with a safe fallback for unknown reasons', () => {
    const fallback = 'Tài khoản hoặc mật khẩu không chính xác.';

    expect(mapAuthErrorReason('RATE_LIMITED', fallback)).toBe('Bạn đã thử quá nhiều lần. Vui lòng chờ một lát rồi thử lại.');
    expect(mapAuthErrorReason('INVALID_CREDENTIALS', fallback)).toBe(fallback);
    expect(mapAuthErrorReason('PROVIDER_RAW_ERROR', fallback)).toBe(fallback);
  });
});

describe('mapUiErrorMessage', () => {
  it('uses the approved fallback for unknown backend and exception details', () => {
    const fallback = 'Không thể kết nối đến máy chủ. Vui lòng thử lại.';

    expect(mapUiErrorMessage({ message: 'Gemini key=secret provider stack trace' }, fallback)).toBe(fallback);
    expect(mapUiErrorMessage('{"error":"database host unavailable"}', fallback)).toBe(fallback);
  });

  it('keeps approved session guidance', () => {
    expect(mapUiErrorMessage({ message: 'Unauthorized' }, 'Tạm thời không thể đăng nhập.'))
      .toBe('Phiên đăng nhập không hợp lệ, vui lòng đăng nhập lại.');
  });
});
