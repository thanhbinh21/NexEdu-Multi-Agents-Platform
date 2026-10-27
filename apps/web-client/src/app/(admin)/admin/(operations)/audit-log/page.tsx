'use client';

import { useEffect, useState } from 'react';
import { scheduleTask } from '@/lib/schedule-task';
import { ChevronLeft, ChevronRight, FileText, RefreshCw, Search } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { PageHeader } from '@/components/ui/page-header';
import { EmptyState, LoadingState } from '@/components/ui/empty-state';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { getAdminAuditLogsAction, type AdminAuditLogDto } from '@/app/actions/admin';
import type { PaginationDto } from '@/app/actions/admin/types';

export default function AdminAuditLogPage() {
  const [items, setItems] = useState<AdminAuditLogDto[]>([]);
  const [pagination, setPagination] = useState<PaginationDto | null>(null);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(1);
  const [actionFilter, setActionFilter] = useState('');
  const [resourceTypeFilter, setResourceTypeFilter] = useState('');
  const [actorFilter, setActorFilter] = useState('');

  const fetchLogs = async () => {
    setLoading(true);
    const res = await getAdminAuditLogsAction({
      page,
      limit: 20,
      action: actionFilter || undefined,
      resourceType: resourceTypeFilter || undefined,
      actorId: actorFilter || undefined,
    });
    if (res.success && res.data) {
      setItems(res.data.items);
      setPagination(res.data.pagination);
    }
    setLoading(false);
  };

  useEffect(() => {
    return scheduleTask(() => void fetchLogs());
  }, [page, actionFilter, resourceTypeFilter, actorFilter]);

  useEffect(() => {
    return scheduleTask(() => setPage(1));
  }, [actionFilter, resourceTypeFilter, actorFilter]);

  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow="Hệ thống"
        title="Nhật ký hoạt động"
        description="Theo dõi các hành động nhạy cảm của admin và các service nội bộ để bảo đảm tính giải trình."
        variant="workspace"
        actions={
          <Button variant="outline" className="rounded-xl font-semibold gap-2 bg-white/70 shadow-xs" onClick={() => void fetchLogs()} disabled={loading}>
            <RefreshCw className={`size-4 ${loading ? 'animate-spin' : ''}`} />
            Làm mới
          </Button>
        }
      />

      <Card className="glass-panel rounded-2xl border-white/70">
        <CardHeader className="border-b border-white/50 pb-4">
          <CardTitle className="text-base font-bold text-foreground">Danh sách nhật ký hoạt động</CardTitle>
          <div className="mt-4 grid gap-3 lg:grid-cols-3">
            <div className="relative">
              <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                placeholder="Lọc theo hành động..."
                className="h-10 rounded-xl pl-9"
                value={actionFilter}
                onChange={(e) => setActionFilter(e.target.value)}
              />
            </div>
            <Input
              placeholder="Lọc theo loại tài nguyên..."
              className="h-10 rounded-xl"
              value={resourceTypeFilter}
              onChange={(e) => setResourceTypeFilter(e.target.value)}
            />
            <Input
              placeholder="Lọc theo ID người dùng..."
              className="h-10 rounded-xl"
              value={actorFilter}
              onChange={(e) => setActorFilter(e.target.value)}
            />
          </div>
        </CardHeader>
        <CardContent className="pt-5">
          {loading ? (
            <LoadingState title="Đang tải nhật ký hoạt động..." />
          ) : items.length === 0 ? (
            <EmptyState
              icon={FileText}
              title="Chưa có nhật ký hoạt động nào"
              description="Các thao tác nhạy cảm từ admin và các service sẽ được ghi nhận tại đây."
            />
          ) : (
            <div className="overflow-x-auto rounded-xl border border-white/70">
              <Table>
                <TableHeader>
                  <TableRow className="border-b border-white/50 hover:bg-transparent">
                    <TableHead className="font-bold text-muted-foreground">Người thực hiện</TableHead>
                    <TableHead className="font-bold text-muted-foreground">Hành động</TableHead>
                    <TableHead className="font-bold text-muted-foreground">Tài nguyên</TableHead>
                    <TableHead className="font-bold text-muted-foreground">Dữ liệu</TableHead>
                    <TableHead className="font-bold text-muted-foreground">Trace ID</TableHead>
                    <TableHead className="font-bold text-muted-foreground">Thời gian</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {items.map((log) => (
                    <TableRow key={log.id} className="border-b border-white/40 align-top hover:bg-white/50">
                      <TableCell className="py-3.5">
                        <div className="space-y-0.5">
                          <p className="font-bold text-foreground">{log.actorName || log.actorId}</p>
                          <p className="text-xs text-muted-foreground">{log.actorRole}{log.actorEmail ? ` · ${log.actorEmail}` : ''}</p>
                        </div>
                      </TableCell>
                      <TableCell className="py-3.5 font-mono text-xs">
                        <span className="rounded-md border border-white/70 bg-white/80 px-2 py-0.5 font-semibold text-foreground">
                          {log.action}
                        </span>
                      </TableCell>
                      <TableCell className="py-3.5 text-muted-foreground">
                        <div className="space-y-0.5 text-xs">
                          <p className="font-semibold text-foreground">{log.resourceType || '—'}</p>
                          <p className="font-mono text-muted-foreground">{log.resourceId || '—'}</p>
                          {log.targetLabel && <p className="text-muted-foreground/80">{log.targetLabel}</p>}
                        </div>
                      </TableCell>
                      <TableCell className="max-w-[280px] py-3.5 text-xs text-muted-foreground">
                        <pre className="max-h-36 overflow-auto whitespace-pre-wrap break-words rounded-xl border border-white/70 bg-slate-900 p-3 text-[11px] text-slate-100 shadow-xs">
                          {JSON.stringify(log.payload ?? {}, null, 2)}
                        </pre>
                      </TableCell>
                      <TableCell className="py-3.5 font-mono text-xs text-muted-foreground">{log.traceId || '—'}</TableCell>
                      <TableCell className="whitespace-nowrap py-3.5 text-xs text-muted-foreground">
                        {new Date(log.createdAt).toLocaleString('vi-VN')}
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
                <Button variant="outline" size="sm" className="rounded-xl text-xs bg-white/70 shadow-xs" disabled={page <= 1} onClick={() => setPage((prev) => prev - 1)}>
                  <ChevronLeft className="size-4 mr-1" /> Trước
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  className="rounded-xl text-xs bg-white/70 shadow-xs"
                  disabled={page >= pagination.totalPages}
                  onClick={() => setPage((prev) => prev + 1)}
                >
                  Sau <ChevronRight className="size-4 ml-1" />
                </Button>
              </div>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}


