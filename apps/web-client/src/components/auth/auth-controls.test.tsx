import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { GoogleOAuthButton } from './google-oauth-button';
import { PasswordInput } from './PasswordInput';

vi.mock('@/app/actions/auth', () => ({ getGoogleOAuthCapabilitiesAction: vi.fn() }));

describe('auth controls', () => {
  it.each(['login', 'register'] as const)('renders Google ready before hydration on %s', mode => {
    const html = renderToStaticMarkup(<GoogleOAuthButton mode={mode} starting={false} onStartingChange={() => {}} />);
    expect(html).toContain('Tiếp tục với Google');
    expect(html).not.toMatch(/disabled=""|animate-spin|Đang kiểm tra/);
  });

  it('blocks conflicting email and Google submissions without a Google spinner', () => {
    const html = renderToStaticMarkup(<GoogleOAuthButton mode="login" disabled starting={false} onStartingChange={() => {}} />);
    expect(html).toContain('disabled=""');
    expect(html).toContain('Tiếp tục với Google');
    expect(html).not.toContain('animate-spin');
  });

  it('reserves space for the toggle even with horizontal input padding', () => {
    const html = renderToStaticMarkup(<PasswordInput className="px-3" />);
    expect(html).toMatch(/<input[^>]*\bpr-(10|11|12)\b/);
    expect(html).toContain('aria-pressed="false"');
  });

  it('shows progress only after Google has been selected', () => {
    const html = renderToStaticMarkup(<GoogleOAuthButton mode="login" starting onStartingChange={() => {}} />);
    expect(html).toContain('disabled=""');
    expect(html).toContain('Đang chuyển đến Google');
  });
});
