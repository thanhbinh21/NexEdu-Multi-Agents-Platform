import Link from 'next/link';
import { ArrowRight, CheckCircle2, Clock3, ReceiptText, Wallet, XCircle } from 'lucide-react';
import { getMyOrdersAction, type OrderDto } from '@/app/actions/payment';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { PageHeader } from '@/components/ui/page-header';
import { MetricCard } from '@/components/ui/metric-card';
import { StatusBadge } from '@/components/ui/status-badge';
import { EmptyState, ErrorState } from '@/components/ui/empty-state';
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
          <Button asChild variant="outline" className="rounded-xl font-bold bg-white/70 shadow-xs">
            <Link href="/dashboard/creator-paths">
              Nội dung Creator của tôi
              <ArrowRight className="ml-2 size-4" />
            </Link>
          </Button>
        }
      />

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
        <MetricCard
          label="Tổng đơn"
          value={result.success ? orders.length.toLocaleString('vi-VN') : '—'}
          hint="Tất cả giao dịch"
          icon={<ReceiptText className="size-5" />}
          tone="default"
        />
        <MetricCard
          label="Đã thanh toán"
          value={result.success ? completedCount.toLocaleString('vi-VN') : '—'}
          hint="Quyền học được kiểm tra riêng"
          icon={<CheckCircle2 className="size-5" />}
          tone="success"
        />
        <MetricCard
          label="Chờ thanh toán"
          value={result.success ? pendingCount.toLocaleString('vi-VN') : '—'}
          hint="Đang chờ xác nhận"
          icon={<Clock3 className="size-5" />}
          tone="warning"
        />
        <MetricCard
          label="Cần thanh toán lại"
          value={result.success ? retryableCount.toLocaleString('vi-VN') : '—'}
          hint="Hết hạn hoặc lỗi"
          icon={<XCircle className="size-5" />}
          tone="danger"
        />
        <MetricCard
          label="Tổng đã chi"
          value={result.success ? paidAmount : '—'}
          hint="Đã hoàn tất thanh toán"
          icon={<Wallet className="size-5" />}
          tone="primary"
        />
      </div>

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

      <div className="space-y-4">
        {orders.map((order) => (
          <Card key={order.id} className="glass-panel rounded-2xl border-white/70">
            <CardHeader className="flex flex-col gap-3 pb-3 md:flex-row md:items-start md:justify-between border-b border-white/50">
              <div className="min-w-0">
                <CardTitle className="break-all text-base font-bold text-foreground">Đơn #{order.paymentCode}</CardTitle>
                <p className="mt-1 text-xs text-muted-foreground">{formatDate(order.createdAt)}</p>
              </div>
              {order.checkoutEnabled === false && order.status === 'PENDING'
                ? <span className="text-xs font-semibold text-muted-foreground">Đơn đang chờ · thanh toán đang tắt</span>
                : <StatusBadge status={order.status} customLabel={order.status === 'EXPIRED' ? 'Thất bại (hết hạn)' : undefined} size="sm" />}
            </CardHeader>
            <CardContent className="space-y-4 pt-4 text-sm">
              <div className="grid gap-3 sm:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
                <div>
                  <p className="text-xs font-medium text-muted-foreground">
                    {order.productType === 'CREATOR_PATH' ? 'Lộ trình Creator' : 'Khóa học'}
                  </p>
                  <p className="mt-1 font-semibold text-foreground">{courseLabel(order)}</p>
                </div>
                <div>
                  <p className="text-xs font-medium text-muted-foreground">Tổng tiền</p>
                  <p className="mt-1 font-semibold tabular-nums text-foreground">{formatCurrency(order.amount, order.currency)}</p>
                </div>
              </div>
              <div className="flex min-w-0 flex-col items-stretch gap-3 border-t border-border/60 pt-4 sm:items-end">
                {order.checkoutEnabled === false && <p className="text-xs text-muted-foreground">Chức năng thanh toán trực tuyến hiện tạm đóng. Lịch sử đơn hàng và quyền học của bạn vẫn được giữ nguyên.</p>}
                {order.productType === 'CREATOR_PATH' && order.creatorPathSlug ? (
                  <Button asChild variant={order.status === 'COMPLETED' || order.status === 'PENDING' ? 'default' : 'outline'} className="h-10 gap-2 sm:w-auto">
                    <Link href={`/creator-paths/${encodeURIComponent(order.creatorPathSlug)}`}>
                      <ArrowRight className="size-4" aria-hidden="true" />{order.status === 'PENDING' ? 'Tiếp tục thanh toán' : order.status === 'COMPLETED' ? 'Vào lộ trình' : 'Xem lộ trình'}
                    </Link>
                  </Button>
                ) : order.courseId ? (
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
                ) : null}
              </div>
            </CardContent>
          </Card>
        ))}
      </div>
    </section>
  );
}
