'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { scheduleTask } from '@/lib/schedule-task';
import { Eye, RefreshCw } from 'lucide-react';
import { AdminPageHeader } from '@/components/admin/AdminPageHeader';
import {
  AdminDataState,
  AdminDrawer,
  AdminPaginationBar,
  AdminToolbar,
} from '@/components/admin/admin-primitives';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { SoftSelect } from '@/components/ui/soft-select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { getAdminAuditLogsAction, type AdminAuditLogRowDto } from '@/app/actions/admin/audit';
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

function outcomeBadgeVariant(outcome: string | null | undefined): 'success' | 'danger' | 'warning' | 'outline' {
  const normalized = (outcome || 'SUCCESS').toUpperCase();
  if (normalized === 'SUCCESS') return 'success';
  if (normalized === 'FAILED' || normalized === 'DENIED') return 'danger';
  if (normalized === 'UNKNOWN') return 'warning';
  return 'outline';
}

export default function AdminAuditLogPage() {
  const [items, setItems] = useState<AdminAuditLogRowDto[]>([]);
  const [pagination, setPagination] = useState<PaginationDto | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [page, setPage] = useState(1);

  const [actionFilter, setActionFilter] = useState('');
  const [resourceTypeFilter, setResourceTypeFilter] = useState('');
  const [actorFilter, setActorFilter] = useState('');
  const [reasonFilter, setReasonFilter] = useState('');
  const [outcomeFilter, setOutcomeFilter] = useState('');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [selectedLog, setSelectedLog] = useState<AdminAuditLogRowDto | null>(null);
  const requestSeq = useRef(0);

  const fetchLogs = useCallback(async () => {
    const reqId = ++requestSeq.current;
    setLoading(true);
    setError(null);
    const res = await getAdminAuditLogsAction({
      page,
      limit: 20,
      action: actionFilter.trim() || undefined,
      resourceType: resourceTypeFilter.trim() || undefined,
      actorId: actorFilter.trim() || undefined,
      reason: reasonFilter.trim() || undefined,
      outcome: outcomeFilter || undefined,
      from: fromDate || undefined,
      to: toDate || undefined,
    });
    if (reqId !== requestSeq.current) return;
    if (res.success && res.data) {
      setItems(res.data.items);
      setPagination(res.data.pagination);
    } else {
      setError(res.message || 'Không tải được nhật ký quản trị.');
    }
    setLoading(false);
  }, [page, actionFilter, resourceTypeFilter, actorFilter, reasonFilter, outcomeFilter, fromDate, toDate]);

  useEffect(() => scheduleTask(() => void fetchLogs()), [fetchLogs]);

  const resetFilters = () => {
    setActionFilter('');
    setResourceTypeFilter('');
    setActorFilter('');
    setReasonFilter('');
    setOutcomeFilter('');
    setFromDate('');
    setToDate('');
    setPage(1);
  };

  const isFiltered = Boolean(
    actionFilter.trim() ||
      resourceTypeFilter.trim() ||
      actorFilter.trim() ||
      reasonFilter.trim() ||
      outcomeFilter ||
      fromDate ||
      toDate,
  );

  return (
    <div className="space-y-5 pb-4">
      <AdminPageHeader
        eyebrow="Vận hành · Kiểm toán"
        title="Nhật ký quản trị"
        description="Tra cứu hành động nhạy cảm, cấp/thu hồi quyền, thay đổi cấu hình và xử lý tài chính với trace correlation."
        actions={
          <Button variant="outline" size="sm" className="gap-1.5" onClick={() => void fetchLogs()} disabled={loading}>
            <RefreshCw className={`size-3.5 ${loading ? 'animate-spin' : ''}`} aria-hidden="true" />
            Làm mới
          </Button>
        }
      />

      <div className="flex flex-wrap gap-1.5">
        {[
          { label: 'Tất cả tài nguyên', res: '' },
          { label: 'Tài khoản & Grants', res: 'USER,ADMIN_CAPABILITY_GRANT' },
          { label: 'Cấu hình', res: 'SYSTEM_CONFIG' },
          { label: 'Hỗ trợ', res: 'SUPPORT_TICKET' },
        ].map((preset) => (
          <Button
            key={preset.label}
            type="button"
            size="sm"
            variant={resourceTypeFilter === preset.res ? 'default' : 'outline'}
            onClick={() => {
              setResourceTypeFilter(preset.res);
              setPage(1);
            }}
            className="h-8 px-3 text-xs"
          >
            {preset.label}
          </Button>
        ))}
      </div>

      <AdminToolbar
        searchValue={actionFilter}
        onSearchChange={(val) => {
          setActionFilter(val);
          setPage(1);
        }}
        searchPlaceholder="Lọc theo hành động (vd: PASSWORD, EXPORT, GRANT)..."
        filters={
          <div className="flex flex-wrap items-center gap-2">
            <SoftSelect
              aria-label="Lọc kết quả"
              size="sm"
              className="w-36"
              value={outcomeFilter}
              onValueChange={(val) => {
                setOutcomeFilter(val);
                setPage(1);
              }}
              options={[
                { value: '', label: 'Mọi kết quả' },
                { value: 'SUCCESS', label: 'SUCCESS' },
                { value: 'FAILED', label: 'FAILED' },
                { value: 'DENIED', label: 'DENIED' },
                { value: 'UNKNOWN', label: 'UNKNOWN' },
              ]}
            />
            <Input
              aria-label="Lọc theo loại tài nguyên"
              placeholder="Loại tài nguyên..."
              className="h-9 w-40 text-xs"
              value={resourceTypeFilter}
              onChange={(e) => {
                setResourceTypeFilter(e.target.value);
                setPage(1);
              }}
            />
            <Input
              aria-label="Lọc theo Actor ID"
              placeholder="Actor ID..."
              className="h-9 w-36 text-xs"
              value={actorFilter}
              onChange={(e) => {
                setActorFilter(e.target.value);
                setPage(1);
              }}
            />
            <Input
              aria-label="Lọc theo lý do"
              placeholder="Lý do..."
              className="h-9 w-40 text-xs"
              value={reasonFilter}
              onChange={(e) => {
                setReasonFilter(e.target.value);
                setPage(1);
              }}
            />
            <Input
              aria-label="Từ ngày"
              type="date"
              className="h-9 w-36 text-xs"
              value={fromDate}
              onChange={(e) => {
                setFromDate(e.target.value);
                setPage(1);
              }}
            />
            <Input
              aria-label="Đến ngày"
              type="date"
              className="h-9 w-36 text-xs"
              value={toDate}
              onChange={(e) => {
                setToDate(e.target.value);
                setPage(1);
              }}
            />
          </div>
        }
        activeChips={[
          ...(outcomeFilter
            ? [{ key: 'outcome', label: `Kết quả: ${outcomeFilter}`, onRemove: () => { setOutcomeFilter(''); setPage(1); } }]
            : []),
          ...(reasonFilter.trim()
            ? [{ key: 'reason', label: `Lý do: ${reasonFilter.trim()}`, onRemove: () => { setReasonFilter(''); setPage(1); } }]
            : []),
          ...(fromDate || toDate
            ? [{ key: 'date', label: `Ngày: ${fromDate || '...'} → ${toDate || '...'}`, onRemove: () => { setFromDate(''); setToDate(''); setPage(1); } }]
            : []),
        ]}
        onReset={resetFilters}
      />

      <AdminDataState
        loading={loading}
        error={error}
        onRetry={() => void fetchLogs()}
        empty={!loading && !error && items.length === 0}
        isFiltered={isFiltered}
        onClearFilters={resetFilters}
        emptyTitle="Chưa có nhật ký hoạt động nào"
        emptyDescription="Các thao tác nhạy cảm phù hợp bộ lọc sẽ được ghi nhận tại đây."
      >
        <Card className="glass-panel rounded-2xl border-white/70">
          <CardContent className="p-0">
            <Table aria-label="Danh sách nhật ký quản trị">
              <TableHeader>
                <TableRow className="border-b border-white/50 hover:bg-transparent">
                  <TableHead>Người thực hiện</TableHead>
                  <TableHead>Hành động</TableHead>
                  <TableHead>Kết quả</TableHead>
                  <TableHead>Tài nguyên</TableHead>
                  <TableHead>Lý do</TableHead>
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
                      <p className="text-muted-foreground">
                        {log.actorRole}
                        {log.actorEmail ? ` · ${log.actorEmail}` : ''}
                      </p>
                    </TableCell>
                    <TableCell className="py-3 font-mono text-xs">
                      <span className="rounded-md border border-white/70 bg-white/80 px-2 py-0.5 font-semibold text-foreground">
                        {log.action}
                      </span>
                    </TableCell>
                    <TableCell className="py-3">
                      <Badge variant={outcomeBadgeVariant(log.outcome)}>
                        {log.outcome || 'SUCCESS'}
                      </Badge>
                    </TableCell>
                    <TableCell className="py-3 text-xs text-muted-foreground">
                      <p className="font-semibold text-foreground">{log.resourceType || '—'}</p>
                      <p className="font-mono">{log.resourceId || '—'}</p>
                    </TableCell>
                    <TableCell className="max-w-52 truncate py-3 text-xs text-muted-foreground" title={log.reason ?? undefined}>
                      {log.reason || '—'}
                    </TableCell>
                    <TableCell className="py-3 font-mono text-xs text-muted-foreground">{log.traceId || '—'}</TableCell>
                    <TableCell className="whitespace-nowrap py-3 text-xs text-muted-foreground">
                      {new Date(log.createdAt).toLocaleString('vi-VN')}
                    </TableCell>
                    <TableCell className="text-right">
                      <Button type="button" size="sm" variant="outline" onClick={() => setSelectedLog(log)}>
                        <Eye className="mr-1 size-3.5" aria-hidden="true" />
                        Xem
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>

        {pagination && (
          <AdminPaginationBar
            page={pagination.page}
            totalPages={pagination.totalPages}
            total={pagination.total}
            itemLabel="bản ghi nhật ký"
            onPageChange={setPage}
          />
        )}
      </AdminDataState>

      <AdminDrawer
        open={Boolean(selectedLog)}
        onOpenChange={(open) => {
          if (!open) setSelectedLog(null);
        }}
        title={selectedLog?.action ?? 'Chi tiết nhật ký'}
        subtitle={
          selectedLog
            ? `${selectedLog.actorName || selectedLog.actorId} (${selectedLog.actorRole}) · ${new Date(selectedLog.createdAt).toLocaleString('vi-VN')}`
            : undefined
        }
        entityId={selectedLog?.id}
      >
        {selectedLog && (
          <div className="space-y-3 text-xs">
            <div className="grid gap-2 rounded-xl border border-border/70 bg-muted/25 p-3 sm:grid-cols-2">
              <div><p className="text-muted-foreground">Loại tài nguyên</p><p className="font-mono font-semibold">{selectedLog.resourceType || '—'}</p></div>
              <div><p className="text-muted-foreground">Mã tài nguyên</p><p className="break-all font-mono font-semibold">{selectedLog.resourceId || '—'}</p></div>
              <div><p className="text-muted-foreground">Kết quả</p><div className="mt-1"><Badge variant={outcomeBadgeVariant(selectedLog.outcome)}>{selectedLog.outcome || 'SUCCESS'}</Badge></div></div>
              <div><p className="text-muted-foreground">Mã tra cứu</p><p className="break-all font-mono">{selectedLog.traceId || '—'}</p></div>
              <div className="sm:col-span-2"><p className="text-muted-foreground">Đối tượng</p><p>{selectedLog.targetLabel || '—'}</p></div>
              <div className="sm:col-span-2"><p className="text-muted-foreground">Lý do</p><p>{selectedLog.reason || '—'}</p></div>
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
