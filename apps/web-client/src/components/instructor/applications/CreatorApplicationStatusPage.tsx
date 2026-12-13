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
import { StatusBadge } from '@/components/ui/status-badge';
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
  const isLearnerAccount = ['LEARNER', 'STUDENT'].includes((user?.role || '').toUpperCase());
  const canViewApplicationStatus = isCreatorAccount || isLearnerAccount;

  useEffect(() => {
    if (!isHydrated || isAuthLoading || !user?.id || !canViewApplicationStatus) return;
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
  }, [attempt, handoff, isAuthLoading, canViewApplicationStatus, isHydrated, user?.id]);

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
  const applicationStatusLabel = applicationStatus === 'APPROVED'
    ? isLearnerAccount ? 'Đã duyệt · Trong whitelist' : 'Đã duyệt'
    : applicationStatus === 'PENDING' ? 'Đang chờ duyệt'
      : applicationStatus === 'REJECTED' ? 'Cần cập nhật'
        : applicationStatus === 'NOT_SUBMITTED' ? 'Chưa gửi' : 'Đang cập nhật';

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
      router.replace(withReturnIntent('/login', '/contribute/status'));
    } catch (error) {
      if (error instanceof AuthSessionLockUnavailable) {
        const result = await logoutAction();
        dispatch(logout());
        authToast(result.serverRevoked ? 'success' : 'warning', 'Đã đăng xuất', result.serverRevoked
          ? 'Phiên đăng nhập đã được kết thúc.'
          : 'Phiên đã được xóa trên thiết bị này. Máy chủ chưa xác nhận thu hồi phiên.');
        router.replace(withReturnIntent('/login', '/contribute/status'));
        return;
      }
      authToast('error', 'Chưa thể đăng xuất an toàn', 'Đã xảy ra lỗi khi đăng xuất. Vui lòng thử lại.');
      setIsSwitchingAccount(false);
    }
  };

  if (!isHydrated || isAuthLoading) {
    return <PublicPageShell publicPresentation="discovery" mainClassName="py-8 md:py-10"><div role="status" aria-live="polite"><LoadingState title="Đang kiểm tra tài khoản Creator..." /></div></PublicPageShell>;
  }

  if (!isAuthenticated || !user) {
    return (
      <PublicPageShell publicPresentation="discovery" mainClassName="space-y-6 py-8 md:py-10">
        <div className="mx-auto w-full max-w-4xl space-y-5">
          <PublicPageHeader title="Trạng thái hồ sơ Creator" description="Đăng nhập bằng tài khoản đã gửi hồ sơ để theo dõi kết quả. Learner có thể dùng tài khoản hiện tại và email Creator khác để nộp hồ sơ." />
          <Card className="rounded-2xl border border-slate-200/85 bg-white shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
            <CardHeader><CardTitle>Bạn chưa đăng nhập</CardTitle><CardDescription>Hồ sơ được xét một lần. Nếu bạn dùng tài khoản Learner, tài khoản và lịch sử học sẽ được giữ nguyên; email Creator sẽ dùng để tạo tài khoản riêng sau khi được duyệt.</CardDescription></CardHeader>
            <CardContent className="flex flex-wrap gap-3">
              <Button asChild><Link href={withReturnIntent('/login', '/contribute')}>Đăng nhập để gửi hồ sơ</Link></Button>
              <Button asChild variant="outline"><Link href={withReturnIntent('/register', '/contribute')}>Đăng ký Học viên để gửi hồ sơ</Link></Button>
            </CardContent>
          </Card>
        </div>
      </PublicPageShell>
    );
  }

  if (!canViewApplicationStatus) {
    return (
      <PublicPageShell publicPresentation="discovery" mainClassName="space-y-6 py-8 md:py-10">
        <div className="mx-auto w-full max-w-4xl space-y-5">
          <PublicPageHeader title="Dùng tài khoản Creator riêng" description="Tài khoản Learner hiện tại và lịch sử học của bạn được giữ nguyên." />
          <Card className="rounded-2xl border border-slate-200/85 bg-white shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
            <CardHeader><CardTitle>Không thể gửi hồ sơ từ {accountLabel}</CardTitle><CardDescription>Hãy đăng xuất có chủ ý rồi đăng nhập hoặc tạo một tài khoản Creator bằng email chưa được sử dụng.</CardDescription></CardHeader>
            <CardContent><Button type="button" disabled={isSwitchingAccount} onClick={() => void switchToCreatorAccount()}>{isSwitchingAccount ? 'Đang chuyển tài khoản...' : 'Đăng xuất để dùng tài khoản Creator'}</Button></CardContent>
          </Card>
        </div>
      </PublicPageShell>
    );
  }

  const statusLoading = lookup.userId !== user.id || lookup.status === 'loading';
  if (statusLoading && !hasCurrentSnapshot) {
    return <PublicPageShell publicPresentation="discovery" mainClassName="py-8 md:py-10"><div className="mx-auto w-full max-w-4xl" role="status" aria-live="polite"><LoadingState title="Đang tải trạng thái hồ sơ..." description="Trang này chỉ tải khi bạn mở hoặc chủ động kiểm tra lại." /></div></PublicPageShell>;
  }

  if (!hasCurrentSnapshot) {
    return (
      <PublicPageShell publicPresentation="discovery" mainClassName="space-y-6 py-8 md:py-10">
        <div className="mx-auto w-full max-w-4xl space-y-5">
          <PublicPageHeader title="Trạng thái hồ sơ Creator" description="Không thể xác nhận trạng thái hiện tại của hồ sơ và quyền Creator." />
          <div role="alert"><ErrorState title="Chưa tải được trạng thái" description={lookup.message || 'Lỗi kết nối không đồng nghĩa với việc bạn chưa gửi hồ sơ.'} onRetry={() => setAttempt((value) => value + 1)} retryLabel="Thử tải lại" /></div>
        </div>
      </PublicPageShell>
    );
  }

  const refreshNotice = lookup.status === 'error' ? lookup.message || 'Không thể tải trạng thái mới.' : null;
  const credentialReason = eligibility?.credential?.reason;

  return (
    <PublicPageShell publicPresentation="discovery" mainClassName="space-y-6 py-8 md:py-10">
      <div className="mx-auto w-full max-w-4xl space-y-5">
        <PublicPageHeader
          eyebrow={isLearnerAccount ? 'Ứng viên Creator' : 'Tài khoản Creator'}
          title="Trạng thái hồ sơ Creator"
          description={isLearnerAccount
            ? 'Theo dõi hồ sơ đã gửi. Khi được duyệt, email đăng ký sẽ nhận lời mời tạo tài khoản Creator riêng; tài khoản Learner hiện tại vẫn được giữ nguyên.'
            : 'Credential Creator hiện hành quyết định quyền vào Studio. Việc duyệt hồ sơ không tự thay đổi vai trò đăng nhập.'}
          actions={<Button type="button" variant="outline" disabled={statusLoading} onClick={() => setAttempt((value) => value + 1)}>Kiểm tra lại trạng thái</Button>}
        />

        {refreshNotice && <div role="alert"><ErrorState compact title="Chưa cập nhật được trạng thái" description={`${refreshNotice} Thông tin bên dưới là lần tải thành công gần nhất.`} onRetry={() => setAttempt((value) => value + 1)} retryLabel="Thử lại" /></div>}

        <Card className="rounded-2xl border border-slate-200/85 bg-white shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
          <CardHeader className="space-y-3">
            <div className="flex items-start gap-3">
              <span className="mt-0.5 flex size-10 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary" aria-hidden="true">
                {hasActiveCredential || (isLearnerAccount && applicationStatus === 'APPROVED') ? <CheckCircle2 className="size-5" /> : applicationStatus === 'PENDING' ? <Clock3 className="size-5" /> : applicationStatus === 'REJECTED' ? <ShieldAlert className="size-5" /> : <FileText className="size-5" />}
              </span>
              <div className="space-y-1">
                <CardTitle role="heading" aria-level={2}>
                  {isLearnerAccount && applicationStatus === 'APPROVED'
                    ? 'Hồ sơ đã được duyệt'
                    : isLearnerAccount && applicationStatus === 'PENDING'
                      ? 'Hồ sơ đang chờ duyệt'
                      : isLearnerAccount && applicationStatus === 'REJECTED'
                        ? 'Hồ sơ cần được cập nhật'
                        : hasActiveCredential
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
                  {isLearnerAccount
                    ? applicationStatus === 'APPROVED'
                      ? `Admin đã xét hồ sơ một lần và thêm email này vào whitelist. Bạn sẽ nhận lời mời tạo tài khoản Creator riêng tại ${request?.email || 'email đã đăng ký'}. Tài khoản Learner và lịch sử học không thay đổi.`
                      : applicationStatus === 'PENDING'
                        ? `Hồ sơ đang chờ Admin xem xét. Nếu được duyệt, lời mời sẽ gửi đến ${request?.email || 'email đăng ký Creator'}; tài khoản Learner hiện tại không thay đổi.`
                        : applicationStatus === 'REJECTED'
                          ? 'Xem lý do bên dưới, cập nhật hồ sơ và email Creator rồi gửi lại. Tài khoản Learner hiện tại không thay đổi.'
                          : 'Gửi hồ sơ chuyên môn cùng email chưa đăng ký NexEdu để Admin xem xét một lần.'
                    : hasActiveCredential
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
            {isLearnerAccount ? (
              <dl className="grid gap-3 rounded-xl border border-slate-200/80 bg-slate-50/80 p-4 sm:grid-cols-2">
                <div><dt className="text-xs font-medium text-slate-500">Trạng thái hồ sơ Creator</dt><dd className="mt-1"><StatusBadge status={applicationStatus} customLabel={applicationStatusLabel} size="sm" /></dd></div>
                {request?.email && <div><dt className="text-xs font-medium text-slate-500">{applicationStatus === 'APPROVED' ? 'Email Creator được duyệt' : 'Email đăng ký Creator'}</dt><dd className="mt-1 break-all font-semibold text-slate-900">{request.email}</dd></div>}
                {submittedAt && <div className="sm:col-span-2"><dt className="text-xs font-medium text-slate-500">Ngày gửi hồ sơ gần nhất</dt><dd className="mt-1 font-semibold text-slate-900">{submittedAt}</dd></div>}
              </dl>
            ) : (
              <dl className="grid gap-3 rounded-xl border border-slate-200/80 bg-slate-50/80 p-4 sm:grid-cols-2">
                <div><dt className="text-xs font-semibold text-muted-foreground">Tài khoản hiện tại</dt><dd className="mt-1 font-semibold">Creator</dd></div>
                <div><dt className="text-xs font-semibold text-muted-foreground">Trạng thái tài khoản hiện tại</dt><dd className="mt-1 font-semibold">{({ ACTIVE: 'Đang hoạt động', BANNED: 'Đã khóa', SUSPENDED: 'Đang tạm ngưng' } as Record<string, string>)[eligibility?.accountStatus || ''] || 'Chưa xác định'}</dd></div>
                <div><dt className="text-xs font-semibold text-muted-foreground">Trạng thái hồ sơ gần nhất</dt><dd className="mt-1 font-semibold">{applicationStatusLabel}</dd></div>
                <div><dt className="text-xs font-semibold text-muted-foreground">Credential Creator</dt><dd className="mt-1 font-semibold">{({ ACTIVE: 'Đang hoạt động', SUSPENDED: 'Đang tạm ngưng', REVOKED: 'Đã thu hồi' } as Record<string, string>)[eligibility?.credentialStatus || ''] || 'Chưa xác định'}</dd></div>
                {submittedAt && <div className="sm:col-span-2"><dt className="text-xs font-semibold text-muted-foreground">Ngày gửi hồ sơ gần nhất</dt><dd className="mt-1 font-semibold">{submittedAt}</dd></div>}
              </dl>
            )}

            {isEvidenceUpdate && applicationStatus === 'PENDING' && <p className="rounded-lg border border-primary/20 bg-primary/5 p-3 text-sm text-foreground">Yêu cầu cập nhật minh chứng đang được xem xét. Credential ACTIVE hiện có vẫn giữ nguyên.</p>}
            {isEvidenceUpdate && applicationStatus === 'REJECTED' && <p className="rounded-lg border border-primary/20 bg-primary/5 p-3 text-sm text-foreground">Bản cập nhật minh chứng bị từ chối; quyền Creator hiện có vẫn giữ nguyên nếu credential còn ACTIVE.</p>}
            {applicationStatus === 'REJECTED' && request?.rejectionReason && <div className="rounded-lg border border-destructive/30 bg-destructive/5 p-4 text-sm"><h2 className="font-semibold">Lý do cần chỉnh sửa</h2><p className="mt-1 whitespace-pre-wrap">{request.rejectionReason}</p></div>}
            {!hasActiveCredential && credentialReason && <div className="rounded-lg border border-destructive/30 bg-destructive/5 p-4 text-sm"><h2 className="font-semibold">Thông tin credential</h2><p className="mt-1 whitespace-pre-wrap">{credentialReason}</p></div>}

            <div className="flex flex-wrap gap-3">
              {hasActiveCredential ? (
                <Button asChild><Link href="/creator/studio">Vào Creator Studio <ArrowRight className="ml-2 size-4" /></Link></Button>
              ) : applicationStatus === 'NOT_SUBMITTED' || applicationStatus === 'REJECTED' ? (
                <Button asChild><Link href="/contribute">{applicationStatus === 'REJECTED' ? 'Sửa và gửi lại hồ sơ' : 'Hoàn tất hồ sơ'}</Link></Button>
              ) : null}
              {hasActiveCredential && (!isEvidenceUpdate || applicationStatus === 'REJECTED') && <Button asChild variant="outline"><Link href="/contribute">{isEvidenceUpdate ? 'Sửa và gửi lại minh chứng' : 'Cập nhật minh chứng'}</Link></Button>}
              <Button
                asChild
                variant={isLearnerAccount ? 'default' : 'ghost'}
                className={isLearnerAccount ? 'min-h-11 gap-2 px-5 font-semibold shadow-md shadow-primary/20' : undefined}
              >
                <Link href="/dashboard">Về trang tổng quan học tập {isLearnerAccount && <ArrowRight className="size-4" />}</Link>
              </Button>
            </div>
          </CardContent>
        </Card>
      </div>
    </PublicPageShell>
  );
}
