'use client';

import { useCallback, useEffect, useState } from 'react';
import { RefreshCw, SlidersHorizontal } from 'lucide-react';
import { getAdminUsers, getMyAdminGrantsAction } from '@/app/actions/admin/users';
import type { AdminUserDto, PaginationDto } from '@/app/actions/admin/types';
import { AdminDataState, AdminPaginationBar, AdminToolbar } from '@/components/admin/admin-primitives';
import { AdminUserDetailDrawer } from '@/components/admin/AdminUserDetailDrawer';
import { Button } from '@/components/ui/button';
import { SoftSelect } from '@/components/ui/soft-select';
import { StatusBadge } from '@/components/ui/status-badge';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { DEFAULT_ADMIN_TIME_ZONE } from '@/lib/admin-time';

const CREATED_DATE = new Intl.DateTimeFormat('vi-VN', { timeZone: DEFAULT_ADMIN_TIME_ZONE });

function maskEmail(email: string): string {
  const parts = email.split('@');
  if (parts.length !== 2) return email;
  const [local, domain] = parts;
  if (local.length <= 2) return `${local[0] ?? '*'}***@${domain}`;
  return `${local.slice(0, 2)}***@${domain}`;
}

export function AdminCreatorsRegistryPanel({
  onTotalKnown,
}: {
  onTotalKnown?: (total: number) => void;
}) {
  const [creators, setCreators] = useState<AdminUserDto[]>([]);
  const [pagination, setPagination] = useState<PaginationDto | null>(null);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [drawerUserId, setDrawerUserId] = useState<string | null>(null);
  const [myCapabilities, setMyCapabilities] = useState<string[]>([]);

  useEffect(() => {
    void getMyAdminGrantsAction().then((res) => {
      if (res.success && res.data?.capabilities) setMyCapabilities(res.data.capabilities);
    });
  }, []);

  const loadCreators = useCallback(async () => {
    setLoading(true);
    setError(null);
    const res = await getAdminUsers({
      role: 'CREATOR',
      page,
      limit: 20,
      search: search.trim() || undefined,
      status: statusFilter || undefined,
    });
    setLoading(false);
    if (!res.success || !res.data) {
      setError(res.message || 'Không thể tải danh sách tài khoản Creator.');
      return;
    }
    setCreators(res.data.users ?? []);
    setPagination(res.data.pagination ?? null);
    if (!search.trim() && !statusFilter && res.data.pagination) {
      onTotalKnown?.(res.data.pagination.total);
    }
  }, [page, search, statusFilter, onTotalKnown]);

  useEffect(() => {
    void loadCreators();
  }, [loadCreators]);

  return (
    <div className="space-y-4">
      <AdminToolbar
        searchValue={search}
        onSearchChange={(val) => {
          setSearch(val);
          setPage(1);
        }}
        searchPlaceholder="Tìm Creator theo tên, username hoặc email..."
        filters={
          <SoftSelect
            aria-label="Lọc trạng thái Creator"
            size="sm"
            className="w-44"
            value={statusFilter}
            onValueChange={(val) => {
              setStatusFilter(val);
              setPage(1);
            }}
            options={[
              { value: '', label: 'Tất cả trạng thái' },
              { value: 'ACTIVE', label: 'Đang hoạt động' },
              { value: 'SUSPENDED', label: 'Tạm khóa' },
              { value: 'BANNED', label: 'Bị cấm' },
            ]}
          />
        }
        actions={
          <Button type="button" size="sm" variant="outline" onClick={() => void loadCreators()} disabled={loading}>
            <RefreshCw className="mr-1.5 size-3.5" aria-hidden="true" />
            Tải lại
          </Button>
        }
      />

      <AdminDataState
        loading={loading}
        error={error}
        empty={creators.length === 0}
        isFiltered={Boolean(search || statusFilter)}
        onClearFilters={() => {
          setSearch('');
          setStatusFilter('');
          setPage(1);
        }}
        onRetry={() => void loadCreators()}
      >
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Creator</TableHead>
              <TableHead>Email</TableHead>
              <TableHead>Trạng thái</TableHead>
              <TableHead>Ngày gia nhập</TableHead>
              <TableHead className="text-right">Thao tác</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {creators.map((creator) => {
              const label = creator.name || creator.fullName || creator.username || creator.email.split('@')[0];
              return (
                <TableRow key={creator.id}>
                  <TableCell className="font-semibold">
                    <p>{label}</p>
                    <p className="font-mono text-[11px] font-normal text-muted-foreground">
                      {creator.username ? `@${creator.username} · ` : ''}
                      {creator.id.slice(-8)}
                    </p>
                  </TableCell>
                  <TableCell className="text-xs text-muted-foreground">{maskEmail(creator.email)}</TableCell>
                  <TableCell>
                    <StatusBadge status={creator.status} size="sm" />
                  </TableCell>
                  <TableCell className="text-xs text-muted-foreground">
                    {CREATED_DATE.format(new Date(creator.createdAt))}
                  </TableCell>
                  <TableCell className="text-right">
                    <Button type="button" size="sm" variant="outline" onClick={() => setDrawerUserId(creator.id)}>
                      <SlidersHorizontal className="mr-1.5 size-3.5" aria-hidden="true" />
                      Chi tiết & Quyền
                    </Button>
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>

        {pagination && (
          <div className="pt-3">
            <AdminPaginationBar
              page={pagination.page}
              totalPages={pagination.totalPages}
              total={pagination.total}
              itemLabel="Creator"
              loading={loading}
              onPageChange={setPage}
            />
          </div>
        )}
      </AdminDataState>

      <AdminUserDetailDrawer
        userId={drawerUserId}
        open={Boolean(drawerUserId)}
        onOpenChange={(open) => {
          if (!open) setDrawerUserId(null);
        }}
        myCapabilities={myCapabilities}
        onUpdated={() => void loadCreators()}
      />
    </div>
  );
}
