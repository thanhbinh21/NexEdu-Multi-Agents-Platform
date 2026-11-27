'use client';

import { useEffect, useRef, useState } from 'react';
import { scheduleTask } from '@/lib/schedule-task';
import { ChevronLeft, ChevronRight, Eye, FileText, RefreshCw, Search } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { PageHeader } from '@/components/ui/page-header';
import { EmptyState, ErrorState, LoadingState } from '@/components/ui/empty-state';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { AdminDrawer } from '@/components/admin/admin-primitives';
import { getAdminAuditLogsAction, type AdminAuditLogDto } from '@/app/actions/admin';
import type { PaginationDto } from '@/app/actions/admin/types';

function redactPayload(value: unknown): unknown {
  if (value === null || value === undefined) return value;
  if (Array.isArray(value)) return value.map(redactPayload);
  if (typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (/(password|token|secret|authorization|cookie)/i.test(k)) out[k] = '[REDACTED]';
      else out[k] = redactPayload(v);
    }
    return out;
  }
  return value;
}

export default function AdminAuditLogPage() {
  const [items, setItems] = useState<AdminAuditLogDto[]>([]);
  const [pagination, setPagination] = useState<PaginationDto | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [page, setPage] = useState(1);
  const [actionFilter, setActionFilter] = useState('');
  const [resourceTypeFilter, setResourceTypeFilter] = useState('');
  const [actorFilter, setActorFilter] = useState('');
  const [selectedLog, setSelectedLog] = useState<AdminAuditLogDto | null>(null);
  const requestSeq = useRef(0);

  const fetchLogs = async () => {
    const reqId = ++requestSeq.current;
    setLoading(true);
    setError(null);
    const res = await getAdminAuditLogsAction({
      page,
      limit: 20,
      action: actionFilter || undefined,
      resourceType: resourceTypeFilter || undefined,
      actorId: actorFilter || undefined,
    });
    if (reqId !== requestSeq.current) return;
    if (res.success && res.data) {
      setItems(res.data.items);
      setPagination(res.data.pagination);
    } else {
      setError(res.message || 'Không tải được nhật ký quản trị.');
    }
    setLoading(false);
  };

  useEffect(() => scheduleTask(() => void fetchLogs()), [page, actionFilter, resourceTypeFilter, actorFilter]);

  useEffect(() => scheduleTask(() => setPage(1)), [actionFilter, resourceTypeFilter, actorFilter]);

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Vận hành · Kiểm toán"
        title="Nhật ký quản trị"
        description="Tra cứu hành động nhạy cảm, cấp/thu hồi quyền, thay đổi cấu hình và xử lý tài chính với trace correlation."
        variant="workspace"
        actions={
          <Button variant="outline" className="gap-2 rounded-xl bg-white/70 font-semibold shadow-xs" onClick={() => void fetchLogs()} disabled={loading}>
            <RefreshCw className={`size-4 ${loading ? 'animate-spin' : ''}`} />
            Làm mới
          </Button>
        }
      />

      <Card className="glass-panel rounded-2xl border-white/70">
        <CardHeader className="border-b border-white/50 pb-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <CardTitle className="text-base font-bold text-foreground">Danh sách nhật ký hoạt động</CardTitle>
            <div className="flex flex-wrap gap-1.5">
              {[
                { label: 'Tất cả', res: '' },
                { label: 'Tài khoản & Grants', res: 'USER,ADMIN_CAPABILITY_GRANT' },
                { label: 'Cấu hình', res: 'SYSTEM_CONFIG' },
                { label: 'Hỗ trợ', res: 'SUPPORT_TICKET' },
              ].map((preset) => (
                <Button
                  key={preset.label}
                  type="button"
                  size="sm"
                  variant={resourceTypeFilter === preset.res ? 'default' : 'outline'}
                  onClick={() => setResourceTypeFilter(preset.res)}
                  className="h-7 px-2.5 text-xs"
                >
                  {preset.label}
                </Button>
              ))}
            </div>
          </div>
          <div className="grid gap-3 lg:grid-cols-3">
            <div className="relative">
              <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                placeholder="Lọc theo hành động (vd: PASSWORD, EXPORT, GRANT)..."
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
              placeholder="Lọc theo Actor ID..."
              className="h-10 rounded-xl"
              value={actorFilter}
              onChange={(e) => setActorFilter(e.target.value)}
            />
          </div>
        </CardHeader>
        <CardContent className="pt-4">
          {loading ? (
            <LoadingState title="Đang tải nhật ký hoạt động..." />
          ) : error ? (
            <ErrorState title="Chưa thể tải nhật ký hoạt động" description={error} onRetry={() => void fetchLogs()} />
          ) : items.length === 0 ? (
            <EmptyState
              icon={FileText}
              title="Chưa có nhật ký hoạt động nào"
              description="Các thao tác nhạy cảm từ Admin và các service sẽ được ghi nhận tại đây."
            />
          ) : (
            <div className="overflow-x-auto rounded-xl border border-white/70">
              <Table>
                <TableHeader>
                  <TableRow className="border-b border-white/50 hover:bg-transparent">
                    <TableHead>Người thực hiện</TableHead>
                    <TableHead>Hành động</TableHead>
                    <TableHead>Tài nguyên</TableHead>
                    <TableHead>Trace ID</TableHead>
                    <TableHead>Thời gian</TableHead>
                    <TableHead className="text-right">Chi tiết</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {items.map((log) => (
                    <TableRow key={log.id} className="border-b border-white/40 hover:bg-white/50">
                      <TableCell className="py-3 text-xs">
                        <p className="font-bold text-foreground">{log.actorName || log.actorId}</p>
                        <p className="text-muted-foreground">{log.actorRole}{log.actorEmail ? ` · ${log.actorEmail}` : ''}</p>
                      </TableCell>
                      <TableCell className="py-3 font-mono text-xs">
                        <span className="rounded-md border border-white/70 bg-white/80 px-2 py-0.5 font-semibold text-foreground">
                          {log.action}
                        </span>
                      </TableCell>
                      <TableCell className="py-3 text-xs text-muted-foreground">
                        <p className="font-semibold text-foreground">{log.resourceType || '—'}</p>
                        <p className="font-mono">{log.resourceId || '—'}</p>
                      </TableCell>
                      <TableCell className="py-3 font-mono text-xs text-muted-foreground">{log.traceId || '—'}</TableCell>
                      <TableCell className="whitespace-nowrap py-3 text-xs text-muted-foreground">
                        {new Date(log.createdAt).toLocaleString('vi-VN')}
                      </TableCell>
                      <TableCell className="text-right">
                        <Button type="button" size="sm" variant="outline" onClick={() => setSelectedLog(log)}>
                          <Eye className="mr-1 size-3.5" aria-hidden="true" />
                          Xem dữ liệu
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}

          {pagination && pagination.totalPages > 1 && (
            <div className="mt-5 flex items-center justify-between border-t border-white/50 pt-4">
              <p className="text-xs font-semibold text-muted-foreground">
                Trang {pagination.page} / {pagination.totalPages} ({pagination.total} kết quả)
              </p>
              <div className="flex gap-2">
                <Button variant="outline" size="sm" className="rounded-xl bg-white/70 text-xs shadow-xs" disabled={page <= 1} onClick={() => setPage((prev) => prev - 1)}>
                  <ChevronLeft className="mr-1 size-4" /> Trước
                </Button>
                <Button variant="outline" size="sm" className="rounded-xl bg-white/70 text-xs shadow-xs" disabled={page >= pagination.totalPages} onClick={() => setPage((prev) => prev + 1)}>
                  Sau <ChevronRight className="ml-1 size-4" />
                </Button>
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      <AdminDrawer
        open={Boolean(selectedLog)}
        onOpenChange={(open) => {
          if (!open) setSelectedLog(null);
        }}
        title={selectedLog?.action ?? 'Chi tiết nhật ký'}
        subtitle={selectedLog ? `${selectedLog.actorName || selectedLog.actorId} · ${new Date(selectedLog.createdAt).toLocaleString('vi-VN')}` : undefined}
        entityId={selectedLog?.id}
      >
        {selectedLog && (
          <div className="space-y-3 text-xs">
            <div className="grid gap-2 rounded-xl border border-border/70 bg-muted/25 p-3 sm:grid-cols-2">
              <div><p className="text-muted-foreground">Loại tài nguyên</p><p className="font-mono font-semibold">{selectedLog.resourceType || '—'}</p></div>
              <div><p className="text-muted-foreground">Mã tài nguyên</p><p className="break-all font-mono font-semibold">{selectedLog.resourceId || '—'}</p></div>
              <div><p className="text-muted-foreground">Mã tra cứu</p><p className="break-all font-mono">{selectedLog.traceId || '—'}</p></div>
              <div><p className="text-muted-foreground">Đối tượng</p><p>{selectedLog.targetLabel || '—'}</p></div>
            </div>
            <details className="rounded-xl border border-border/70 p-3">
              <summary className="cursor-pointer font-semibold text-muted-foreground">Dữ liệu chi tiết (đã ẩn trường nhạy cảm)</summary>
              <pre className="mt-2 max-h-80 overflow-auto rounded-lg border border-border/80 bg-slate-900 p-3 font-mono text-[11px] leading-5 text-slate-100">
                {JSON.stringify(redactPayload(selectedLog.payload ?? {}), null, 2)}
              </pre>
            </details>
          </div>
        )}
      </AdminDrawer>
    </div>
  );
}
