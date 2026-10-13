'use client';

import Image from 'next/image';
import Link from 'next/link';
import { useAppDispatch, useAppSelector } from '@/lib/redux/hooks';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { ScrollReveal } from '@/components/ui/scroll-reveal';
import { Button } from '@/components/ui/button';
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

type TabId = 'personal' | 'security' | 'notifications' | 'payments' | 'display' | 'instructor-requests';

function roleLabelVi(role: string): string {
  switch (role.toUpperCase()) {
    case 'ADMIN':
      return 'Quản trị viên';
    case 'INSTRUCTOR':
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
  const { user, isAuthenticated, isLoading, accessToken } = useAppSelector((state) => state.auth);
  const identityRef = useRef({ userId: user?.id, accessToken });
  const previousAvatarOwnerId = useRef(user?.id);
  const normalizedRole = (user?.role || '').toUpperCase();
  const isAdmin = normalizedRole === 'ADMIN';
  const isLearner = normalizedRole === 'LEARNER' || normalizedRole === 'STUDENT';
  const canAccessInstructorStudio = normalizedRole === 'INSTRUCTOR' || normalizedRole === 'CREATOR';

  const tabParam = searchParams.get('tab') as TabId | null;
  const requestId = searchParams.get('requestId');
  const profileReturnTo = `${pathname}${searchParams.size ? `?${searchParams.toString()}` : ''}`;

  const activeTab: TabId = useMemo(() => {
    const t = tabParam || 'personal';
    if (t === 'instructor-requests' && !isAdmin) return 'personal';
    if (
      t === 'personal' ||
      t === 'security' ||
      t === 'notifications' ||
      t === 'payments' ||
      t === 'display' ||
      t === 'instructor-requests'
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
    identityRef.current = { userId: user?.id, accessToken };
    if (previousAvatarOwnerId.current !== user?.id) {
      previousAvatarOwnerId.current = user?.id;
      setAvatarProjection(null);
      setProfileMessage(null);
      setIsUploadingAvatar(false);
      setIsDeletingAvatar(false);
    }
  }, [user?.id, accessToken]);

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
    if (!isLoading && tabParam === 'instructor-requests' && !isAdmin) {
      router.replace('/profile?tab=personal');
    }
  }, [tabParam, isAdmin, isLoading, router]);

  useEffect(() => {
    if (tabParam === 'payments') {
      router.replace('/dashboard/orders');
    }
  }, [tabParam, router]);

  const handleLogout = async () => {
    await logoutAction();
    dispatch(logout());
    router.push('/login');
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
    if (!file || !user || !accessToken) return;
    const requestIdentity = { userId: user.id, accessToken };
    const isCurrentIdentity = () => requestIdentity.userId === identityRef.current.userId
      && requestIdentity.accessToken === identityRef.current.accessToken;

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
          accessToken,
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
    if (!user || !accessToken || !displayAvatarUrl || isUploadingAvatar || isDeletingAvatar) return;
    const requestIdentity = { userId: user.id, accessToken };
    const isCurrentIdentity = () => requestIdentity.userId === identityRef.current.userId
      && requestIdentity.accessToken === identityRef.current.accessToken;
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
      dispatch(setUser({ user: { ...user, avatar: null }, accessToken }));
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
    goToTab('instructor-requests', { requestId: id });
  };

  const backToRequestList = () => {
    goToTab('instructor-requests');
  };

  const sidebarItems = useMemo(() => {
    const base: { id: TabId; label: string; icon: typeof User }[] = [
      { id: 'personal', label: 'Hồ sơ cá nhân', icon: User },
      { id: 'security', label: 'Bảo mật & Mật khẩu', icon: Shield },
      { id: 'notifications', label: 'Thông báo', icon: Bell },
      { id: 'payments', label: 'Lịch sử đơn hàng', icon: Wallet },
      { id: 'display', label: 'Tùy chọn hiển thị', icon: Settings },
    ];
    if (!isAdmin) return base;
    const adminEntry = { id: 'instructor-requests' as const, label: 'Quản lý đơn GV', icon: ClipboardList };
    return [base[0], adminEntry, ...base.slice(1)];
  }, [isAdmin]);

  if (!isMounted || !user) {
    return (
      <div className="glass-page flex min-h-screen items-center justify-center">
        <Loader2 className="h-10 w-10 animate-spin text-primary" />
      </div>
    );
  }

  return (
    <div className="glass-page relative min-h-screen overflow-hidden pb-12 text-foreground">
      <div className="pointer-events-none absolute right-[-5%] top-[-10%] h-[50%] w-[50%] rounded-full bg-primary/10 blur-[120px]" />
      <div className="pointer-events-none absolute bottom-[-10%] left-[-5%] h-[40%] w-[40%] rounded-full bg-blue-300/15 blur-[100px]" />

      <header className="sticky top-0 z-40 border-b border-white/40 bg-white/50 shadow-sm backdrop-blur-xl">
        <div className="mx-auto flex w-full max-w-7xl items-center justify-between px-4 py-3 md:px-8">
          <Link href="/dashboard" className="flex items-center gap-2">
            <Image src="/nexedu-logo.svg" alt="Logo NEXEDU" width={40} height={40} priority />
            <span className="text-xl font-bold tracking-tight">NEXEDU</span>
          </Link>

          <div className="flex items-center gap-4">
            <Button
              variant="ghost"
              className="max-md:hidden font-semibold text-muted-foreground hover:text-primary"
              onClick={() => router.push('/dashboard')}
            >
              Quay lại Dashboard
            </Button>
            <div className="flex size-10 cursor-default items-center justify-center rounded-full border-2 border-white bg-primary/10 text-lg font-bold text-primary shadow-sm">
              {user.name?.charAt(0) || 'U'}
            </div>
          </div>
        </div>
      </header>

      <main className="relative z-10 mx-auto w-full max-w-7xl px-4 py-10 md:px-8">
        <ScrollReveal>
          <div className="mb-8">
            <h1 className="text-3xl font-bold tracking-tight">Cài Đặt Tài Khoản</h1>
            <p className="mt-1 font-medium text-muted-foreground">
              Quản lý thông tin thanh toán, bảo mật và tùy chọn cá nhân hóa.
              {isAdmin && ' Admin có thể duyệt đơn đăng ký Creator trong tab Quản lý đơn GV.'}
            </p>
            {isAdmin && (
              <div className="mt-4">
                <Button variant="secondary" className="font-semibold shadow-sm" onClick={() => router.push('/admin')}>
                  Đi tới Dashboard Admin
                </Button>
              </div>
            )}
          </div>
        </ScrollReveal>

        <div className="flex flex-col gap-8 md:flex-row">
          <ScrollReveal delay={100} className="w-full shrink-0 space-y-2 md:w-72">
            {sidebarItems.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  if (item.id === 'payments') {
                    router.push('/dashboard/orders');
                    return;
                  }
                  goToTab(item.id);
                }}
                className={`flex w-full items-center gap-3 rounded-xl px-4 py-3.5 text-sm font-bold transition-all ${
                  activeTab === item.id
                    ? 'bg-primary text-white shadow-lg shadow-primary/20 hover:bg-primary/90'
                    : 'text-muted-foreground hover:bg-white/60 hover:text-foreground'
                }`}
              >
                <item.icon className="h-5 w-5 shrink-0" />
                {item.label}
              </button>
            ))}

            <div className="mt-4 border-t border-border/50 pt-6">
              <button
                type="button"
                onClick={handleLogout}
                className="flex w-full items-center gap-3 rounded-xl px-4 py-3.5 text-sm font-bold text-destructive transition-colors hover:bg-destructive/10"
              >
                <LogOut className="h-5 w-5 shrink-0" />
                Đăng xuất tài khoản
              </button>
            </div>
          </ScrollReveal>

          <ScrollReveal delay={150} className="min-w-0 flex-1">
            {activeTab === 'instructor-requests' && isAdmin ? (
              <AdminInstructorRequestsPanel
                requestId={requestId}
                onOpenDetail={openRequestDetail}
                onBackToList={backToRequestList}
              />
            ) : activeTab === 'personal' ? (
              <Card className="glass-panel relative overflow-hidden rounded-4xl border-white/60 shadow-xl">
                <div className="pointer-events-none absolute right-0 top-0 h-64 w-64 rounded-full bg-primary/5 blur-3xl" />

                <CardHeader className="p-8 pb-4">
                  <CardTitle className="text-2xl font-bold">Thông tin Công khai</CardTitle>
                  <CardDescription className="text-base font-medium">
                    Thông tin này sẽ hiển thị trên tường lớp học và cộng đồng.
                  </CardDescription>
                </CardHeader>

                <CardContent className="space-y-8 p-8 pt-4">
                  <div className="flex items-center gap-6">
                    <div className="group relative cursor-pointer">
                      <div className="relative flex size-28 items-center justify-center overflow-hidden rounded-full border-4 border-white bg-linear-to-br from-primary to-indigo-500 text-4xl font-bold text-white shadow-xl">
                        {displayAvatarUrl ? (
                          <Image src={displayAvatarUrl} alt={user.name || 'Ảnh đại diện'} fill className="object-cover" />
                        ) : (
                          user.name?.charAt(0) || 'U'
                        )}
                        <div className="absolute inset-0 flex items-center justify-center bg-black/40 opacity-0 transition-opacity group-hover:opacity-100">
                          <Camera className="h-8 w-8 text-white drop-shadow-md" />
                        </div>
                      </div>
                    </div>
                    <div className="space-y-2">
                      <p className="font-bold text-foreground">Ảnh đại diện</p>
                      <div className="flex gap-3">
                        <Button
                          type="button"
                          variant="secondary"
                          className="rounded-xl border border-white bg-white/80 font-bold shadow-sm hover:bg-white"
                          onClick={() => avatarInputRef.current?.click()}
                          disabled={isUploadingAvatar || isDeletingAvatar}
                        >
                          {isUploadingAvatar ? 'Đang tải...' : 'Tải ảnh lên'}
                        </Button>
                        <Button type="button" variant="ghost" className="font-bold text-muted-foreground" onClick={() => void handleAvatarDelete()} disabled={!displayAvatarUrl || isUploadingAvatar || isDeletingAvatar}>
                          {isDeletingAvatar ? 'Đang xóa...' : 'Xóa'}
                        </Button>
                        <input
                          ref={avatarInputRef}
                          type="file"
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
                    </div>
                  </div>

                  <div className="grid gap-6 pt-2 md:grid-cols-2">
                    <div className="space-y-2 md:col-span-2">
                      <label className="text-sm font-bold text-foreground">Vai trò</label>
                      <div className="flex flex-wrap items-center gap-3">
                        <span className="inline-flex rounded-full border border-primary/25 bg-primary/10 px-4 py-1.5 text-sm font-bold text-primary">
                          {roleLabelVi(user.role)}
                        </span>
                        {canAccessInstructorStudio && (
                          <Button asChild variant="outline" className="gap-2 rounded-xl border-primary/30 font-bold">
                            <Link href="/instructor">
                              <Clapperboard className="size-4 shrink-0" />
                              Vào Studio Creator
                            </Link>
                          </Button>
                        )}
                        {isLearner && (
                          <Button asChild variant="outline" className="gap-2 rounded-xl border-primary/30 font-bold">
                            <Link href="/creator/apply">
                              <Clapperboard className="size-4 shrink-0" />
                              Gửi hồ sơ Creator bằng tài khoản này
                            </Link>
                          </Button>
                        )}
                      </div>
                      {isLearner && <p className="text-sm text-muted-foreground">Duyệt hồ sơ chỉ cấp quyền đóng góp; danh tính, lịch sử học và quyền truy cập vẫn thuộc tài khoản hiện tại.</p>}
                    </div>
                    <div className="space-y-2">
                      <label className="text-sm font-bold text-foreground">Họ và Tên</label>
                      <Input
                        defaultValue={user.name}
                        readOnly
                        aria-label="Họ và tên tài khoản"
                        className="h-12 rounded-xl border-white/80 bg-white/60 px-4 text-base font-medium shadow-sm backdrop-blur-sm focus-visible:border-primary focus-visible:ring-primary/40"
                      />
                    </div>
                    <div className="space-y-2">
                      <label className="text-sm font-bold text-foreground">Email Đăng nhập</label>
                      <Input
                        defaultValue={user.email}
                        readOnly
                        className="h-12 cursor-not-allowed rounded-xl border-white/80 bg-white/40 px-4 text-base font-medium text-muted-foreground shadow-sm backdrop-blur-sm focus-visible:ring-0"
                      />
                    </div>
                  </div>
                </CardContent>

                <CardFooter className="mt-6 flex flex-col items-start gap-4 rounded-b-4xl border-t border-white/50 bg-white/10 p-8 pt-5">
                  <p className="text-sm text-muted-foreground">Họ tên và email lấy từ tài khoản xác thực và hiện chỉ đọc. Ảnh đại diện được lưu trực tiếp qua Auth owner.</p>
                  {profileMessage && <p role={profileMessage.kind === 'error' ? 'alert' : 'status'} className={profileMessage.kind === 'error' ? 'text-sm font-semibold text-destructive' : 'text-sm font-semibold text-emerald-700'}>{profileMessage.text}</p>}
                </CardFooter>
              </Card>
            ) : activeTab === 'security' ? (
              <SecurityPanel />
            ) : activeTab === 'notifications' ? (
              <NotificationsPanel />
            ) : activeTab === 'payments' ? (
              null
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
      </main>
    </div>
  );
}
