'use client';
import { safeCreatorActionError } from '@/lib/creator/safe-action-error';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { listCreatorAccessRequestsAdminAction, updateCreatorAccessRequestAdminAction, type CreatorAccessRequestDto } from '@/app/actions/auth';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { EmptyState, ErrorState, LoadingState } from '@/components/ui/empty-state';
import { Input } from '@/components/ui/input';
import { SoftSelect } from '@/components/ui/soft-select';
import { StatusBadge } from '@/components/ui/status-badge';
import { ConfirmDialog } from '@/components/ui/dialog';
import { AdminTimeFilter } from '@/components/admin/AdminTimeFilter';
import { toast } from '@/components/ui/toast';
import { CheckCircle2, Mail, RefreshCw, Search, ShieldCheck } from 'lucide-react';
import { DEFAULT_ADMIN_TIME_ZONE, resolveAdminTimeRange, type AdminTimeFilterValue } from '@/lib/admin-time';

type PendingAction = { id: string; action: 'reject' | 'revoke' | 'reissue'; email: string } | null;

const statusLabels: Record<string, string> = {
  PENDING: 'Chờ duyệt', APPROVED: 'Đã duyệt', REJECTED: 'Từ chối', REVOKED: 'Đã thu hồi',
};
const deliveryLabels: Record<string, string> = {
  NOT_SENT: 'Chưa gửi', PENDING: 'Đang gửi', SENT: 'Đã gửi', SIMULATED: 'Chưa xác nhận', FAILED: 'Chưa gửi được', UNKNOWN: 'Chưa xác nhận',
};

const statusOptions = [
  { value: 'APPROVED', label: 'Đang có trong whitelist' },
  { value: 'PENDING', label: 'Chờ duyệt' },
  { value: 'REJECTED', label: 'Đã từ chối' },
  { value: 'REVOKED', label: 'Đã thu hồi' },
  { value: 'ALL', label: 'Tất cả trạng thái' },
];

type AdminCreatorAccessRequestsPanelProps = {
  timeFilter: AdminTimeFilterValue;
  onApplyTimeFilter: (value: AdminTimeFilterValue) => void;
  onResetTimeFilter: () => void;
};

export function AdminCreatorAccessRequestsPanel({ timeFilter, onApplyTimeFilter, onResetTimeFilter }: AdminCreatorAccessRequestsPanelProps) {
  const [requests, setRequests] = useState<CreatorAccessRequestDto[]>([]);
  const [total, setTotal] = useState(0);
  const [now, setNow] = useState<number | null>(null);
  const [query, setQuery] = useState('');
  const [status, setStatus] = useState('APPROVED');
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [confirm, setConfirm] = useState<PendingAction>(null);
  const range = useMemo(
    () => resolveAdminTimeRange(timeFilter),
    [timeFilter],
  );

  const loadVersion = useRef(0);
  const load = useCallback(async () => {
    const version = ++loadVersion.current;
    setLoading(true);
    setError('');
    try {
      const result = await listCreatorAccessRequestsAdminAction({
        ...(status === 'ALL' ? {} : { status }), ...(query.trim() ? { search: query.trim() } : {}),
        from: range.from, to: range.to, page, limit: 100,
      });
      if (version !== loadVersion.current) return;
      if (!result.success) {
        setError(safeCreatorActionError(undefined, 'Không tải được danh sách email.'));
        setRequests([]);
        setTotal(0);
      } else {
        setRequests(result.requests);
        setTotal(result.total);
      }
      setNow(Date.now());
    } catch {
      if (version !== loadVersion.current) return;
      setError(safeCreatorActionError(undefined, 'Không tải được danh sách email.'));
      setRequests([]);
      setTotal(0);
    } finally {
      if (version === loadVersion.current) setLoading(false);
    }
  }, [page, query, range.from, range.to, status]);

  useEffect(() => {
    const timeout = window.setTimeout(() => { void load(); }, 250);
    return () => { window.clearTimeout(timeout); loadVersion.current += 1; };
  }, [load]);

  const update = async (action: NonNullable<PendingAction>['action']) => {
    if (!confirm || busyId) return false;
    setBusyId(confirm.id);
    try {
      const result = await updateCreatorAccessRequestAdminAction(confirm.id, action);
      if (!result.success) {
        toast('error', 'Không thể cập nhật', safeCreatorActionError(undefined, 'Hãy tải lại và thử lại.'));
        return false;
      }
      toast(
        'success',
        action === 'reject' ? 'Đã từ chối yêu cầu email cũ' : action === 'revoke' ? 'Đã thu hồi quyền đăng ký' : 'Đã xử lý yêu cầu cấp lại lời mời',
        action === 'reject' ? 'Email này không được thêm vào whitelist.' : action === 'revoke' ? 'Lời mời hiện tại đã mất hiệu lực.' : 'Kiểm tra trạng thái gửi lời mời mới trong danh sách email.',
      );
      await load();
      return true;
    } catch {
      toast('error', 'Không thể cập nhật', safeCreatorActionError(undefined, 'Hãy tải lại và thử lại.'));
      return false;
    } finally {
      setBusyId(null);
    }
  };

  const emptyState = status === 'APPROVED'
    ? { title: 'Chưa có email trong whitelist', description: 'Email sẽ xuất hiện tại đây sau khi Admin duyệt hồ sơ Creator.' }
    : status === 'PENDING'
      ? { title: 'Không có email chờ xử lý', description: 'Email ghi nhận qua biểu mẫu cũ không thay thế hồ sơ chuyên môn đầy đủ.' }
      : { title: 'Không có email phù hợp', description: 'Thử đổi trạng thái hoặc từ khóa tìm kiếm.' };
  const listTitle = status === 'APPROVED'
    ? 'Email được phép đăng ký'
    : statusOptions.find((option) => option.value === status)?.label || 'Email Creator';
  const listDescription = status === 'APPROVED'
    ? 'Danh sách email đã được duyệt. Admin có thể theo dõi lời mời, gửi lại lời mời chưa sử dụng hoặc thu hồi quyền đăng ký.'
    : status === 'PENDING'
      ? 'Các email chờ duyệt được ghi nhận qua biểu mẫu cũ và chưa có hồ sơ chuyên môn đầy đủ. Không thể duyệt email riêng tại đây.'
      : 'Tra cứu trạng thái xử lý email Creator. Các email chưa được duyệt hoặc đã bị thu hồi không thể dùng để đăng ký.';

  return (
    <div className="min-w-0 space-y-5">
      <AdminTimeFilter compact
        value={timeFilter}
        onApply={(value) => { setPage(1); onApplyTimeFilter(value); }}
        onReset={() => { setPage(1); onResetTimeFilter(); }}
        disabled={loading}
      />
      <p className="text-xs leading-relaxed text-muted-foreground">Email được cho phép đăng ký khi Admin duyệt hồ sơ chuyên môn. Không duyệt email riêng; tài khoản Learner và lịch sử học được giữ nguyên.</p>
      <Card className="min-w-0 rounded-2xl border-white/80 bg-card/85 shadow-sm">
        <CardHeader className="border-b border-border/60 p-5">
          <CardTitle className="flex flex-wrap items-center gap-2 text-sm font-bold">
            <ShieldCheck className="size-5 text-primary" aria-hidden="true" />
            {listTitle}
            <span className="rounded-full bg-primary/10 px-2.5 py-1 text-xs font-semibold text-primary" aria-live="polite">
              {loading ? 'Đang tải…' : error ? 'Chưa tải được tổng số' : `${total.toLocaleString('vi-VN')} email phù hợp`}
            </span>
          </CardTitle>
          <CardDescription className="text-xs leading-relaxed">{listDescription} Hồ sơ chuyên môn và email được duyệt được xử lý trong cùng một lần xét duyệt. Bộ lọc thời gian dựa trên ngày tạo yêu cầu.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4 p-5">
          <div className="grid min-w-0 gap-3 lg:grid-cols-[minmax(0,1fr)_240px_auto]">
            <div className="relative flex-1"><Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" /><Input aria-label="Tìm email Creator" value={query} onChange={(event) => { setQuery(event.target.value); setPage(1); }} placeholder="Tìm email Creator…" className="rounded-xl bg-muted/40 pl-9" /></div>
            <SoftSelect
              aria-label="Lọc danh sách email"
              value={status}
              onValueChange={(value) => { setStatus(value); setPage(1); }}
              size="sm"
              className="min-w-0"
              options={statusOptions}
            />
            <Button type="button" variant="outline" onClick={() => void load()} disabled={loading}><RefreshCw className={`mr-2 size-4 ${loading ? 'animate-spin' : ''}`} />Tải lại</Button>
          </div>
          {error ? <ErrorState title="Không tải được danh sách email" description={error} onRetry={() => void load()} /> : loading ? <LoadingState title="Đang tải whitelist…" /> : requests.length === 0 ? <EmptyState title={emptyState.title} description={emptyState.description} /> : (
            <div className="divide-y divide-border/70 overflow-hidden rounded-xl border border-border/70 bg-background/40">
              {requests.map((request) => {
                const usable = request.status === 'APPROVED' && !request.invitationUsedAt;
                const invitationExpired = Boolean(now !== null && request.invitationExpiresAt && new Date(request.invitationExpiresAt).getTime() <= now);
                const statusLabel = request.status === 'APPROVED' ? 'Trong whitelist' : statusLabels[request.status] || 'Chưa xác định';
                const invitationLabel = request.invitationUsedAt
                  ? 'Tài khoản đã kích hoạt'
                  : invitationExpired
                    ? 'Lời mời đã hết hạn'
                    : deliveryLabels[request.emailDeliveryStatus] || 'Chưa xác định';
                return <article key={request.id} className="flex min-w-0 flex-col gap-4 p-4 lg:flex-row lg:items-center lg:justify-between">
                  <div className="min-w-0 space-y-2 lg:flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      {request.status === 'APPROVED' ? <CheckCircle2 className="size-4 shrink-0 text-emerald-600" aria-label="Email có trong whitelist" /> : null}
                      <p className="break-all text-sm font-semibold text-foreground">{request.email}</p>
                      <StatusBadge status={request.status} customLabel={statusLabel} size="sm" className="text-xs normal-case tracking-normal" />
                    </div>
                    <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                      <span>Lời mời: {invitationLabel}</span>
                      {request.invitationExpiresAt && <span>Hết hạn: {new Date(request.invitationExpiresAt).toLocaleDateString('vi-VN', { timeZone: DEFAULT_ADMIN_TIME_ZONE })}</span>}
                      {request.invitationUsedAt && <span>Kích hoạt: {new Date(request.invitationUsedAt).toLocaleDateString('vi-VN', { timeZone: DEFAULT_ADMIN_TIME_ZONE })}</span>}
                    </div>
                    <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
                      <span>Ngày tạo yêu cầu: {new Date(request.createdAt).toLocaleString('vi-VN', { timeZone: DEFAULT_ADMIN_TIME_ZONE })}</span>
                      {request.reviewedAt && <span>Ngày xử lý: {new Date(request.reviewedAt).toLocaleString('vi-VN', { timeZone: DEFAULT_ADMIN_TIME_ZONE })}</span>}
                    </div>
                    {request.status === 'APPROVED' && !request.invitationUsedAt && request.emailDeliveryError && <p role="status" className="text-xs text-amber-800">Chưa xác nhận gửi được email. Bạn có thể gửi lại lời mời để tạo mã mới.</p>}
                    {request.status === 'PENDING' && <p className="text-xs text-amber-800">Email này được ghi nhận qua biểu mẫu cũ, chưa có hồ sơ chuyên môn đầy đủ và không thể được duyệt riêng.</p>}
                  </div>
                  <div className="flex shrink-0 flex-wrap gap-2">
                    {request.status === 'PENDING' && <Button size="sm" variant="outline" disabled={busyId === request.id} onClick={() => setConfirm({ id: request.id, action: 'reject', email: request.email })}>Từ chối</Button>}
                    {usable && <>
                      <Button size="sm" variant="outline" disabled={busyId === request.id} onClick={() => setConfirm({ id: request.id, action: 'reissue', email: request.email })}><Mail className="mr-1 size-3.5" />Gửi lại lời mời</Button>
                      <Button size="sm" variant="destructive" className="bg-[color-mix(in_srgb,hsl(var(--destructive))_85%,black)] hover:bg-[color-mix(in_srgb,hsl(var(--destructive))_75%,black)]" disabled={busyId === request.id} onClick={() => setConfirm({ id: request.id, action: 'revoke', email: request.email })}>Thu hồi</Button>
                    </>}
                    {request.status === 'APPROVED' && request.invitationUsedAt && <span className="self-center text-xs font-medium text-emerald-700">Email đã được dùng để kích hoạt Creator</span>}
                  </div>
                </article>;
              })}
            </div>
          )}
          {!error && !loading && total > 100 && <div className="flex flex-col gap-3 border-t border-border pt-4 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-sm text-muted-foreground">Hiển thị {(page - 1) * 100 + 1}–{Math.min(page * 100, total)} trong {total} email</p>
            <div className="flex gap-2">
              <Button type="button" variant="outline" size="sm" disabled={page <= 1} onClick={() => setPage((value) => value - 1)}>Trang trước</Button>
              <Button type="button" variant="outline" size="sm" disabled={page * 100 >= total} onClick={() => setPage((value) => value + 1)}>Trang tiếp</Button>
            </div>
          </div>}
        </CardContent>
      </Card>
      <ConfirmDialog
        isOpen={Boolean(confirm)}
        onClose={() => setConfirm(null)}
        onConfirm={() => update(confirm?.action || 'reject')}
        loading={Boolean(busyId)}
        variant={confirm?.action === 'reissue' ? 'default' : 'danger'}
        confirmLabel={confirm?.action === 'reissue' ? 'Cấp lại lời mời' : confirm?.action === 'revoke' ? 'Thu hồi quyền' : 'Từ chối'}
        confirmButtonClassName={confirm?.action !== 'reissue' ? 'bg-[color-mix(in_srgb,hsl(var(--destructive))_85%,black)] hover:bg-[color-mix(in_srgb,hsl(var(--destructive))_75%,black)]' : undefined}
        title={confirm?.action === 'reject' ? 'Từ chối yêu cầu email cũ?' : confirm?.action === 'revoke' ? 'Thu hồi quyền đăng ký Creator?' : 'Gửi lại lời mời Creator?'}
        message={confirm?.action === 'reject' ? `Từ chối yêu cầu email cũ của ${confirm.email}? Email này sẽ không được thêm vào whitelist.` : confirm?.action === 'revoke' ? `Thu hồi quyền đăng ký của ${confirm?.email}? Lời mời hiện tại sẽ mất hiệu lực.` : `Lời mời hiện tại của ${confirm?.email} sẽ mất hiệu lực. Hệ thống tạo lời mời mới và yêu cầu gửi đến email đã duyệt.`}
      />
    </div>
  );
}
