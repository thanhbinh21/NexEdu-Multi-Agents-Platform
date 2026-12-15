'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { BarChart3, Download, RefreshCw, ShieldCheck, Users } from 'lucide-react';
import { PageHeader } from '@/components/ui/page-header';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { ConfirmDialog, Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { StatusBadge } from '@/components/ui/status-badge';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { toast } from '@/components/ui/toast';
import { AdminTimeFilter } from '@/components/admin/AdminTimeFilter';
import { AdminTimeSeriesChart } from '@/components/admin/AdminTimeSeriesChart';
import { AdminDataState, AdminMetricCard } from '@/components/admin/admin-primitives';
import { AdminReauthDialog } from '@/components/admin/AdminReauthDialog';
import { AdminUserDetailDrawer } from '@/components/admin/AdminUserDetailDrawer';
import { AdminUsersSummary } from '@/components/admin/admin-users-summary';
import { AdminUsersTable } from '@/components/admin/admin-users-table';
import { newPasswordSchema, PASSWORD_POLICY_HELP_TEXT } from '@/lib/schemas/auth.schema';
import {
  exportAdminUsersAction,
  getAdminUsers,
  getAdminUserStats,
  getMyAdminGrantsAction,
  updateAdminUserPassword,
  updateAdminUserStatus,
} from '@/app/actions/admin/users';
import type { AdminUserDto, AdminUserStatsDto, PaginationDto } from '@/app/actions/admin/types';
import type { AdminUserAnalyticsDto } from '@/app/actions/admin/users';
import { resolveAdminUserRouteState } from '@/lib/admin-navigation';
import {
  getDefaultAdminTimeFilter,
  parseAdminTimeFilter,
  resolveAdminTimeRange,
  serializeAdminTimeFilter,
  type AdminTimeFilterValue,
} from '@/lib/admin-time';

const CAPABILITY_MATRIX = [
  { capability: 'people.read / people.manage / people.export', owner: 'auth-service', guard: 'AdminGuard + CapabilityGrant + Reauth', scope: 'Tra cứu tài khoản, khóa/mở khóa, đặt lại MK (reauth+reason), xuất CSV' },
  { capability: 'creator.review', owner: 'auth-service', guard: 'AdminGuard + CreatorApplication', scope: 'Duyệt / từ chối hồ sơ Creator và quản lý whitelist email' },
  { capability: 'catalog.edit / review / publish', owner: 'catalog-service', guard: 'AdminGuard + CAS revision + dual reviewer', scope: 'Biên tập Roadmap/Item JSON, duyệt mapping và xuất bản' },
  { capability: 'learning.read', owner: 'learning-service', guard: 'AdminGuard + minimized projection', scope: 'Thống kê học tập, ghi danh, chứng chỉ và kiểm duyệt Q&A' },
  { capability: 'finance.read / payout.approve / payout.settle / bank.reveal', owner: 'payment-service', guard: 'AdminGuard + Dual-Control + Reauth', scope: 'Đối soát và lộ trình rút tiền tách người duyệt & chi' },
  { capability: 'config.manage / config.approve', owner: 'auth & payment', guard: 'AdminGuard + Proposal Dual-Control', scope: 'Feature flags và chính sách thương mại tách người đề xuất / duyệt' },
];

export default function AdminUsersPage() {
  const searchParams = useSearchParams();
  const routeQuery = searchParams.toString();
  const [activeTab, setActiveTab] = useState<'list' | 'roles'>('list');
  const [showChart, setShowChart] = useState(false);
  const [myCapabilities, setMyCapabilities] = useState<string[]>([]);

  const [roleStats, setRoleStats] = useState<AdminUserStatsDto | null>(null);
  const [adminAccounts, setAdminAccounts] = useState<AdminUserDto[]>([]);
  const [rolesLoading, setRolesLoading] = useState(false);
  const [rolesError, setRolesError] = useState<string | null>(null);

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

  const [drawerUserId, setDrawerUserId] = useState<string | null>(null);
  const [exportOpen, setExportOpen] = useState(false);
  const [exportIncludeEmail, setExportIncludeEmail] = useState(false);
  const [exportReauthOpen, setExportReauthOpen] = useState(false);
  const [exporting, setExporting] = useState(false);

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
  const [passwordReauthOpen, setPasswordReauthOpen] = useState(false);

  const routeSearch = useRef<string | null>(null);
  const requestSequence = useRef(0);
  const timeRange = useMemo(() => resolveAdminTimeRange(timeFilter), [timeFilter]);
  const chartData = useMemo(
    () =>
      (analytics?.registrations ?? []).map((bucket) => ({
        bucketKey: bucket.bucketKey,
        values: { students: bucket.students, creators: bucket.creators, admins: bucket.admins },
      })),
    [analytics],
  );

  const canManagePeople = myCapabilities.includes('people.manage');
  const canExportUsers = myCapabilities.includes('people.export_pii') || myCapabilities.includes('people.read');

  useEffect(() => {
    void getMyAdminGrantsAction().then((res) => {
      if (res.success && res.data?.capabilities) {
        setMyCapabilities(res.data.capabilities);
      }
    });
  }, []);

  useEffect(() => {
    const params = new URLSearchParams(routeQuery);
    const routeState = resolveAdminUserRouteState(params);
    setTimeFilter(parseAdminTimeFilter(params));
    setActiveTab(routeState.tab);
    if (routeSearch.current !== routeState.search) {
      routeSearch.current = routeState.search;
      setSearch(routeState.search);
      setRoleFilter('');
      setStatusFilter('');
      setPage(1);
    }
    setTimeFilterReady(true);
  }, [routeQuery]);

  const fetchUsers = useCallback(async () => {
    if (!timeFilterReady) return;
    const sequence = ++requestSequence.current;
    setLoading(true);
    setError('');
    try {
      const result = await getAdminUsers({
        page,
        limit: 20,
        search: search || undefined,
        role: roleFilter || undefined,
        status: statusFilter || undefined,
        from: timeRange.from,
        to: timeRange.to,
        interval: timeRange.interval,
      });
      if (sequence !== requestSequence.current) return;
      if (!result.success || !result.data) {
        setError(result.message || 'Không thể tải danh sách tài khoản.');
      } else {
        setUsers(result.data.users ?? []);
        setPagination(result.data.pagination ?? null);
        setAnalytics(result.data.analytics ?? null);
        setAnalyticsError(result.data.analytics ? '' : 'Chưa có thống kê đăng ký.');
      }
    } finally {
      if (sequence === requestSequence.current) setLoading(false);
    }
  }, [page, roleFilter, search, statusFilter, timeFilterReady, timeRange.from, timeRange.interval, timeRange.to]);

  useEffect(() => {
    void fetchUsers();
  }, [fetchUsers]);

  const loadRoleSummary = useCallback(async () => {
    setRolesLoading(true);
    setRolesError(null);
    const [statsRes, adminsRes] = await Promise.all([
      getAdminUserStats(),
      getAdminUsers({ role: 'ADMIN', page: 1, limit: 20 }),
    ]);
    if (!statsRes.success || !statsRes.data) {
      setRolesError(statsRes.message || 'Không thể tải thống kê vai trò.');
    } else {
      setRoleStats(statsRes.data);
    }
    setAdminAccounts(adminsRes.success && adminsRes.data ? adminsRes.data.users : []);
    setRolesLoading(false);
  }, []);

  useEffect(() => {
    if (activeTab === 'roles') void loadRoleSummary();
  }, [activeTab, loadRoleSummary]);

  function downloadCsv(filename: string, csv: string) {
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    link.click();
    URL.revokeObjectURL(url);
  }

  async function runOwnerExport(reauthToken?: string, reason?: string) {
    setExporting(true);
    const res = await exportAdminUsersAction({
      role: roleFilter || undefined,
      status: statusFilter || undefined,
      search: search || undefined,
      includeEmail: exportIncludeEmail,
      reauthToken,
      reason,
    });
    setExporting(false);
    if (!res.success || !res.data) {
      toast('error', 'Không thể xuất danh sách tài khoản', res.message || 'Vui lòng thử lại.');
      return false;
    }
    downloadCsv(res.data.filename, res.data.csv);
    toast('success', `Đã xuất ${res.data.rowCount} tài khoản${res.data.truncated ? ' (giới hạn 5.000)' : ''}`);
    setExportOpen(false);
    return true;
  }

  function handleToggleStatus(user: AdminUserDto) {
    if (!canManagePeople || user.role === 'ADMIN') return;
    const isLock = user.status === 'ACTIVE';
    setConfirmDialog({
      isOpen: true,
      title: isLock ? 'Khóa tài khoản' : 'Mở khóa tài khoản',
      message: `Xác nhận ${isLock ? 'khóa' : 'mở khóa'} tài khoản ${user.email}?`,
      variant: isLock ? 'danger' : 'default',
      confirmLabel: isLock ? 'Khóa tài khoản' : 'Mở khóa',
      onConfirm: async () => {
        setActionLoading(true);
        const res = await updateAdminUserStatus(user.id, isLock ? 'SUSPENDED' : 'ACTIVE');
        setActionLoading(false);
        if (!res.success) {
          toast('error', 'Không cập nhật được trạng thái', res.message);
          return false;
        }
        toast('success', isLock ? 'Đã khóa tài khoản.' : 'Đã mở khóa tài khoản.');
        void fetchUsers();
        return true;
      },
    });
  }

  return (
    <div className="min-w-0 space-y-5 pb-4">
      <PageHeader
        title="Người dùng & Quyền"
        description="Quản lý danh sách tài khoản, khóa/mở khóa, đặt lại mật khẩu và gửi thông báo trực tiếp."
        variant="workspace"
        className="py-1 md:py-2"
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {activeTab === 'list' && (
              <>
                <Button type="button" variant="outline" size="sm" onClick={() => setShowChart((v) => !v)}>
                  <BarChart3 className="mr-1.5 size-3.5" aria-hidden="true" />
                  {showChart ? 'Ẩn biểu đồ ĐK' : 'Biểu đồ đăng ký'}
                </Button>
                {canExportUsers && (
                  <Button type="button" variant="outline" size="sm" onClick={() => setExportOpen(true)}>
                    <Download className="mr-1.5 size-3.5" aria-hidden="true" />
                    Xuất CSV
                  </Button>
                )}
              </>
            )}
          </div>
        }
      />

      <div className="flex w-fit gap-1 rounded-xl border border-white/80 bg-card/85 p-1 shadow-xs">
        <button
          type="button"
          onClick={() => setActiveTab('list')}
          className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold ${
            activeTab === 'list' ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:text-foreground'
          }`}
        >
          <Users className="size-3.5" aria-hidden="true" />
          Danh sách tài khoản
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('roles')}
          className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold ${
            activeTab === 'roles' ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:text-foreground'
          }`}
        >
          <ShieldCheck className="size-3.5" aria-hidden="true" />
          Vai trò & Ma trận quyền
        </button>
      </div>

      {activeTab === 'list' ? (
        <div className="space-y-4">
          <AdminTimeFilter
            value={timeFilter}
            onApply={(next) => {
              setTimeFilter(next);
              setPage(1);
              if (typeof window !== 'undefined') {
                const params = serializeAdminTimeFilter(next, window.location.search);
                window.history.replaceState(null, '', `/admin/users?${params.toString()}`);
              }
            }}
            onReset={() => {
              const def = getDefaultAdminTimeFilter();
              setTimeFilter(def);
              setPage(1);
              if (typeof window !== 'undefined') {
                const params = serializeAdminTimeFilter(def, window.location.search);
                window.history.replaceState(null, '', `/admin/users?${params.toString()}`);
              }
            }}
          />

          <AdminUsersSummary
            total={pagination?.total ?? undefined}
            analytics={analytics}
            loading={loading}
          />

          {showChart && (
            <AdminTimeSeriesChart
              title="Xu hướng đăng ký mới"
              description="Theo bộ lọc ngày đăng ký hiện tại"
              buckets={timeRange.buckets}
              data={chartData}
              series={[
                { key: 'students', label: 'Học viên', colorToken: 'info' },
                { key: 'creators', label: 'Creator', colorToken: 'primary' },
                { key: 'admins', label: 'Admin', colorToken: 'success' },
              ]}
            />
          )}

          <AdminUsersTable
            users={users}
            pagination={pagination}
            loading={loading}
            error={error}
            search={search}
            roleFilter={roleFilter}
            statusFilter={statusFilter}
            actionLoading={actionLoading}
            canManagePeople={canManagePeople}
            onSearch={(val) => {
              setSearch(val);
              setPage(1);
            }}
            onRole={(val) => {
              setRoleFilter(val);
              setPage(1);
            }}
            onStatus={(val) => {
              setStatusFilter(val);
              setPage(1);
            }}
            onPage={setPage}
            onRetry={() => void fetchUsers()}
            onOpenDetail={(u) => setDrawerUserId(u.id)}
            onPassword={(u) => {
              setPasswordTarget({ id: u.id, email: u.email });
              setNewPassword('');
              setConfirmPassword('');
              setPasswordError(null);
              setPasswordDialogOpen(true);
            }}
            onToggleStatus={handleToggleStatus}
          />
        </div>
      ) : (
        <AdminDataState loading={rolesLoading} error={rolesError} onRetry={() => void loadRoleSummary()}>
          <div className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <AdminMetricCard label="Tổng tài khoản" value={roleStats?.totalUsers} />
              <AdminMetricCard label="Học viên" value={roleStats?.studentCount} />
              <AdminMetricCard label="Creator" value={roleStats?.instructorCount} />
              <AdminMetricCard label="Admin chính" value={roleStats?.adminCount} />
            </div>

            <Card className="rounded-2xl border-white/80 bg-card/90 shadow-xs">
              <CardHeader className="flex flex-row items-center justify-between">
                <CardTitle className="text-sm font-bold">Tài khoản Admin chính ({adminAccounts.length})</CardTitle>
                <Button size="sm" variant="outline" onClick={() => void loadRoleSummary()}>
                  <RefreshCw className="mr-1.5 size-3.5" aria-hidden="true" />
                  Làm mới
                </Button>
              </CardHeader>
              <CardContent className="p-0">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Tên hiển thị</TableHead>
                      <TableHead>Gmail đăng nhập</TableHead>
                      <TableHead>Trạng thái</TableHead>
                      <TableHead className="text-right">Quyền hạn</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {adminAccounts.map((acc) => (
                      <TableRow key={acc.id}>
                        <TableCell className="font-semibold">{acc.name || acc.fullName || acc.email}</TableCell>
                        <TableCell className="text-xs text-muted-foreground">{acc.email.replace(/^(.{1,2})[^@]*(@.*)$/, '$1***$2')}</TableCell>
                        <TableCell>
                          <StatusBadge status={acc.status} size="sm" />
                        </TableCell>
                        <TableCell className="text-right">
                          <Button size="sm" variant="outline" onClick={() => setDrawerUserId(acc.id)}>
                            Xem quyền & phiên
                          </Button>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </CardContent>
            </Card>

            <Card className="rounded-2xl border-white/80 bg-card/90 shadow-xs">
              <CardHeader>
                <CardTitle className="text-sm font-bold">Ma trận Capability & Ranh giới Owner</CardTitle>
              </CardHeader>
              <CardContent className="p-0">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Capability</TableHead>
                      <TableHead>Owner Service</TableHead>
                      <TableHead>Kiểm soát</TableHead>
                      <TableHead>Phạm vi</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {CAPABILITY_MATRIX.map((row) => (
                      <TableRow key={row.capability}>
                        <TableCell className="font-mono text-xs font-semibold">{row.capability}</TableCell>
                        <TableCell className="text-xs">{row.owner}</TableCell>
                        <TableCell className="text-xs">{row.guard}</TableCell>
                        <TableCell className="text-xs text-muted-foreground">{row.scope}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </CardContent>
            </Card>
          </div>
        </AdminDataState>
      )}

      <AdminUserDetailDrawer
        userId={drawerUserId}
        open={Boolean(drawerUserId)}
        onOpenChange={(open) => {
          if (!open) setDrawerUserId(null);
        }}
        myCapabilities={myCapabilities}
        onUpdated={() => void fetchUsers()}
      />

      <ConfirmDialog
        isOpen={confirmDialog.isOpen}
        onClose={() => setConfirmDialog((p) => ({ ...p, isOpen: false }))}
        onConfirm={confirmDialog.onConfirm}
        title={confirmDialog.title}
        message={confirmDialog.message}
        variant={confirmDialog.variant}
        confirmLabel={confirmDialog.confirmLabel}
        loading={actionLoading}
      />

      {/* Export Dialog */}
      <Dialog open={exportOpen} onOpenChange={setExportOpen} contentClassName="max-w-md">
        <DialogContent className="p-6">
          <DialogHeader>
            <DialogTitle className="text-base font-bold">Xuất danh sách tài khoản (CSV)</DialogTitle>
          </DialogHeader>
          <div className="mt-4 space-y-3 text-xs">
            <p className="text-muted-foreground">
              Xuất tối đa 5.000 bản ghi theo bộ lọc hiện tại trực tiếp từ auth-service với kiểm soát chống CSV formula injection.
            </p>
            <Checkbox
              label="Bao gồm Email đầy đủ (bắt buộc xác thực lại mật khẩu Admin)"
              checked={exportIncludeEmail}
              onChange={(e) => setExportIncludeEmail(e.target.checked)}
            />
          </div>
          <DialogFooter className="mt-4 gap-2">
            <Button type="button" variant="outline" onClick={() => setExportOpen(false)}>
              Hủy
            </Button>
            <Button
              type="button"
              disabled={exporting}
              onClick={() => {
                if (exportIncludeEmail) {
                  setExportReauthOpen(true);
                } else {
                  void runOwnerExport();
                }
              }}
            >
              {exporting ? 'Đang xuất...' : 'Tải file CSV'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <AdminReauthDialog
        open={exportReauthOpen}
        onOpenChange={setExportReauthOpen}
        actionTitle="Xác thực xuất CSV có Email"
        operation="USER_EXPORT_PII"
        targetId="users-export"
        payload={{
          role: roleFilter || null,
          status: statusFilter || null,
          search: search || null,
          includeEmail: true,
        }}
        requireReason
        confirmLabel="Xác nhận xuất CSV"
        onVerified={async ({ reauthToken, reason }) => runOwnerExport(reauthToken, reason)}
      />

      {/* Password Step 1 -> opens AdminReauthDialog */}
      <Dialog open={passwordDialogOpen} onOpenChange={setPasswordDialogOpen} contentClassName="max-w-md">
        <DialogContent className="p-6">
          <DialogHeader>
            <DialogTitle className="text-base font-bold">
              Đặt lại mật khẩu · {passwordTarget?.email}
            </DialogTitle>
          </DialogHeader>
          <div className="mt-4 space-y-3 text-xs">
            <p className="text-muted-foreground">{PASSWORD_POLICY_HELP_TEXT}</p>
            <Input
              type="password"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              placeholder="Mật khẩu mới"
            />
            <Input
              type="password"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              placeholder="Xác nhận mật khẩu mới"
            />
            {passwordError && <p className="text-destructive">{passwordError}</p>}
          </div>
          <DialogFooter className="mt-4 gap-2">
            <Button type="button" variant="outline" onClick={() => setPasswordDialogOpen(false)}>
              Hủy
            </Button>
            <Button
              type="button"
              onClick={() => {
                const parsed = newPasswordSchema.safeParse(newPassword);
                if (!parsed.success) {
                  setPasswordError(parsed.error.issues[0]?.message || PASSWORD_POLICY_HELP_TEXT);
                  return;
                }
                if (newPassword !== confirmPassword) {
                  setPasswordError('Mật khẩu xác nhận không khớp.');
                  return;
                }
                setPasswordError(null);
                setPasswordReauthOpen(true);
              }}
            >
              Tiếp tục xác thực Admin
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <AdminReauthDialog
        open={passwordReauthOpen}
        onOpenChange={setPasswordReauthOpen}
        actionTitle="Xác nhận đặt lại mật khẩu"
        operation="USER_PASSWORD_RESET"
        targetId={passwordTarget?.id ?? ''}
        getPayload={({ reason }) => ({ userId: passwordTarget?.id ?? '', reason })}
        requireReason
        confirmLabel="Đặt lại mật khẩu"
        onVerified={async ({ reauthToken, reason }) => {
          if (!passwordTarget) return false;
          const res = await updateAdminUserPassword(passwordTarget.id, {
            password: newPassword,
            reason,
            reauthToken,
          });
          if (!res.success) {
            toast('error', 'Không thể đặt lại mật khẩu', res.message);
            return false;
          }
          toast('success', 'Đã đặt lại mật khẩu và ghi nhận kiểm toán.');
          setPasswordDialogOpen(false);
          setNewPassword('');
          setConfirmPassword('');
          return true;
        }}
      />
    </div>
  );
}
