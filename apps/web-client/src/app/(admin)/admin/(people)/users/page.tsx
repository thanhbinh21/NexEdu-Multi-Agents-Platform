'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { scheduleTask } from '@/lib/schedule-task';
import { Download, KeyRound, RefreshCw } from 'lucide-react';
import { PageHeader } from '@/components/ui/page-header';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card } from '@/components/ui/card';
import { ConfirmDialog, Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { toast } from '@/components/ui/toast';
import { AdminTimeFilter } from '@/components/admin/AdminTimeFilter';
import { AdminTimeSeriesChart } from '@/components/admin/AdminTimeSeriesChart';
import { AdminUsersSummary } from '@/components/admin/admin-users-summary';
import { AdminUsersTable } from '@/components/admin/admin-users-table';
import { buildAdminUsersCsv, collectAdminUsersForExport } from '@/lib/admin-users-export';
import { newPasswordSchema, PASSWORD_POLICY_HELP_TEXT } from '@/lib/schemas/auth.schema';
import {
  getAdminUsers,
  updateAdminUserPassword,
  updateAdminUserStatus,
} from '@/app/actions/admin/users';
import type { AdminUserDto, PaginationDto } from '@/app/actions/admin/types';
import type { AdminUserAnalyticsDto } from '@/app/actions/admin/users';
import {
  getDefaultAdminTimeFilter,
  parseAdminTimeFilter,
  resolveAdminTimeRange,
  serializeAdminTimeFilter,
  type AdminTimeFilterValue,
} from '@/lib/admin-time';

export default function AdminUsersPage() {
  const [users, setUsers] = useState<AdminUserDto[]>([]);
  const [pagination, setPagination] = useState<PaginationDto | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [timeFilter, setTimeFilter] = useState<AdminTimeFilterValue>(() => getDefaultAdminTimeFilter());
  const [timeFilterReady, setTimeFilterReady] = useState(false);
  const [analytics, setAnalytics] = useState<AdminUserAnalyticsDto | null>(null);
  const [analyticsError, setAnalyticsError] = useState('');
  const [actionLoading, setActionLoading] = useState(false);
  const [exporting, setExporting] = useState(false);
  const requestSequence = useRef(0);
  const [confirmDialog, setConfirmDialog] = useState<{
    isOpen: boolean;
    title: string;
    message: string;
    onConfirm: () => void | boolean | Promise<void | boolean>;
    variant: 'danger' | 'default';
    confirmLabel?: string;
  }>({ isOpen: false, title: '', message: '', onConfirm: () => {}, variant: 'default' });

  const [passwordDialogOpen, setPasswordDialogOpen] = useState(false);
  const [passwordTarget, setPasswordTarget] = useState<{ id: string; email: string } | null>(null);
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [passwordError, setPasswordError] = useState<string | null>(null);
  const [passwordSaving, setPasswordSaving] = useState(false);

  const timeRange = useMemo(() => resolveAdminTimeRange(timeFilter), [timeFilter]);
  const chartData = useMemo(() => (analytics?.registrations ?? []).map((bucket) => ({
    bucketKey: bucket.bucketKey,
    values: { students: bucket.students, creators: bucket.creators, admins: bucket.admins },
  })), [analytics]);

  const fetchUsers = useCallback(async () => {
    if (!timeFilterReady) return;
    const sequence = ++requestSequence.current;
    setLoading(true);
    setError('');
    setAnalytics(null);
    setAnalyticsError('');
    try {
      const result = await getAdminUsers({
        page,
        limit: 10,
        search: search || undefined,
        role: roleFilter || undefined,
        status: statusFilter || undefined,
        from: timeRange.from,
        to: timeRange.to,
        interval: timeRange.interval,
      });
      if (sequence !== requestSequence.current) return;
      if (result.success && result.data) {
        setUsers(result.data.users);
        setPagination(result.data.pagination);
        if (result.data.analytics) setAnalytics(result.data.analytics);
        else setAnalyticsError('Chưa thể tải đầy đủ thống kê cho bộ lọc hiện tại. Vui lòng tải lại.');
      } else {
        setUsers([]);
        setPagination(null);
        setError(result.message || 'Không thể tải danh sách người dùng. Vui lòng thử lại.');
      }
    } catch {
      if (sequence === requestSequence.current) {
        setUsers([]);
        setPagination(null);
        setError('Không thể tải danh sách người dùng. Vui lòng thử lại.');
      }
    } finally {
      if (sequence === requestSequence.current) setLoading(false);
    }
  }, [page, search, roleFilter, statusFilter, timeFilterReady, timeRange]);

  useEffect(() => {
    const syncTimeFilter = () => {
      setTimeFilter(parseAdminTimeFilter(new URLSearchParams(window.location.search)));
      setPage(1);
      setTimeFilterReady(true);
    };
    const cancelInitialSync = scheduleTask(syncTimeFilter);
    window.addEventListener('popstate', syncTimeFilter);
    return () => { cancelInitialSync(); window.removeEventListener('popstate', syncTimeFilter); };
  }, []);

  useEffect(() => {
    return scheduleTask(() => void fetchUsers());
  }, [fetchUsers]);

  function applyTimeFilter(nextValue: AdminTimeFilterValue) {
    const params = serializeAdminTimeFilter(nextValue, window.location.search);
    const query = params.toString();
    window.history.pushState(null, '', `${window.location.pathname}${query ? `?${query}` : ''}${window.location.hash}`);
    setTimeFilter(nextValue);
    setPage(1);
  }

  function resetTimeFilter() {
    applyTimeFilter(getDefaultAdminTimeFilter());
  }

  function showCannotEditAdmin() {
    setConfirmDialog({
      isOpen: true,
      title: 'Không thể chỉnh sửa Admin',
      message: 'Không được chỉnh sửa tài khoản có vai trò Admin từ màn hình này.',
      variant: 'default',
      onConfirm: () => undefined,
    });
  }

  function handleStatusToggle(user: AdminUserDto) {
    const { id: userId, status: currentStatus } = user;
    const nextStatus = currentStatus === 'ACTIVE' ? 'BANNED' : 'ACTIVE';
    const label = nextStatus === 'BANNED' ? 'Cấm' : 'Kích hoạt';
    setConfirmDialog({
      isOpen: true,
      title: `${label} người dùng`,
      message: `Bạn có chắc muốn ${label.toLowerCase()} tài khoản ${user.name || user.fullName || user.email} (${user.email})? Các phiên đăng nhập hiện tại có thể bị kết thúc.`,
      variant: nextStatus === 'BANNED' ? 'danger' : 'default',
      confirmLabel: label,
      onConfirm: async () => {
        setActionLoading(true);
        try {
          const result = await updateAdminUserStatus(userId, nextStatus);
          if (result.success) {
            toast('success', 'Đã cập nhật trạng thái người dùng', 'Thay đổi đã được lưu vào lịch sử quản trị.');
            await fetchUsers();
            return true;
          }
          toast('error', 'Cập nhật trạng thái thất bại', result.message || 'Vui lòng thử lại.');
          return false;
        } finally {
          setActionLoading(false);
        }
      },
    });
  }

  function openPasswordDialog(user: { id: string; email: string }) {
    setPasswordTarget({ id: user.id, email: user.email });
    setNewPassword('');
    setConfirmPassword('');
    setPasswordError(null);
    setPasswordDialogOpen(true);
  }

  async function submitPasswordChange() {
    if (!passwordTarget || passwordSaving) return;
    setPasswordError(null);

    const parsedPassword = newPasswordSchema.safeParse(newPassword);
    if (!parsedPassword.success) {
      setPasswordError(parsedPassword.error.issues[0]?.message || PASSWORD_POLICY_HELP_TEXT);
      return;
    }
    if (newPassword !== confirmPassword) {
      setPasswordError('Mật khẩu xác nhận không khớp.');
      return;
    }

    setPasswordSaving(true);
    try {
      const result = await updateAdminUserPassword(passwordTarget.id, newPassword);
      if (!result.success) {
        setPasswordError(result.message || 'Đổi mật khẩu thất bại. Vui lòng thử lại.');
        return;
      }
      setPasswordDialogOpen(false);
      setNewPassword('');
      setConfirmPassword('');
      toast('success', 'Đã đổi mật khẩu người dùng', 'Thay đổi đã được lưu vào lịch sử quản trị.');
    } catch {
      setPasswordError('Chưa thể đổi mật khẩu. Vui lòng thử lại.');
    } finally {
      setPasswordSaving(false);
    }
  }

  function closePasswordDialog() {
    if (passwordSaving) return;
    setPasswordDialogOpen(false);
    setNewPassword('');
    setConfirmPassword('');
    setPasswordError(null);
  }

  async function exportUsers() {
    if (exporting || loading || error || !pagination?.total) return;
    const expectedTotal = pagination.total;
    const exportFilter = {
      search: search || undefined, role: roleFilter || undefined, status: statusFilter || undefined,
      from: timeRange.from, to: timeRange.to, interval: timeRange.interval, limit: 100,
    };
    const filename = `nguoi-dung-${timeFilter.startDate}-${timeFilter.endDate}.csv`;
    setExporting(true);
    try {
      const rows = await collectAdminUsersForExport(expectedTotal, (exportPage) => getAdminUsers({ ...exportFilter, page: exportPage }));
      const url = URL.createObjectURL(new Blob([buildAdminUsersCsv(rows)], { type: 'text/csv;charset=utf-8;' }));
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = filename;
      anchor.hidden = true;
      document.body.appendChild(anchor);
      try { anchor.click(); } finally { anchor.remove(); window.setTimeout(() => URL.revokeObjectURL(url), 0); }
      toast('success', 'Đã xuất danh sách', `${rows.length.toLocaleString('vi-VN')} tài khoản theo bộ lọc tại thời điểm xuất.`);
    } catch {
      toast('error', 'Chưa thể xuất danh sách', 'Hãy tải lại dữ liệu rồi thử xuất lại.');
    } finally {
      setExporting(false);
    }
  }

  return (
    <div className="space-y-5 pb-2 pt-12 md:pt-0">
      <PageHeader
        title="Quản lý người dùng"
        description="Tìm kiếm, xem vai trò, đổi mật khẩu, khóa hoặc kích hoạt tài khoản. Các thao tác nhạy cảm đều yêu cầu xác nhận."
        variant="workspace"
        className="py-2 md:py-2 [&_h1]:text-2xl [&_p]:text-sm"
        actions={<Button type="button" variant="outline" size="sm" loading={exporting} disabled={loading || Boolean(error) || !pagination?.total} onClick={() => void exportUsers()}><Download aria-hidden="true" className="size-4" />{exporting ? 'Đang xuất...' : 'Xuất danh sách'}</Button>}
      />

      <AdminTimeFilter compact value={timeFilter} onApply={applyTimeFilter} onReset={resetTimeFilter} />
      <AdminUsersSummary total={error ? undefined : pagination?.total} analytics={analytics} loading={loading} />

      {loading ? (
        <Card role="status" aria-label="Đang tải thống kê người dùng" className="h-96 animate-pulse rounded-2xl border-white/80 bg-card/85" />
      ) : analytics ? (
        <div className="[&>div]:rounded-2xl [&>div]:border-white/80 [&>div]:bg-card/85 [&>div]:shadow-sm">
          <AdminTimeSeriesChart
            title="Người dùng đăng ký theo thời gian"
            description="Theo ngày tạo tài khoản và vai trò hiện tại, trong cùng bộ lọc với danh sách bên dưới."
            buckets={timeRange.buckets}
            series={[
              { key: 'students', label: 'Học viên', colorToken: 'primary' },
              { key: 'creators', label: 'Creator', colorToken: 'info' },
              { key: 'admins', label: 'Admin', colorToken: 'success' },
            ]}
            data={chartData}
            presentation="area"
          />
          <p className="mt-2 text-xs text-muted-foreground md:hidden">Cuộn ngang để xem đầy đủ biểu đồ.</p>
        </div>
      ) : analyticsError ? (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-destructive/30 bg-destructive/10 p-4 text-sm text-destructive" role="alert"><p>{analyticsError}</p><Button variant="outline" size="sm" onClick={() => void fetchUsers()}><RefreshCw aria-hidden="true" className="size-3.5" />Tải lại</Button></div>
      ) : null}

      <AdminUsersTable
        users={users} pagination={pagination} loading={loading} error={error}
        search={search} roleFilter={roleFilter} statusFilter={statusFilter} actionLoading={actionLoading}
        onSearch={(value) => { setSearch(value); setPage(1); }}
        onRole={(value) => { setRoleFilter(value); setPage(1); }}
        onStatus={(value) => { setStatusFilter(value); setPage(1); }}
        onPage={setPage} onRetry={() => void fetchUsers()}
        onPassword={(user) => user.role === 'ADMIN' ? showCannotEditAdmin() : openPasswordDialog(user)}
        onToggleStatus={(user) => user.role === 'ADMIN' ? showCannotEditAdmin() : handleStatusToggle(user)}
      />

      <ConfirmDialog
        isOpen={confirmDialog.isOpen}
        onClose={() => setConfirmDialog((previous) => ({ ...previous, isOpen: false }))}
        onConfirm={confirmDialog.onConfirm}
        title={confirmDialog.title} message={confirmDialog.message} variant={confirmDialog.variant}
        confirmLabel={confirmDialog.confirmLabel} loading={actionLoading}
        confirmButtonClassName={confirmDialog.variant === 'danger' ? 'bg-[color-mix(in_srgb,hsl(var(--destructive))_85%,black)] hover:bg-[color-mix(in_srgb,hsl(var(--destructive))_75%,black)]' : undefined}
      />

      <Dialog open={passwordDialogOpen && Boolean(passwordTarget)} onOpenChange={(open) => { if (!open) closePasswordDialog(); }} aria-labelledby="admin-password-title" aria-describedby="admin-password-description">
        <DialogContent className="max-w-md" onClose={passwordSaving ? undefined : closePasswordDialog}>
          <DialogHeader><div className="flex items-center gap-3"><span aria-hidden="true" className="flex size-10 items-center justify-center rounded-xl bg-primary/10 text-primary"><KeyRound className="size-5" /></span><div className="min-w-0"><DialogTitle id="admin-password-title" className="text-base">Đổi mật khẩu</DialogTitle><p id="admin-password-description" className="mt-1 break-all text-xs text-muted-foreground">{passwordTarget?.email}</p></div></div></DialogHeader>
          <form className="space-y-4 pt-5" onSubmit={(event) => { event.preventDefault(); void submitPasswordChange(); }}>
            <div className="space-y-2"><label htmlFor="admin-new-password" className="text-sm font-medium">Mật khẩu mới</label><Input id="admin-new-password" type="password" autoComplete="new-password" value={newPassword} onChange={(event) => setNewPassword(event.target.value)} placeholder="Nhập mật khẩu mới" disabled={passwordSaving} aria-invalid={Boolean(passwordError)} aria-describedby={`admin-password-help${passwordError ? ' admin-password-error' : ''}`} /><p id="admin-password-help" className="text-xs leading-relaxed text-muted-foreground">{PASSWORD_POLICY_HELP_TEXT}</p></div>
            <div className="space-y-2"><label htmlFor="admin-confirm-password" className="text-sm font-medium">Xác nhận mật khẩu</label><Input id="admin-confirm-password" type="password" autoComplete="new-password" value={confirmPassword} onChange={(event) => setConfirmPassword(event.target.value)} placeholder="Nhập lại mật khẩu" disabled={passwordSaving} aria-invalid={Boolean(passwordError)} aria-describedby={passwordError ? 'admin-password-error' : undefined} /></div>
            {passwordError && <p id="admin-password-error" role="alert" className="text-sm text-destructive">{passwordError}</p>}
            <DialogFooter><Button type="button" variant="outline" onClick={closePasswordDialog} disabled={passwordSaving}>Hủy</Button><Button type="submit" loading={passwordSaving}>{passwordSaving ? 'Đang lưu...' : 'Lưu mật khẩu'}</Button></DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
