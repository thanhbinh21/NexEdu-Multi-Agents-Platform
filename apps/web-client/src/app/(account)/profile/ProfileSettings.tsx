'use client';

import Image from 'next/image';
import Link from 'next/link';
import { useAppDispatch, useAppSelector } from '@/lib/redux/hooks';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { ScrollReveal } from '@/components/ui/scroll-reveal';
import { Button } from '@/components/ui/button';
import { UserAvatar } from '@/components/ui/user-avatar';
import { Input } from '@/components/ui/input';
import { Card, CardContent, CardHeader, CardTitle, CardDescription, CardFooter } from '@/components/ui/card';
import {
  Settings,
  User,
  Bell,
  Shield,
  Wallet,
  LogOut,
  Camera,
  Loader2,
  ClipboardList,
  Clapperboard,
} from 'lucide-react';
import { confirmMediaUploadAction, requestMediaUploadAction } from '@/app/actions/instructor';
import { logoutAction, updateProfileAvatarAction } from '@/app/actions/auth';
import { logout, setUser } from '@/lib/redux/authSlice';
import { AdminInstructorRequestsPanel } from '@/components/admin/AdminInstructorRequestsPanel';
import { SecurityPanel } from './panels/SecurityPanel';
import { NotificationsPanel } from './panels/NotificationsPanel';
import { DisplayPanel } from './panels/DisplayPanel';
import { withReturnIntent } from '@/lib/return-intent';
import { PublicPageHeader, PublicPageShell } from '@/components/shared/public-page';
import { LearnerWorkspaceShell } from '@/components/dashboard/learner-workspace-shell';
import { authToast } from '@/components/ui/toast';
import { AuthSessionLockUnavailable, withAuthSessionLock } from '@/components/auth/auth-session-restore';

type TabId = 'personal' | 'security' | 'notifications' | 'payments' | 'display' | 'creator-applications';

function roleLabelVi(role: string): string {
  switch (role.toUpperCase()) {
    case 'ADMIN':
      return 'Quản trị viên';
    case 'CREATOR':
      return 'Creator';
    case 'STUDENT':
    case 'LEARNER':
    default:
      return 'Học viên';
  }
}

export function ProfileSettings() {
  const pathname = usePathname();
  const router = useRouter();
  const searchParams = useSearchParams();
  const dispatch = useAppDispatch();
  const { user, isAuthenticated, isLoading, sessionRevision } = useAppSelector((state) => state.auth);
  const identityRef = useRef({ userId: user?.id, sessionRevision });
  const previousAvatarOwnerId = useRef(user?.id);
  const normalizedRole = (user?.role || '').toUpperCase();
  const isAdmin = normalizedRole === 'ADMIN';
  const isLearner = normalizedRole === 'LEARNER' || normalizedRole === 'STUDENT';
  const canAccessCreatorStudio = normalizedRole === 'CREATOR';

  const requestedTab = searchParams.get('tab');
  const tabParam = (requestedTab === 'instructor-requests' ? 'creator-applications' : requestedTab) as TabId | null;
  const requestId = searchParams.get('requestId');
  const profileReturnTo = `${pathname}${searchParams.size ? `?${searchParams.toString()}` : ''}`;

  const activeTab: TabId = useMemo(() => {
    const t = tabParam || 'personal';
    // Legacy /profile?tab=payments links redirect to order history; never render an empty tab during navigation.
    if (t === 'payments') return 'personal';
    if (t === 'creator-applications' && !isAdmin) return 'personal';
    if (
      t === 'personal' ||
      t === 'security' ||
      t === 'notifications' ||
      t === 'display' ||
      t === 'creator-applications'
    ) {
      return t;
    }
    return 'personal';
  }, [tabParam, isAdmin]);

  const [isUploadingAvatar, setIsUploadingAvatar] = useState(false);
  const [isDeletingAvatar, setIsDeletingAvatar] = useState(false);
  const [profileMessage, setProfileMessage] = useState<{ kind: 'success' | 'error'; text: string } | null>(null);
  const [avatarProjection, setAvatarProjection] = useState<{ ownerId: string; avatarUrl: string | null } | null>(null);
  const displayAvatarUrl = avatarProjection && avatarProjection.ownerId === user?.id
    ? avatarProjection.avatarUrl || ''
    : user?.avatar || '';
  const avatarInputRef = useRef<HTMLInputElement | null>(null);
  const [isMounted, setIsMounted] = useState(false);

  useLayoutEffect(() => {
    identityRef.current = { userId: user?.id, sessionRevision };
    if (previousAvatarOwnerId.current !== user?.id) {
      previousAvatarOwnerId.current = user?.id;
      setAvatarProjection(null);
      setProfileMessage(null);
      setIsUploadingAvatar(false);
      setIsDeletingAvatar(false);
    }
  }, [user?.id, sessionRevision]);

  useEffect(() => {
    const frame = window.requestAnimationFrame(() => setIsMounted(true));
    return () => window.cancelAnimationFrame(frame);
  }, []);

  useEffect(() => {
    if (!isLoading && !isAuthenticated) {
      router.push(withReturnIntent('/login', profileReturnTo));
    }
  }, [isAuthenticated, isLoading, profileReturnTo, router]);

  useEffect(() => {
    if (requestedTab !== 'instructor-requests') return;
    const params = new URLSearchParams(searchParams.toString());
    params.set('tab', 'creator-applications');
    router.replace(`${pathname}?${params.toString()}`);
  }, [pathname, requestedTab, router, searchParams]);

  useEffect(() => {
    if (!isLoading && tabParam === 'creator-applications' && !isAdmin) {
      router.replace('/profile?tab=personal');
    }
  }, [tabParam, isAdmin, isLoading, router]);

  useEffect(() => {
    if (tabParam === 'payments') {
      router.replace('/dashboard/orders');
    }
  }, [tabParam, router]);

  const handleLogout = async () => {
    try {
      const result = await withAuthSessionLock(async () => {
        const result = await logoutAction();
        dispatch(logout());
        return result;
      });
      authToast(result.serverRevoked ? 'success' : 'warning', 'Đã đăng xuất', result.serverRevoked
        ? 'Phiên đăng nhập đã được kết thúc.'
        : 'Phiên đã được xóa trên thiết bị này. Máy chủ chưa xác nhận thu hồi phiên.');
      router.push('/login');
    } catch (error) {
      if (error instanceof AuthSessionLockUnavailable) {
        const result = await logoutAction();
        dispatch(logout());
        authToast(result.serverRevoked ? 'success' : 'warning', 'Đã đăng xuất', result.serverRevoked
          ? 'Phiên đăng nhập đã được kết thúc.'
          : 'Phiên đã được xóa trên thiết bị này. Máy chủ chưa xác nhận thu hồi phiên.');
        router.push('/login');
        return;
      }
      authToast('error', 'Chưa thể đăng xuất an toàn', 'Đã xảy ra lỗi khi đăng xuất. Vui lòng thử lại.');
    }
  };

  const uploadWithPresigned = async (presignedUrl: string, file: File, uploadFields?: Record<string, string>) => {
    if (uploadFields) {
      const formData = new FormData();
      Object.entries(uploadFields).forEach(([key, value]) => formData.append(key, value));
      formData.append('file', file);

      const response = await fetch(presignedUrl, {
        method: 'POST',
        body: formData,
      });

      return response.ok;
    }

    const response = await fetch(presignedUrl, {
      method: 'PUT',
      headers: { 'Content-Type': file.type || 'application/octet-stream' },
      body: file,
    });

    return response.ok;
  };

  const handleAvatarUpload = async (file?: File | null) => {
    if (!file || !user || !sessionRevision) return;
    const requestIdentity = { userId: user.id, sessionRevision };
    const isCurrentIdentity = () => requestIdentity.userId === identityRef.current.userId
      && requestIdentity.sessionRevision === identityRef.current.sessionRevision;

    setIsUploadingAvatar(true);
    setProfileMessage(null);

    try {
      const presigned = await requestMediaUploadAction({
        filename: file.name,
        mimeType: file.type || 'image/jpeg',
        size: file.size,
        type: 'IMAGE',
        accessClass: 'PUBLIC_CATALOG',
      }, user.id);
      if (!isCurrentIdentity()) return;

      if (!presigned.success || !presigned.data) {
        setProfileMessage({ kind: 'error', text: presigned.message || 'Không thể bắt đầu tải ảnh lên.' });
        return;
      }

      const uploaded = await uploadWithPresigned(
        presigned.data.presignedUrl,
        file,
        presigned.data.uploadMethod === 'POST_FORM' ? presigned.data.uploadFields : undefined,
      );
      if (!isCurrentIdentity()) return;

      if (!uploaded) {
        setProfileMessage({ kind: 'error', text: 'Ảnh chưa được tải lên. Hồ sơ chưa thay đổi.' });
        return;
      }

      const confirmed = await confirmMediaUploadAction(presigned.data.mediaId, user.id);
      if (!isCurrentIdentity()) return;
      if (!confirmed.success || !confirmed.data?.url) {
        setProfileMessage({ kind: 'error', text: confirmed.message || 'Ảnh chưa được xác nhận. Hồ sơ chưa thay đổi.' });
        return;
      }

      const nextAvatar = confirmed.data.url;
      const updated = await updateProfileAvatarAction(nextAvatar, user.id);
      if (!isCurrentIdentity()) return;
      if (!updated.success) {
        setProfileMessage({ kind: 'error', text: updated.code >= 500 || updated.code === 409
          ? 'Chưa xác nhận được cập nhật ảnh. Tải lại hồ sơ để đối chiếu trước khi thử lại.'
          : updated.message || 'Không thể cập nhật ảnh đại diện.' });
        return;
      }
      setAvatarProjection({ ownerId: user.id, avatarUrl: nextAvatar });
      dispatch(
        setUser({
          user: {
            id: user.id,
            email: user.email,
            name: user.name,
            username: user.username,
            avatar: nextAvatar,
            role: user.role,
          },
          sessionRevision,
        }),
      );
      setProfileMessage({ kind: 'success', text: 'Ảnh đại diện đã được cập nhật.' });
    } catch {
      if (isCurrentIdentity()) setProfileMessage({ kind: 'error', text: 'Chưa xác nhận được cập nhật ảnh. Tải lại hồ sơ để đối chiếu trước khi thử lại.' });
    } finally {
      if (isCurrentIdentity()) setIsUploadingAvatar(false);
    }
  };

  const handleAvatarDelete = async () => {
    if (!user || !sessionRevision || !displayAvatarUrl || isUploadingAvatar || isDeletingAvatar) return;
    const requestIdentity = { userId: user.id, sessionRevision };
    const isCurrentIdentity = () => requestIdentity.userId === identityRef.current.userId
      && requestIdentity.sessionRevision === identityRef.current.sessionRevision;
    setIsDeletingAvatar(true);
    setProfileMessage(null);
    try {
      const result = await updateProfileAvatarAction(null, user.id);
      if (!isCurrentIdentity()) return;
      if (!result.success) {
        setProfileMessage({ kind: 'error', text: result.code >= 500 || result.code === 409
          ? 'Chưa xác nhận được xóa ảnh. Tải lại hồ sơ để đối chiếu trước khi thử lại.'
          : result.message || 'Không thể xóa ảnh đại diện.' });
        return;
      }
      setAvatarProjection({ ownerId: user.id, avatarUrl: null });
      dispatch(setUser({ user: { ...user, avatar: null }, sessionRevision }));
      setProfileMessage({ kind: 'success', text: 'Ảnh đại diện đã được xóa.' });
    } catch {
      if (isCurrentIdentity()) setProfileMessage({ kind: 'error', text: 'Chưa xác nhận được xóa ảnh. Tải lại hồ sơ để đối chiếu trước khi thử lại.' });
    } finally {
      if (isCurrentIdentity()) setIsDeletingAvatar(false);
    }
  };

  const goToTab = (tab: TabId, opts?: { requestId?: string | null }) => {
    const p = new URLSearchParams();
    p.set('tab', tab);
    if (opts?.requestId) {
      p.set('requestId', opts.requestId);
    }
    router.replace(`/profile?${p.toString()}`);
  };

  const openRequestDetail = (id: string) => {
    goToTab('creator-applications', { requestId: id });
  };

  const backToRequestList = () => {
    goToTab('creator-applications');
  };

  const sidebarItems = useMemo(() => {
    const base: { id: TabId; label: string; icon: typeof User }[] = [
      { id: 'personal', label: 'Tài khoản & Hồ sơ', icon: User },
      { id: 'security', label: 'Bảo mật & Phiên', icon: Shield },
      { id: 'notifications', label: 'Thông báo & Nhắc học', icon: Bell },
    ];
    if (!isAdmin) return base;
    const adminEntry = { id: 'creator-applications' as const, label: 'Đơn đăng ký Creator', icon: ClipboardList };
    return [base[0], adminEntry, ...base.slice(1)];
  }, [isAdmin]);

  if (!isMounted || !user) {
    return (
      <div className="glass-page flex min-h-screen items-center justify-center">
        <Loader2 className="h-10 w-10 animate-spin text-primary" />
      </div>
    );
  }

  const profileContent = (
    <div className="space-y-6">
      <ScrollReveal>
        <PublicPageHeader
          title="Hồ sơ & cài đặt"
          description={<>Quản lý tài khoản, bảo mật và thông báo học tập.{isAdmin && ' Duyệt đơn đăng ký Creator trong mục Quản lý đơn.'}</>}
          actions={
            <div className="flex flex-wrap items-center gap-2">
              {isAdmin && <Button variant="outline" onClick={() => router.push('/admin')}>Đi tới Admin</Button>}
              <Button variant="outline" className="text-destructive hover:bg-destructive/10 hover:text-destructive" onClick={handleLogout}>
                <LogOut className="mr-2 h-4 w-4" />
                Đăng xuất tài khoản
              </Button>
            </div>
          }
        />
      </ScrollReveal>

      <div className="space-y-5">
        <ScrollReveal delay={80}>
          <nav aria-label="Mục cài đặt tài khoản" className="flex flex-wrap gap-2 rounded-2xl border border-white/70 bg-white/50 p-1.5 backdrop-blur-sm">
            {sidebarItems.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => goToTab(item.id)}
                aria-current={activeTab === item.id ? 'page' : undefined}
                className={`flex min-h-10 items-center gap-2 rounded-xl px-4 py-2 text-sm font-bold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/50 ${
                  activeTab === item.id
                    ? 'bg-primary text-white shadow-sm hover:bg-primary/90'
                    : 'text-muted-foreground hover:bg-white/70 hover:text-foreground'
                }`}
              >
                <item.icon className="h-4 w-4 shrink-0" />
                {item.label}
              </button>
            ))}
          </nav>
        </ScrollReveal>

        <ScrollReveal delay={120} className="min-w-0">
            {activeTab === 'creator-applications' && isAdmin ? (
              <AdminInstructorRequestsPanel
                requestId={requestId}
                onOpenDetail={openRequestDetail}
                onBackToList={backToRequestList}
              />
            ) : activeTab === 'personal' ? (
              <Card className="glass-panel relative overflow-hidden rounded-2xl border-white/60 shadow-sm">
                <CardHeader className="p-5 pb-3 md:p-6 md:pb-3">
                  <CardTitle className="text-xl font-bold">Thông tin tài khoản</CardTitle>
                  <CardDescription className="text-base font-medium">
                    Thông tin định danh được quản lý bởi dịch vụ tài khoản.
                  </CardDescription>
                </CardHeader>

                <CardContent className="space-y-6 p-5 pt-2 md:p-6 md:pt-2">
                  <div role="group" aria-label="Ảnh đại diện" className="flex flex-col items-start gap-4 sm:flex-row sm:items-center sm:gap-5">
                    <div className="relative">
                      <div className="relative flex size-28 items-center justify-center overflow-hidden rounded-full border-4 border-white bg-sky-50 shadow-xl">
                        <UserAvatar src={displayAvatarUrl} alt={user.name || 'Ảnh đại diện'} className="size-full border-0" />
                      </div>
                    </div>
                    <div className="min-w-0 space-y-2">
                      <p className="font-bold text-foreground">Ảnh đại diện</p>
                      <div className="flex flex-wrap gap-2">
                        <Button
                          type="button"
                          variant="secondary"
                          className="rounded-xl border border-white bg-white/80 font-bold shadow-sm hover:bg-white"
                          onClick={() => avatarInputRef.current?.click()}
                          disabled={isUploadingAvatar || isDeletingAvatar}
                        >
                          {isUploadingAvatar ? <><Loader2 className="mr-2 size-4 animate-spin" />Đang tải...</> : <><Camera className="mr-2 size-4" />Tải ảnh lên</>}
                        </Button>
                        <Button type="button" variant="ghost" className="font-bold text-muted-foreground" onClick={() => void handleAvatarDelete()} disabled={!displayAvatarUrl || isUploadingAvatar || isDeletingAvatar}>
                          {isDeletingAvatar ? 'Đang xóa...' : 'Xóa'}
                        </Button>
                        <input
                          ref={avatarInputRef}
                          type="file"
                          aria-label="Chọn ảnh đại diện"
                          accept="image/jpeg,image/png,image/webp,image/gif"
                          className="hidden"
                          onChange={(event) => {
                            const file = event.target.files?.[0];
                            void handleAvatarUpload(file);
                            event.currentTarget.value = '';
                          }}
                        />
                      </div>
                      <p className="text-xs font-medium text-muted-foreground">JPEG, PNG, WebP hoặc GIF. Giới hạn kích thước theo Media owner.</p>
                      {profileMessage && <p role={profileMessage.kind === 'error' ? 'alert' : 'status'} className={profileMessage.kind === 'error' ? 'text-sm font-semibold text-destructive' : 'text-sm font-semibold text-emerald-700'}>{profileMessage.text}</p>}
                    </div>
                  </div>

                  <div className="grid gap-4 pt-1 md:grid-cols-2">
                    <div className="space-y-2 md:col-span-2">
                      <p className="text-sm font-bold text-foreground">Vai trò</p>
                      <div className="flex flex-wrap items-center gap-3">
                        <span className="inline-flex rounded-full border border-primary/25 bg-primary/10 px-4 py-1.5 text-sm font-bold text-primary">
                          {roleLabelVi(user.role)}
                        </span>
                        {canAccessCreatorStudio && (
                          <Button asChild variant="outline" className="gap-2 rounded-xl border-primary/30 font-bold">
                          <Link href="/creator/studio">
                              <Clapperboard className="size-4 shrink-0" />
                              Vào Studio Creator
                            </Link>
                          </Button>
                        )}
                        {isLearner && (
                          <Button asChild variant="outline" className="gap-2 rounded-xl border-primary/30 font-bold">
                            <Link href="/contribute">
                              <Clapperboard className="size-4 shrink-0" />
                              Đăng ký tài khoản Creator
                            </Link>
                          </Button>
                        )}
                      </div>
                      {isLearner && <p className="text-sm text-muted-foreground">Hồ sơ được duyệt sẽ gửi lời mời kích hoạt tài khoản Creator riêng bằng email chưa đăng ký. Tài khoản Học viên và lịch sử học hiện tại của bạn được giữ nguyên.</p>}
                        <Button asChild variant="outline" className="gap-2 rounded-xl border-primary/30 font-bold">
                          <Link href="/ai?view=preferences">
                            <Settings className="size-4 shrink-0" />
                            Hồ sơ AI
                          </Link>
                        </Button>
                    </div>
                    <div className="space-y-2">
                      <label htmlFor="profile-name" className="text-sm font-bold text-foreground">Họ và tên</label>
                      <Input
                        id="profile-name"
                        defaultValue={user.name}
                        readOnly
                        className="h-12 rounded-xl border-white/80 bg-white/60 px-4 text-base font-medium shadow-sm backdrop-blur-sm focus-visible:border-primary focus-visible:ring-primary/40"
                      />
                    </div>
                    <div className="space-y-2">
                      <label htmlFor="profile-email" className="text-sm font-bold text-foreground">Email đăng nhập</label>
                      <Input
                        id="profile-email"
                        defaultValue={user.email}
                        readOnly
                        type="email"
                        className="h-12 cursor-not-allowed rounded-xl border-white/80 bg-white/40 px-4 text-base font-medium text-muted-foreground shadow-sm backdrop-blur-sm focus-visible:ring-0"
                      />
                    </div>
                  </div>
                </CardContent>

                <CardFooter className="flex flex-col items-start gap-3 border-t border-white/50 bg-white/10 p-5 md:p-6">
                  <p className="text-sm text-muted-foreground">Họ tên và email hiện chỉ đọc. Ảnh đại diện được lưu qua dịch vụ tài khoản.</p>
                </CardFooter>
              </Card>
            ) : activeTab === 'security' ? (
              <SecurityPanel key={user?.id ?? 'signed-out'} />
            ) : activeTab === 'notifications' ? (
              <NotificationsPanel />
            ) : activeTab === 'display' ? (
              <DisplayPanel />
            ) : (
              <Card className="glass-panel rounded-4xl border-white/60 shadow-xl">
                <CardHeader className="p-8">
                  <CardTitle className="text-xl font-bold">
                    {sidebarItems.find((s) => s.id === activeTab)?.label ?? 'Cài đặt'}
                  </CardTitle>
                  <CardDescription className="text-base font-medium">
                    Vui lòng chọn một mục trong thanh điều hướng.
                  </CardDescription>
                </CardHeader>
              </Card>
            )}
          </ScrollReveal>
        </div>
      </div>
  );

  if (isAdmin) {
    return (
      <PublicPageShell withFooter={false} mainClassName="py-6 md:py-8">
        {profileContent}
      </PublicPageShell>
    );
  }

  return <LearnerWorkspaceShell>{profileContent}</LearnerWorkspaceShell>;
}
