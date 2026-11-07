'use client';

import { useEffect, useState, useCallback } from 'react';
import { scheduleTask } from '@/lib/schedule-task';
import Link from 'next/link';
import { ChevronLeft, ChevronRight, Info, Receipt, RotateCcw, Search } from 'lucide-react';
import { PageHeader } from '@/components/ui/page-header';
import { RefundOrderButton } from '@/components/admin/RefundOrderButton';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { EmptyState, LoadingState } from '@/components/ui/empty-state';
import { StatusBadge } from '@/components/ui/status-badge';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import {
  getAdminOrdersAction,
  type AdminOrderDto,
} from '@/app/actions/admin';

type OrderStatus = 'ALL' | 'PENDING' | 'COMPLETED' | 'FAILED' | 'EXPIRED' | 'REFUNDED';

const STATUS_FILTERS: { value: OrderStatus; label: string }[] = [
  { value: 'ALL', label: 'Tất cả' },
  { value: 'PENDING', label: 'Chờ TT' },
  { value: 'COMPLETED', label: 'Hoàn tất' },
  { value: 'FAILED', label: 'Thất bại' },
  { value: 'EXPIRED', label: 'Hết hạn' },
  { value: 'REFUNDED', label: 'Hoàn tiền' },
];

function formatVnd(v: number) {
  return `${v.toLocaleString('vi-VN')} đ`;
}

function getOrderTitle(order: AdminOrderDto) {
  const title = order.productTitle?.trim() || order.courseTitle?.trim();
  if (title) return title;
  if (order.productType === 'CREATOR_PATH') return 'Lộ trình Creator';
  return order.courseId ? `${order.courseId.slice(0, 12)}…` : 'Khóa học';
}

function formatDate(iso: string) {
  return new Date(iso).toLocaleString('vi-VN', {
    day: '2-digit', month: '2-digit', year: 'numeric',
    hour: '2-digit', minute: '2-digit',
  });
}

export default function AdminOrdersPage() {
  const [orders, setOrders] = useState<AdminOrderDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [statusFilter, setStatusFilter] = useState<OrderStatus>('ALL');
  const [search, setSearch] = useState('');
  const [searchInput, setSearchInput] = useState('');
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [total, setTotal] = useState(0);

  const fetchOrders = useCallback(async () => {
    setLoading(true);
    setError('');
    const result = await getAdminOrdersAction({
      page,
      limit: 20,
      status: statusFilter === 'ALL' ? undefined : statusFilter,
      userId: search || undefined,
    });
    if (result.success && result.data) {
      setOrders(result.data.orders);
      setTotalPages(result.data.pagination.totalPages);
      setTotal(result.data.pagination.total);
    } else {
      setError(result.message || 'Không thể tải danh sách đơn hàng.');
    }
    setLoading(false);
  }, [page, statusFilter, search]);

  useEffect(() => scheduleTask(() => void fetchOrders()), [fetchOrders]);

  function handleSearch(e: React.FormEvent) {
    e.preventDefault();
    setPage(1);
    setSearch(searchInput.trim());
  }

  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow="Tài chính"
        title="Quản lý đơn thanh toán"
        description="Theo dõi order vận hành và lịch sử lifecycle bất biến của từng payment order."
        variant="workspace"
      />

      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap gap-2">
          {STATUS_FILTERS.map((f) => (
            <button
              key={f.value}
              onClick={() => { setStatusFilter(f.value); setPage(1); }}
              className={`rounded-full border px-3.5 py-1 text-xs font-semibold transition-all ${
                statusFilter === f.value
                  ? 'bg-primary text-primary-foreground border-primary shadow-xs'
                  : 'border-white/70 bg-white/70 text-muted-foreground hover:bg-white/90 hover:text-foreground'
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>
        <form onSubmit={handleSearch} className="flex gap-2">
          <Input
            placeholder="Tìm theo userId..."
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            className="h-9 w-56 rounded-xl text-xs"
          />
          <Button type="submit" size="sm" variant="outline" className="rounded-xl h-9 gap-1 text-xs font-semibold bg-white/70 shadow-xs">
            <Search className="size-3.5" />
            Tìm
          </Button>
          {search && (
            <Button
              type="button"
              size="sm"
              variant="ghost"
              className="rounded-xl h-9 text-xs"
              onClick={() => { setSearch(''); setSearchInput(''); setPage(1); }}
            >
              Xóa lọc
            </Button>
          )}
        </form>
      </div>

      {error && <div className="rounded-xl border border-destructive/50 bg-destructive/10 p-4 text-sm font-semibold text-destructive">{error}</div>}

      <Card className="glass-panel rounded-2xl border-white/70">
        <CardHeader className="border-b border-white/50 pb-4">
          <div className="flex items-center justify-between">
            <CardTitle className="text-base font-bold text-foreground">Danh sách đơn hàng</CardTitle>
            <Button size="sm" variant="outline" className="rounded-xl h-8 gap-1.5 text-xs font-semibold bg-white/70 shadow-xs" onClick={fetchOrders} disabled={loading}>
              <RotateCcw className={`size-3.5 ${loading ? 'animate-spin' : ''}`} />
              Làm mới
            </Button>
          </div>
        </CardHeader>
        <CardContent className="pt-5">
          {loading ? (
            <LoadingState title="Đang tải danh sách đơn hàng..." />
          ) : orders.length === 0 ? (
            <EmptyState
              icon={Receipt}
              title="Không có đơn hàng nào"
              description={statusFilter !== 'ALL' ? `Không tìm thấy đơn hàng với trạng thái "${statusFilter}".` : 'Chưa có đơn hàng nào được tạo trong hệ thống.'}
            />
          ) : (
            <div className="overflow-x-auto rounded-xl border border-white/70">
              <Table>
                <TableHeader>
                  <TableRow className="border-b border-white/50 hover:bg-transparent">
                    <TableHead className="font-bold text-muted-foreground">Mã đơn</TableHead>
                    <TableHead className="font-bold text-muted-foreground">Nội dung mua</TableHead>
                    <TableHead className="font-bold text-muted-foreground">Số tiền</TableHead>
                    <TableHead className="font-bold text-muted-foreground">Trạng thái</TableHead>
                    <TableHead className="font-bold text-muted-foreground">Ngày tạo</TableHead>
                    <TableHead className="font-bold text-muted-foreground text-right">Chi tiết</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {orders.map((order) => (
                    <TableRow key={order.id} className="border-b border-white/40 hover:bg-white/50">
                      <TableCell className="font-mono text-xs">
                        <p className="font-bold text-foreground">{order.id.slice(0, 8)}…</p>
                        <p className="text-[11px] text-muted-foreground">{order.paymentCode}</p>
                      </TableCell>
                      <TableCell className="max-w-64 truncate">
                        <p className="font-semibold text-foreground text-xs">{getOrderTitle(order)}</p>
                        <p className="font-mono text-[11px] text-muted-foreground">user: {order.userId.slice(0, 8)}…</p>
                      </TableCell>
                      <TableCell className="text-xs font-bold text-foreground">
                        <p>{formatVnd(order.amount)}</p>
                        <p className="font-normal text-[11px] text-muted-foreground">{order.currency}</p>
                      </TableCell>
                      <TableCell><StatusBadge status={order.status} size="sm" /></TableCell>
                      <TableCell className="whitespace-nowrap text-xs text-muted-foreground">{formatDate(order.createdAt)}</TableCell>
                      <TableCell className="text-right">
                        <div className="flex items-center justify-end gap-2">
                          <Link href={`/admin/orders/${order.id}`}>
                            <Button variant="outline" size="sm" className="rounded-xl text-xs font-semibold bg-white/70 shadow-xs">
                              Timeline
                              <ChevronRight className="size-3.5 ml-1" />
                            </Button>
                          </Link>
                          {order.status === 'COMPLETED' && <RefundOrderButton orderId={order.id} onDone={() => void fetchOrders()} />}
                        </div>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}

          {!loading && orders.length > 0 && (
            <div className="mt-6 flex items-center justify-between border-t border-white/50 pt-4">
              <p className="text-xs font-semibold text-muted-foreground">
                Tổng {total.toLocaleString('vi-VN')} đơn · Trang {page}/{totalPages}
              </p>
              <div className="flex gap-2">
                <Button
                  size="sm"
                  variant="outline"
                  className="rounded-xl text-xs bg-white/70 shadow-xs"
                  disabled={page <= 1}
                  onClick={() => setPage((p) => p - 1)}
                >
                  <ChevronLeft className="size-4 mr-1" /> Trước
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  className="rounded-xl text-xs bg-white/70 shadow-xs"
                  disabled={page >= totalPages}
                  onClick={() => setPage((p) => p + 1)}
                >
                  Tiếp <ChevronRight className="size-4 ml-1" />
                </Button>
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      <div className="flex items-start gap-3 rounded-2xl border border-sky-200/80 bg-sky-50/70 p-4 shadow-xs">
        <Info className="size-5 text-sky-600 shrink-0 mt-0.5" />
        <div className="text-xs text-sky-900 leading-relaxed">
          <p className="font-bold">Order vận hành và lịch sử lifecycle</p>
          <p className="mt-1">
            Mỗi order có một trạng thái vận hành và chuỗi events bất biến ghi lại lifecycle: từ
            <code className="mx-1 rounded bg-sky-100 px-1 font-mono text-[11px]">ORDER_CREATED</code> →
            <code className="mx-1 rounded bg-sky-100 px-1 font-mono text-[11px]">PAYMENT_INSTRUCTIONS_GENERATED</code> →
            <code className="mx-1 rounded bg-sky-100 px-1 font-mono text-[11px]">PAYMENT_CALLBACK_RECEIVED</code> →
            <code className="mx-1 rounded bg-sky-100 px-1 font-mono text-[11px]">PAYMENT_VERIFIED</code> →
            <code className="mx-1 rounded bg-sky-100 px-1 font-mono text-[11px]">ORDER_COMPLETED</code>.
            Nhấp &ldquo;Timeline&rdquo; để xem chuỗi sự kiện chi tiết.
          </p>
        </div>
      </div>
    </div>
  );
}
