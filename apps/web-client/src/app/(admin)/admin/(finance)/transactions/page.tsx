'use client';

import { Suspense, useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import {
  ArrowDownLeft,
  ArrowUpRight,
  ChevronLeft,
  ChevronRight,
  Info,
  RotateCcw,
  Scale,
  Wallet,
} from 'lucide-react';
import {
  getAdminTransactionsAction,
  type AdminTransactionsResultDto,
  type AdminTransactionsTab,
} from '@/app/actions/admin/reconciliation';
import { AdminPageHeader } from '@/components/admin/AdminPageHeader';
import { AdminDataState, AdminDrawer, AdminMetricCard, AdminToolbar } from '@/components/admin/admin-primitives';
import { AdminFinanceLoading } from '@/components/admin/admin-finance-widgets';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { SoftSelect } from '@/components/ui/soft-select';
import { StatusBadge } from '@/components/ui/status-badge';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { DEFAULT_ADMIN_TIME_ZONE } from '@/lib/admin-time';
import { scheduleTask } from '@/lib/schedule-task';

const TAB_STATUS_OPTIONS: Record<AdminTransactionsTab, Array<{ value: string; label: string }>> = {
  inflow: [
    { value: 'COMPLETED', label: 'Hoàn tất (COMPLETED)' },
    { value: 'ALL', label: 'Tất cả trạng thái đơn' },
    { value: 'PENDING', label: 'Chờ thanh toán (PENDING)' },
    { value: 'FAILED', label: 'Thất bại (FAILED)' },
    { value: 'EXPIRED', label: 'Hết hạn (EXPIRED)' },
    { value: 'REFUNDED', label: 'Đã hoàn tiền (REFUNDED)' },
  ],
  refund: [
    { value: 'ALL', label: 'Tất cả trạng thái hoàn tiền' },
    { value: 'REQUESTED', label: 'Đã yêu cầu (REQUESTED)' },
    { value: 'EXECUTION_PENDING', label: 'Chờ xác nhận (EXECUTION_PENDING)' },
    { value: 'CONFIRMED', label: 'Đã xác nhận (CONFIRMED)' },
    { value: 'FAILED', label: 'Thất bại (FAILED)' },
  ],
  payout: [
    { value: 'ALL', label: 'Tất cả trạng thái chi trả' },
    { value: 'PENDING', label: 'Chờ duyệt (PENDING)' },
    { value: 'APPROVED', label: 'Đã duyệt (APPROVED)' },
    { value: 'REJECTED', label: 'Từ chối (REJECTED)' },
    { value: 'PAID', label: 'Đã chi trả (PAID)' },
  ],
  earning: [
    { value: 'ALL', label: 'Tất cả trạng thái nghĩa vụ' },
    { value: 'HELD', label: 'Đang tạm giữ (HELD)' },
    { value: 'PENDING', label: 'Chờ chi trả (PENDING)' },
    { value: 'AVAILABLE', label: 'Khả dụng (AVAILABLE)' },
    { value: 'WITHDRAWN', label: 'Đã rút (WITHDRAWN)' },
    { value: 'REFUNDED', label: 'Đã hoàn tiền (REFUNDED)' },
  ],
};

const ICT_DATE_TIME = new Intl.DateTimeFormat('vi-VN', {
  timeZone: DEFAULT_ADMIN_TIME_ZONE,
  dateStyle: 'short',
  timeStyle: 'short',
});

function formatCurrencyAmount(item: Record<string, unknown>, field: 'amount' | 'grossAmount' | 'platformFee' | 'netAmount' = 'amount'): string {
  const currency = typeof item.currency === 'string' && item.currency.trim() ? item.currency.trim() : 'VND';
  if (field === 'amount' && typeof item.amountDecimal === 'string' && item.amountDecimal.trim()) {
    const num = Number(item.amountDecimal);
    return Number.isFinite(num)
      ? `${num.toLocaleString('vi-VN', { maximumFractionDigits: currency === 'VND' ? 0 : 2 })} ${currency}`
      : `${item.amountDecimal} ${currency}`;
  }
  const raw = item[field];
  if (raw === null || raw === undefined || raw === '' || typeof raw === 'boolean') return '—';
  const num = typeof raw === 'number' ? raw : Number(raw);
  if (!Number.isFinite(num)) return '—';
  return `${num.toLocaleString('vi-VN', { maximumFractionDigits: currency === 'VND' ? 0 : 2 })} ${currency}`;
}

function asStr(value: unknown): string {
  return typeof value === 'string' ? value : '';
}

function AdminTransactionsContent({ initialSearch }: { initialSearch: string }) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const rawTab = searchParams.get('tab');
  const activeTab: AdminTransactionsTab =
    rawTab === 'refund' || rawTab === 'payout' || rawTab === 'earning' ? rawTab : 'inflow';

  const [data, setData] = useState<AdminTransactionsResultDto | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState(initialSearch);
  const [statusFilter, setStatusFilter] = useState<string>(activeTab === 'inflow' ? 'COMPLETED' : 'ALL');
  const [page, setPage] = useState(1);
  const [selectedItem, setSelectedItem] = useState<Record<string, unknown> | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await getAdminTransactionsAction({
        tab: activeTab,
        page,
        limit: 20,
        search: search.trim() || undefined,
        status: statusFilter || undefined,
      });
      if (res.success && res.data) setData(res.data);
      else setError(res.message || 'Chưa thể tải sổ phát sinh tài chính.');
    } catch {
      setError('Chưa thể tải sổ phát sinh tài chính.');
    } finally {
      setLoading(false);
    }
  }, [activeTab, page, search, statusFilter]);

  useEffect(() => {
    return scheduleTask(() => void loadData());
  }, [loadData]);

  function switchTab(nextTab: AdminTransactionsTab) {
    setPage(1);
    setSearch('');
    setStatusFilter(nextTab === 'inflow' ? 'COMPLETED' : 'ALL');
    setSelectedItem(null);
    const next = new URLSearchParams(searchParams.toString());
    next.delete('search');
    if (nextTab === 'inflow') next.delete('tab');
    else next.set('tab', nextTab);
    const qs = next.toString();
    router.replace(`/admin/transactions${qs ? `?${qs}` : ''}`, { scroll: false });
  }

  const currencyEntries = Object.entries(data?.summary.totalsByCurrency ?? {});
  const defaultTabStatus = activeTab === 'inflow' ? 'COMPLETED' : 'ALL';
  const activeStatusLabel =
    TAB_STATUS_OPTIONS[activeTab].find((opt) => opt.value === statusFilter)?.label ?? statusFilter;

  return (
    <div className="space-y-5 pb-4">
      <AdminPageHeader
        eyebrow="Tài chính · Sổ phát sinh (Read-only)"
        title="Giao dịch & Sổ phát sinh"
        description="Sổ phát sinh / projection chỉ đọc từ bản ghi Order, Payment, Refund, Earning và Payout tại Payment owner (không phải sổ cái kép double-entry)."
        meta={
          (data?.asOf || data?.summary.asOf) ? (
            <span>
              Mốc ghi nhận: {ICT_DATE_TIME.format(new Date(data.asOf || data.summary.asOf!))}
            </span>
          ) : undefined
        }
        actions={
          <Link
            href="/admin/reconciliation"
            className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-border bg-background px-3 text-xs font-semibold hover:bg-muted"
          >
            <Scale className="size-3.5" aria-hidden="true" />
            Mở đối soát
          </Link>
        }
      />

      <div role="status" className="flex items-start gap-2.5 rounded-2xl border border-info/30 bg-info/5 px-4 py-3 text-xs text-muted-foreground">
        <Info className="mt-0.5 size-4 shrink-0 text-info" aria-hidden="true" />
        <p className="leading-relaxed">
          <strong className="text-foreground">Lưu ý sổ phát sinh:</strong> Dữ liệu tại đây là bản chiếu tác nghiệp theo từng phân mục.
          {data?.summary.mixedStatuses
            ? ' Tổng giá trị hiện đang cộng gộp nhiều trạng thái; hãy chọn bộ lọc trạng thái để xem tổng tách riêng từng nhóm.'
            : ` Đang lọc theo: ${activeStatusLabel}.`}
        </p>
      </div>

      <nav
        aria-label="Phân loại sổ phát sinh"
        className="flex w-fit max-w-full gap-1 overflow-x-auto rounded-xl border border-white/80 bg-card/85 p-1 shadow-xs"
      >
        {[
          { id: 'inflow' as const, label: 'Tiền vào', icon: ArrowDownLeft },
          { id: 'refund' as const, label: 'Hoàn tiền', icon: RotateCcw },
          { id: 'payout' as const, label: 'Chi trả Creator', icon: ArrowUpRight },
          { id: 'earning' as const, label: 'Nghĩa vụ doanh thu', icon: Wallet },
        ].map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => switchTab(tab.id)}
              aria-current={active ? 'page' : undefined}
              className={`inline-flex min-h-9 shrink-0 items-center gap-2 rounded-lg px-3.5 text-xs font-semibold transition-colors ${
                active
                  ? 'bg-primary text-primary-foreground'
                  : 'text-muted-foreground hover:bg-primary/5 hover:text-primary'
              }`}
            >
              <Icon className="size-3.5" aria-hidden="true" />
              {tab.label}
            </button>
          );
        })}
      </nav>

      {data && (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <AdminMetricCard
            label="Tổng số bản ghi"
            value={data.summary.totalCount}
            hint="Theo phân mục và bộ lọc hiện tại"
          />
          {currencyEntries.length > 0 ? (
            currencyEntries.map(([currency, group]) => {
              const numericDecimal = Number(group.totalAmountDecimal ?? 0);
              const safeAmount = Number.isFinite(numericDecimal) ? numericDecimal : 0;
              return (
                <AdminMetricCard
                  key={currency}
                  label={data.summary.mixedStatuses ? `Tổng cộng gộp nhiều trạng thái (${currency})` : `Tổng giá trị · ${activeStatusLabel} (${currency})`}
                  value={`${safeAmount.toLocaleString('vi-VN', { maximumFractionDigits: currency === 'VND' ? 0 : 2 })} ${currency}`}
                  hint={`${(group.count ?? 0).toLocaleString('vi-VN')} bản ghi · minor units: ${group.totalAmountMinor ?? '0'}`}
                />
              );
            })
          ) : (
            <AdminMetricCard
              label={`Tổng giá trị (${data.summary.currency || 'VND'})`}
              value={formatCurrencyAmount({ amount: data.summary.totalAmount, currency: data.summary.currency })}
              hint="Đọc trực tiếp từ sổ Payment owner"
            />
          )}
        </div>
      )}

      <AdminToolbar
        searchValue={search}
        onSearchChange={(val) => {
          setSearch(val);
          setPage(1);
        }}
        searchPlaceholder="Tìm mã đơn, mã giao dịch, mã Creator hoặc người dùng..."
        filters={
          <div className="w-60">
            <SoftSelect
              aria-label="Lọc theo trạng thái"
              size="sm"
              value={statusFilter}
              onValueChange={(value) => {
                setStatusFilter(value);
                setPage(1);
              }}
              options={TAB_STATUS_OPTIONS[activeTab]}
            />
          </div>
        }
        activeChips={[
          ...(search.trim()
            ? [{ key: 'search', label: `Từ khóa: ${search.trim()}`, onRemove: () => { setSearch(''); setPage(1); } }]
            : []),
          ...(statusFilter !== defaultTabStatus
            ? [{ key: 'status', label: `Trạng thái: ${activeStatusLabel}`, onRemove: () => { setStatusFilter(defaultTabStatus); setPage(1); } }]
            : []),
        ]}
        onReset={() => {
          setSearch('');
          setStatusFilter(defaultTabStatus);
          setPage(1);
        }}
      />

      <AdminDataState
        loading={loading}
        error={error}
        onRetry={() => void loadData()}
        empty={!loading && !error && (data?.items.length ?? 0) === 0}
        isFiltered={Boolean(search.trim()) || statusFilter !== defaultTabStatus}
        onClearFilters={() => {
          setSearch('');
          setStatusFilter(defaultTabStatus);
          setPage(1);
        }}
      >
        {data && (
          <Card className="rounded-2xl border-white/80 bg-card/85 shadow-xs">
            <CardContent className="p-0">
              {activeTab === 'inflow' && (
                <Table className="min-w-[880px]" aria-label="Sổ tiền vào">
                  <TableHeader>
                    <TableRow>
                      <TableHead className="text-xs">Đơn hàng</TableHead>
                      <TableHead className="text-xs">Mã thanh toán / Tham chiếu</TableHead>
                      <TableHead className="text-xs">Số tiền</TableHead>
                      <TableHead className="text-xs">Xác minh chứng từ</TableHead>
                      <TableHead className="text-xs">Thanh toán lúc</TableHead>
                      <TableHead className="text-right text-xs">Chi tiết</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {data.items.map((item) => (
                      <TableRow key={asStr(item.id)}>
                        <TableCell className="text-xs">
                          <Link
                            href={`/admin/orders/${encodeURIComponent(asStr(item.id))}`}
                            className="font-mono font-semibold text-primary hover:underline"
                          >
                            {asStr(item.id).slice(0, 10)}…
                          </Link>
                        </TableCell>
                        <TableCell className="text-xs">
                          <p className="font-mono font-medium">{asStr(item.paymentCode) || '—'}</p>
                          <p className="font-mono text-[11px] text-muted-foreground">
                            {asStr(item.providerTransactionId) || 'Không có mã NCC'}
                          </p>
                        </TableCell>
                        <TableCell className="text-xs font-bold tabular-nums">
                          {formatCurrencyAmount(item, 'amount')}
                        </TableCell>
                        <TableCell className="text-xs">
                          {asStr(item.verificationStatus) === 'PROVIDER_VERIFIED' || item.providerVerified ? (
                            <Badge variant="success">Nhà cung cấp xác minh</Badge>
                          ) : (
                            <Badge variant="warning">Ghi nhận nội bộ</Badge>
                          )}
                        </TableCell>
                        <TableCell className="whitespace-nowrap text-xs text-muted-foreground">
                          {item.paidAt ? ICT_DATE_TIME.format(new Date(asStr(item.paidAt))) : '—'}
                        </TableCell>
                        <TableCell className="text-right">
                          <Button type="button" size="sm" variant="outline" onClick={() => setSelectedItem(item)}>
                            Xem chi tiết
                          </Button>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}

              {activeTab === 'refund' && (
                <Table className="min-w-[840px]" aria-label="Sổ hoàn tiền">
                  <TableHeader>
                    <TableRow>
                      <TableHead className="text-xs">Mã hoàn tiền / Đơn</TableHead>
                      <TableHead className="text-xs">Số tiền</TableHead>
                      <TableHead className="text-xs">Trạng thái</TableHead>
                      <TableHead className="text-xs">Lý do</TableHead>
                      <TableHead className="text-xs">Ngày yêu cầu</TableHead>
                      <TableHead className="text-right text-xs">Chi tiết</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {data.items.map((item) => (
                      <TableRow key={asStr(item.id)}>
                        <TableCell className="text-xs">
                          <p className="font-mono">{asStr(item.id).slice(0, 8)}…</p>
                          <Link
                            href={`/admin/orders/${encodeURIComponent(asStr(item.orderId))}`}
                            className="font-mono text-[11px] text-primary hover:underline"
                          >
                            Đơn: {asStr(item.orderId).slice(0, 10)}…
                          </Link>
                        </TableCell>
                        <TableCell className="text-xs font-bold tabular-nums">
                          {formatCurrencyAmount(item, 'amount')}
                        </TableCell>
                        <TableCell>
                          <StatusBadge status={asStr(item.status)} size="sm" />
                        </TableCell>
                        <TableCell className="max-w-xs truncate text-xs text-muted-foreground">
                          {asStr(item.reason) || '—'}
                        </TableCell>
                        <TableCell className="whitespace-nowrap text-xs text-muted-foreground">
                          {item.requestedAt ? ICT_DATE_TIME.format(new Date(asStr(item.requestedAt))) : '—'}
                        </TableCell>
                        <TableCell className="text-right">
                          <Button type="button" size="sm" variant="outline" onClick={() => setSelectedItem(item)}>
                            Xem chi tiết
                          </Button>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}

              {activeTab === 'payout' && (
                <Table className="min-w-[840px]" aria-label="Sổ chi trả Creator">
                  <TableHeader>
                    <TableRow>
                      <TableHead className="text-xs">Mã rút tiền</TableHead>
                      <TableHead className="text-xs">Creator</TableHead>
                      <TableHead className="text-xs">Tài khoản nhận</TableHead>
                      <TableHead className="text-xs">Số tiền</TableHead>
                      <TableHead className="text-xs">Trạng thái</TableHead>
                      <TableHead className="text-xs">Ngày tạo</TableHead>
                      <TableHead className="text-right text-xs">Chi tiết</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {data.items.map((item) => (
                      <TableRow key={asStr(item.id)}>
                        <TableCell className="font-mono text-xs">{asStr(item.id).slice(0, 10)}…</TableCell>
                        <TableCell className="text-xs">
                          <Link
                            href={`/admin/users/${encodeURIComponent(asStr(item.instructorId))}`}
                            className="font-semibold text-primary hover:underline"
                          >
                            {asStr(item.instructorId).slice(0, 12)}…
                          </Link>
                        </TableCell>
                        <TableCell className="font-mono text-xs text-muted-foreground">
                          {asStr(item.bankAccountMasked) || '—'}
                        </TableCell>
                        <TableCell className="text-xs font-bold tabular-nums">
                          {formatCurrencyAmount(item, 'amount')}
                        </TableCell>
                        <TableCell>
                          <StatusBadge status={asStr(item.status)} size="sm" />
                        </TableCell>
                        <TableCell className="whitespace-nowrap text-xs text-muted-foreground">
                          {item.createdAt ? ICT_DATE_TIME.format(new Date(asStr(item.createdAt))) : '—'}
                        </TableCell>
                        <TableCell className="text-right">
                          <Button type="button" size="sm" variant="outline" onClick={() => setSelectedItem(item)}>
                            Xem chi tiết
                          </Button>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}

              {activeTab === 'earning' && (
                <Table className="min-w-[880px]" aria-label="Sổ nghĩa vụ Creator">
                  <TableHeader>
                    <TableRow>
                      <TableHead className="text-xs">Đơn hàng</TableHead>
                      <TableHead className="text-xs">Creator</TableHead>
                      <TableHead className="text-xs">Giá trị đơn</TableHead>
                      <TableHead className="text-xs">Phí nền tảng</TableHead>
                      <TableHead className="text-xs">Phần Creator</TableHead>
                      <TableHead className="text-xs">Trạng thái</TableHead>
                      <TableHead className="text-right text-xs">Chi tiết</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {data.items.map((item) => (
                      <TableRow key={asStr(item.id)}>
                        <TableCell className="text-xs">
                          <Link
                            href={`/admin/orders/${encodeURIComponent(asStr(item.orderId))}`}
                            className="font-mono font-semibold text-primary hover:underline"
                          >
                            {asStr(item.orderId).slice(0, 10)}…
                          </Link>
                        </TableCell>
                        <TableCell className="text-xs">
                          <Link
                            href={`/admin/users/${encodeURIComponent(asStr(item.instructorId))}`}
                            className="font-semibold text-primary hover:underline"
                          >
                            {asStr(item.instructorId).slice(0, 12)}…
                          </Link>
                        </TableCell>
                        <TableCell className="text-xs tabular-nums">{formatCurrencyAmount(item, 'grossAmount')}</TableCell>
                        <TableCell className="text-xs tabular-nums text-muted-foreground">
                          {formatCurrencyAmount(item, 'platformFee')}
                        </TableCell>
                        <TableCell className="text-xs font-bold tabular-nums">
                          {formatCurrencyAmount(item, 'netAmount')}
                        </TableCell>
                        <TableCell>
                          <StatusBadge status={asStr(item.status)} size="sm" />
                        </TableCell>
                        <TableCell className="text-right">
                          <Button type="button" size="sm" variant="outline" onClick={() => setSelectedItem(item)}>
                            Xem chi tiết
                          </Button>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
            </CardContent>

            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border/60 px-5 py-3.5">
              <p className="text-xs text-muted-foreground">
                Trang {data.pagination.page} / {data.pagination.totalPages} ·{' '}
                {data.pagination.total.toLocaleString('vi-VN')} bản ghi
              </p>
              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={data.pagination.page <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                >
                  <ChevronLeft className="size-4" aria-hidden="true" />
                  Trước
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={data.pagination.page >= data.pagination.totalPages}
                  onClick={() => setPage((p) => p + 1)}
                >
                  Sau
                  <ChevronRight className="size-4" aria-hidden="true" />
                </Button>
              </div>
            </div>
          </Card>
        )}
      </AdminDataState>

      <AdminDrawer
        open={Boolean(selectedItem)}
        onOpenChange={(open) => {
          if (!open) setSelectedItem(null);
        }}
        title={
          activeTab === 'inflow'
            ? 'Chi tiết giao dịch tiền vào'
            : activeTab === 'refund'
              ? 'Chi tiết giao dịch hoàn tiền'
              : activeTab === 'payout'
                ? 'Chi tiết yêu cầu chi trả'
                : 'Chi tiết nghĩa vụ doanh thu'
        }
        entityId={selectedItem ? asStr(selectedItem.id) : undefined}
      >
        {selectedItem && (
          <div className="space-y-4 text-xs">
            <div className="grid gap-3 rounded-xl border border-border/70 bg-muted/25 p-3.5 sm:grid-cols-2">
              <div>
                <p className="font-semibold text-muted-foreground">Trạng thái</p>
                <div className="mt-1"><StatusBadge status={asStr(selectedItem.status) || 'UNKNOWN'} size="sm" /></div>
              </div>
              {activeTab === 'earning' ? (
                <>
                  <div>
                    <p className="font-semibold text-muted-foreground">Giá trị đơn (Gross)</p>
                    <p className="mt-1 font-semibold text-foreground">{formatCurrencyAmount(selectedItem, 'grossAmount')}</p>
                  </div>
                  <div>
                    <p className="font-semibold text-muted-foreground">Phí nền tảng (Platform Fee)</p>
                    <p className="mt-1 font-semibold text-foreground">{formatCurrencyAmount(selectedItem, 'platformFee')}</p>
                  </div>
                  <div>
                    <p className="font-semibold text-muted-foreground">Phần Creator (Net)</p>
                    <p className="mt-1 font-bold text-foreground">{formatCurrencyAmount(selectedItem, 'netAmount')}</p>
                  </div>
                </>
              ) : (
                <div>
                  <p className="font-semibold text-muted-foreground">Số tiền</p>
                  <p className="mt-1 font-bold text-foreground">{formatCurrencyAmount(selectedItem)}</p>
                </div>
              )}
              {asStr(selectedItem.paymentCode) && (
                <div>
                  <p className="font-semibold text-muted-foreground">Mã thanh toán</p>
                  <p className="mt-1 font-mono text-foreground">{asStr(selectedItem.paymentCode)}</p>
                </div>
              )}
              {(asStr(selectedItem.providerTransactionId) || asStr(selectedItem.providerReference) || asStr(selectedItem.settlementReference)) && (
                <div>
                  <p className="font-semibold text-muted-foreground">Tham chiếu đối soát</p>
                  <p className="mt-1 font-mono text-foreground">
                    {asStr(selectedItem.providerTransactionId) || asStr(selectedItem.providerReference) || asStr(selectedItem.settlementReference)}
                  </p>
                </div>
              )}
              {asStr(selectedItem.verificationStatus) && (
                <div>
                  <p className="font-semibold text-muted-foreground">Xác minh chứng từ</p>
                  <p className="mt-1 font-semibold text-foreground">
                    {asStr(selectedItem.verificationStatus) === 'PROVIDER_VERIFIED' ? 'Đã xác minh nhà cung cấp' : asStr(selectedItem.verificationStatus) === 'MANUAL_RECORDED' ? 'Quản trị viên đã ghi nhận thủ công' : 'Chưa có chứng từ đối soát'}
                  </p>
                </div>
              )}
              {(asStr(selectedItem.paidAt) || asStr(selectedItem.confirmedAt) || asStr(selectedItem.settledAt) || asStr(selectedItem.createdAt)) && (
                <div>
                  <p className="font-semibold text-muted-foreground">Thời điểm ghi nhận</p>
                  <p className="mt-1 text-foreground">
                    {ICT_DATE_TIME.format(new Date(asStr(selectedItem.paidAt) || asStr(selectedItem.confirmedAt) || asStr(selectedItem.settledAt) || asStr(selectedItem.createdAt)))}
                  </p>
                </div>
              )}
            </div>
            {asStr(selectedItem.orderId || selectedItem.id) && activeTab !== 'payout' && (
              <Link href={`/admin/orders/${encodeURIComponent(asStr(selectedItem.orderId || selectedItem.id))}`}>
                <Button size="sm" variant="outline">Mở lịch sử sự kiện đơn hàng</Button>
              </Link>
            )}
            {activeTab === 'payout' && asStr(selectedItem.id) && (
              <Link href={`/admin/payouts?payoutId=${encodeURIComponent(asStr(selectedItem.id))}`}>
                <Button size="sm" variant="outline">Mở quản lý rút tiền</Button>
              </Link>
            )}
          </div>
        )}
      </AdminDrawer>
    </div>
  );
}

function AdminTransactionsWithSearch() {
  const searchParams = useSearchParams();
  const urlSearch = searchParams.get('search') ?? '';
  return <AdminTransactionsContent key={urlSearch} initialSearch={urlSearch} />;
}

export default function AdminTransactionsPage() {
  return (
    <Suspense fallback={<AdminFinanceLoading label="Đang tải sổ phát sinh..." />}>
      <AdminTransactionsWithSearch />
    </Suspense>
  );
}
