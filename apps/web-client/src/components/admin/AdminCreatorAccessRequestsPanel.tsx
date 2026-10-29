'use client';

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
import { Mail, RefreshCw, Search } from 'lucide-react';

type PendingAction = { id: string; action: 'approve' | 'reject' | 'revoke' | 'reissue'; email: string } | null;

const statusLabels: Record<string, string> = {
  PENDING: 'Chờ duyệt', APPROVED: 'Đã duyệt', REJECTED: 'Từ chối', REVOKED: 'Đã thu hồi',
};
const deliveryLabels: Record<string, string> = {
  NOT_SENT: 'Chưa gửi', PENDING: 'Đang gửi', SENT: 'Đã gửi', SIMULATED: 'Email mô phỏng', FAILED: 'Gửi thất bại', UNKNOWN: 'Chưa xác định',
};

export function AdminCreatorAccessRequestsPanel() {
  const [requests, setRequests] = useState<CreatorAccessRequestDto[]>([]);
  const [query, setQuery] = useState('');
  const [status, setStatus] = useState('PENDING');
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [confirm, setConfirm] = useState<PendingAction>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    const result = await listCreatorAccessRequestsAdminAction({
      ...(status === 'ALL' ? {} : { status }), ...(query.trim() ? { search: query.trim() } : {}), limit: 100,
    });
    if (!result.success) setError(result.message || 'Không tải được yêu cầu.');
    else setRequests(result.requests);
    setLoading(false);
  }, [query, status]);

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
      toast('error', 'Không thể cập nhật', result.message || 'Hãy tải lại và thử lại.');
      return false;
    }
    toast('success', 'Đã cập nhật yêu cầu', result.message || 'Trạng thái đã được lưu.');
    await load();
    return true;
  };

  const visibleRequests = requests;

  return (
    <div className="space-y-6">
      <PageHeader title="Yêu cầu đăng ký Creator" description="Xem xét email yêu cầu tạo tài khoản. Phê duyệt lời mời chưa cấp quyền đóng góp nội dung." />
      <Card className="glass-panel border-white/70">
        <CardHeader>
          <CardTitle className="text-base">Danh sách yêu cầu</CardTitle>
          <CardDescription>Admin duyệt lời mời tại đây. Hồ sơ chuyên môn được xem xét riêng sau khi Creator đăng ký.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex flex-col gap-3 sm:flex-row">
            <div className="relative flex-1"><Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" /><Input aria-label="Tìm email" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Tìm email…" className="pl-9" /></div>
            <select aria-label="Lọc trạng thái" value={status} onChange={(event) => setStatus(event.target.value)} className="h-10 rounded-xl border border-input bg-background px-3 text-sm">
              <option value="PENDING">Chờ duyệt</option><option value="APPROVED">Đã duyệt</option><option value="REJECTED">Từ chối</option><option value="REVOKED">Đã thu hồi</option><option value="ALL">Tất cả</option>
            </select>
            <Button type="button" variant="outline" onClick={() => void load()} disabled={loading}><RefreshCw className="mr-2 size-4" />Tải lại</Button>
          </div>
          {error ? <ErrorState title="Không tải được yêu cầu" description={error} onRetry={() => void load()} /> : loading ? <LoadingState title="Đang tải yêu cầu…" /> : visibleRequests.length === 0 ? <EmptyState title="Chưa có yêu cầu phù hợp" description="Yêu cầu đăng ký Creator sẽ xuất hiện tại đây." /> : (
            <div className="divide-y divide-border overflow-hidden rounded-xl border border-border bg-white/55">
              {visibleRequests.map((request) => {
                const usable = request.status === 'APPROVED' && !request.invitationUsedAt;
                return <article key={request.id} className="flex flex-col gap-3 p-4 lg:flex-row lg:items-center lg:justify-between">
                  <div className="min-w-0 space-y-2">
                    <p className="break-all font-semibold text-foreground">{request.email}</p>
                    <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                      <StatusBadge status={request.status} />
                      <span>Gửi: {deliveryLabels[request.emailDeliveryStatus] || request.emailDeliveryStatus}</span>
                      {request.invitationExpiresAt && <span>Hết hạn: {new Date(request.invitationExpiresAt).toLocaleDateString('vi-VN')}</span>}
                      {request.invitationUsedAt && <span>Đã dùng: {new Date(request.invitationUsedAt).toLocaleDateString('vi-VN')}</span>}
                    </div>
                    <p className="text-xs text-muted-foreground">Nhận yêu cầu: {new Date(request.createdAt).toLocaleString('vi-VN')}</p>
                    {request.emailDeliveryError && <p role="status" className="text-xs text-amber-800">Email chưa được xác nhận. Có thể cấp lại lời mời để tạo mã mới.</p>}
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {['PENDING', 'REJECTED'].includes(request.status) && <Button size="sm" disabled={busyId === request.id} onClick={() => setConfirm({ id: request.id, action: 'approve', email: request.email })}>Duyệt và gửi</Button>}
                    {request.status === 'PENDING' && <Button size="sm" variant="outline" disabled={busyId === request.id} onClick={() => setConfirm({ id: request.id, action: 'reject', email: request.email })}>Từ chối</Button>}
                    {usable && <>
                      <Button size="sm" variant="outline" disabled={busyId === request.id} onClick={() => setConfirm({ id: request.id, action: 'reissue', email: request.email })}><Mail className="mr-1 size-3.5" />Cấp lại mã</Button>
                      <Button size="sm" variant="destructive" disabled={busyId === request.id} onClick={() => setConfirm({ id: request.id, action: 'revoke', email: request.email })}>Thu hồi</Button>
                    </>}
                  </div>
                </article>;
              })}
            </div>
          )}
        </CardContent>
      </Card>
      <ConfirmDialog
        isOpen={Boolean(confirm)}
        onClose={() => setConfirm(null)}
        onConfirm={() => update(confirm?.action || 'approve')}
        title={confirm?.action === 'approve' ? 'Duyệt yêu cầu và gửi lời mời?' : confirm?.action === 'reject' ? 'Từ chối yêu cầu?' : confirm?.action === 'revoke' ? 'Thu hồi lời mời?' : 'Cấp lại lời mời?'}
        message={confirm?.action === 'approve' ? `Gửi một mã mời mới tới ${confirm.email}. Thao tác này chỉ mở đăng ký, chưa cấp quyền Creator.` : confirm?.action === 'reject' ? `Từ chối yêu cầu của ${confirm.email}?` : confirm?.action === 'revoke' ? `Mã mời hiện tại của ${confirm?.email} sẽ mất hiệu lực.` : `Mã cũ của ${confirm?.email} sẽ mất hiệu lực và hệ thống gửi mã mới.`}
      />
    </div>
  );
}
