'use client';

import { useEffect, useRef, useState } from 'react';
import { Loader2 } from 'lucide-react';
import { getGoogleOAuthCapabilitiesAction } from '@/app/actions/auth';
import { normalizeReturnIntent } from '@/lib/return-intent';
import { saveGoogleRegisterDraft } from '@/lib/auth/google-register-draft';
import { buildGoogleOAuthAuthorizationUrl } from '@/lib/auth/google-oauth-url';
import type { GoogleSignupDraft } from '@lms/types';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

type GoogleOAuthButtonProps = {
  mode: 'login' | 'register';
  returnTo?: string | null;
  rememberMe?: boolean;
  getRegisterDraft?: () => GoogleSignupDraft;
  disabled?: boolean;
  starting: boolean;
  onStartingChange: (starting: boolean) => void;
  className?: string;
};

const capabilityUnavailableMessage = 'Hiện chưa thể tiếp tục với Google. Bạn có thể dùng email hoặc thử lại sau.';

function GoogleLogoSvg({ className }: { className?: string }) {
  return (
    <svg className={className || 'size-4 shrink-0'} viewBox="0 0 24 24" aria-hidden="true">
      <path
        d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
        fill="#4285F4"
      />
      <path
        d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
        fill="#34A853"
      />
      <path
        d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z"
        fill="#FBBC05"
      />
      <path
        d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z"
        fill="#EA4335"
      />
    </svg>
  );
}

export function GoogleOAuthButton({ mode, returnTo, rememberMe = false, getRegisterDraft, disabled = false, starting, onStartingChange, className }: GoogleOAuthButtonProps) {
  const [error, setError] = useState('');
  const inFlight = useRef(false);

  useEffect(() => {
    const restore = (event: PageTransitionEvent) => {
      if (event.persisted) {
        inFlight.current = false;
        onStartingChange(false);
      }
    };
    window.addEventListener('pageshow', restore);
    return () => {
      inFlight.current = false;
      window.removeEventListener('pageshow', restore);
    };
  }, [onStartingChange]);

  const handleStart = async () => {
    if (disabled || starting || inFlight.current) return;
    inFlight.current = true;
    setError('');
    onStartingChange(true);
    let navigating = false;
    try {
      const { available } = await getGoogleOAuthCapabilitiesAction();
      if (!inFlight.current) return;
      if (!available) {
        setError(capabilityUnavailableMessage);
        return;
      }
      const safeReturnTo = normalizeReturnIntent(returnTo);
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
      window.location.assign(buildGoogleOAuthAuthorizationUrl(gateway, mode, safeReturnTo, rememberMe));
      navigating = true;
    } catch {
      setError('Chưa thể bắt đầu đăng nhập Google. Hãy thử lại hoặc dùng email.');
    } finally {
      if (!navigating) {
        inFlight.current = false;
        onStartingChange(false);
      }
    }
  };

  const label = 'Tiếp tục với Google';

  return (
    <div className="w-full space-y-1.5">
      <Button
        type="button"
        variant="outline"
        className={cn(
          'h-11 w-full rounded-xl border border-slate-200/90 bg-white/90 font-medium text-slate-700 shadow-xs transition-all hover:bg-slate-50 hover:text-slate-900 active:scale-[0.99] flex items-center justify-center gap-2.5',
          className,
        )}
        disabled={disabled || starting}
        onClick={handleStart}
        aria-describedby={error ? `google-oauth-${mode}-status` : undefined}
      >
        {starting ? (
          <Loader2 className="size-4 animate-spin text-blue-600" aria-hidden="true" />
        ) : (
          <GoogleLogoSvg className="size-4" />
        )}
        <span>
          {starting ? 'Đang chuyển đến Google…' : label}
        </span>
      </Button>
      {error && (
        <p id={`google-oauth-${mode}-status`} role="status" aria-live="polite" className="text-xs text-muted-foreground">
          {error}
        </p>
      )}
    </div>
  );
}
