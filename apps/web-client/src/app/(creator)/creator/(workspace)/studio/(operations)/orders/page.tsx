'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { Search } from 'lucide-react';
import { getCreatorSalesAction, type CreatorSaleDto, type CreatorSalesPageDto } from '@/app/actions/instructor';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { EmptyState, ErrorState, LoadingState } from '@/components/ui/empty-state';
import { Input } from '@/components/ui/input';
import { PageHeader } from '@/components/ui/page-header';
import { Pagination } from '@/components/ui/pagination';
import { Select } from '@/components/ui/select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { formatDateVi, formatVnd } from '@/lib/format';
import { useAppSelector } from '@/lib/redux/hooks';

const PAGE_SIZE = 20;
const statusLabels: Record<string, string> = {
  PENDING: 'Chờ thanh toán',
  COMPLETED: 'Đã thanh toán',
  FAILED: 'Thanh toán thất bại',
  EXPIRED: 'Đã hết hạn',
  REFUNDED: 'Đã hoàn tiền',
};

export default function CreatorOrdersPage() {
  const accountId = useAppSelector((state) => state.auth.user?.id ?? '');
  const [page, setPage] = useState(1);
  const [searchDraft, setSearchDraft] = useState('');
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState<CreatorSaleDto['status'] | ''>('');
  const [productType, setProductType] = useState('');
  const [data, setData] = useState<CreatorSalesPageDto | null>(null);
  const [loadedScope, setLoadedScope] = useState('');
  const [error, setError] = useState(false);
  const [errorScope, setErrorScope] = useState('');
  const [loading, setLoading] = useState(true);
  const [retry, setRetry] = useState(0);
  const generation = useRef(0);
  const scope = JSON.stringify([accountId, page, search, status, productType]);

  useEffect(() => {
    const timer = window.setTimeout(() => setSearch(searchDraft.trim().slice(0, 120)), 250);
    return () => window.clearTimeout(timer);
  }, [searchDraft]);

  const load = useCallback(async () => {
    const requestId = ++generation.current;
    const requestScope = JSON.stringify([accountId, page, search, status, productType]);
    setLoading(true);
    setData(null);
    setLoadedScope('');
    setError(false);
    setErrorScope('');
    try {
      const result = await getCreatorSalesAction({
        page,
        limit: PAGE_SIZE,
        status: status || undefined,
        q: search || undefined,
        productType: productType ? productType as 'COURSE' | 'CREATOR_PATH' : undefined,
      });
      if (requestId !== generation.current) return;
      if (!result.success || !result.data) {
        setError(true);
        setErrorScope(requestScope);
        return;
      }
      setData(result.data);
      setLoadedScope(requestScope);
    } catch {
      if (requestId === generation.current) {
        setError(true);
        setErrorScope(requestScope);
      }
    } finally {
      if (requestId === generation.current) setLoading(false);
    }
  }, [accountId, page, productType, search, status]);

  useEffect(() => {
    if (searchDraft.trim() !== search) return;
    void load();
    return () => { generation.current += 1; };
  }, [load, retry, search, searchDraft]);

  const visibleData = loadedScope === scope && searchDraft.trim() === search ? data : null;
  const currentError = errorScope === scope && searchDraft.trim() === search && error;
  const totalPages = visibleData ? Math.ceil(visibleData.total / visibleData.limit) : 0;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Đơn hàng Creator"
        description="Các đơn hàng liên quan đến Content và lộ trình Creator của bạn. Thông tin người mua và thanh toán riêng tư không hiển thị tại đây."
        variant="workspace"
      />

      <Card className="glass-panel rounded-2xl border-white/70">
        <CardHeader className="gap-4 border-b border-white/50 pb-4 md:flex-row md:items-end md:justify-between">
          <div><CardTitle className="text-base">Lịch sử bán hàng</CardTitle><CardDescription>Trạng thái và số tiền theo đơn hàng được ghi nhận khi đặt hàng.</CardDescription></div>
          <div className="grid gap-2 sm:grid-cols-[minmax(12rem,1fr)_170px_170px] md:w-[680px]">
            <div className="relative"><Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" /><label className="sr-only" htmlFor="creator-sales-search">Tìm theo tên sản phẩm</label><Input id="creator-sales-search" value={searchDraft} onChange={(event) => { setSearchDraft(event.target.value); setPage(1); }} maxLength={120} placeholder="Tìm tên sản phẩm" className="pl-9" /></div>
            <Select aria-label="Lọc trạng thái đơn hàng" value={status} onChange={(event) => { const value = event.target.value; if (value === '' || Object.hasOwn(statusLabels, value)) setStatus(value as CreatorSaleDto['status'] | ''); setPage(1); }} options={[{ value: '', label: 'Mọi trạng thái' }, { value: 'PENDING', label: 'Chờ thanh toán' }, { value: 'COMPLETED', label: 'Đã thanh toán' }, { value: 'FAILED', label: 'Thất bại' }, { value: 'EXPIRED', label: 'Đã hết hạn' }, { value: 'REFUNDED', label: 'Đã hoàn tiền' }]} />
            <Select aria-label="Lọc loại sản phẩm" value={productType} onChange={(event) => { setProductType(event.target.value); setPage(1); }} options={[{ value: '', label: 'Mọi loại sản phẩm' }, { value: 'COURSE', label: 'Content' }, { value: 'CREATOR_PATH', label: 'Lộ trình Creator' }]} />
          </div>
        </CardHeader>
        <CardContent className="pt-5">
          {loading || (!visibleData && !currentError) ? <LoadingState title="Đang tải đơn hàng..." /> : currentError ? <ErrorState title="Chưa tải được đơn hàng" description="Hãy kiểm tra kết nối rồi thử tải lại." action={<Button type="button" variant="outline" onClick={() => setRetry((value) => value + 1)}>Thử tải lại</Button>} /> : !visibleData?.items.length ? <EmptyState title="Chưa có đơn hàng phù hợp" description="Các đơn hàng sẽ xuất hiện khi người học mua sản phẩm Creator của bạn." /> : (
            <>
              <div className="overflow-x-auto rounded-xl border border-border/70 bg-white/70">
                <Table>
                  <TableHeader><TableRow><TableHead>Sản phẩm</TableHead><TableHead>Loại</TableHead><TableHead>Số tiền</TableHead><TableHead>Trạng thái</TableHead><TableHead>Ngày tạo</TableHead><TableHead>Thanh toán</TableHead></TableRow></TableHeader>
                  <TableBody>{visibleData.items.map((order) => <TableRow key={order.id}>
                    <TableCell className="min-w-48"><span className="font-semibold">{order.productTitle}</span><span className="mt-1 block text-xs text-muted-foreground">Mã đơn {order.id.slice(0, 8).toUpperCase()}</span></TableCell>
                    <TableCell>{order.productType === 'COURSE' ? 'Content' : 'Lộ trình Creator'}</TableCell>
                    <TableCell className="whitespace-nowrap tabular-nums">{formatVnd(order.amount)}</TableCell>
                    <TableCell>{statusLabels[order.status] ?? 'Đang xử lý'}</TableCell>
                    <TableCell className="whitespace-nowrap">{formatDateVi(order.createdAt)}</TableCell>
                    <TableCell className="whitespace-nowrap">{order.paidAt ? formatDateVi(order.paidAt) : 'Chưa xác nhận'}</TableCell>
                  </TableRow>)}</TableBody>
                </Table>
              </div>
              <p className="mt-3 text-xs text-muted-foreground">Trang {visibleData.page} · {visibleData.total.toLocaleString('vi-VN')} đơn hàng</p>
              <Pagination page={page} totalPages={totalPages} onPageChange={setPage} />
            </>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
