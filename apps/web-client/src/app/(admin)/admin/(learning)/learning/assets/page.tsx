'use client';

import { useCallback, useEffect, useState } from 'react';
import { ChevronLeft, ChevronRight, ExternalLink, FolderKanban, HardDrive, ShieldCheck } from 'lucide-react';
import {
  getAdminMediaAssetsAction,
  type AdminMediaAssetsResultDto,
} from '@/app/actions/admin/learning';
import { AdminPageHeader } from '@/components/admin/AdminPageHeader';
import { AdminDataState, AdminMetricCard, AdminToolbar } from '@/components/admin/admin-primitives';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { SoftSelect } from '@/components/ui/soft-select';
import { StatusBadge } from '@/components/ui/status-badge';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { DEFAULT_ADMIN_TIME_ZONE } from '@/lib/admin-time';

const ICT_DATE_TIME = new Intl.DateTimeFormat('vi-VN', {
  timeZone: DEFAULT_ADMIN_TIME_ZONE,
  dateStyle: 'short',
  timeStyle: 'short',
});

function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}

export default function AdminLearningAssetsPage() {
  const [data, setData] = useState<AdminMediaAssetsResultDto | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState('');
  const [accessClassFilter, setAccessClassFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');

  const loadAssets = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await getAdminMediaAssetsAction({
        page,
        limit: 20,
        type: typeFilter || undefined,
        accessClass: accessClassFilter || undefined,
        status: statusFilter || undefined,
        search: search.trim() || undefined,
      });
      if (res.success && res.data) setData(res.data);
      else setError(res.message || 'Chưa thể tải danh sách tài sản Media.');
    } catch {
      setError('Chưa thể tải danh sách tài sản Media.');
    } finally {
      setLoading(false);
    }
  }, [page, typeFilter, accessClassFilter, statusFilter, search]);

  useEffect(() => {
    void loadAssets();
  }, [loadAssets]);

  const isFiltered = Boolean(search.trim() || typeFilter || accessClassFilter || statusFilter);

  return (
    <div className="space-y-5 pb-4">
      <AdminPageHeader
        eyebrow="Học tập & Media"
        title="Tài sản Media"
        description="Theo dõi metadata tài sản video, hình ảnh, tài liệu và phân lớp bảo mật từ Media owner (chế độ chỉ đọc)."
        actions={(
          <a
            href="https://console.cloudinary.com/console/"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex min-h-9 items-center gap-2 rounded-lg border border-border bg-card px-3 text-sm font-semibold text-primary hover:bg-primary/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            Mở Cloudinary Media Library
            <ExternalLink className="size-4" aria-hidden="true" />
          </a>
        )}
      />

      {data && (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <AdminMetricCard
            label="Tổng dung lượng lưu trữ"
            value={formatBytes(data.summary.totalBytes)}
            icon={<HardDrive className="size-4" />}
          />
          <AdminMetricCard
            label="Đã tải lên / Xử lý"
            value={(data.summary.byStatus.UPLOADED ?? 0) + (data.summary.byStatus.PROCESSED ?? 0)}
            icon={<FolderKanban className="size-4" />}
          />
          <AdminMetricCard
            label="Đang chờ (PENDING)"
            value={data.summary.byStatus.PENDING ?? 0}
            icon={<ShieldCheck className="size-4" />}
          />
          <AdminMetricCard
            label="Lỗi xử lý (FAILED)"
            value={data.summary.byStatus.FAILED ?? 0}
            icon={<ShieldCheck className="size-4" />}
          />
        </div>
      )}

      <AdminToolbar
        searchValue={search}
        onSearchChange={(value) => {
          setSearch(value);
          setPage(1);
        }}
        searchPlaceholder="Tìm tên tệp, người tải lên hoặc mã tham chiếu..."
        filters={
          <>
            <SoftSelect
              aria-label="Lọc loại tài sản"
              size="sm"
              value={typeFilter}
              onValueChange={(val) => {
                setTypeFilter(val);
                setPage(1);
              }}
              options={[
                { label: 'Tất cả loại', value: '' },
                { label: 'Video', value: 'VIDEO' },
                { label: 'Hình ảnh', value: 'IMAGE' },
                { label: 'Tài liệu', value: 'DOCUMENT' },
              ]}
            />
            <SoftSelect
              aria-label="Lọc phân lớp truy cập"
              size="sm"
              value={accessClassFilter}
              onValueChange={(val) => {
                setAccessClassFilter(val);
                setPage(1);
              }}
              options={[
                { label: 'Tất cả phân lớp', value: '' },
                { label: 'Nội dung khóa học', value: 'COURSE_CONTENT' },
                { label: 'Catalog công khai', value: 'PUBLIC_CATALOG' },
                { label: 'Bản nháp riêng', value: 'PRIVATE_DRAFT' },
                { label: 'Hồ sơ Creator', value: 'CREATOR_APPLICATION_EVIDENCE' },
                { label: 'Companion riêng tư', value: 'COMPANION_PRIVATE' },
              ]}
            />
            <SoftSelect
              aria-label="Lọc trạng thái xử lý"
              size="sm"
              value={statusFilter}
              onValueChange={(val) => {
                setStatusFilter(val);
                setPage(1);
              }}
              options={[
                { label: 'Tất cả trạng thái', value: '' },
                { label: 'UPLOADED', value: 'UPLOADED' },
                { label: 'PROCESSED', value: 'PROCESSED' },
                { label: 'PENDING', value: 'PENDING' },
                { label: 'FAILED', value: 'FAILED' },
              ]}
            />
          </>
        }
        activeChips={[
          ...(search.trim() ? [{ key: 'search', label: `Từ khóa: ${search.trim()}`, onRemove: () => { setSearch(''); setPage(1); } }] : []),
          ...(typeFilter ? [{ key: 'type', label: `Loại: ${typeFilter}`, onRemove: () => setTypeFilter('') }] : []),
          ...(accessClassFilter
            ? [{ key: 'access', label: `Lớp: ${accessClassFilter}`, onRemove: () => setAccessClassFilter('') }]
            : []),
          ...(statusFilter
            ? [{ key: 'status', label: `Trạng thái: ${statusFilter}`, onRemove: () => setStatusFilter('') }]
            : []),
        ]}
        onReset={() => {
          setSearch('');
          setTypeFilter('');
          setAccessClassFilter('');
          setStatusFilter('');
          setPage(1);
        }}
      />

      <AdminDataState
        loading={loading}
        error={error}
        onRetry={() => void loadAssets()}
        empty={!loading && !error && (data?.items.length ?? 0) === 0}
        isFiltered={isFiltered}
        onClearFilters={() => {
          setTypeFilter('');
          setAccessClassFilter('');
          setStatusFilter('');
          setPage(1);
        }}
      >
        {data && (
          <Card className="rounded-2xl border-white/80 bg-card/85 shadow-xs">
            <CardContent className="p-0">
              <Table className="min-w-[840px]" aria-label="Danh sách tài sản Media">
                <TableHeader>
                  <TableRow>
                    <TableHead className="text-xs">Tệp</TableHead>
                    <TableHead className="text-xs">Loại</TableHead>
                    <TableHead className="text-xs">Phân lớp</TableHead>
                    <TableHead className="text-xs">Dung lượng</TableHead>
                    <TableHead className="text-xs">Trạng thái</TableHead>
                    <TableHead className="text-xs">Tham chiếu</TableHead>
                    <TableHead className="text-xs">Ngày tạo</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {data.items.map((asset) => (
                    <TableRow key={asset.id}>
                      <TableCell className="text-xs">
                        <p className="max-w-56 truncate font-semibold">{asset.filename}</p>
                        <p className="font-mono text-[11px] text-muted-foreground">{asset.mimeType}</p>
                      </TableCell>
                      <TableCell className="text-xs font-medium">{asset.type}</TableCell>
                      <TableCell className="font-mono text-[11px] text-muted-foreground">{asset.accessClass}</TableCell>
                      <TableCell className="text-xs tabular-nums">{formatBytes(asset.size)}</TableCell>
                      <TableCell>
                        <StatusBadge status={asset.status} size="sm" />
                      </TableCell>
                      <TableCell className="font-mono text-[11px] text-muted-foreground">
                        {asset.courseId
                          ? `course:${asset.courseId.slice(0, 8)}`
                          : asset.creatorPathId
                            ? `path:${asset.creatorPathId.slice(0, 8)}`
                            : '—'}
                      </TableCell>
                      <TableCell className="whitespace-nowrap text-xs text-muted-foreground">
                        {ICT_DATE_TIME.format(new Date(asset.createdAt))}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>

            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border/60 px-5 py-3.5">
              <p className="text-xs text-muted-foreground">
                Trang {data.pagination.page} / {data.pagination.totalPages} ·{' '}
                {data.pagination.total.toLocaleString('vi-VN')} tài sản
              </p>
              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={data.pagination.page <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                >
                  <ChevronLeft className="size-4" aria-hidden="true" />
                  Trước
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={data.pagination.page >= data.pagination.totalPages}
                  onClick={() => setPage((p) => p + 1)}
                >
                  Sau
                  <ChevronRight className="size-4" aria-hidden="true" />
                </Button>
              </div>
            </div>
          </Card>
        )}
      </AdminDataState>
    </div>
  );
}
