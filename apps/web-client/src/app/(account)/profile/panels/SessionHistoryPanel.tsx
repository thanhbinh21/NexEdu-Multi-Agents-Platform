'use client';

import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import { type AuthSecurityHistory, type AuthSecurityHistoryItem, type AuthSessionSummary } from '@lms/types';
import { getAuthSecurityHistoryAction, getAuthSessionsAction, reauthenticateAction, refreshSessionIfNeededAction, revokeAllAuthSessionsAction, revokeAuthSessionAction, startGoogleReauthenticationAction } from '@/app/actions/auth';
import { PasswordInput } from '@/components/auth/PasswordInput';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { ConfirmDialog } from '@/components/ui/dialog';
import { StatusMessage } from '@/components/ui/status-message';
import { authToast } from '@/components/ui/toast';
import { useAppDispatch, useAppStore } from '@/lib/redux/hooks';
import { logout } from '@/lib/redux/authSlice';
import { AuthSessionLockUnavailable, withAuthSessionLock, withVerifiedAuthSession } from '@/components/auth/auth-session-restore';

const PAGE_SIZE = 20;
const PENDING_REVOKE_KEY = 'nexedu.auth.pending-session-revoke.v1';

type SecurityHistoryPage = AuthSecurityHistory;
type RevokeTarget = { userId: string; sessionId: string | null };

function isSafeSessionId(value: unknown): value is string {
  return typeof value === 'string' && /^[A-Za-z0-9_-]{1,128}$/.test(value);
}

function formatDate(value: string): string {
  const timestamp = Date.parse(value);
  return Number.isFinite(timestamp)
    ? new Intl.DateTimeFormat('vi-VN', { dateStyle: 'medium', timeStyle: 'short' }).format(timestamp)
    : 'Không rõ thời gian';
}

function methodLabel(method: string | null): string {
  switch (method) {
    case 'PASSWORD': return 'Mật khẩu';
    case 'GOOGLE': return 'Google';
    case 'REGISTRATION_OTP': return 'Mã xác minh đăng ký';
    case 'LEGACY': return 'Phiên cũ';
    default: return 'Không rõ phương thức';
  }
}

function historyActionLabel(action: string): string {
  const labels: Record<string, string> = {
    USER_PASSWORD_CHANGED: 'Đổi mật khẩu',
    USER_PASSWORD_RESET: 'Đặt lại mật khẩu',
    USER_EMAIL_VERIFIED: 'Xác minh email',
    USER_LOGIN: 'Đăng nhập',
    USER_LOGOUT: 'Đăng xuất',
    USER_GOOGLE_LINKED: 'Liên kết Google',
    USER_SESSION_REVOKED: 'Thu hồi phiên',
    USER_SESSIONS_REVOKED: 'Thu hồi các phiên',
    USER_REFRESH_REUSE: 'Phát hiện sử dụng lại thông tin phiên',
  };
  return labels[action] ?? 'Hoạt động bảo mật';
}

function residualMessage(seconds: number): string {
  if (seconds <= 0) return 'Phiên đã được thu hồi.';
  if (seconds < 60) return `Quyền truy cập tại một số dịch vụ có thể còn hiệu lực tối đa ${seconds} giây.`;
  return `Quyền truy cập tại một số dịch vụ có thể còn hiệu lực tối đa ${Math.ceil(seconds / 60)} phút.`;
}

function readPendingRevoke(): RevokeTarget | null {
  try {
    const raw = window.sessionStorage.getItem(PENDING_REVOKE_KEY);
    if (!raw) return null;
    const value = JSON.parse(raw) as Record<string, unknown>;
    if (value.version !== 1 || typeof value.userId !== 'string' || !value.userId
      || !(value.sessionId === null || isSafeSessionId(value.sessionId))) return null;
    return { userId: value.userId, sessionId: value.sessionId as string | null };
  } catch {
    return null;
  }
}

function clearPendingRevoke(): boolean {
  try {
    window.sessionStorage.removeItem(PENDING_REVOKE_KEY);
    return true;
  } catch {
    return false;
  }
}

export function SessionHistoryPanel({
  accountId,
  securityLoaded,
  hasPassword,
  googleLinked,
  googleReauthenticated,
}: {
  accountId: string | null;
  securityLoaded: boolean;
  hasPassword: boolean;
  googleLinked: boolean;
  googleReauthenticated: boolean;
}) {
  const dispatch = useAppDispatch();
  const store = useAppStore();
  const router = useRouter();
  const accountIdRef = useRef(accountId);
  const preservingRevokeRef = useRef(false);
  const restoreStartedRef = useRef(false);
  const sessionHeadingRef = useRef<HTMLDivElement>(null);
  const [googleReauthReturn] = useState(googleReauthenticated);
  const [restoreInProgress, setRestoreInProgress] = useState(googleReauthenticated);
  const [sessionsPage, setSessionsPage] = useState<{ accountId: string; items: AuthSessionSummary[]; nextCursor: string | null } | null>(null);
  const [historyPage, setHistoryPage] = useState<{ accountId: string; items: SecurityHistoryPage['items']; nextCursor: string | null } | null>(null);
  const [failedSessionsPage, setFailedSessionsPage] = useState<{ accountId: string; cursor: string | null; append: boolean } | null>(null);
  const [failedHistoryPage, setFailedHistoryPage] = useState<{ accountId: string; cursor: string | null; append: boolean } | null>(null);
  const [sessionsRetrying, setSessionsRetrying] = useState(false);
  const [historyRetrying, setHistoryRetrying] = useState(false);
  const [sessionsMoreLoading, setSessionsMoreLoading] = useState(false);
  const [historyMoreLoading, setHistoryMoreLoading] = useState(false);
  const [sessionsError, setSessionsError] = useState('');
  const [historyError, setHistoryError] = useState('');
  const [reauthError, setReauthError] = useState('');
  const [reauthPassword, setReauthPassword] = useState('');
  const [reauthBusy, setReauthBusy] = useState(false);
  const [reauthReady, setReauthReady] = useState(googleReauthReturn);
  const [pendingRevoke, setPendingRevoke] = useState<RevokeTarget | null>(null);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [revokeBusy, setRevokeBusy] = useState(false);
  const [sessionNotice, setSessionNotice] = useState('');

  const sessions = sessionsPage?.accountId === accountId ? sessionsPage : null;
  const history = historyPage?.accountId === accountId ? historyPage : null;

  const loadSessions = useCallback(async (expectedAccountId: string, cursor?: string, append = false) => {
    try {
      const result = await getAuthSessionsAction(cursor ?? null, PAGE_SIZE);
      if (accountIdRef.current !== expectedAccountId) return;
      if (!result.success || !result.data) {
        setFailedSessionsPage({ accountId: expectedAccountId, cursor: cursor ?? null, append });
        setSessionsError(result.message || 'Không thể tải danh sách phiên. Vui lòng thử lại.');
        return;
      }
      setFailedSessionsPage(null);
      setSessionsPage((current) => ({
        accountId: expectedAccountId,
        items: append && current?.accountId === expectedAccountId ? [...current.items, ...result.data!.items] : result.data!.items,
        nextCursor: result.data!.nextCursor,
      }));
    } catch {
      if (accountIdRef.current === expectedAccountId) {
        setFailedSessionsPage({ accountId: expectedAccountId, cursor: cursor ?? null, append });
        setSessionsError('Không thể tải danh sách phiên. Vui lòng thử lại.');
      }
    }
  }, []);

  const loadHistory = useCallback(async (expectedAccountId: string, cursor?: string, append = false) => {
    try {
      const result = await getAuthSecurityHistoryAction(cursor ?? null, PAGE_SIZE);
      if (accountIdRef.current !== expectedAccountId) return;
      if (!result.success || !result.data) {
        setFailedHistoryPage({ accountId: expectedAccountId, cursor: cursor ?? null, append });
        setHistoryError(result.message || 'Không thể tải hoạt động bảo mật. Vui lòng thử lại.');
        return;
      }
      setFailedHistoryPage(null);
      setHistoryPage((current) => ({
        accountId: expectedAccountId,
        items: append && current?.accountId === expectedAccountId ? [...current.items, ...result.data!.items] : result.data!.items,
        nextCursor: result.data!.nextCursor,
      }));
    } catch {
      if (accountIdRef.current === expectedAccountId) {
        setFailedHistoryPage({ accountId: expectedAccountId, cursor: cursor ?? null, append });
        setHistoryError('Không thể tải hoạt động bảo mật. Vui lòng thử lại.');
      }
    }
  }, []);

  const retrySessions = async () => {
    if (!accountId) return;
    const failedPage = failedSessionsPage?.accountId === accountId ? failedSessionsPage : null;
    setSessionsError('');
    setSessionsRetrying(true);
    try { await loadSessions(accountId, failedPage?.cursor ?? undefined, failedPage?.append ?? false); } finally { setSessionsRetrying(false); }
  };

  const retryHistory = async () => {
    if (!accountId) return;
    const failedPage = failedHistoryPage?.accountId === accountId ? failedHistoryPage : null;
    setHistoryError('');
    setHistoryRetrying(true);
    try { await loadHistory(accountId, failedPage?.cursor ?? undefined, failedPage?.append ?? false); } finally { setHistoryRetrying(false); }
  };

  const loadMoreSessions = async () => {
    if (!accountId || !sessions?.nextCursor || sessionsMoreLoading || restoreInProgress) return;
    setSessionsError('');
    setSessionsMoreLoading(true);
    try { await loadSessions(accountId, sessions.nextCursor, true); } finally { setSessionsMoreLoading(false); }
  };

  const loadMoreHistory = async () => {
    if (!accountId || !history?.nextCursor || historyMoreLoading) return;
    setHistoryError('');
    setHistoryMoreLoading(true);
    try { await loadHistory(accountId, history.nextCursor, true); } finally { setHistoryMoreLoading(false); }
  };

  useEffect(() => {
    accountIdRef.current = accountId;
    if (!accountId) return;
    let active = true;
    void Promise.all([
      getAuthSessionsAction(null, PAGE_SIZE),
      getAuthSecurityHistoryAction(null, PAGE_SIZE),
    ]).then(([sessionResult, historyResult]) => {
      if (!active || accountIdRef.current !== accountId) return;
      if (sessionResult.success && sessionResult.data) {
        setSessionsPage({ accountId, items: sessionResult.data.items, nextCursor: sessionResult.data.nextCursor });
      } else {
        setSessionsError(sessionResult.message || 'Không thể tải danh sách phiên. Vui lòng thử lại.');
      }
      if (historyResult.success && historyResult.data) {
        setHistoryPage({ accountId, items: historyResult.data.items, nextCursor: historyResult.data.nextCursor });
      } else {
        setHistoryError(historyResult.message || 'Không thể tải hoạt động bảo mật. Vui lòng thử lại.');
      }
    });
    return () => { active = false; };
  }, [accountId]);

  useEffect(() => {
    if (!googleReauthReturn || !accountId || !sessions || pendingRevoke || restoreStartedRef.current) return;
    restoreStartedRef.current = true;
    setRestoreInProgress(true);
    let active = true;
    const restore = async () => {
      try {
        const pending = readPendingRevoke();
        if (!pending) return;
        if (pending.userId !== accountId) {
          clearPendingRevoke();
          setReauthError('Không thể khôi phục thao tác phiên cho tài khoản hiện tại.');
          return;
        }

        let knownSessions = sessions.items;
        let nextCursor = sessions.nextCursor;
        while (pending.sessionId && !knownSessions.some((session) => session.id === pending.sessionId) && nextCursor) {
          const result = await getAuthSessionsAction(nextCursor, PAGE_SIZE);
          if (!active || accountIdRef.current !== accountId) return;
          if (!result.success || !result.data) {
            clearPendingRevoke();
            setReauthError('Không thể kiểm tra phiên cần thu hồi. Hãy tải lại danh sách rồi chọn lại.');
            return;
          }
          knownSessions = [...knownSessions, ...result.data.items];
          nextCursor = result.data.nextCursor;
        }
        if (pending.sessionId && !knownSessions.some((session) => session.id === pending.sessionId)) {
          clearPendingRevoke();
          setReauthError('Phiên đã thay đổi hoặc không còn hoạt động. Hãy chọn lại phiên cần thu hồi.');
          return;
        }
        if (!clearPendingRevoke()) {
          setReauthError('Không thể khôi phục thao tác trong thẻ này. Hãy chọn lại phiên cần thu hồi.');
          return;
        }
        setSessionsPage({ accountId, items: knownSessions, nextCursor });
        setReauthReady(true);
        setPendingRevoke(pending);
        sessionHeadingRef.current?.focus();
        setConfirmOpen(true);
      } finally {
        if (active) setRestoreInProgress(false);
      }
    };
    void restore();
    return () => { active = false; };
  }, [accountId, googleReauthReturn, pendingRevoke, sessions]);

  useEffect(() => {
    if (googleReauthReturn) return;
    clearPendingRevoke();
  }, [googleReauthReturn]);

  const beginGoogleReauthentication = async (target: RevokeTarget) => {
    try {
      window.sessionStorage.setItem(PENDING_REVOKE_KEY, JSON.stringify({ version: 1, ...target }));
    } catch {
      setReauthError('Không thể lưu thao tác trong thẻ này. Vui lòng thử lại.');
      return;
    }
    setReauthBusy(true);
    setReauthError('');
    try {
      const result = await withVerifiedAuthSession(
        store,
        refreshSessionIfNeededAction,
        startGoogleReauthenticationAction,
      );
      if (!result.success || !result.authorizationUrl) {
        clearPendingRevoke();
        setReauthError(result.message || 'Chưa thể bắt đầu xác nhận bằng Google. Vui lòng thử lại.');
        authToast('error', 'Chưa thể xác nhận lại', result.message);
        return;
      }
      window.location.assign(result.authorizationUrl);
    } catch {
      clearPendingRevoke();
      const message = 'Chưa thể bắt đầu xác nhận bằng Google. Vui lòng thử lại.';
      setReauthError(message);
      authToast('error', 'Chưa thể xác nhận lại', message);
    } finally {
      setReauthBusy(false);
    }
  };

  const requestRevoke = (sessionId: string | null) => {
    if (!accountId || !securityLoaded) return;
    const target = { userId: accountId, sessionId };
    setPendingRevoke(target);
    setReauthError('');
    if (reauthReady) {
      sessionHeadingRef.current?.focus();
      setConfirmOpen(true);
    } else if (!hasPassword && googleLinked) {
      void beginGoogleReauthentication(target);
    } else if (!hasPassword) {
      setReauthError('Tài khoản chưa có phương thức xác nhận lại khả dụng.');
    }
  };

  const confirmPasswordReauthentication = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setReauthBusy(true);
    setReauthError('');
    try {
      const result = await reauthenticateAction(reauthPassword);
      if (!result.success) {
        setReauthError(result.message || 'Không thể xác nhận lại mật khẩu.');
        authToast('error', 'Chưa thể xác nhận lại', result.message);
        return;
      }
      setReauthPassword('');
      setReauthReady(true);
      sessionHeadingRef.current?.focus();
      setConfirmOpen(true);
      authToast('success', 'Đã xác nhận lại', 'Kiểm tra thao tác thu hồi trước khi tiếp tục.');
    } catch {
      const message = 'Không thể xác nhận lại mật khẩu. Vui lòng thử lại.';
      setReauthError(message);
      authToast('error', 'Chưa thể xác nhận lại', message);
    } finally {
      setReauthBusy(false);
    }
  };

  const closeConfirm = () => {
    setConfirmOpen(false);
    if (preservingRevokeRef.current) preservingRevokeRef.current = false;
    else setPendingRevoke(null);
    window.requestAnimationFrame(() => sessionHeadingRef.current?.focus());
  };

  const confirmRevoke = async (): Promise<void | boolean> => {
    if (!pendingRevoke || !accountId || pendingRevoke.userId !== accountId || revokeBusy) return false;
    setRevokeBusy(true);
    try {
      let result;
      try {
        result = await withAuthSessionLock(async () => {
          const res = pendingRevoke.sessionId
            ? await revokeAuthSessionAction(pendingRevoke.sessionId)
            : await revokeAllAuthSessionsAction();
          if (res.success && res.data?.currentSessionRevoked) dispatch(logout());
          return res;
        });
      } catch (error) {
        if (error instanceof AuthSessionLockUnavailable) {
          result = pendingRevoke.sessionId
            ? await revokeAuthSessionAction(pendingRevoke.sessionId)
            : await revokeAllAuthSessionsAction();
          if (result.success && result.data?.currentSessionRevoked) dispatch(logout());
        } else {
          throw error;
        }
      }
      if (!result.success || !result.data) {
        const message = result.message || 'Không thể xác nhận việc thu hồi phiên. Hãy kiểm tra trạng thái rồi thử lại.';
        setReauthReady(false);
        setReauthError(message);
        preservingRevokeRef.current = true;
        authToast('error', 'Chưa thể thu hồi phiên', message);
        return true;
      }

      setReauthReady(false);
      setPendingRevoke(null);
      setSessionNotice(`Đã thu hồi phiên. ${residualMessage(result.data.accessResidualSeconds)}`);
      authToast('success', 'Đã thu hồi phiên', residualMessage(result.data.accessResidualSeconds));
      if (result.data.currentSessionRevoked) {
        router.replace('/login');
        return;
      }
      if (accountIdRef.current === accountId) {
        setSessionsError('');
        setHistoryError('');
        await Promise.all([loadSessions(accountId), loadHistory(accountId)]);
      }
      return;
    } catch {
      const message = 'Không thể xác nhận trạng thái thu hồi. Hãy xác nhận lại rồi thử tiếp.';
      setReauthReady(false);
      setReauthError(message);
      preservingRevokeRef.current = true;
      authToast('error', 'Chưa thể thu hồi phiên', message);
      return true;
    } finally {
      setRevokeBusy(false);
    }
  };

  const pendingSession = pendingRevoke?.sessionId
    ? sessions?.items.find((session) => session.id === pendingRevoke.sessionId)
    : null;
  const confirmMessage = pendingRevoke?.sessionId
    ? `Thu hồi phiên ${pendingSession?.deviceLabel || 'đã chọn'}? Phiên sẽ không thể gia hạn; quyền truy cập tại một số dịch vụ có thể còn hiệu lực tối đa 15 phút.`
    : 'Thu hồi tất cả phiên đăng nhập? Các phiên sẽ không thể gia hạn; quyền truy cập tại một số dịch vụ có thể còn hiệu lực tối đa 15 phút.';

  return (
    <div className="space-y-5">
      <Card role="region" aria-label="Phiên đang hoạt động" className="auth-glass-panel glass-panel rounded-2xl border-white/60">
        <CardHeader className="p-5 pb-3 sm:p-6 sm:pb-3">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="space-y-1">
              <CardTitle ref={sessionHeadingRef} role="heading" aria-level={2} tabIndex={-1} className="text-lg font-bold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2">Phiên đang hoạt động</CardTitle>
              <CardDescription>Tên phiên được suy ra từ trình duyệt; không xác định thiết bị vật lý.</CardDescription>
            </div>
            {sessions?.items.length ? (
              <Button type="button" variant="destructive" className="w-full rounded-xl sm:w-auto" disabled={!securityLoaded || restoreInProgress || reauthBusy || revokeBusy} onClick={() => requestRevoke(null)}>
                Thu hồi tất cả phiên
              </Button>
            ) : null}
          </div>
        </CardHeader>
        <CardContent className="space-y-4 p-5 pt-2 sm:p-6 sm:pt-2">
          <p className="rounded-xl border border-info/25 bg-info/5 p-3 text-xs leading-relaxed text-muted-foreground">
            Thu hồi chặn gia hạn phiên ngay. Quyền truy cập tại một số dịch vụ có thể còn hiệu lực tối đa 15 phút.
          </p>
          {sessionNotice && <StatusMessage type="success" message={sessionNotice} />}
          {(Boolean(accountId && !sessions && !sessionsError) || sessionsRetrying) ? <p role="status" className="text-sm text-muted-foreground">Đang tải phiên đăng nhập…</p> : null}
          {sessionsError ? <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between"><div className="min-w-0 flex-1"><StatusMessage type="error" message={sessionsError} /></div><Button type="button" variant="outline" className="rounded-xl" disabled={sessionsRetrying} onClick={() => void retrySessions()}>Thử lại</Button></div> : null}
          {sessions && sessions.items.length === 0 ? <p role="status" className="rounded-xl border border-dashed border-border/70 px-4 py-6 text-center text-sm text-muted-foreground">Chưa có phiên đăng nhập đang hoạt động.</p> : null}
          {sessions && sessions.items.length > 0 ? (
            <ul className="divide-y divide-border/70">
              {sessions.items.map((session) => (
                <li key={session.id} className="grid gap-3 py-4 first:pt-0 last:pb-0 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center">
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="break-words text-sm font-semibold text-foreground">{session.deviceLabel || 'Trình duyệt không xác định'}</p>
                      {session.isCurrent ? <span className="rounded-full bg-primary/10 px-2.5 py-1 text-xs font-semibold text-primary">Phiên hiện tại</span> : null}
                    </div>
                    <p className="text-xs text-muted-foreground">{methodLabel(session.method)} · Bắt đầu {formatDate(session.createdAt)}</p>
                    <p className="text-xs text-muted-foreground">Hoạt động gần nhất {formatDate(session.lastSeenAt)} · Hết hạn {formatDate(session.expiresAt)}</p>
                  </div>
                  <Button type="button" variant="destructive" className="w-full rounded-xl sm:w-auto" disabled={!securityLoaded || restoreInProgress || reauthBusy || revokeBusy} aria-label={`Thu hồi phiên ${session.deviceLabel || 'đã chọn'}`} onClick={() => requestRevoke(session.id)}>
                    Thu hồi
                  </Button>
                </li>
              ))}
            </ul>
          ) : null}
          {sessions?.nextCursor ? <Button type="button" variant="outline" className="w-full rounded-xl sm:w-auto" disabled={sessionsMoreLoading || restoreInProgress} onClick={() => void loadMoreSessions()}>{sessionsMoreLoading ? 'Đang tải…' : restoreInProgress ? 'Đang kiểm tra phiên…' : 'Tải thêm phiên'}</Button> : null}
          {pendingRevoke && !reauthReady ? (
            <div className="space-y-3 rounded-xl border border-primary/20 bg-primary/5 p-4">
              {reauthError ? <StatusMessage type="error" message={reauthError} /> : <p className="text-sm font-medium">Xác nhận lại danh tính để tiếp tục thu hồi phiên.</p>}
              {!securityLoaded ? (
                <p role="status" className="text-sm text-muted-foreground">Đang tải phương thức xác nhận lại…</p>
              ) : hasPassword ? (
                <form onSubmit={confirmPasswordReauthentication} className="space-y-3" aria-busy={reauthBusy}>
                  <div className="space-y-2"><label htmlFor="session-revoke-password" className="text-sm font-medium">Mật khẩu hiện tại</label><PasswordInput id="session-revoke-password" name="currentPassword" autoComplete="current-password" value={reauthPassword} onChange={(event) => setReauthPassword(event.target.value)} className="h-11 rounded-xl bg-white/70" required disabled={reauthBusy} /></div>
                  <Button type="submit" variant="outline" className="rounded-xl" disabled={reauthBusy || !reauthPassword}>{reauthBusy ? 'Đang xác nhận…' : 'Xác nhận danh tính'}</Button>
                </form>
              ) : googleLinked ? (
                <Button type="button" variant="outline" className="rounded-xl" disabled={reauthBusy} onClick={() => pendingRevoke && void beginGoogleReauthentication(pendingRevoke)}>{reauthBusy ? 'Đang chuyển đến Google…' : 'Xác nhận bằng Google'}</Button>
              ) : <p className="text-sm text-muted-foreground">Tài khoản chưa có phương thức xác nhận lại khả dụng.</p>}
              <Button type="button" variant="ghost" className="rounded-xl" disabled={reauthBusy} onClick={() => { setPendingRevoke(null); sessionHeadingRef.current?.focus(); }}>Hủy thao tác</Button>
            </div>
          ) : null}
        </CardContent>
      </Card>

      <Card role="region" aria-label="Hoạt động bảo mật" className="auth-glass-panel glass-panel rounded-2xl border-white/60">
        <CardHeader className="p-5 pb-3 sm:p-6 sm:pb-3">
          <CardTitle className="text-lg font-bold">Hoạt động bảo mật</CardTitle>
          <CardDescription>Lịch sử sự kiện bảo mật gần đây của tài khoản.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4 p-5 pt-2 sm:p-6 sm:pt-2">
          {(Boolean(accountId && !history && !historyError) || historyRetrying) ? <p role="status" className="text-sm text-muted-foreground">Đang tải hoạt động…</p> : null}
          {historyError ? <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between"><div className="min-w-0 flex-1"><StatusMessage type="error" message={historyError} /></div><Button type="button" variant="outline" className="rounded-xl" disabled={historyRetrying} onClick={() => void retryHistory()}>Thử lại</Button></div> : null}
          {history && history.items.length === 0 ? <p role="status" className="rounded-xl border border-dashed border-border/70 px-4 py-6 text-center text-sm text-muted-foreground">Chưa có hoạt động bảo mật thành công.</p> : null}
          {history && history.items.length > 0 ? (
            <ol className="divide-y divide-border/70">
              {history.items.map((item: AuthSecurityHistoryItem) => (
                <li key={item.id} className="flex flex-col gap-1 py-3 first:pt-0 last:pb-0 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-foreground">{historyActionLabel(item.action)}</p>
                    <p className="text-xs text-muted-foreground">{methodLabel(item.method)} · Thành công</p>
                  </div>
                  <time className="shrink-0 text-xs text-muted-foreground" dateTime={item.occurredAt}>{formatDate(item.occurredAt)}</time>
                </li>
              ))}
            </ol>
          ) : null}
          {history?.nextCursor ? <Button type="button" variant="outline" className="w-full rounded-xl sm:w-auto" disabled={historyMoreLoading} onClick={() => void loadMoreHistory()}>{historyMoreLoading ? 'Đang tải…' : 'Tải thêm hoạt động'}</Button> : null}
        </CardContent>
      </Card>

      <ConfirmDialog
        isOpen={confirmOpen}
        onClose={closeConfirm}
        onConfirm={confirmRevoke}
        title="Xác nhận thu hồi phiên"
        message={confirmMessage}
        confirmLabel="Thu hồi phiên"
        loadingLabel="Đang thu hồi…"
        loading={revokeBusy}
        variant="danger"
      />
    </div>
  );
}
