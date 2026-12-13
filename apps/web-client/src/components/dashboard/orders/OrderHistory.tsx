import Link from 'next/link';
import { ArrowRight, CheckCircle2, Clock3, ReceiptText, Wallet, XCircle } from 'lucide-react';
import { getMyOrdersAction, type OrderDto } from '@/app/actions/payment';
import { Button } from '@/components/ui/button';
import { PageHeader } from '@/components/ui/page-header';
import { MetricCard } from '@/components/ui/metric-card';
import { StatusBadge } from '@/components/ui/status-badge';
import { EmptyState, ErrorState } from '@/components/ui/empty-state';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { withReturnIntent } from '@/lib/return-intent';
import { ContinuePaymentButton } from './ContinuePaymentButton';
import { PageRetry } from '@/components/ui/page-retry';
import { formatDateTimeVi, formatVnd } from '@/lib/format';

function formatCurrency(amount: number, currency: string) {
  if (currency === 'VND' || !currency) return formatVnd(amount);
  const num = Number(amount);
  return Number.isFinite(num) ? `${num.toLocaleString('vi-VN')} ${currency}` : '—';
}

function formatDate(value: string) {
  return formatDateTimeVi(value);
}

function courseLabel(order: OrderDto) {
  return order.productTitle || order.courseTitle || (order.productType === 'CREATOR_PATH' ? 'Lộ trình Creator' : 'Khóa học đã đăng ký');
}

function OrderAction({ order }: { order: OrderDto }) {
  if (order.productType === 'CREATOR_PATH' && order.creatorPathSlug) {
    return (
      <Button asChild size="sm" variant={order.status === 'COMPLETED' || order.status === 'PENDING' ? 'default' : 'outline'} className="h-9 gap-1.5 rounded-xl">
        <Link href={`/creator-paths/${encodeURIComponent(order.creatorPathSlug)}`}>
          <ArrowRight className="size-3.5" aria-hidden="true" />
          {order.status === 'PENDING' ? 'Tiếp tục thanh toán' : order.status === 'COMPLETED' ? 'Vào lộ trình' : 'Xem lộ trình'}
        </Link>
      </Button>
    );
  }
  if (order.courseId) {
    return (
      <ContinuePaymentButton
        order={{ ...order, courseId: order.courseId }}
        label={order.status === 'PENDING'
          ? 'Tiếp tục thanh toán'
          : order.status === 'COMPLETED'
            ? 'Kiểm tra quyền học'
            : order.status === 'REFUNDED'
              ? 'Xem trạng thái'
              : 'Thanh toán lại'}
      />
    );
  }
  return null;
}

export async function OrderHistory() {
  const result = await getMyOrdersAction();
  const sessionExpired = !result.success && result.code === 401;
  const orders = result.data ?? [];
  const checkoutDisabled = orders.some((order) => order.checkoutEnabled === false);
  const completedCount = orders.filter((order) => order.status === 'COMPLETED').length;
  const pendingCount = orders.filter((order) => order.status === 'PENDING').length;
  const retryableCount = orders.filter((order) => order.status === 'EXPIRED' || order.status === 'FAILED').length;
  const paidByCurrency = new Map<string, number>();
  for (const order of orders.filter((order) => order.status === 'COMPLETED')) {
    paidByCurrency.set(order.currency, (paidByCurrency.get(order.currency) ?? 0) + Number(order.amount));
  }
  const paidAmount = [...paidByCurrency].map(([currency, amount]) => formatCurrency(amount, currency)).join(' · ') || '0 đ';

  return (
    <section className="space-y-6">
      <PageHeader
        eyebrow="Thanh toán"
        title="Lịch sử đơn hàng"
        description={checkoutDisabled ? 'Theo dõi lịch sử và quyền học. Chức năng thanh toán trực tuyến hiện tạm đóng; không thực hiện chuyển khoản.' : 'Theo dõi trạng thái giao dịch và kiểm tra quyền học của từng đơn hàng.'}
        variant="workspace"
        actions={
          <Button asChild variant="outline" className="rounded-xl">
            <Link href="/dashboard/creator-paths">
              Nội dung Creator của tôi
              <ArrowRight className="ml-1.5 size-4" />
            </Link>
          </Button>
        }
      />

      <div className="grid gap-3.5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
        <MetricCard
          label="Tổng đơn"
          value={result.success ? orders.length.toLocaleString('vi-VN') : '—'}
          hint="Tất cả giao dịch"
          icon={<ReceiptText className="size-4" />}
          tone="default"
        />
        <MetricCard
          label="Đã thanh toán"
          value={result.success ? completedCount.toLocaleString('vi-VN') : '—'}
          hint="Quyền học được kiểm tra riêng"
          icon={<CheckCircle2 className="size-4" />}
          tone="success"
        />
        <MetricCard
          label="Chờ thanh toán"
          value={result.success ? pendingCount.toLocaleString('vi-VN') : '—'}
          hint="Đang chờ xác nhận"
          icon={<Clock3 className="size-4" />}
          tone="warning"
        />
        <MetricCard
          label="Cần thanh toán lại"
          value={result.success ? retryableCount.toLocaleString('vi-VN') : '—'}
          hint="Hết hạn hoặc lỗi"
          icon={<XCircle className="size-4" />}
          tone="danger"
        />
        <MetricCard
          label="Tổng đã chi"
          value={result.success ? paidAmount : '—'}
          hint="Đã hoàn tất thanh toán"
          icon={<Wallet className="size-4" />}
          tone="primary"
        />
      </div>

      {checkoutDisabled && (
        <div className="rounded-xl border border-amber-200 bg-amber-50/70 px-4 py-3 text-xs text-amber-950">
          Chức năng thanh toán trực tuyến hiện tạm đóng. Lịch sử đơn hàng và quyền học của bạn vẫn được giữ nguyên.
        </div>
      )}

      {!result.success && (
        <ErrorState
          title="Không thể tải danh sách đơn hàng"
          description={sessionExpired ? (
            <>
              Phiên đăng nhập đã hết hạn.{' '}
              <Link className="font-semibold text-primary underline underline-offset-4" href={withReturnIntent('/login', '/dashboard/orders')}>
                Đăng nhập lại
              </Link>{' '}
              để tiếp tục xem đơn hàng.
            </>
          ) : 'Chưa tải được danh sách đơn hàng. Vui lòng thử lại.'}
          action={!sessionExpired ? <PageRetry /> : undefined}
        />
      )}

      {result.success && orders.length === 0 && (
        <EmptyState
          icon={Wallet}
          title="Bạn chưa có đơn hàng nào"
          description="Khi mua nội dung Creator, trạng thái thanh toán và mã hóa đơn sẽ xuất hiện tại đây."
          actionLabel="Khám phá Lộ trình Creator"
          actionHref="/creator-paths"
        />
      )}

      {result.success && orders.length > 0 && (
        <>
          {/* Desktop Full-Width Order Ledger */}
          <div className="hidden lg:block">
            <Table>
              <TableHeader>
                <TableRow className="hover:bg-transparent">
                  <TableHead>Mã đơn &amp; Thời gian</TableHead>
                  <TableHead>Sản phẩm</TableHead>
                  <TableHead>Trạng thái</TableHead>
                  <TableHead className="text-right">Tổng tiền</TableHead>
                  <TableHead className="text-right">Thao tác</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {orders.map((order) => (
                  <TableRow key={order.id}>
                    <TableCell className="whitespace-nowrap">
                      <p className="font-mono text-xs font-semibold text-slate-900">#{order.paymentCode}</p>
                      <p className="mt-0.5 text-xs font-normal text-slate-500 tabular-nums">{formatDate(order.createdAt)}</p>
                    </TableCell>
                    <TableCell className="max-w-md">
                      <p className="text-xs font-medium text-slate-500">
                        {order.productType === 'CREATOR_PATH' ? 'Lộ trình Creator' : 'Khóa học'}
                      </p>
                      <p className="mt-0.5 font-semibold text-slate-900">{courseLabel(order)}</p>
                    </TableCell>
                    <TableCell className="whitespace-nowrap">
                      {order.checkoutEnabled === false && order.status === 'PENDING' ? (
                        <span className="text-xs font-medium text-slate-500">Đang chờ · thanh toán đang tắt</span>
                      ) : (
                        <StatusBadge
                          status={order.status}
                          customLabel={order.status === 'EXPIRED' ? 'Thất bại (hết hạn)' : undefined}
                          size="sm"
                        />
                      )}
                    </TableCell>
                    <TableCell className="whitespace-nowrap text-right font-semibold tabular-nums text-slate-900">
                      {formatCurrency(order.amount, order.currency)}
                    </TableCell>
                    <TableCell className="whitespace-nowrap text-right">
                      <div className="inline-flex justify-end">
                        <OrderAction order={order} />
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>

          {/* Mobile / Tablet Stacked Ledger */}
          <div className="overflow-hidden rounded-2xl border border-slate-200/85 bg-white shadow-[0_1px_2px_rgba(15,23,42,0.04)] lg:hidden">
            <div className="divide-y divide-slate-100">
              {orders.map((order) => (
                <div key={order.id} className="space-y-3 p-4">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="break-all font-mono text-xs font-semibold text-slate-900">Đơn #{order.paymentCode}</p>
                      <p className="mt-0.5 text-xs text-slate-500 tabular-nums">{formatDate(order.createdAt)}</p>
                    </div>
                    {order.checkoutEnabled === false && order.status === 'PENDING' ? (
                      <span className="text-xs font-medium text-slate-500">Đơn đang chờ · thanh toán đang tắt</span>
                    ) : (
                      <StatusBadge
                        status={order.status}
                        customLabel={order.status === 'EXPIRED' ? 'Thất bại (hết hạn)' : undefined}
                        size="sm"
                      />
                    )}
                  </div>

                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-xs text-slate-500">
                        {order.productType === 'CREATOR_PATH' ? 'Lộ trình Creator' : 'Khóa học'}
                      </p>
                      <p className="text-sm font-semibold text-slate-900">{courseLabel(order)}</p>
                    </div>
                    <p className="text-sm font-semibold tabular-nums text-slate-900">
                      {formatCurrency(order.amount, order.currency)}
                    </p>
                  </div>

                  <div className="flex justify-end border-t border-slate-100 pt-3">
                    <OrderAction order={order} />
                  </div>
                </div>
              ))}
            </div>
          </div>
        </>
      )}
    </section>
  );
}
