'use client';

import { ChevronLeft, ChevronRight, KeyRound, Search, Users } from 'lucide-react';
import type { AdminUserDto, PaginationDto } from '@/app/actions/admin/types';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { SoftSelect } from '@/components/ui/soft-select';
import { EmptyState, LoadingState } from '@/components/ui/empty-state';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { StatusBadge } from '@/components/ui/status-badge';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { DEFAULT_ADMIN_TIME_ZONE } from '@/lib/admin-time';

interface AdminUsersTableProps {
  users: AdminUserDto[];
  pagination: PaginationDto | null;
  loading: boolean;
  error: string;
  search: string;
  roleFilter: string;
  statusFilter: string;
  actionLoading: boolean;
  onSearch: (value: string) => void;
  onRole: (value: string) => void;
  onStatus: (value: string) => void;
  onPage: (value: number) => void;
  onRetry: () => void;
  onPassword: (user: AdminUserDto) => void;
  onToggleStatus: (user: AdminUserDto) => void;
}

const CREATED_DATE = new Intl.DateTimeFormat('vi-VN', { timeZone: DEFAULT_ADMIN_TIME_ZONE });

function userInitials(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  return `${words[0]?.[0] ?? '?'}${words.length > 1 ? words.at(-1)?.[0] ?? '' : ''}`.toLocaleUpperCase('vi-VN');
}

export function AdminUsersTable({ users, pagination, loading, error, search, roleFilter, statusFilter, actionLoading, onSearch, onRole, onStatus, onPage, onRetry, onPassword, onToggleStatus }: AdminUsersTableProps) {
  return (
    <Card className="min-w-0 rounded-2xl border-white/80 bg-card/85 shadow-sm">
      <CardHeader className="gap-4 border-b border-border/60 p-5">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div><CardTitle className="text-sm font-bold">Danh sách người dùng</CardTitle><p className="mt-1 text-xs text-muted-foreground">Lọc theo thời gian, tên, email, vai trò và trạng thái tài khoản.</p></div>
          {!loading && !error && pagination && <p className="text-xs text-muted-foreground">{pagination.total.toLocaleString('vi-VN')} tài khoản phù hợp</p>}
        </div>
        <div className="grid gap-3 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,0.8fr)_minmax(0,0.8fr)]">
          <div className="relative min-w-0">
            <Search aria-hidden="true" className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input aria-label="Tìm người dùng theo tên hoặc email" placeholder="Tìm theo tên hoặc email..." className="h-10 rounded-xl bg-muted/40 pl-9" value={search} onChange={(event) => onSearch(event.target.value)} />
          </div>
          <SoftSelect aria-label="Lọc theo vai trò" size="sm" value={roleFilter} onValueChange={onRole} options={[{ label: 'Tất cả vai trò', value: '' }, { label: 'Học viên', value: 'STUDENT' }, { label: 'Creator', value: 'CREATOR' }, { label: 'Admin', value: 'ADMIN' }]} />
          <SoftSelect aria-label="Lọc theo trạng thái" size="sm" value={statusFilter} onValueChange={onStatus} options={[{ label: 'Tất cả trạng thái', value: '' }, { label: 'Đang hoạt động', value: 'ACTIVE' }, { label: 'Bị cấm', value: 'BANNED' }, { label: 'Tạm khóa', value: 'SUSPENDED' }]} />
        </div>
      </CardHeader>
      <CardContent className="min-w-0 p-0">
        {loading ? <LoadingState title="Đang tải danh sách người dùng..." /> : error ? <div role="alert" className="m-5 flex flex-wrap items-center justify-between gap-3 rounded-xl bg-destructive/10 p-4 text-sm text-destructive"><p>{error}</p><Button variant="outline" size="sm" onClick={onRetry}>Thử lại</Button></div> : users.length === 0 ? <EmptyState icon={Users} title="Không tìm thấy người dùng" description="Không có tài khoản phù hợp với bộ lọc hiện tại." /> : (
          <div className="min-w-0 [&>div]:rounded-none [&>div]:border-0 [&>div]:bg-transparent [&>div]:shadow-none [&>div]:backdrop-blur-none">
            <Table className="min-w-[860px]" aria-label="Danh sách tài khoản theo bộ lọc">
              <TableHeader><TableRow className="hover:bg-transparent"><TableHead className="text-xs normal-case tracking-normal">Người dùng</TableHead><TableHead className="text-xs normal-case tracking-normal">Email</TableHead><TableHead className="text-xs normal-case tracking-normal">Vai trò</TableHead><TableHead className="text-xs normal-case tracking-normal">Trạng thái</TableHead><TableHead className="text-xs normal-case tracking-normal">Ngày tạo</TableHead><TableHead className="text-right text-xs normal-case tracking-normal">Hành động</TableHead></TableRow></TableHeader>
              <TableBody>{users.map((user) => {
                const name = user.name || user.fullName || user.username || user.email.split('@')[0];
                const avatar = user.role === 'CREATOR' ? 'bg-primary/10 text-primary' : user.role === 'ADMIN' ? 'bg-success/10 text-foreground' : 'bg-info/10 text-foreground';
                return <TableRow key={user.id} className="hover:bg-primary/[0.03]">
                  <TableCell className="min-w-44 py-3"><div className="flex items-center gap-3"><span aria-hidden="true" className={`flex size-9 shrink-0 items-center justify-center rounded-xl text-xs font-bold ${avatar}`}>{userInitials(name)}</span><div className="min-w-0"><p className="max-w-56 break-words text-xs font-semibold">{name}</p><p className="mt-0.5 text-xs text-muted-foreground" title={user.id}>ID: {user.id.length > 8 ? '…' : ''}{user.id.slice(-8)}</p></div></div></TableCell>
                  <TableCell className="max-w-60 break-all py-3 text-xs text-muted-foreground">{user.email}</TableCell>
                  <TableCell className="py-3"><StatusBadge status={user.role} size="sm" className="whitespace-nowrap text-xs normal-case tracking-normal" /></TableCell>
                  <TableCell className="py-3"><StatusBadge status={user.status} size="sm" className="whitespace-nowrap text-xs normal-case tracking-normal" /></TableCell>
                  <TableCell className="whitespace-nowrap py-3 text-xs text-muted-foreground">{CREATED_DATE.format(new Date(user.createdAt))}</TableCell>
                  <TableCell className="py-3 text-right"><div className="flex items-center justify-end gap-2 whitespace-nowrap"><Button variant="outline" size="sm" className="gap-1 rounded-lg text-xs" onClick={() => onPassword(user)} disabled={user.role === 'ADMIN' || actionLoading}><KeyRound aria-hidden="true" className="size-3.5" />Đổi mật khẩu</Button><Button variant={user.status === 'ACTIVE' ? 'destructive' : 'default'} size="sm" className={`rounded-lg text-xs ${user.status === 'ACTIVE' ? 'bg-[color-mix(in_srgb,hsl(var(--destructive))_85%,black)] hover:bg-[color-mix(in_srgb,hsl(var(--destructive))_75%,black)]' : ''}`} onClick={() => onToggleStatus(user)} disabled={user.role === 'ADMIN' || actionLoading}>{user.status === 'ACTIVE' ? 'Cấm' : 'Kích hoạt'}</Button></div></TableCell>
                </TableRow>;
              })}</TableBody>
            </Table>
          </div>
        )}
        {pagination && !loading && !error && <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border/60 px-5 py-4"><p className="text-xs text-muted-foreground">Trang {pagination.page} / {Math.max(1, pagination.totalPages)} · {pagination.total.toLocaleString('vi-VN')} kết quả</p><div className="flex items-center gap-2"><Button variant="outline" size="sm" disabled={pagination.page <= 1} onClick={() => onPage(pagination.page - 1)}><ChevronLeft aria-hidden="true" className="size-4" />Trước</Button><span className="min-w-8 text-center text-xs font-semibold tabular-nums text-primary" aria-label={`Trang hiện tại ${pagination.page}`}>{pagination.page}</span><Button variant="outline" size="sm" disabled={pagination.page >= pagination.totalPages} onClick={() => onPage(pagination.page + 1)}>Sau<ChevronRight aria-hidden="true" className="size-4" /></Button></div></div>}
      </CardContent>
    </Card>
  );
}
