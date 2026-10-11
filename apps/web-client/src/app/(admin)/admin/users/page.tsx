'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { scheduleTask } from '@/lib/schedule-task';
import { CheckCircle2, ChevronLeft, ChevronRight, KeyRound, Search, ShieldAlert, UserCheck, Users, X } from 'lucide-react';
import { PageHeader } from '@/components/ui/page-header';
import { MetricCard } from '@/components/ui/metric-card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { EmptyState, LoadingState } from '@/components/ui/empty-state';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { StatusBadge } from '@/components/ui/status-badge';
import { ConfirmDialog } from '@/components/admin/ConfirmDialog';
import { toast } from '@/components/ui/toast';
import {
  getAdminUsers,
  updateAdminUserPassword,
  updateAdminUserRole,
  updateAdminUserStatus,
} from '@/app/actions/admin';
import type { AdminUserDto, PaginationDto } from '@/app/actions/admin/types';

export default function AdminUsersPage() {
  const [users, setUsers] = useState<AdminUserDto[]>([]);
  const [pagination, setPagination] = useState<PaginationDto | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [actionLoading, setActionLoading] = useState(false);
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

  const fetchUsers = useCallback(async () => {
    setLoading(true);
    setError('');
    const result = await getAdminUsers({
      page,
      limit: 10,
      search: search || undefined,
      role: roleFilter || undefined,
      status: statusFilter || undefined,
    });
    if (result.success && result.data) {
      setUsers(result.data.users);
      setPagination(result.data.pagination);
    } else {
      setError(result.message || 'Không thể tải danh sách người dùng.');
    }
    setLoading(false);
  }, [page, search, roleFilter, statusFilter]);

  useEffect(() => {
    return scheduleTask(() => void fetchUsers());
  }, [fetchUsers]);

  useEffect(() => {
    return scheduleTask(() => setPage(1));
  }, [search, roleFilter, statusFilter]);

  const summary = useMemo(() => {
    const active = users.filter((user) => user.status === 'ACTIVE').length;
    const instructors = users.filter((user) => user.role === 'INSTRUCTOR' || user.role === 'CREATOR').length;
    const banned = users.filter((user) => user.status === 'BANNED').length;
    return { active, instructors, banned };
  }, [users]);

  function showCannotEditAdmin() {
    setConfirmDialog({
      isOpen: true,
      title: 'Không thể chỉnh sửa Admin',
      message: 'Không được chỉnh sửa tài khoản có vai trò Admin từ màn hình này.',
      variant: 'default',
      onConfirm: () => undefined,
    });
  }

  function handleRoleChange(userId: string, currentRole: string, nextRole: string) {
    if (currentRole === nextRole) return;
    setConfirmDialog({
      isOpen: true,
      title: 'Cập nhật vai trò người dùng',
      message: `Bạn có chắc muốn đổi vai trò người dùng này từ ${currentRole} sang ${nextRole}? Thao tác này ảnh hưởng trực tiếp đến quyền truy cập.`,
      variant: nextRole === 'ADMIN' ? 'danger' : 'default',
      confirmLabel: 'Đổi vai trò',
      onConfirm: async () => {
        setActionLoading(true);
        try {
          const result = await updateAdminUserRole(userId, nextRole);
          if (result.success) {
            toast('success', 'Đã cập nhật vai trò người dùng', 'Thao tác đã được ghi audit log.');
            await fetchUsers();
            return true;
          }
          toast('error', 'Cập nhật vai trò thất bại', result.message || 'Vui lòng thử lại.');
          return false;
        } finally {
          setActionLoading(false);
        }
      },
    });
  }

  function handleStatusToggle(userId: string, currentStatus: string) {
    const nextStatus = currentStatus === 'ACTIVE' ? 'BANNED' : 'ACTIVE';
    const label = nextStatus === 'BANNED' ? 'Cấm' : 'Kích hoạt';
    setConfirmDialog({
      isOpen: true,
      title: `${label} người dùng`,
      message: `Bạn có chắc muốn ${label.toLowerCase()} người dùng này? Tài khoản có thể bị thu hồi phiên đăng nhập theo policy backend.`,
      variant: nextStatus === 'BANNED' ? 'danger' : 'default',
      confirmLabel: label,
      onConfirm: async () => {
        setActionLoading(true);
        try {
          const result = await updateAdminUserStatus(userId, nextStatus);
          if (result.success) {
            toast('success', 'Đã cập nhật trạng thái người dùng', 'Thao tác đã được ghi audit log.');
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
    if (!passwordTarget) return;
    setPasswordError(null);

    if (newPassword.length < 8) {
      setPasswordError('Mật khẩu tối thiểu 8 ký tự.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setPasswordError('Mật khẩu xác nhận không khớp.');
      return;
    }

    setPasswordSaving(true);
    const result = await updateAdminUserPassword(passwordTarget.id, newPassword);
    setPasswordSaving(false);

    if (!result.success) {
      setPasswordError(result.message || 'Đổi mật khẩu thất bại.');
      toast('error', 'Đổi mật khẩu thất bại', result.message || 'Vui lòng thử lại.');
      return;
    }

    setPasswordDialogOpen(false);
    toast('success', 'Đã đổi mật khẩu người dùng', 'Thao tác đã được ghi audit log.');
  }

  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow="Người dùng"
        title="Quản lý người dùng"
        description="Tìm kiếm, phân quyền, khóa hoặc kích hoạt tài khoản. Các thao tác nhạy cảm đều yêu cầu xác nhận."
        variant="workspace"
      />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <MetricCard
          label="Tổng kết quả"
          value={pagination?.total ?? users.length}
          hint="Theo bộ lọc hiện tại"
          icon={<Users className="size-5" />}
          tone="default"
        />
        <MetricCard
          label="Đang hoạt động"
          value={loading ? '...' : summary.active}
          hint="Trong trang hiện tại"
          icon={<CheckCircle2 className="size-5" />}
          tone="success"
        />
        <MetricCard
          label="Creator"
          value={loading ? '...' : summary.instructors}
          hint="Trong trang hiện tại"
          icon={<UserCheck className="size-5" />}
          tone="primary"
        />
        <MetricCard
          label="Bị cấm"
          value={loading ? '...' : summary.banned}
          hint="Cần theo dõi"
          icon={<ShieldAlert className="size-5" />}
          tone={summary.banned > 0 ? 'danger' : 'default'}
        />
      </div>

      {error && <div className="rounded-xl border border-destructive/50 bg-destructive/10 p-4 text-sm font-semibold text-destructive">{error}</div>}

      <Card className="glass-panel rounded-2xl border-white/70">
        <CardHeader className="border-b border-white/50 pb-4">
          <CardTitle className="text-base font-bold text-foreground">Danh sách người dùng</CardTitle>
          <CardDescription className="text-xs text-muted-foreground">Lọc theo tên, email, vai trò hoặc trạng thái tài khoản.</CardDescription>
          <div className="mt-4 grid gap-3 lg:grid-cols-[1fr_180px_180px]">
            <div className="relative">
              <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
              <Input placeholder="Tìm theo tên hoặc email..." className="h-10 rounded-xl pl-9" value={search} onChange={(event) => setSearch(event.target.value)} />
            </div>
            <Select
              aria-label="Lọc theo vai trò"
              value={roleFilter}
              onChange={(event) => setRoleFilter(event.target.value)}
              options={[
                { label: 'Tất cả vai trò', value: '' },
                { label: 'Học viên', value: 'STUDENT' },
                { label: 'Creator', value: 'CREATOR' },
                { label: 'Admin', value: 'ADMIN' },
              ]}
            />
            <Select
              aria-label="Lọc theo trạng thái"
              value={statusFilter}
              onChange={(event) => setStatusFilter(event.target.value)}
              options={[
                { label: 'Tất cả trạng thái', value: '' },
                { label: 'Đang hoạt động', value: 'ACTIVE' },
                { label: 'Bị cấm', value: 'BANNED' },
                { label: 'Tạm khóa', value: 'SUSPENDED' },
              ]}
            />
          </div>
        </CardHeader>
        <CardContent className="pt-5">
          {loading ? (
            <LoadingState title="Đang tải danh sách người dùng..." />
          ) : users.length === 0 ? (
            <EmptyState
              icon={Users}
              title="Không tìm thấy người dùng"
              description="Không tìm thấy người dùng phù hợp với bộ lọc hiện tại."
            />
          ) : (
            <div className="overflow-x-auto rounded-xl border border-white/70">
              <Table>
                <TableHeader>
                  <TableRow className="border-b border-white/50 hover:bg-transparent">
                    <TableHead className="font-bold text-muted-foreground">Người dùng</TableHead>
                    <TableHead className="font-bold text-muted-foreground">Email</TableHead>
                    <TableHead className="font-bold text-muted-foreground">Vai trò</TableHead>
                    <TableHead className="font-bold text-muted-foreground">Trạng thái</TableHead>
                    <TableHead className="font-bold text-muted-foreground">Ngày tạo</TableHead>
                    <TableHead className="font-bold text-muted-foreground text-right">Hành động</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {users.map((user) => (
                    <TableRow key={user.id} className="border-b border-white/40 hover:bg-white/50">
                      <TableCell className="font-bold text-foreground">{user.name}</TableCell>
                      <TableCell className="text-xs text-muted-foreground">{user.email}</TableCell>
                      <TableCell><StatusBadge status={user.role} size="sm" /></TableCell>
                      <TableCell><StatusBadge status={user.status} size="sm" /></TableCell>
                      <TableCell className="text-xs text-muted-foreground">{new Date(user.createdAt).toLocaleDateString('vi-VN')}</TableCell>
                      <TableCell className="text-right">
                        <div className="flex flex-wrap items-center justify-end gap-2">
                          <div className="w-28 text-left">
                            <Select
                              aria-label={`Đổi vai trò cho ${user.name}`}
                              className="h-8 text-xs rounded-xl"
                              value={user.role}
                              onChange={(event) => (user.role === 'ADMIN' ? showCannotEditAdmin() : handleRoleChange(user.id, user.role, event.target.value))}
                              disabled={user.role === 'ADMIN' || actionLoading}
                              options={[
                                { label: 'Học viên', value: user.role === 'STUDENT' ? 'STUDENT' : 'LEARNER' },
                                ...((user.role === 'INSTRUCTOR' || user.role === 'CREATOR') ? [{ label: 'Creator', value: user.role === 'INSTRUCTOR' ? 'INSTRUCTOR' : 'CREATOR' }] : []),
                                { label: 'Admin', value: 'ADMIN' },
                              ]}
                            />
                          </div>
                          <Button
                            variant="outline"
                            size="sm"
                            className="rounded-xl gap-1 text-xs font-semibold bg-white/70 shadow-xs"
                            onClick={() => (user.role === 'ADMIN' ? showCannotEditAdmin() : openPasswordDialog({ id: user.id, email: user.email }))}
                            disabled={user.role === 'ADMIN' || actionLoading}
                          >
                            <KeyRound className="size-3.5" />
                            Đổi mật khẩu
                          </Button>
                          <Button
                            variant={user.status === 'ACTIVE' ? 'destructive' : 'default'}
                            size="sm"
                            className="rounded-xl text-xs font-bold shadow-xs"
                            onClick={() => (user.role === 'ADMIN' ? showCannotEditAdmin() : handleStatusToggle(user.id, user.status))}
                            disabled={user.role === 'ADMIN' || actionLoading}
                          >
                            {user.status === 'ACTIVE' ? 'Cấm' : 'Kích hoạt'}
                          </Button>
                        </div>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}

          {pagination && pagination.totalPages > 1 && (
            <div className="mt-6 flex items-center justify-between border-t border-white/50 pt-4">
              <p className="text-xs font-semibold text-muted-foreground">
                Trang {pagination.page} / {pagination.totalPages} ({pagination.total} kết quả)
              </p>
              <div className="flex gap-2">
                <Button variant="outline" size="sm" className="rounded-xl text-xs bg-white/70 shadow-xs" disabled={page <= 1} onClick={() => setPage((current) => current - 1)}>
                  <ChevronLeft className="size-4 mr-1" /> Trước
                </Button>
                <Button variant="outline" size="sm" className="rounded-xl text-xs bg-white/70 shadow-xs" disabled={page >= pagination.totalPages} onClick={() => setPage((current) => current + 1)}>
                  Sau <ChevronRight className="size-4 ml-1" />
                </Button>
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      <ConfirmDialog
        isOpen={confirmDialog.isOpen}
        onClose={() => setConfirmDialog((previous) => ({ ...previous, isOpen: false }))}
        onConfirm={confirmDialog.onConfirm}
        title={confirmDialog.title}
        message={confirmDialog.message}
        variant={confirmDialog.variant}
        confirmLabel={confirmDialog.confirmLabel}
        loading={actionLoading}
      />

      {passwordDialogOpen && passwordTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4 backdrop-blur-sm" onClick={() => (!passwordSaving ? setPasswordDialogOpen(false) : null)}>
          <div className="w-full max-w-md glass-panel rounded-2xl border-white/80 p-6 shadow-xl" onClick={(event) => event.stopPropagation()}>
            <div className="mb-4 flex items-start justify-between">
              <div className="flex items-center gap-3">
                <div className="flex size-10 items-center justify-center rounded-xl bg-primary/10 text-primary">
                  <KeyRound className="size-5" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-foreground">Đổi mật khẩu</h3>
                  <p className="text-xs text-muted-foreground">{passwordTarget.email}</p>
                </div>
              </div>
              <button onClick={() => (!passwordSaving ? setPasswordDialogOpen(false) : null)} className="rounded-lg p-1 text-muted-foreground hover:bg-white/60 hover:text-foreground" aria-label="Đóng">
                <X className="size-4" />
              </button>
            </div>

            <div className="space-y-3">
              <div>
                <label htmlFor="admin-new-password" className="mb-1 block text-xs font-bold uppercase tracking-wider text-muted-foreground">Mật khẩu mới</label>
                <Input id="admin-new-password" type="password" value={newPassword} onChange={(event) => setNewPassword(event.target.value)} placeholder="Tối thiểu 8 ký tự" className="rounded-xl" />
              </div>
              <div>
                <label htmlFor="admin-confirm-password" className="mb-1 block text-xs font-bold uppercase tracking-wider text-muted-foreground">Xác nhận mật khẩu</label>
                <Input id="admin-confirm-password" type="password" value={confirmPassword} onChange={(event) => setConfirmPassword(event.target.value)} placeholder="Nhập lại mật khẩu" className="rounded-xl" />
              </div>
              {passwordError && <p className="text-sm font-semibold text-destructive">{passwordError}</p>}
            </div>

            <div className="mt-6 flex justify-end gap-3">
              <Button variant="outline" className="rounded-xl font-bold bg-white/70 shadow-xs" onClick={() => setPasswordDialogOpen(false)} disabled={passwordSaving}>Hủy</Button>
              <Button className="rounded-xl font-bold shadow-xs" onClick={submitPasswordChange} disabled={passwordSaving}>{passwordSaving ? 'Đang lưu...' : 'Lưu'}</Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
