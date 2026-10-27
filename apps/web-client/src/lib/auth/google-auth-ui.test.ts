import { describe, expect, it } from 'vitest';
import { googleOAuthErrorMessage, googleOAuthSuccessMessage } from './google-auth-ui';

describe('googleOAuthErrorMessage', () => {
  it('explains that an existing credential account must sign in before linking Google', () => {
    expect(googleOAuthErrorMessage('existing_account_required')).toContain('đăng nhập bằng email và mật khẩu trước');
    expect(googleOAuthErrorMessage('existing_account_required')).toContain('không tự gộp tài khoản');
  });

  it('explains a link conflict without suggesting account transfer', () => {
    expect(googleOAuthErrorMessage('google_link_conflict')).toContain('đã liên kết với tài khoản NEXEDU khác');
  });

  it('explains that failed Google reauthentication leaves the current account intact', () => {
    expect(googleOAuthErrorMessage('google_reauth_failed')).toContain('Tài khoản hiện tại vẫn được giữ nguyên');
  });

  it('does not render unknown provider error values', () => {
    expect(googleOAuthErrorMessage('provider-secret')).toBeNull();
    expect(googleOAuthErrorMessage(null)).toBeNull();
  });

  it('confirms that Google was linked to the existing account', () => {
    expect(googleOAuthSuccessMessage('google_linked')).toContain('đã liên kết với tài khoản NEXEDU hiện tại');
    expect(googleOAuthSuccessMessage('unknown')).toBeNull();
  });
});
