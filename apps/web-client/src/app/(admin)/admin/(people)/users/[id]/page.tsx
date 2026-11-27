'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams, useRouter, useSearchParams } from 'next/navigation';
import {
  ArrowUpRight,
  ClipboardList,
  KeyRound,
  ShieldAlert,
  ShieldCheck,
  User as UserIcon,
} from 'lucide-react';
import {
  getAdminUser,
  updateAdminUserPassword,
  updateAdminUserStatus,
} from '@/app/actions/admin/users';
import { getAdminAuditLogsAction } from '@/app/actions/admin/audit';
import type { AdminAuditLogDto, AdminUserDto } from '@/app/actions/admin/types';
import { AdminDataState, AdminDetailHeader } from '@/components/admin/admin-primitives';
import { AdminReauthDialog } from '@/components/admin/AdminReauthDialog';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import {
  ConfirmDialog,
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { SoftSelect } from '@/components/ui/soft-select';
import { StatusBadge } from '@/components/ui/status-badge';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { toast } from '@/components/ui/toast';
import { DEFAULT_ADMIN_TIME_ZONE } from '@/lib/admin-time';
import { newPasswordSchema, PASSWORD_POLICY_HELP_TEXT } from '@/lib/schemas/auth.schema';

type DetailTab = 'overview' | 'permissions' | 'audit';

const ICT_DATE_TIME = new Intl.DateTimeFormat('vi-VN', {
  timeZone: DEFAULT_ADMIN_TIME_ZONE,
  dateStyle: 'medium',
  timeStyle: 'short',
});

function maskEmail(email: string): string {
  const parts = email.split('@');
  if (parts.length !== 2) return email;
  const [local, domain] = parts;
  if (local.length <= 2) return `${local[0] ?? '*'}***@${domain}`;
  return `${local.slice(0, 2)}***@${domain}`;
}

export default function AdminUserDetailPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const searchParams = useSearchParams();
  const userId = typeof params?.id === 'string' ? params.id : '';

  const rawTab = searchParams.get('tab');
  const activeTab: DetailTab =
    rawTab === 'permissions' || rawTab === 'audit' ? rawTab : 'overview';

  const [user, setUser] = useState<AdminUserDto | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notFound, setNotFound] = useState(false);

  const [auditLogs, setAuditLogs] = useState<AdminAuditLogDto[]>([]);
  const [auditLoading, setAuditLoading] = useState(false);
  const [auditError, setAuditError] = useState<string | null>(null);

  const [actionLoading, setActionLoading] = useState(false);
  const [statusDialogOpen, setStatusDialogOpen] = useState(false);

  const [passwordDialogOpen, setPasswordDialogOpen] = useState(false);
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [passwordError, setPasswordError] = useState<string | null>(null);
  const [passwordSaving, setPasswordSaving] = useState(false);
  const [passwordReauthOpen, setPasswordReauthOpen] = useState(false);

  const loadUser = useCallback(async () => {
    if (!userId) return;
    setLoading(true);
    setError(null);
    setNotFound(false);
    try {
      const res = await getAdminUser(userId);
      if (res.success && res.data) {
        setUser(res.data);
      } else if (res.code === 404) {
        setNotFound(true);
        setUser(null);
      } else {
        setError(res.message || 'Không thể tải thông tin tài khoản. Vui lòng thử lại.');
      }
    } catch {
      setError('Không thể tải thông tin tài khoản. Vui lòng thử lại.');
    } finally {
      setLoading(false);
    }
  }, [userId]);

  const loadAudit = useCallback(async () => {
    if (!userId) return;
    setAuditLoading(true);
    setAuditError(null);
    try {
      const res = await getAdminAuditLogsAction({ page: 1, limit: 30, actorId: userId, resourceId: userId });
      if (res.success && res.data) {
        setAuditLogs(res.data.items);
      } else {
        setAuditError('Chưa thể tải nhật ký quản trị cho tài khoản này.');
      }
    } catch {
      setAuditError('Chưa thể tải nhật ký quản trị cho tài khoản này.');
    } finally {
      setAuditLoading(false);
    }
  }, [userId]);

  useEffect(() => {
    void loadUser();
  }, [loadUser]);

  useEffect(() => {
    if (activeTab === 'audit') {
      void loadAudit();
    }
  }, [activeTab, loadAudit]);

  function switchTab(tab: DetailTab) {
    const next = new URLSearchParams(searchParams.toString());
    if (tab === 'overview') next.delete('tab');
    else next.set('tab', tab);
    const qs = next.toString();
    router.replace(`/admin/users/${encodeURIComponent(userId)}${qs ? `?${qs}` : ''}`, {
      scroll: false,
    });
  }

  async function handleConfirmStatusToggle() {
    if (!user || user.role === 'ADMIN') return false;
    const nextStatus = user.status === 'ACTIVE' ? 'BANNED' : 'ACTIVE';
    setActionLoading(true);
    try {
      const res = await updateAdminUserStatus(user.id, nextStatus);
      if (res.success && res.data) {
        setUser(res.data);
        toast('success', 'Đã cập nhật trạng thái tài khoản', 'Các phiên đăng nhập liên quan đã được đồng bộ.');
        return true;
      }
      toast('error', 'Cập nhật trạng thái thất bại', res.message || 'Vui lòng thử lại.');
      return false;
    } finally {
      setActionLoading(false);
    }
  }

  function closePasswordDialog() {
    if (passwordSaving) return;
    setPasswordDialogOpen(false);
    setNewPassword('');
    setConfirmPassword('');
    setPasswordError(null);
  }

  function submitPasswordChange() {
    if (!user || user.role === 'ADMIN' || passwordSaving) return;
    setPasswordError(null);
    const parsed = newPasswordSchema.safeParse(newPassword);
    if (!parsed.success) {
      setPasswordError(parsed.error.issues[0]?.message || PASSWORD_POLICY_HELP_TEXT);
      return;
    }
    if (newPassword !== confirmPassword) {
      setPasswordError('Mật khẩu xác nhận không khớp.');
      return;
    }
    setPasswordReauthOpen(true);
  }

  if (notFound) {
    return (
      <div className="space-y-5 pb-2">
        <AdminDetailHeader
          backHref="/admin/users"
          backLabel="Quay lại danh sách người dùng"
          title="Không tìm thấy tài khoản"
          entityId={userId}
        />
        <AdminDataState
          empty
          emptyTitle="Không tìm thấy tài khoản yêu cầu"
          emptyDescription="Mã tài khoản không tồn tại hoặc bạn không có quyền truy cập hồ sơ này."
        />
      </div>
    );
  }

  const displayName =
    user?.name || user?.fullName || user?.username || (user ? maskEmail(user.email) : 'Tài khoản');
  const isProtectedAdmin = user?.role === 'ADMIN';
  const nextStatusLabel = user?.status === 'ACTIVE' ? 'Cấm tài khoản' : 'Kích hoạt tài khoản';

  return (
    <div className="space-y-5 pb-4">
      <AdminDetailHeader
        backHref="/admin/users"
        backLabel="Quay lại danh sách người dùng"
        title={loading ? 'Đang tải hồ sơ...' : displayName}
        subtitle={user ? maskEmail(user.email) : undefined}
        entityId={userId}
        status={
          user ? (
            <div className="flex flex-wrap items-center gap-2">
              <StatusBadge status={user.role} size="sm" />
              <StatusBadge status={user.status} size="sm" />
            </div>
          ) : undefined
        }
      />

      <AdminDataState
        loading={loading}
        error={error}
        onRetry={() => void loadUser()}
        skeletonRows={5}
      >
        {user && (
          <>
            <nav
              aria-label="Phân mục chi tiết tài khoản"
              className="flex w-fit max-w-full gap-1 overflow-x-auto rounded-xl border border-white/80 bg-card/85 p-1 shadow-xs"
            >
              {[
                { id: 'overview' as const, label: 'Tổng quan', icon: UserIcon },
                { id: 'permissions' as const, label: 'Quyền & Phiên', icon: ShieldCheck },
                { id: 'audit' as const, label: 'Lịch sử quản trị', icon: ClipboardList },
              ].map((tab) => {
                const Icon = tab.icon;
                const active = activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => switchTab(tab.id)}
                    aria-current={active ? 'page' : undefined}
                    className={`inline-flex min-h-9 shrink-0 items-center gap-2 rounded-lg px-3 text-xs font-semibold transition-colors ${
                      active
                        ? 'bg-primary text-primary-foreground'
                        : 'text-muted-foreground hover:bg-primary/5 hover:text-primary'
                    }`}
                  >
                    <Icon className="size-3.5" aria-hidden="true" />
                    {tab.label}
                  </button>
                );
              })}
            </nav>

            {activeTab === 'overview' && (
              <div className="grid gap-4 lg:grid-cols-3">
                <Card className="rounded-2xl border-white/80 bg-card/85 shadow-xs lg:col-span-2">
                  <CardHeader className="border-b border-border/60 pb-3">
                    <CardTitle className="text-sm font-bold">Thông tin định danh</CardTitle>
                  </CardHeader>
                  <CardContent className="grid gap-4 pt-4 sm:grid-cols-2">
                    <div>
                      <p className="text-xs text-muted-foreground">Tên hiển thị</p>
                      <p className="mt-1 text-sm font-semibold">{displayName}</p>
                    </div>
                    <div>
                      <p className="text-xs text-muted-foreground">Email (ẩn một phần)</p>
                      <p className="mt-1 text-sm font-medium">{maskEmail(user.email)}</p>
                    </div>
                    <div>
                      <p className="text-xs text-muted-foreground">Username</p>
                      <p className="mt-1 text-sm font-mono">{user.username || '—'}</p>
                    </div>
                    <div>
                      <p className="text-xs text-muted-foreground">Ngày tạo (UTC+7)</p>
                      <p className="mt-1 text-sm font-medium">
                        {ICT_DATE_TIME.format(new Date(user.createdAt))}
                      </p>
                    </div>
                    <div>
                      <p className="text-xs text-muted-foreground">Vai trò hiện tại</p>
                      <div className="mt-1">
                        <StatusBadge status={user.role} size="sm" />
                      </div>
                    </div>
                    <div>
                      <p className="text-xs text-muted-foreground">Trạng thái tài khoản</p>
                      <div className="mt-1">
                        <StatusBadge status={user.status} size="sm" />
                      </div>
                    </div>
                  </CardContent>
                </Card>

                <Card className="rounded-2xl border-white/80 bg-card/85 shadow-xs">
                  <CardHeader className="border-b border-border/60 pb-3">
                    <CardTitle className="text-sm font-bold">Liên kết liên quan</CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-2.5 pt-4">
                    {[
                      {
                        label: 'Đơn hàng của tài khoản',
                        href: `/admin/orders?search=${encodeURIComponent(user.id)}`,
                      },
                      {
                        label: 'Yêu cầu hỗ trợ liên quan',
                        href: `/admin/support?search=${encodeURIComponent(user.id)}`,
                      },
                      {
                        label: 'Hồ sơ Creator',
                        href: '/admin/creator-applications',
                      },
                    ].map((item) => (
                      <Link
                        key={item.href}
                        href={item.href}
                        className="flex items-center justify-between rounded-xl border border-border/70 bg-background/50 px-3.5 py-2.5 text-xs font-semibold text-foreground transition-colors hover:bg-primary/5 hover:text-primary"
                      >
                        <span>{item.label}</span>
                        <ArrowUpRight className="size-3.5 text-muted-foreground" aria-hidden="true" />
                      </Link>
                    ))}
                  </CardContent>
                </Card>
              </div>
            )}

            {activeTab === 'permissions' && (
              <div className="space-y-4">
                {isProtectedAdmin && (
                  <div
                    role="status"
                    className="flex items-start gap-3 rounded-2xl border border-primary/25 bg-primary/5 p-4 text-xs text-foreground"
                  >
                    <ShieldAlert className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden="true" />
                    <div>
                      <p className="font-semibold">Tài khoản ADMIN được bảo vệ</p>
                      <p className="mt-1 leading-relaxed text-muted-foreground">
                        Không thể đổi vai trò, khóa tài khoản hoặc đặt lại mật khẩu của tài khoản ADMIN từ màn hình quản trị thông thường.
                      </p>
                    </div>
                  </div>
                )}

                <div className="grid gap-4 lg:grid-cols-2">
                  <Card className="rounded-2xl border-white/80 bg-card/85 shadow-xs">
                    <CardHeader className="border-b border-border/60 pb-3">
                      <CardTitle className="text-sm font-bold">Chính sách vai trò tài khoản</CardTitle>
                    </CardHeader>
                    <CardContent className="space-y-3 pt-4 text-xs text-muted-foreground">
                      <p>
                        Vai trò hiện tại: <strong className="text-foreground">{user.role}</strong>
                      </p>
                      <p>
                        Vai trò Learner và Creator được phân tách theo từng tài khoản độc lập. Quyền Admin chỉ được cấu hình từ máy chủ và đồng bộ tại Auth Service.
                      </p>
                    </CardContent>
                  </Card>

                  <Card className="rounded-2xl border-white/80 bg-card/85 shadow-xs">
                    <CardHeader className="border-b border-border/60 pb-3">
                      <CardTitle className="text-sm font-bold">Trạng thái phiên & Bảo mật</CardTitle>
                    </CardHeader>
                    <CardContent className="space-y-4 pt-4">
                      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border/70 bg-background/50 p-3">
                        <div>
                          <p className="text-xs font-semibold">Trạng thái hiện tại</p>
                          <p className="mt-0.5 text-xs text-muted-foreground">
                            Khóa tài khoản sẽ thu hồi các phiên đăng nhập đang hoạt động.
                          </p>
                        </div>
                        <Button
                          type="button"
                          size="sm"
                          variant={user.status === 'ACTIVE' ? 'destructive' : 'default'}
                          disabled={isProtectedAdmin || actionLoading}
                          onClick={() => setStatusDialogOpen(true)}
                        >
                          {nextStatusLabel}
                        </Button>
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border/70 bg-background/50 p-3">
                        <div>
                          <p className="text-xs font-semibold">Đặt lại mật khẩu</p>
                          <p className="mt-0.5 text-xs text-muted-foreground">
                            Áp dụng chính sách mật khẩu NexEdu và ghi nhận audit log.
                          </p>
                        </div>
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          disabled={isProtectedAdmin || actionLoading}
                          onClick={() => setPasswordDialogOpen(true)}
                          className="gap-1.5"
                        >
                          <KeyRound className="size-3.5" aria-hidden="true" />
                          Đổi mật khẩu
                        </Button>
                      </div>
                    </CardContent>
                  </Card>
                </div>
              </div>
            )}

            {activeTab === 'audit' && (
              <AdminDataState
                loading={auditLoading}
                error={auditError}
                onRetry={() => void loadAudit()}
                empty={auditLogs.length === 0}
                emptyTitle="Chưa có sự kiện quản trị gần đây"
                emptyDescription="Các thao tác thay đổi vai trò, trạng thái hoặc mật khẩu liên quan đến tài khoản này sẽ hiển thị tại đây."
              >
                <Card className="rounded-2xl border-white/80 bg-card/85 shadow-xs">
                  <CardHeader className="border-b border-border/60 pb-3">
                    <CardTitle className="text-sm font-bold">Nhật ký thao tác liên quan</CardTitle>
                  </CardHeader>
                  <CardContent className="p-0">
                    <Table aria-label="Nhật ký quản trị của tài khoản">
                      <TableHeader>
                        <TableRow>
                          <TableHead className="text-xs">Thời gian</TableHead>
                          <TableHead className="text-xs">Hành động</TableHead>
                          <TableHead className="text-xs">Người thực hiện</TableHead>
                          <TableHead className="text-xs">Mã tra cứu</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {auditLogs.map((entry) => (
                          <TableRow key={entry.id}>
                            <TableCell className="whitespace-nowrap text-xs text-muted-foreground">
                              {ICT_DATE_TIME.format(new Date(entry.createdAt))}
                            </TableCell>
                            <TableCell className="text-xs font-semibold">{entry.action}</TableCell>
                            <TableCell className="text-xs text-muted-foreground">
                              {entry.actorName || entry.actorRole}
                            </TableCell>
                            <TableCell className="font-mono text-xs text-muted-foreground">
                              {entry.traceId || '—'}
                            </TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </CardContent>
                </Card>
              </AdminDataState>
            )}
          </>
        )}
      </AdminDataState>

      <ConfirmDialog
        isOpen={statusDialogOpen}
        onClose={() => setStatusDialogOpen(false)}
        onConfirm={handleConfirmStatusToggle}
        title={nextStatusLabel}
        message={`Bạn có chắc muốn ${nextStatusLabel.toLowerCase()} ${displayName}? Các phiên đăng nhập hiện tại sẽ bị đồng bộ theo trạng thái mới.`}
        variant={user?.status === 'ACTIVE' ? 'danger' : 'default'}
        confirmLabel={nextStatusLabel}
        loading={actionLoading}
      />

      <Dialog
        open={passwordDialogOpen}
        onOpenChange={(open) => {
          if (!open) closePasswordDialog();
        }}
        aria-labelledby="detail-password-title"
      >
        <DialogContent className="max-w-md" onClose={passwordSaving ? undefined : closePasswordDialog}>
          <DialogHeader>
            <DialogTitle id="detail-password-title" className="text-base">
              Đặt lại mật khẩu
            </DialogTitle>
          </DialogHeader>
          <form
            className="space-y-4 pt-4"
            onSubmit={(event) => {
              event.preventDefault();
              void submitPasswordChange();
            }}
          >
            <div className="space-y-2">
              <label htmlFor="detail-new-password" className="text-sm font-medium">
                Mật khẩu mới
              </label>
              <Input
                id="detail-new-password"
                type="password"
                autoComplete="new-password"
                value={newPassword}
                onChange={(event) => setNewPassword(event.target.value)}
                disabled={passwordSaving}
              />
              <p className="text-xs text-muted-foreground">{PASSWORD_POLICY_HELP_TEXT}</p>
            </div>
            <div className="space-y-2">
              <label htmlFor="detail-confirm-password" className="text-sm font-medium">
                Xác nhận mật khẩu
              </label>
              <Input
                id="detail-confirm-password"
                type="password"
                autoComplete="new-password"
                value={confirmPassword}
                onChange={(event) => setConfirmPassword(event.target.value)}
                disabled={passwordSaving}
              />
            </div>
            {passwordError && (
              <p role="alert" className="text-sm text-destructive">
                {passwordError}
              </p>
            )}
            <DialogFooter>
              <Button type="button" variant="outline" onClick={closePasswordDialog} disabled={passwordSaving}>
                Hủy
              </Button>
              <Button type="submit" loading={passwordSaving}>
                {passwordSaving ? 'Đang lưu...' : 'Tiếp tục xác thực Admin'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <AdminReauthDialog
        open={passwordReauthOpen}
        onOpenChange={setPasswordReauthOpen}
        actionTitle="Xác nhận đặt lại mật khẩu"
        operation="USER_PASSWORD_RESET"
        targetId={user?.id ?? ''}
        getPayload={({ reason }) => ({ userId: user?.id ?? '', reason })}
        requireReason
        confirmLabel="Xác nhận đặt lại"
        onVerified={async ({ reauthToken, reason }) => {
          if (!user) return false;
          setPasswordSaving(true);
          try {
            const res = await updateAdminUserPassword(user.id, { password: newPassword, reason, reauthToken });
            if (!res.success) {
              setPasswordError(res.message || 'Đổi mật khẩu thất bại.');
              return false;
            }
            setPasswordDialogOpen(false);
            setNewPassword('');
            setConfirmPassword('');
            toast('success', 'Đã đặt lại mật khẩu', 'Thao tác đã được lưu vào nhật ký quản trị.');
            return true;
          } finally {
            setPasswordSaving(false);
          }
        }}
      />
    </div>
  );
}
