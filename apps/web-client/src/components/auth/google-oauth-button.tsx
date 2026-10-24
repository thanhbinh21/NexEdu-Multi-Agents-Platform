'use client';

import { useCallback, useEffect, useState } from 'react';
import { Loader2 } from 'lucide-react';
import { startGoogleLinkAction, getGoogleOAuthCapabilitiesAction } from '@/app/actions/auth';
import { normalizeReturnIntent } from '@/lib/return-intent';
import { saveGoogleRegisterDraft } from '@/lib/auth/google-register-draft';
import { buildGoogleOAuthAuthorizationUrl } from '@/lib/auth/google-oauth-url';
import type { GoogleSignupDraft } from '@lms/types';
import { Button } from '@/components/ui/button';

type GoogleOAuthButtonProps = {
  mode: 'login' | 'register' | 'link';
  returnTo?: string | null;
  getRegisterDraft?: () => GoogleSignupDraft;
  disabled?: boolean;
  className?: string;
};

const capabilityUnavailableMessage = 'Google hiện chưa sẵn sàng trong môi trường này. Bạn có thể tiếp tục bằng email hoặc thử kiểm tra lại.';

export function GoogleOAuthButton({ mode, returnTo, getRegisterDraft, disabled: externallyDisabled = false, className }: GoogleOAuthButtonProps) {
  const [availability, setAvailability] = useState<'checking' | 'available' | 'unavailable'>('checking');
  const [starting, setStarting] = useState(false);
  const [error, setError] = useState('');

  const checkAvailability = useCallback(async () => {
    setAvailability('checking');
    setError('');
    const result = await getGoogleOAuthCapabilitiesAction();
    setAvailability(result.available ? 'available' : 'unavailable');
  }, []);

  useEffect(() => {
    let active = true;
    void getGoogleOAuthCapabilitiesAction().then((result) => {
      if (active) setAvailability(result.available ? 'available' : 'unavailable');
    });
    return () => { active = false; };
  }, []);

  const handleStart = async () => {
    if (availability !== 'available' || starting) return;
    setError('');
    setStarting(true);

    try {
      const safeReturnTo = normalizeReturnIntent(returnTo);
      if (mode === 'link') {
        const result = await startGoogleLinkAction(safeReturnTo || '/profile?tab=security');
        if (!result.success || !result.authorizationUrl) {
          setError(result.message || 'Chưa thể bắt đầu liên kết Google. Hãy thử lại sau.');
          return;
        }
        window.location.assign(result.authorizationUrl);
        return;
      }

      if (mode === 'register') {
        let draftSaved = false;
        try {
          draftSaved = typeof window !== 'undefined' && saveGoogleRegisterDraft(window.sessionStorage, getRegisterDraft?.());
        } catch {
          draftSaved = false;
        }
        if (!draftSaved) {
          setError('Không thể lưu tên và email tạm thời trong trình duyệt. Thông tin trên biểu mẫu vẫn được giữ nguyên; hãy tiếp tục đăng ký bằng email hoặc bật lưu trữ trình duyệt rồi thử lại.');
          return;
        }
      }

      const gateway = process.env.NEXT_PUBLIC_GATEWAY_URL || 'http://localhost:8000';
      window.location.assign(buildGoogleOAuthAuthorizationUrl(gateway, mode, safeReturnTo));
    } catch {
      setError(mode === 'link'
        ? 'Chưa thể bắt đầu liên kết Google. Tài khoản hiện tại vẫn được giữ nguyên; hãy thử lại sau.'
        : 'Chưa thể bắt đầu đăng nhập Google. Hãy thử lại hoặc dùng email.');
    } finally {
      setStarting(false);
    }
  };

  const label = mode === 'link' ? 'Liên kết Google' : 'Tiếp tục với Google';
  const disabled = externallyDisabled || availability !== 'available' || starting;

  return (
    <div className="w-full space-y-2">
      <Button
        type="button"
        variant="outline"
        className={className || 'w-full rounded-xl font-semibold'}
        disabled={disabled}
        onClick={handleStart}
        aria-describedby={`google-oauth-${mode}-status`}
      >
        {(availability === 'checking' || starting) && <Loader2 className="size-4 animate-spin" aria-hidden="true" />}
        {availability === 'checking' ? 'Đang kiểm tra Google…' : starting ? 'Đang chuyển đến Google…' : label}
      </Button>
      <p id={`google-oauth-${mode}-status`} role="status" aria-live="polite" className="text-xs text-muted-foreground">
        {availability === 'unavailable' ? capabilityUnavailableMessage : error}
      </p>
      {availability === 'unavailable' && (
        <button type="button" onClick={() => void checkAvailability()} className="text-xs font-semibold text-primary underline underline-offset-2">
          Kiểm tra lại
        </button>
      )}
    </div>
  );
}
