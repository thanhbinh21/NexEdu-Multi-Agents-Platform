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

function formatCurrency(amount: number, currency: string) {
  return `${Number(amount).toLocaleString('vi-VN')} ${currency === 'VND' ? 'đ' : currency}`;
}

function formatDate(value: string) {
  return new Date(value).toLocaleString('vi-VN');
}

function courseLabel(order: OrderDto) {
  return order.courseTitle || `Khóa học ${order.courseId.slice(0, 8)}...`;
}

export async function OrderHistory() {
  const result = await getMyOrdersAction();
  const sessionExpired = !result.success && result.code === 401;
  const orders = result.data ?? [];
  const checkoutDisabled = orders.some((order) => order.checkoutEnabled === false);
  const completedCount = orders.filter((order) => order.status === 'COMPLETED').length;
  const pendingCount = orders.filter((order) => order.status === 'PENDING').length;
  const retryableCount = orders.filter((order) => order.status === 'EXPIRED' || order.status === 'FAILED').length;
  const paidAmount = orders
    .filter((order) => order.status === 'COMPLETED')
    .reduce((sum, order) => sum + Number(order.amount), 0);

  return (
    <section className="space-y-6">
      <PageHeader
        eyebrow="Thanh toán"
        title="Lịch sử đơn hàng"
        description={checkoutDisabled ? 'Theo dõi lịch sử và quyền học. Thanh toán đang tắt trong môi trường development; không chuyển khoản.' : 'Theo dõi trạng thái thanh toán và lịch sử giao dịch. Khi tiếp tục thanh toán, hệ thống kiểm tra đơn rồi hiển thị thông tin QR còn hiệu lực.'}
        variant="workspace"
        actions={
          <Button asChild variant="outline" className="rounded-xl font-bold bg-white/70 shadow-xs">
            <Link href="/dashboard/courses">
              Khóa học của tôi
              <ArrowRight className="ml-2 size-4" />
            </Link>
          </Button>
        }
      />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <MetricCard
          label="Tổng đơn"
          value={orders.length.toLocaleString('vi-VN')}
          hint="Tất cả giao dịch"
          icon={<ReceiptText className="size-5" />}
          tone="default"
        />
        <MetricCard
          label="Đã thanh toán"
          value={completedCount.toLocaleString('vi-VN')}
          hint="Có thể vào học ngay"
          icon={<CheckCircle2 className="size-5" />}
          tone="success"
        />
        <MetricCard
          label="Chờ thanh toán"
          value={pendingCount.toLocaleString('vi-VN')}
          hint="Đang chờ xác nhận"
          icon={<Clock3 className="size-5" />}
          tone="warning"
        />
        <MetricCard
          label="Cần thanh toán lại"
          value={retryableCount.toLocaleString('vi-VN')}
          hint="Hết hạn hoặc lỗi"
          icon={<XCircle className="size-5" />}
          tone="danger"
        />
      </div>

      <Card className="glass-panel rounded-2xl border-white/70">
        <CardHeader className="pb-2">
          <CardTitle className="text-sm font-bold text-muted-foreground uppercase tracking-wider">Tổng đã chi</CardTitle>
          <p className="text-xs text-muted-foreground">Chỉ tính các đơn đã hoàn tất thanh toán.</p>
        </CardHeader>
        <CardContent>
          <p className="text-3xl font-extrabold text-primary">{paidAmount.toLocaleString('vi-VN')} đ</p>
        </CardContent>
      </Card>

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
          ) : result.message || 'Đã xảy ra sự cố khi tải dữ liệu đơn hàng.'}
        />
      )}

      {result.success && orders.length === 0 && (
        <EmptyState
          icon={Wallet}
          title="Bạn chưa có đơn hàng nào"
          description="Khi mua khóa học, trạng thái thanh toán và mã hóa đơn sẽ xuất hiện tại đây."
          actionLabel="Khám phá khóa học"
          actionHref="/courses"
        />
      )}

      <div className="space-y-4">
        {orders.map((order) => (
          <Card key={order.id} className="glass-panel rounded-2xl border-white/70 transition-all duration-normal hover:-translate-y-0.5 hover:shadow-glass">
            <CardHeader className="flex flex-col gap-3 pb-3 md:flex-row md:items-start md:justify-between border-b border-white/50">
              <div className="min-w-0">
                <CardTitle className="truncate text-base font-bold text-foreground">Đơn #{order.paymentCode}</CardTitle>
                <p className="mt-1 text-xs text-muted-foreground">{formatDate(order.createdAt)}</p>
              </div>
              {order.checkoutEnabled === false && order.status === 'PENDING'
                ? <span className="text-xs font-semibold text-muted-foreground">Đơn đang chờ · thanh toán đang tắt</span>
                : <StatusBadge status={order.status} size="sm" />}
            </CardHeader>
            <CardContent className="grid gap-4 pt-4 text-sm md:grid-cols-[1fr_auto] md:items-end">
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <p className="text-xs font-bold uppercase tracking-wider text-muted-foreground">Khóa học</p>
                  <p className="mt-1 font-semibold text-foreground">{courseLabel(order)}</p>
                </div>
                <div>
                  <p className="text-xs font-bold uppercase tracking-wider text-muted-foreground">Tổng tiền</p>
                  <p className="mt-1 font-extrabold text-primary">{formatCurrency(order.amount, order.currency)}</p>
                </div>
              </div>
              <div className="flex flex-wrap gap-2 md:justify-end">
                {order.checkoutEnabled === false && <p className="text-xs text-muted-foreground">Thanh toán đang tắt trong môi trường development. Lịch sử và quyền học vẫn được giữ.</p>}
                <ContinuePaymentButton
                  order={order}
                  label={order.status === 'PENDING'
                    ? 'Tiếp tục thanh toán'
                    : order.status === 'COMPLETED'
                      ? 'Kiểm tra quyền học'
                      : order.status === 'REFUNDED'
                        ? 'Xem trạng thái'
                        : 'Thanh toán lại'}
                />
              </div>
            </CardContent>
          </Card>
        ))}
      </div>
    </section>
  );
}
