'use client';

import { ChevronLeft, ChevronRight, Eye, UserCheck } from 'lucide-react';
import type { InstructorRequestDto } from '@/app/actions/instructor/types';
import { DEFAULT_ADMIN_TIME_ZONE } from '@/lib/admin-time';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { EmptyState, ErrorState, LoadingState } from '@/components/ui/empty-state';
import { StatusBadge } from '@/components/ui/status-badge';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Pagination } from '@/components/ui/pagination';

const RECEIVED_AT = new Intl.DateTimeFormat('vi-VN', { timeZone: DEFAULT_ADMIN_TIME_ZONE, day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
const STATUS_LABELS: Record<string, string> = { PENDING: 'Chờ xem xét', APPROVED: 'Đã duyệt', REJECTED: 'Đã từ chối' };

export function AdminCreatorProfileList({ requests, total, totalPages, page, limit, loading, error, onRetry, onPage, onDetail }: {
  requests: InstructorRequestDto[]; total: number; totalPages: number; page: number; limit: number;
  loading: boolean; error: string; onRetry: () => void; onPage: (page: number) => void; onDetail: (id: string) => void;
}) {
  return <Card className="min-w-0 rounded-2xl border-white/80 bg-card/85 shadow-sm">
    <CardHeader className="flex flex-wrap gap-2 border-b border-border/60 p-5 sm:flex-row sm:items-center sm:justify-between sm:space-y-0"><div><CardTitle className="text-sm font-bold">Danh sách hồ sơ</CardTitle><p className="mt-1 text-xs text-muted-foreground">Sắp xếp theo ngày gửi mới nhất. Hồ sơ và email đăng ký được xét duyệt một lần.</p></div>{!loading && !error && <span className="text-xs tabular-nums text-muted-foreground">{total.toLocaleString('vi-VN')} hồ sơ phù hợp</span>}</CardHeader>
    <CardContent className="min-w-0 p-0">
      {loading ? <LoadingState title="Đang tải hồ sơ Creator..." /> : error ? <ErrorState title="Chưa tải được danh sách hồ sơ" description={error} onRetry={onRetry} /> : requests.length === 0 ? <EmptyState icon={UserCheck} title="Chưa có hồ sơ trong khoảng thời gian này" description="Hãy chọn khoảng thời gian khác để xem hồ sơ Creator đã gửi." /> : <div className="min-w-0 [&>div]:rounded-none [&>div]:border-0 [&>div]:bg-transparent [&>div]:shadow-none [&>div]:backdrop-blur-none">
        <Table className="min-w-[900px]" aria-label="Hồ sơ Creator theo khoảng thời gian đã chọn">
          <TableHeader><TableRow className="hover:bg-transparent"><TableHead className="text-xs normal-case tracking-normal">Ứng viên</TableHead><TableHead className="text-xs normal-case tracking-normal">Loại hồ sơ</TableHead><TableHead className="text-xs normal-case tracking-normal">Email đăng ký</TableHead><TableHead className="text-xs normal-case tracking-normal">Chuyên môn</TableHead><TableHead className="text-xs normal-case tracking-normal">Trạng thái</TableHead><TableHead className="text-xs normal-case tracking-normal">Ngày gửi</TableHead><TableHead className="text-right text-xs normal-case tracking-normal">Thao tác</TableHead></TableRow></TableHeader>
          <TableBody>{requests.map((request) => {
            const name = request.fullName.trim().split(/\s+/);
            const initials = `${name[0]?.[0] ?? '?'}${name.length > 1 ? name.at(-1)?.[0] ?? '' : ''}`.toLocaleUpperCase('vi-VN');
            return <TableRow key={request.id} className="hover:bg-primary/[0.03]">
              <TableCell className="min-w-44 py-3"><div className="flex items-center gap-3"><span aria-hidden="true" className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-xs font-bold text-primary">{initials}</span><div><p className="max-w-48 break-words text-xs font-semibold">{request.fullName}</p><p className="mt-0.5 text-xs text-muted-foreground" title={request.id}>ID: {request.id.length > 8 ? '…' : ''}{request.id.slice(-8)}</p></div></div></TableCell>
              <TableCell className="py-3 text-xs">{request.requestType === 'EVIDENCE_UPDATE' ? 'Cập nhật hồ sơ' : 'Đăng ký Creator'}</TableCell>
              <TableCell className="max-w-60 break-all py-3 text-xs text-muted-foreground">{request.email}</TableCell>
              <TableCell className="max-w-52 break-words py-3 text-xs">{request.expertise}</TableCell>
              <TableCell className="py-3"><StatusBadge status={request.status} customLabel={STATUS_LABELS[request.status.toUpperCase()] || 'Chưa xác định'} size="sm" className="whitespace-nowrap text-xs normal-case tracking-normal" /></TableCell>
              <TableCell className="whitespace-nowrap py-3 text-xs text-muted-foreground">{RECEIVED_AT.format(new Date(request.createdAt))}</TableCell>
              <TableCell className="py-3 text-right"><Button type="button" size="sm" variant="outline" className="gap-1 rounded-lg text-xs" onClick={() => onDetail(request.id)}><Eye aria-hidden="true" className="size-3.5" />Chi tiết</Button></TableCell>
            </TableRow>;
          })}</TableBody>
        </Table>
      </div>}
      {!error && !loading && requests.length > 0 && <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border/60 px-5 py-4"><p aria-live="polite" className="text-xs tabular-nums text-muted-foreground">{(page - 1) * limit + 1}–{Math.min(page * limit, total)} / {total.toLocaleString('vi-VN')} hồ sơ</p>{totalPages > 1 && <><div className="flex items-center gap-2 sm:hidden" aria-label="Phân trang hồ sơ Creator"><Button type="button" size="icon" variant="outline" aria-label="Trang trước" disabled={page <= 1} onClick={() => onPage(page - 1)}><ChevronLeft aria-hidden="true" className="size-4" /></Button><span className="text-xs tabular-nums">{page} / {totalPages}</span><Button type="button" size="icon" variant="outline" aria-label="Trang sau" disabled={page >= totalPages} onClick={() => onPage(page + 1)}><ChevronRight aria-hidden="true" className="size-4" /></Button></div><Pagination page={page} totalPages={totalPages} onPageChange={onPage} className="hidden shrink-0 pt-0 sm:flex" /></>}</div>}
    </CardContent>
  </Card>;
}
