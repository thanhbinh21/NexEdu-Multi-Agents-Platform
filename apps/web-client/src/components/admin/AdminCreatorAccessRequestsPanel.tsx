'use client';
import { safeCreatorActionError } from '@/lib/creator/safe-action-error';

import { useCallback, useEffect, useState } from 'react';
import { listCreatorAccessRequestsAdminAction, updateCreatorAccessRequestAdminAction, type CreatorAccessRequestDto } from '@/app/actions/auth';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { EmptyState, ErrorState, LoadingState } from '@/components/ui/empty-state';
import { Input } from '@/components/ui/input';
import { PageHeader } from '@/components/ui/page-header';
import { StatusBadge } from '@/components/ui/status-badge';
import { ConfirmDialog } from '@/components/ui/dialog';
import { toast } from '@/components/ui/toast';
import { CheckCircle2, Mail, RefreshCw, Search, ShieldCheck } from 'lucide-react';

type PendingAction = { id: string; action: 'approve' | 'reject' | 'revoke' | 'reissue'; email: string } | null;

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

export function AdminCreatorAccessRequestsPanel() {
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

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    const result = await listCreatorAccessRequestsAdminAction({
      ...(status === 'ALL' ? {} : { status }), ...(query.trim() ? { search: query.trim() } : {}), page, limit: 100,
    });
    if (!result.success) {
      setError(safeCreatorActionError(undefined, 'Không tải được danh sách email.'));
      setRequests([]);
      setTotal(0);
    } else {
      setRequests(result.requests);
      setTotal(result.total);
    }
    setNow(Date.now());
    setLoading(false);
  }, [page, query, status]);

  useEffect(() => {
    const timeout = window.setTimeout(() => { void load(); }, 250);
    return () => window.clearTimeout(timeout);
  }, [load]);

  const update = async (action: NonNullable<PendingAction>['action']) => {
    if (!confirm) return false;
    setBusyId(confirm.id);
    const result = await updateCreatorAccessRequestAdminAction(confirm.id, action);
    setBusyId(null);
    setConfirm(null);
    if (!result.success) {
      toast('error', 'Không thể cập nhật', safeCreatorActionError(undefined, 'Hãy tải lại và thử lại.'));
      return false;
    }
    toast(
      'success',
      action === 'approve' ? 'Đã thêm email vào whitelist' : action === 'reject' ? 'Đã từ chối hồ sơ Creator' : 'Đã cập nhật whitelist',
      action === 'approve' ? 'Lời mời tạo tài khoản Creator đang được gửi đến email đã duyệt.' : 'Trạng thái email đã được lưu.',
    );
    await load();
    return true;
  };

  const emptyState = status === 'APPROVED'
    ? { title: 'Chưa có email trong whitelist', description: 'Email sẽ xuất hiện tại đây sau khi Admin duyệt hồ sơ Creator.' }
    : status === 'PENDING'
      ? { title: 'Không có email chờ duyệt', description: 'Chỉ thêm email vào whitelist sau khi đã xem xét hồ sơ Creator.' }
      : { title: 'Không có email phù hợp', description: 'Thử đổi trạng thái hoặc từ khóa tìm kiếm.' };
  const listTitle = status === 'APPROVED'
    ? 'Email được phép đăng ký'
    : statusOptions.find((option) => option.value === status)?.label || 'Email Creator';
  const listDescription = status === 'APPROVED'
    ? 'Danh sách email đã được duyệt. Admin có thể theo dõi lời mời, gửi lại lời mời chưa sử dụng hoặc thu hồi quyền đăng ký.'
    : status === 'PENDING'
      ? 'Email chờ duyệt chưa thuộc whitelist. Chỉ duyệt sau khi đã xem xét hồ sơ ứng viên; quyết định này sẽ thêm email vào whitelist và gửi lời mời.'
      : 'Tra cứu trạng thái xử lý email Creator. Các email chưa được duyệt hoặc đã bị thu hồi không thể dùng để đăng ký.';

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Quản lý quyền đăng ký Creator"
        title="Whitelist email Creator"
        description="Theo dõi các email đã được duyệt để tạo tài khoản Creator. Admin xem xét hồ sơ một lần; khi duyệt, email được thêm vào whitelist và hệ thống gửi lời mời. Learner vẫn giữ nguyên tài khoản và lịch sử học."
      />
      <Card className="glass-panel border-white/70">
        <CardHeader>
          <CardTitle className="flex flex-wrap items-center gap-2 text-base">
            <ShieldCheck className="size-5 text-primary" aria-hidden="true" />
            {listTitle}
            <span className="rounded-full bg-primary/10 px-2.5 py-1 text-xs font-semibold text-primary" aria-live="polite">
              {loading ? 'Đang tải…' : `${total} email`}
            </span>
          </CardTitle>
          <CardDescription>{listDescription} Hồ sơ chuyên môn và email được duyệt được xử lý trong cùng một lần xét duyệt.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex flex-col gap-3 sm:flex-row">
            <div className="relative flex-1"><Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" /><Input aria-label="Tìm email Creator" value={query} onChange={(event) => { setQuery(event.target.value); setPage(1); }} placeholder="Tìm email Creator…" className="pl-9" /></div>
            <select aria-label="Lọc danh sách email" value={status} onChange={(event) => { setStatus(event.target.value); setPage(1); }} className="h-10 rounded-xl border border-input bg-background px-3 text-sm">
              {statusOptions.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
            </select>
            <Button type="button" variant="outline" onClick={() => void load()} disabled={loading}><RefreshCw className={`mr-2 size-4 ${loading ? 'animate-spin' : ''}`} />Tải lại</Button>
          </div>
          {error ? <ErrorState title="Không tải được danh sách email" description={error} onRetry={() => void load()} /> : loading ? <LoadingState title="Đang tải whitelist…" /> : requests.length === 0 ? <EmptyState title={emptyState.title} description={emptyState.description} /> : (
            <div className="divide-y divide-border overflow-hidden rounded-xl border border-border bg-white/55">
              {requests.map((request) => {
                const usable = request.status === 'APPROVED' && !request.invitationUsedAt;
                const invitationExpired = Boolean(now !== null && request.invitationExpiresAt && new Date(request.invitationExpiresAt).getTime() <= now);
                const statusLabel = request.status === 'APPROVED' ? 'Trong whitelist' : statusLabels[request.status] || 'Chưa xác định';
                const invitationLabel = request.invitationUsedAt
                  ? 'Tài khoản đã kích hoạt'
                  : invitationExpired
                    ? 'Lời mời đã hết hạn'
                    : deliveryLabels[request.emailDeliveryStatus] || 'Chưa xác định';
                return <article key={request.id} className="flex flex-col gap-3 p-4 lg:flex-row lg:items-center lg:justify-between">
                  <div className="min-w-0 space-y-2">
                    <div className="flex flex-wrap items-center gap-2">
                      {request.status === 'APPROVED' ? <CheckCircle2 className="size-4 shrink-0 text-emerald-600" aria-label="Email có trong whitelist" /> : null}
                      <p className="break-all font-semibold text-foreground">{request.email}</p>
                      <StatusBadge status={request.status} customLabel={statusLabel} size="sm" />
                    </div>
                    <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                      <span>Lời mời: {invitationLabel}</span>
                      {request.invitationExpiresAt && <span>Hết hạn: {new Date(request.invitationExpiresAt).toLocaleDateString('vi-VN')}</span>}
                      {request.invitationUsedAt && <span>Kích hoạt: {new Date(request.invitationUsedAt).toLocaleDateString('vi-VN')}</span>}
                    </div>
                    <p className="text-xs text-muted-foreground">{request.status === 'APPROVED' ? 'Được duyệt:' : 'Ghi nhận:'} {new Date(request.reviewedAt || request.createdAt).toLocaleString('vi-VN')}</p>
                    {request.status === 'APPROVED' && !request.invitationUsedAt && request.emailDeliveryError && <p role="status" className="text-xs text-amber-800">Chưa xác nhận gửi được email. Bạn có thể gửi lại lời mời để tạo mã mới.</p>}
                    {request.status === 'PENDING' && <p className="text-xs text-amber-800">Email này chưa được phép đăng ký. Chỉ duyệt sau khi đã xem xét hồ sơ ứng viên.</p>}
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {request.status === 'PENDING' && <Button size="sm" disabled={busyId === request.id} onClick={() => setConfirm({ id: request.id, action: 'approve', email: request.email })}>Duyệt hồ sơ & thêm whitelist</Button>}
                    {request.status === 'PENDING' && <Button size="sm" variant="outline" disabled={busyId === request.id} onClick={() => setConfirm({ id: request.id, action: 'reject', email: request.email })}>Từ chối</Button>}
                    {usable && <>
                      <Button size="sm" variant="outline" disabled={busyId === request.id} onClick={() => setConfirm({ id: request.id, action: 'reissue', email: request.email })}><Mail className="mr-1 size-3.5" />Gửi lại lời mời</Button>
                      <Button size="sm" variant="destructive" disabled={busyId === request.id} onClick={() => setConfirm({ id: request.id, action: 'revoke', email: request.email })}>Thu hồi</Button>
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
        onConfirm={() => update(confirm?.action || 'approve')}
        title={confirm?.action === 'approve' ? 'Duyệt hồ sơ và thêm email vào whitelist?' : confirm?.action === 'reject' ? 'Từ chối hồ sơ Creator?' : confirm?.action === 'revoke' ? 'Thu hồi quyền đăng ký Creator?' : 'Gửi lại lời mời Creator?'}
        message={confirm?.action === 'approve' ? `Sau khi xác nhận đã xem xét hồ sơ, ${confirm.email} sẽ được thêm vào whitelist và nhận lời mời tạo tài khoản Creator riêng.` : confirm?.action === 'reject' ? `Từ chối hồ sơ của ${confirm.email}? Email này sẽ không được thêm vào whitelist.` : confirm?.action === 'revoke' ? `Thu hồi quyền đăng ký của ${confirm?.email}? Lời mời hiện tại sẽ mất hiệu lực.` : `Lời mời hiện tại của ${confirm?.email} sẽ mất hiệu lực và hệ thống gửi lời mời mới.`}
      />
    </div>
  );
}
