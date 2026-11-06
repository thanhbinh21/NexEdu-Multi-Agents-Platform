'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowRight, CheckCircle2, Clock3, FileText, ShieldAlert } from 'lucide-react';
import { getMyPendingInstructorRequestAction } from '@/app/actions/instructor';
import { logoutAction } from '@/app/actions/auth';
import type { CreatorEligibilityDto, InstructorRequestDto } from '@/app/actions/instructor/types';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { LoadingState, ErrorState } from '@/components/ui/empty-state';
import { PublicPageHeader, PublicPageShell } from '@/components/shared/public-page';
import { useHydrated } from '@/hooks/use-hydrated';
import { withReturnIntent } from '@/lib/return-intent';
import { scheduleTask } from '@/lib/schedule-task';
import { consumeCreatorApplicationSnapshot, peekCreatorApplicationSnapshot } from '@/lib/creator/creator-application-snapshot';
import { logout } from '@/lib/redux/authSlice';
import { useAppDispatch, useAppSelector } from '@/lib/redux/hooks';
import { authToast } from '@/components/ui/toast';
import { AuthSessionLockUnavailable, withAuthSessionLock } from '@/components/auth/auth-session-restore';

type Snapshot = { request: InstructorRequestDto | null; eligibility: CreatorEligibilityDto };

function formatDate(value?: string | null) {
  if (!value) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : new Intl.DateTimeFormat('vi-VN', { dateStyle: 'medium' }).format(date);
}

export default function CreatorApplicationStatusPage() {
  const router = useRouter();
  const dispatch = useAppDispatch();
  const isHydrated = useHydrated();
  const { user, isAuthenticated, isLoading: isAuthLoading } = useAppSelector((state) => state.auth);
  const handoff = useMemo(() => user?.id ? peekCreatorApplicationSnapshot(user.id) : null, [user?.id]);
  const handoffHandledRef = useRef<number | null>(null);
  const snapshotUserIdRef = useRef(user?.id ?? null);
  const [snapshot, setSnapshot] = useState<Snapshot | null>(handoff?.snapshot ?? null);
  const [snapshotUserId, setSnapshotUserId] = useState<string | null>(handoff?.userId ?? null);
  const [lookup, setLookup] = useState<{ userId: string | null; status: 'idle' | 'loading' | 'error'; message?: string }>({ userId: handoff?.userId ?? null, status: 'idle' });
  const [attempt, setAttempt] = useState(0);
  const [isSwitchingAccount, setIsSwitchingAccount] = useState(false);

  const isCreatorAccount = user?.role?.toUpperCase() === 'CREATOR';

  useEffect(() => {
    if (!isHydrated || isAuthLoading || !user?.id || !isCreatorAccount) return;
    const expectedUserId = user.id;
    if (snapshotUserIdRef.current !== expectedUserId) {
      snapshotUserIdRef.current = expectedUserId;
      handoffHandledRef.current = null;
    }
    if (attempt === 0 && handoff?.userId === expectedUserId) {
      if (handoffHandledRef.current === handoff.token) return;
      if (consumeCreatorApplicationSnapshot(expectedUserId, handoff.token)) {
        handoffHandledRef.current = handoff.token;
        setSnapshot(handoff.snapshot);
        setSnapshotUserId(expectedUserId);
        setLookup({ userId: expectedUserId, status: 'idle' });
        return;
      }
      setSnapshot(null);
      setSnapshotUserId(null);
    }
    let active = true;
    setLookup({ userId: expectedUserId, status: 'loading' });

    const cancel = scheduleTask(() => {
      if (!active) return;
      void getMyPendingInstructorRequestAction(expectedUserId).then((result) => {
        if (!active) return;
        if (result.success && result.eligibility) {
          setSnapshot({ request: result.request, eligibility: result.eligibility });
          setSnapshotUserId(expectedUserId);
          setLookup({ userId: expectedUserId, status: 'idle' });
        } else {
          setLookup({ userId: expectedUserId, status: 'error', message: result.message || 'Không thể tải trạng thái hồ sơ. Hãy thử lại.' });
        }
      }).catch(() => {
        if (active) setLookup({ userId: expectedUserId, status: 'error', message: 'Không thể kết nối để tải trạng thái hồ sơ. Hãy thử lại.' });
      });
    });

    return () => { active = false; cancel(); };
  }, [attempt, handoff, isAuthLoading, isCreatorAccount, isHydrated, user?.id]);

  const hasCurrentSnapshot = Boolean(user?.id && snapshotUserId === user.id && snapshot);
  const eligibility = hasCurrentSnapshot ? snapshot!.eligibility : null;
  const request = hasCurrentSnapshot ? snapshot!.request : null;
  const hasActiveCredential = Boolean(eligibility?.eligible
    && eligibility.accountStatus === 'ACTIVE'
    && eligibility.credentialStatus === 'ACTIVE'
    && eligibility.credential?.status === 'ACTIVE'
    && eligibility.credential.id);
  const applicationStatus = (eligibility?.applicationStatus || 'not_submitted').toUpperCase();
  const applicationType = request?.requestType || eligibility?.applicationType || 'APPLICATION';
  const isEvidenceUpdate = applicationType === 'EVIDENCE_UPDATE';
  const submittedAt = formatDate(request?.createdAt);

  const accountLabel = useMemo(() => user?.email || 'tài khoản đang đăng nhập', [user?.email]);

  const switchToCreatorAccount = async () => {
    setIsSwitchingAccount(true);
    try {
      const result = await withAuthSessionLock(async () => {
        const result = await logoutAction();
        dispatch(logout());
        return result;
      });
      authToast(result.serverRevoked ? 'success' : 'warning', 'Đã đăng xuất', result.serverRevoked
        ? 'Phiên đăng nhập đã được kết thúc.'
        : 'Phiên đã được xóa trên thiết bị này. Máy chủ chưa xác nhận thu hồi phiên.');
      router.replace(withReturnIntent('/login', '/creator/status'));
    } catch (error) {
      if (error instanceof AuthSessionLockUnavailable) {
        const result = await logoutAction();
        dispatch(logout());
        authToast(result.serverRevoked ? 'success' : 'warning', 'Đã đăng xuất', result.serverRevoked
          ? 'Phiên đăng nhập đã được kết thúc.'
          : 'Phiên đã được xóa trên thiết bị này. Máy chủ chưa xác nhận thu hồi phiên.');
        router.replace(withReturnIntent('/login', '/creator/status'));
        return;
      }
      authToast('error', 'Chưa thể đăng xuất an toàn', 'Đã xảy ra lỗi khi đăng xuất. Vui lòng thử lại.');
      setIsSwitchingAccount(false);
    }
  };

  if (!isHydrated || isAuthLoading) {
    return <PublicPageShell mainClassName="py-8 md:py-10"><div role="status" aria-live="polite"><LoadingState title="Đang kiểm tra tài khoản Creator..." /></div></PublicPageShell>;
  }

  if (!isAuthenticated || !user) {
    return (
      <PublicPageShell mainClassName="space-y-6 py-8 md:py-10">
        <div className="mx-auto w-full max-w-3xl space-y-5">
          <PublicPageHeader title="Trạng thái hồ sơ Creator" description="Đăng nhập bằng tài khoản Creator để hoàn tất hồ sơ hoặc xem kết quả xét duyệt." />
          <Card className="glass-panel border-white/60">
            <CardHeader><CardTitle>Bạn chưa đăng nhập</CardTitle><CardDescription>Creator dùng một tài khoản riêng. Tài khoản Learner hiện có không được chuyển thành Creator.</CardDescription></CardHeader>
            <CardContent className="flex flex-wrap gap-3">
              <Button asChild><Link href="/creator/request-access">Gửi yêu cầu Creator</Link></Button>
              <Button asChild variant="outline"><Link href={withReturnIntent('/login', '/creator/status')}>Đăng nhập Creator</Link></Button>
            </CardContent>
          </Card>
        </div>
      </PublicPageShell>
    );
  }

  if (!isCreatorAccount) {
    return (
      <PublicPageShell mainClassName="space-y-6 py-8 md:py-10">
        <div className="mx-auto w-full max-w-3xl space-y-5">
          <PublicPageHeader title="Dùng tài khoản Creator riêng" description="Tài khoản Learner hiện tại và lịch sử học của bạn được giữ nguyên." />
          <Card className="glass-panel border-white/60">
            <CardHeader><CardTitle>Không thể gửi hồ sơ từ {accountLabel}</CardTitle><CardDescription>Hãy đăng xuất có chủ ý rồi đăng nhập hoặc tạo một tài khoản Creator bằng email chưa được sử dụng.</CardDescription></CardHeader>
            <CardContent><Button type="button" disabled={isSwitchingAccount} onClick={() => void switchToCreatorAccount()}>{isSwitchingAccount ? 'Đang chuyển tài khoản...' : 'Đăng xuất để dùng tài khoản Creator'}</Button></CardContent>
          </Card>
        </div>
      </PublicPageShell>
    );
  }

  const statusLoading = lookup.userId !== user.id || lookup.status === 'loading';
  if (statusLoading && !hasCurrentSnapshot) {
    return <PublicPageShell mainClassName="py-8 md:py-10"><div className="mx-auto w-full max-w-3xl" role="status" aria-live="polite"><LoadingState title="Đang tải trạng thái hồ sơ..." description="Trang này chỉ tải khi bạn mở hoặc chủ động kiểm tra lại." /></div></PublicPageShell>;
  }

  if (!hasCurrentSnapshot) {
    return (
      <PublicPageShell mainClassName="space-y-6 py-8 md:py-10">
        <div className="mx-auto w-full max-w-3xl space-y-5">
          <PublicPageHeader title="Trạng thái hồ sơ Creator" description="Không thể xác nhận trạng thái hiện tại của hồ sơ và quyền Creator." />
          <div role="alert"><ErrorState title="Chưa tải được trạng thái" description={lookup.message || 'Lỗi kết nối không đồng nghĩa với việc bạn chưa gửi hồ sơ.'} onRetry={() => setAttempt((value) => value + 1)} retryLabel="Thử tải lại" /></div>
        </div>
      </PublicPageShell>
    );
  }

  const refreshNotice = lookup.status === 'error' ? lookup.message || 'Không thể tải trạng thái mới.' : null;
  const credentialReason = eligibility?.credential?.reason;

  return (
    <PublicPageShell mainClassName="space-y-6 py-8 md:py-10">
      <div className="mx-auto w-full max-w-3xl space-y-5">
        <PublicPageHeader
          eyebrow="Tài khoản Creator"
          title="Trạng thái hồ sơ Creator"
          description="Credential Creator hiện hành do Auth quản lý quyết định quyền vào Studio. Việc duyệt hồ sơ không tự thay đổi vai trò đăng nhập."
          actions={<Button type="button" variant="outline" disabled={statusLoading} onClick={() => setAttempt((value) => value + 1)}>Kiểm tra lại trạng thái</Button>}
        />

        {refreshNotice && <div role="alert"><ErrorState compact title="Chưa cập nhật được trạng thái" description={`${refreshNotice} Thông tin bên dưới là lần tải thành công gần nhất.`} onRetry={() => setAttempt((value) => value + 1)} retryLabel="Thử lại" /></div>}

        <Card className="glass-panel border-white/60">
          <CardHeader className="space-y-3">
            <div className="flex items-start gap-3">
              <span className="mt-0.5 flex size-10 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary" aria-hidden="true">
                {hasActiveCredential ? <CheckCircle2 className="size-5" /> : applicationStatus === 'PENDING' ? <Clock3 className="size-5" /> : applicationStatus === 'REJECTED' ? <ShieldAlert className="size-5" /> : <FileText className="size-5" />}
              </span>
              <div className="space-y-1">
                <CardTitle>
                  {hasActiveCredential
                    ? 'Quyền Creator đang hoạt động'
                    : eligibility?.accountStatus !== 'ACTIVE'
                      ? 'Tài khoản đang bị hạn chế'
                      : eligibility?.credentialStatus === 'SUSPENDED'
                        ? 'Credential Creator đang tạm ngưng'
                        : eligibility?.credentialStatus === 'REVOKED' && applicationStatus === 'APPROVED'
                          ? 'Hồ sơ được duyệt, quyền Creator hiện không hoạt động'
                          : applicationStatus === 'PENDING'
                            ? 'Hồ sơ đang chờ duyệt'
                            : applicationStatus === 'REJECTED'
                              ? 'Hồ sơ cần được cập nhật'
                              : 'Chưa hoàn tất hồ sơ Creator'}
                </CardTitle>
                <CardDescription>
                  {hasActiveCredential
                    ? `Credential Creator đang ACTIVE. Bạn có thể vào Studio bằng vai trò đăng nhập ${eligibility?.role ?? 'CREATOR'}.`
                    : eligibility?.accountStatus !== 'ACTIVE'
                      ? 'Trạng thái đăng nhập được quản lý riêng với hồ sơ và credential Creator.'
                      : eligibility?.credentialStatus === 'SUSPENDED'
                        ? 'Studio và các thao tác authoring bị khóa trong thời gian credential bị tạm ngưng.'
                        : eligibility?.credentialStatus === 'REVOKED' && applicationStatus === 'APPROVED'
                          ? 'Approval không thay thế credential hiện hành. Studio chỉ mở lại khi Auth xác nhận credential ACTIVE.'
                          : applicationStatus === 'PENDING'
                            ? 'Bạn có thể đăng nhập để xem hồ sơ. Studio chỉ mở khi Admin duyệt và Auth cấp credential ACTIVE.'
                            : applicationStatus === 'REJECTED'
                              ? 'Xem lý do bên dưới, chỉnh sửa hồ sơ Creator hiện tại rồi gửi lại.'
                              : 'Bổ sung hồ sơ từ tài khoản Creator này để Admin xem xét.'}
                </CardDescription>
              </div>
            </div>
          </CardHeader>
          <CardContent className="space-y-4">
            <dl className="grid gap-3 rounded-xl border border-border/60 bg-background/50 p-4 sm:grid-cols-2">
              <div><dt className="text-xs font-semibold text-muted-foreground">Loại tài khoản</dt><dd className="mt-1 font-semibold">{eligibility?.role}</dd></div>
              <div><dt className="text-xs font-semibold text-muted-foreground">Trạng thái tài khoản</dt><dd className="mt-1 font-semibold">{eligibility?.accountStatus}</dd></div>
              <div><dt className="text-xs font-semibold text-muted-foreground">Trạng thái hồ sơ gần nhất</dt><dd className="mt-1 font-semibold">{applicationStatus === 'NOT_SUBMITTED' ? 'Chưa gửi' : applicationStatus}</dd></div>
              <div><dt className="text-xs font-semibold text-muted-foreground">Credential Creator</dt><dd className="mt-1 font-semibold">{eligibility?.credentialStatus}</dd></div>
              {submittedAt && <div className="sm:col-span-2"><dt className="text-xs font-semibold text-muted-foreground">Ngày gửi gần nhất</dt><dd className="mt-1 font-semibold">{submittedAt}</dd></div>}
            </dl>

            {isEvidenceUpdate && applicationStatus === 'PENDING' && <p className="rounded-lg border border-primary/20 bg-primary/5 p-3 text-sm text-foreground">Yêu cầu cập nhật minh chứng đang được xem xét. Credential ACTIVE hiện có vẫn giữ nguyên.</p>}
            {isEvidenceUpdate && applicationStatus === 'REJECTED' && <p className="rounded-lg border border-primary/20 bg-primary/5 p-3 text-sm text-foreground">Bản cập nhật minh chứng bị từ chối; quyền Creator hiện có vẫn giữ nguyên nếu credential còn ACTIVE.</p>}
            {applicationStatus === 'REJECTED' && request?.rejectionReason && <div className="rounded-lg border border-destructive/30 bg-destructive/5 p-4 text-sm"><h2 className="font-semibold">Lý do cần chỉnh sửa</h2><p className="mt-1 whitespace-pre-wrap">{request.rejectionReason}</p></div>}
            {!hasActiveCredential && credentialReason && <div className="rounded-lg border border-destructive/30 bg-destructive/5 p-4 text-sm"><h2 className="font-semibold">Thông tin credential</h2><p className="mt-1 whitespace-pre-wrap">{credentialReason}</p></div>}

            <div className="flex flex-wrap gap-3">
              {hasActiveCredential ? (
                <Button asChild><Link href="/creator/studio">Vào Creator Studio <ArrowRight className="ml-2 size-4" /></Link></Button>
              ) : applicationStatus === 'NOT_SUBMITTED' || applicationStatus === 'REJECTED' ? (
                <Button asChild><Link href="/creator/apply">{applicationStatus === 'REJECTED' ? 'Sửa và gửi lại hồ sơ' : 'Hoàn tất hồ sơ'}</Link></Button>
              ) : null}
              {hasActiveCredential && (!isEvidenceUpdate || applicationStatus === 'REJECTED') && <Button asChild variant="outline"><Link href="/creator/apply">{isEvidenceUpdate ? 'Sửa và gửi lại minh chứng' : 'Cập nhật minh chứng'}</Link></Button>}
              <Button asChild variant="ghost"><Link href="/dashboard">Về trang tài khoản</Link></Button>
            </div>
          </CardContent>
        </Card>
      </div>
    </PublicPageShell>
  );
}
