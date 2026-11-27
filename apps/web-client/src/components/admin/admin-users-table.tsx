'use client';

import Link from 'next/link';
import { ChevronLeft, ChevronRight, KeyRound, Search, SlidersHorizontal, Users } from 'lucide-react';
import type { AdminUserDto, PaginationDto } from '@/app/actions/admin/types';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { SoftSelect } from '@/components/ui/soft-select';
import { EmptyState, LoadingState } from '@/components/ui/empty-state';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { StatusBadge } from '@/components/ui/status-badge';
import { UserAvatar } from '@/components/ui/user-avatar';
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
  canManagePeople?: boolean;
  onSearch: (value: string) => void;
  onRole: (value: string) => void;
  onStatus: (value: string) => void;
  onPage: (value: number) => void;
  onRetry: () => void;
  onOpenDetail?: (user: AdminUserDto) => void;
  onPassword: (user: AdminUserDto) => void;
  onToggleStatus: (user: AdminUserDto) => void;
}

const CREATED_DATE = new Intl.DateTimeFormat('vi-VN', { timeZone: DEFAULT_ADMIN_TIME_ZONE });

function maskEmail(email: string): string {
  const parts = email.split('@');
  if (parts.length !== 2) return email;
  const [local, domain] = parts;
  if (local.length <= 2) return `${local[0] ?? '*'}***@${domain}`;
  return `${local.slice(0, 2)}***@${domain}`;
}

function userInitials(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  return `${words[0]?.[0] ?? '?'}${words.length > 1 ? words.at(-1)?.[0] ?? '' : ''}`.toLocaleUpperCase('vi-VN');
}

export function AdminUsersTable({
  users,
  pagination,
  loading,
  error,
  search,
  roleFilter,
  statusFilter,
  actionLoading,
  canManagePeople = true,
  onSearch,
  onRole,
  onStatus,
  onPage,
  onRetry,
  onOpenDetail,
  onPassword,
  onToggleStatus,
}: AdminUsersTableProps) {
  return (
    <Card className="min-w-0 rounded-2xl border-white/80 bg-card/85 shadow-sm">
      <CardHeader className="gap-4 border-b border-border/60 p-5">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <CardTitle className="text-sm font-bold">Danh sách tài khoản</CardTitle>
            <p className="mt-1 text-xs text-muted-foreground">
              Tìm kiếm theo tên, username, email hoặc lọc theo vai trò, trạng thái và ngày đăng ký.
            </p>
          </div>
          {!loading && !error && pagination && (
            <p className="text-xs text-muted-foreground">{pagination.total.toLocaleString('vi-VN')} tài khoản</p>
          )}
        </div>
        <div className="grid gap-3 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,0.8fr)_minmax(0,0.8fr)]">
          <div className="relative min-w-0">
            <Search aria-hidden="true" className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              aria-label="Tìm người dùng theo tên hoặc email"
              placeholder="Tìm theo tên, username hoặc email..."
              className="h-10 rounded-xl bg-muted/40 pl-9"
              value={search}
              onChange={(event) => onSearch(event.target.value)}
            />
          </div>
          <SoftSelect
            aria-label="Lọc theo vai trò"
            size="sm"
            value={roleFilter}
            onValueChange={onRole}
            options={[
              { label: 'Tất cả vai trò', value: '' },
              { label: 'Học viên', value: 'STUDENT' },
              { label: 'Creator', value: 'CREATOR' },
              { label: 'Admin', value: 'ADMIN' },
            ]}
          />
          <SoftSelect
            aria-label="Lọc theo trạng thái"
            size="sm"
            value={statusFilter}
            onValueChange={onStatus}
            options={[
              { label: 'Tất cả trạng thái', value: '' },
              { label: 'Đang hoạt động', value: 'ACTIVE' },
              { label: 'Bị cấm', value: 'BANNED' },
              { label: 'Tạm khóa', value: 'SUSPENDED' },
            ]}
          />
        </div>
      </CardHeader>
      <CardContent className="min-w-0 p-0">
        {loading ? (
          <LoadingState title="Đang tải danh sách tài khoản..." />
        ) : error ? (
          <div role="alert" className="m-5 flex flex-wrap items-center justify-between gap-3 rounded-xl bg-destructive/10 p-4 text-sm text-destructive">
            <p>{error}</p>
            <Button variant="outline" size="sm" onClick={onRetry}>
              Thử lại
            </Button>
          </div>
        ) : users.length === 0 ? (
          <EmptyState icon={Users} title="Không tìm thấy tài khoản" description="Không có tài khoản phù hợp với bộ lọc hiện tại." />
        ) : (
          <div className="min-w-0 [&>div]:rounded-none [&>div]:border-0 [&>div]:bg-transparent [&>div]:shadow-none [&>div]:backdrop-blur-none">
            <Table className="min-w-[820px]" aria-label="Danh sách tài khoản theo bộ lọc">
              <TableHeader>
                <TableRow className="hover:bg-transparent">
                  <TableHead className="text-xs normal-case tracking-normal">Người dùng</TableHead>
                  <TableHead className="text-xs normal-case tracking-normal">Email</TableHead>
                  <TableHead className="text-xs normal-case tracking-normal">Vai trò</TableHead>
                  <TableHead className="text-xs normal-case tracking-normal">Trạng thái</TableHead>
                  <TableHead className="text-xs normal-case tracking-normal">Ngày đăng ký</TableHead>
                  <TableHead className="text-right text-xs normal-case tracking-normal">Thao tác</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {users.map((user) => {
                  const name = user.name || user.fullName || user.username || user.email.split('@')[0];
                  const avatar =
                    user.role === 'CREATOR'
                      ? 'bg-primary/10 text-primary'
                      : user.role === 'ADMIN'
                        ? 'bg-success/10 text-foreground'
                        : 'bg-info/10 text-foreground';
                  return (
                    <TableRow key={user.id} className="hover:bg-primary/[0.03]">
                      <TableCell className="min-w-44 py-3">
                        <Link
                          href={`/admin/users/${user.id}`}
                          className="group flex items-center gap-3 rounded-lg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                        >
                          <UserAvatar src={'avatar' in user && typeof user.avatar === 'string' ? user.avatar : null} alt={name} size="md" />
                          <div className="min-w-0">
                            <p className="max-w-56 break-words text-xs font-semibold text-foreground group-hover:text-primary group-hover:underline">
                              {name}
                            </p>
                            <p className="mt-0.5 text-xs text-muted-foreground" title={user.id}>
                              {user.username ? `@${user.username} · ` : ''}
                              {user.id.slice(-8)}
                            </p>
                          </div>
                        </Link>
                      </TableCell>
                      <TableCell className="max-w-60 break-all py-3 text-xs text-muted-foreground">{maskEmail(user.email)}</TableCell>
                      <TableCell className="py-3">
                        <StatusBadge status={user.role} size="sm" className="whitespace-nowrap text-xs normal-case tracking-normal" />
                      </TableCell>
                      <TableCell className="py-3">
                        <StatusBadge status={user.status} size="sm" className="whitespace-nowrap text-xs normal-case tracking-normal" />
                      </TableCell>
                      <TableCell className="whitespace-nowrap py-3 text-xs text-muted-foreground">
                        {CREATED_DATE.format(new Date(user.createdAt))}
                      </TableCell>
                      <TableCell className="py-3 text-right">
                        <div className="flex items-center justify-end gap-2 whitespace-nowrap">
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            className="gap-1 rounded-lg text-xs"
                            onClick={() => (onOpenDetail ? onOpenDetail(user) : undefined)}
                          >
                            <SlidersHorizontal className="size-3.5" aria-hidden="true" />
                            Quản lý
                          </Button>
                          {canManagePeople && user.role !== 'ADMIN' && (
                            <>
                              <Button
                                variant="outline"
                                size="sm"
                                className="gap-1 rounded-lg text-xs"
                                onClick={() => onPassword(user)}
                                disabled={actionLoading}
                              >
                                <KeyRound aria-hidden="true" className="size-3.5" />
                                Đặt lại MK
                              </Button>
                              <Button
                                variant={user.status === 'ACTIVE' ? 'destructive' : 'default'}
                                size="sm"
                                className="rounded-lg text-xs"
                                onClick={() => onToggleStatus(user)}
                                disabled={actionLoading}
                              >
                                {user.status === 'ACTIVE' ? 'Khóa' : 'Mở khóa'}
                              </Button>
                            </>
                          )}
                        </div>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </div>
        )}
        {pagination && !loading && !error && (
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border/60 px-5 py-4">
            <p className="text-xs text-muted-foreground">
              Trang {pagination.page} / {Math.max(1, pagination.totalPages)} · {pagination.total.toLocaleString('vi-VN')} kết quả
            </p>
            <div className="flex items-center gap-2">
              <Button variant="outline" size="sm" disabled={pagination.page <= 1} onClick={() => onPage(pagination.page - 1)}>
                <ChevronLeft aria-hidden="true" className="size-4" />
                Trước
              </Button>
              <span className="min-w-8 text-center text-xs font-semibold tabular-nums text-primary" aria-label={`Trang hiện tại ${pagination.page}`}>
                {pagination.page}
              </span>
              <Button variant="outline" size="sm" disabled={pagination.page >= pagination.totalPages} onClick={() => onPage(pagination.page + 1)}>
                Sau
                <ChevronRight aria-hidden="true" className="size-4" />
              </Button>
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
