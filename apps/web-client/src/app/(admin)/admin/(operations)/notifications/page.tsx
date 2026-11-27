'use client';

import { useEffect, useMemo, useState } from 'react';
import { AlertTriangle, Bell, CheckCircle2, Mail, Send } from 'lucide-react';
import { PageHeader } from '@/components/ui/page-header';
import { MetricCard } from '@/components/ui/metric-card';
import { EmptyState, ErrorState, LoadingState } from '@/components/ui/empty-state';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { StatusBadge } from '@/components/ui/status-badge';
import {
  getAdminNotificationHistoryAction,
  type AdminNotificationHistoryDto,
} from '@/app/actions/admin';
import { AdminNotificationBroadcastPanel } from '@/components/admin/admin-notification-broadcast-panel';

export default function AdminNotificationsPage() {
  const [items, setItems] = useState<AdminNotificationHistoryDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    (async () => {
      setLoading(true);
      const result = await getAdminNotificationHistoryAction({ page: 1, limit: 30 });
      if (result.success && result.data) {
        setItems(result.data.items);
        setError('');
      } else {
        setError(result.message || 'Không tải được lịch sử thông báo.');
      }
      setLoading(false);
    })();
  }, []);

  const summary = useMemo(() => {
    const sent = items.filter((item) => ['SENT', 'DELIVERED', 'SUCCESS'].includes(item.status)).length;
    const failed = items.filter((item) => ['FAILED', 'ERROR'].includes(item.status)).length;
    const email = items.filter((item) => item.channel === 'EMAIL').length;
    return { sent, failed, email };
  }, [items]);

  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow="Hệ thống"
        title="Lịch sử thông báo"
        description="Theo dõi toàn bộ thông báo hệ thống đã phát sinh từ payment, enrollment, payout và support."
        variant="workspace"
      />

      <AdminNotificationBroadcastPanel />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <MetricCard label="Tổng bản ghi" value={loading ? '...' : String(items.length)} hint="30 bản ghi mới nhất" icon={<Bell className="size-5" />} tone="default" />
        <MetricCard label="Gửi thành công" value={loading ? '...' : String(summary.sent)} hint="Theo trạng thái trả về" icon={<CheckCircle2 className="size-5" />} tone="success" />
        <MetricCard label="Lỗi gửi" value={loading ? '...' : String(summary.failed)} hint="Cần kiểm tra trạng thái xử lý" icon={<AlertTriangle className="size-5" />} tone={summary.failed > 0 ? 'danger' : 'default'} />
        <MetricCard label="Email" value={loading ? '...' : String(summary.email)} hint="Kênh EMAIL" icon={<Mail className="size-5" />} tone="primary" />
      </div>

      {error && <div className="rounded-xl border border-destructive/50 bg-destructive/10 p-4 text-sm font-semibold text-destructive">{error}</div>}

      <Card className="glass-panel rounded-2xl border-white/70">
        <CardHeader className="border-b border-white/50 pb-4">
          <CardTitle className="text-base font-bold text-foreground">Danh sách thông báo</CardTitle>
          <CardDescription className="text-xs text-muted-foreground">Mã tham chiếu giúp tra cứu trạng thái gửi khi cần hỗ trợ.</CardDescription>
        </CardHeader>
        <CardContent className="pt-5">
          {loading ? (
            <LoadingState title="Đang tải lịch sử thông báo..." />
          ) : error && items.length === 0 ? (
            <ErrorState title="Chưa thể tải lịch sử thông báo" description={error} />
          ) : items.length === 0 ? (
            <EmptyState
              icon={Send}
              title="Chưa có thông báo nào"
              description="Các thông báo tự động từ hệ thống sẽ được ghi nhận tại đây."
            />
          ) : (
            <div className="overflow-x-auto rounded-xl border border-white/70">
              <Table>
                <TableHeader>
                  <TableRow className="border-b border-white/50 hover:bg-transparent">
                    <TableHead className="font-bold text-muted-foreground">Thông báo</TableHead>
                    <TableHead className="font-bold text-muted-foreground">Loại</TableHead>
                    <TableHead className="font-bold text-muted-foreground">Kênh</TableHead>
                    <TableHead className="font-bold text-muted-foreground">Trạng thái</TableHead>
                    <TableHead className="font-bold text-muted-foreground">Trace / Event ID</TableHead>
                    <TableHead className="font-bold text-muted-foreground">Thời gian</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {items.map((item) => (
                    <TableRow key={item.id} className="border-b border-white/40 align-top hover:bg-white/50">
                      <TableCell className="max-w-[340px]">
                        <p className="font-bold text-foreground">{item.title}</p>
                        <p className="mt-1 line-clamp-2 text-xs text-muted-foreground">{item.body}</p>
                      </TableCell>
                      <TableCell className="font-mono text-xs font-semibold text-foreground">{item.type}</TableCell>
                      <TableCell className="text-xs text-muted-foreground font-semibold">{item.channel}</TableCell>
                      <TableCell><StatusBadge status={item.status} size="sm" /></TableCell>
                      <TableCell className="font-mono text-xs text-muted-foreground">
                        {item.traceId || item.eventId || '—'}
                      </TableCell>
                      <TableCell className="whitespace-nowrap text-xs text-muted-foreground">
                        {new Date(item.createdAt).toLocaleString('vi-VN')}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
