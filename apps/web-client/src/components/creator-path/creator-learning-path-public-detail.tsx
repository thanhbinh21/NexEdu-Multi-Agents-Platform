'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { ArrowLeft, Clock3, ExternalLink, List, LockKeyhole, Network, RefreshCw } from 'lucide-react';
import type { CreatorLearningPathPublicDto } from '@lms/types';
import { getPublicCreatorLearningPathAction } from '@/app/actions/creator-learning-path';
import {
  createCreatorPathOrderAction,
  getCreatorPathQuoteAction,
  getOrderAction,
  type CreateOrderResult,
  type OrderStatus,
} from '@/app/actions/payment';
import { getLearnerCreatorPathManifestAction, registerFreeCreatorPathAction } from '@/app/actions/learning';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import type { CreatorPathPurchaseQuoteDto } from '@lms/types';
import { withCreatorPathReturnContext } from '@/lib/creator/creator-path-reader-navigation';

function formatPrice(price: number | null, access: string): string {
  if (access === 'FREE') return 'Miễn phí';
  if (access === 'PAID' && price !== null) return `${price.toLocaleString('vi-VN')}đ · theo giá hiện tại`;
  if (access === 'EXTERNAL') return 'Tài liệu ngoài miễn phí';
  return 'Quyền truy cập được kiểm tra tại Course';
}

export function CreatorLearningPathPublicDetail({ slug }: { slug: string }) {
  const searchParams = useSearchParams();
  const [sectionsView, setSectionsView] = useState(false);
  const [path, setPath] = useState<CreatorLearningPathPublicDto | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [quote, setQuote] = useState<CreatorPathPurchaseQuoteDto | null>(null);
  const [checkoutLoading, setCheckoutLoading] = useState(false);
  const [checkoutError, setCheckoutError] = useState<string | null>(null);
  const [registered, setRegistered] = useState(false);
  const [activeOrder, setActiveOrder] = useState<CreateOrderResult | null>(null);
  const [orderStatus, setOrderStatus] = useState<OrderStatus | null>(null);
  const [accessReady, setAccessReady] = useState(false);

  useEffect(() => {
    const syncViewFromUrl = () => setSectionsView(new URLSearchParams(window.location.search).get('view') === 'sections');
    syncViewFromUrl();
    window.addEventListener('popstate', syncViewFromUrl);
    return () => window.removeEventListener('popstate', syncViewFromUrl);
  }, []);

  function updateView(view: 'graph' | 'sections') {
    const url = new URL(window.location.href);
    if (view === 'graph') url.searchParams.delete('view');
    else url.searchParams.set('view', view);
    window.history.pushState(null, '', `${url.pathname}${url.search}${url.hash}`);
    setSectionsView(view === 'sections');
  }

  async function prepareCheckout() {
    if (!path || path.schemaVersion !== 2) return;
    setCheckoutLoading(true);
    setCheckoutError(null);
    setRegistered(false);
    setActiveOrder(null);
    setOrderStatus(null);
    setAccessReady(false);
    try {
      const result = await getCreatorPathQuoteAction(path.id);
      if (!result.success || !result.data) {
        setCheckoutError(result.message || 'Không thể kiểm tra giá lộ trình.');
        return;
      }
      if (result.data.requiresRegistration) {
        const registration = await registerFreeCreatorPathAction(path.id, globalThis.crypto.randomUUID());
        if (!registration.success) {
          setCheckoutError(registration.message || 'Không thể ghi danh lộ trình miễn phí.');
          return;
        }
        setRegistered(true);
        setAccessReady(true);
        return;
      }
      setQuote(result.data);
    } catch {
      setCheckoutError('Không thể kết nối để kiểm tra giá lộ trình.');
    } finally {
      setCheckoutLoading(false);
    }
  }

  async function createOrder() {
    if (!path || !quote?.quoteId) return;
    setCheckoutLoading(true);
    setCheckoutError(null);
    try {
      const result = await createCreatorPathOrderAction(path.id, quote.quoteId);
      if (!result.success || !result.data) {
        const maybeQuote = (result.data as unknown as { quote?: CreatorPathPurchaseQuoteDto } | null)?.quote;
        if (maybeQuote) setQuote(maybeQuote);
        setCheckoutError(result.message || 'Không thể tạo đơn lộ trình. Hãy lấy báo giá mới.');
        return;
      }
      setActiveOrder(result.data);
      setOrderStatus('PENDING');
    } catch {
      setCheckoutError('Không thể tạo đơn lộ trình.');
    } finally {
      setCheckoutLoading(false);
    }
  }

  useEffect(() => {
    if (!activeOrder?.orderId || !path) return;
    let active = true;
    const refresh = async () => {
      const order = await getOrderAction(activeOrder.orderId);
      if (!active || !order.success || !order.data) return;
      setOrderStatus(order.data.status);
      if (order.data.status === 'COMPLETED') {
        const manifest = await getLearnerCreatorPathManifestAction(path.id);
        if (active && manifest.success && manifest.data?.sourceOrderId === activeOrder.orderId) setAccessReady(true);
      }
    };
    void refresh();
    const interval = setInterval(() => { void refresh(); }, 4_000);
    return () => { active = false; clearInterval(interval); };
  }, [activeOrder?.orderId, path]);

  useEffect(() => {
    let active = true;
    void getPublicCreatorLearningPathAction(slug).then((result) => {
      if (!active) return;
      if (!result.success || !result.data) setError(result.message || 'Chưa tải được lộ trình.');
      else { setPath(result.data); setError(null); }
      setLoading(false);
    }).catch(() => {
      if (active) { setError('Không thể kết nối để tải lộ trình.'); setLoading(false); }
    });
    return () => { active = false; };
  }, [slug, attempt]);

  useEffect(() => {
    const entryId = searchParams.get('entry');
    if (!path || !entryId || !/^[A-Za-z0-9._~-]{1,160}$/.test(entryId)) return;
    const frame = window.requestAnimationFrame(() => {
      document.getElementById(`creator-path-entry-${entryId}`)?.focus({ preventScroll: true });
    });
    return () => window.cancelAnimationFrame(frame);
  }, [path, searchParams]);

  return (
    <main className="glass-page min-h-screen px-4 py-8 text-foreground sm:px-6 lg:px-8">
      <div className="mx-auto max-w-5xl space-y-6">
        <Button asChild variant="ghost" size="sm"><Link href="/creator-paths"><ArrowLeft className="mr-2 size-4" aria-hidden="true" />Lộ trình Creator</Link></Button>
        {loading ? <p role="status" aria-live="polite">Đang tải snapshot đã xuất bản…</p> : error || !path ? (
          <div role="alert" className="space-y-3 rounded-xl border border-destructive/30 bg-white/65 p-6"><h1 className="text-xl font-semibold">Chưa tải được lộ trình</h1><p className="text-sm text-muted-foreground">{error || 'Lộ trình này không còn công khai.'}</p><div className="flex flex-wrap gap-2"><Button variant="outline" onClick={() => { setLoading(true); setAttempt((value) => value + 1); }}><RefreshCw className="mr-2 size-4" aria-hidden="true" />Thử lại</Button><Button asChild variant="ghost"><Link href="/creator-paths">Quay lại Lộ trình Creator</Link></Button></div></div>
        ) : <>
          <header className="space-y-3"><span className="inline-flex rounded-full bg-primary/10 px-3 py-1 text-xs font-semibold text-primary">{path.schemaVersion === 2 ? 'Lộ trình Content Creator' : 'Lộ trình Creator lịch sử'}</span><h1 className="text-3xl font-bold tracking-tight sm:text-5xl">{path.title}</h1><p className="max-w-3xl text-muted-foreground">{path.description}</p><p className="text-sm text-muted-foreground">{path.creatorName ? `Tác giả: ${path.creatorName}` : 'Tác giả Creator'}{path.targetAudience ? ` · Dành cho ${path.targetAudience}` : ''}</p></header>
          <section aria-labelledby="path-goal" className="grid gap-4 sm:grid-cols-2"><div className="rounded-xl border border-white/70 bg-white/60 p-5"><h2 id="path-goal" className="font-semibold">Mục tiêu</h2><p className="mt-2 text-sm text-muted-foreground">{path.goal || 'Tác giả chưa thêm mục tiêu mô tả.'}</p></div><div className="rounded-xl border border-white/70 bg-white/60 p-5"><h2 className="font-semibold">Đầu vào và thời lượng</h2><p className="mt-2 text-sm text-muted-foreground">{path.prerequisites.length ? path.prerequisites.join(' · ') : 'Không yêu cầu kiến thức đầu vào cụ thể.'}</p><p className="mt-2 inline-flex items-center gap-1 text-sm text-muted-foreground"><Clock3 className="size-4" aria-hidden="true" />{path.estimatedHours === null ? 'Thời lượng chưa ước lượng' : `Ước lượng ${path.estimatedHours} giờ`}</p></div></section>
          <section aria-labelledby="path-stages" className="space-y-4"><div className="flex flex-wrap items-end justify-between gap-3"><div><h2 id="path-stages" className="text-2xl font-bold">Các chặng gợi ý</h2><p className="mt-1 text-sm text-muted-foreground">Chọn Content bất kỳ. Thứ tự gợi ý không khóa các bài phía sau.</p></div>{path.schemaVersion === 2 && <div className="flex flex-wrap gap-2" role="group" aria-label="Cách xem lộ trình"><Button type="button" variant={sectionsView ? 'outline' : 'default'} aria-pressed={!sectionsView} onClick={() => updateView('graph')}><Network className="mr-2 size-4" aria-hidden="true" />Sơ đồ lộ trình</Button><Button type="button" variant={sectionsView ? 'default' : 'outline'} aria-pressed={sectionsView} onClick={() => updateView('sections')}><List className="mr-2 size-4" aria-hidden="true" />Danh sách theo phần</Button></div>}</div>
            {path.stages.map((stage, index) => <section key={stage.id} aria-labelledby={`stage-${stage.id}`} className="rounded-2xl border border-white/70 bg-white/55 p-4 shadow-sm sm:p-6"><div className="flex items-start gap-3"><span className="grid size-9 shrink-0 place-items-center rounded-full bg-primary/10 font-bold text-primary" aria-hidden="true">{index + 1}</span><div><h3 id={`stage-${stage.id}`} className="text-lg font-semibold">{stage.title}</h3>{stage.description && <p className="mt-1 text-sm text-muted-foreground">{stage.description}</p>}</div></div>
              <ul className={path.schemaVersion === 2 && !sectionsView ? 'relative mt-5 space-y-3 before:absolute before:bottom-8 before:left-[1.2rem] before:top-8 before:w-px before:bg-primary/20' : 'mt-4 space-y-3'}>{stage.entries.map((entry, entryIndex) => <li key={entry.id} className={path.schemaVersion === 2 ? `relative flex items-start gap-3 ${sectionsView ? 'rounded-xl border border-border/70 bg-white/70 p-3' : ''}` : 'flex flex-col gap-3 rounded-lg border bg-white/75 p-4 sm:flex-row sm:items-center sm:justify-between'}>
                  {path.schemaVersion === 2 && <span className={sectionsView ? 'grid size-8 shrink-0 place-items-center rounded-lg bg-muted text-xs font-bold text-muted-foreground' : 'relative z-10 mt-4 grid size-10 shrink-0 place-items-center rounded-full border-4 border-background bg-primary text-xs font-bold text-primary-foreground shadow-sm'} aria-label={`Content ${entryIndex + 1}`}>{entryIndex + 1}</span>}
                  <div className={path.schemaVersion === 2 ? `flex min-w-0 flex-1 flex-col gap-3 rounded-xl border border-white/80 bg-white/85 p-4 shadow-sm sm:flex-row sm:items-center sm:justify-between ${sectionsView ? 'border-transparent bg-transparent p-0 shadow-none' : ''}` : 'contents'}><div className="min-w-0"><p className="font-semibold">{entry.title}</p><p className="mt-1 text-sm text-muted-foreground">{entry.context}</p><p className="mt-2 text-xs text-muted-foreground">{formatPrice(entry.price, entry.access)}</p>{entry.reason && <p className="mt-1 text-xs text-amber-800">{entry.reason}</p>}</div>
                    {entry.availability === 'UNAVAILABLE' || !entry.href ? <span className="inline-flex shrink-0 items-center gap-2 text-sm text-muted-foreground"><LockKeyhole className="size-4" aria-hidden="true" />Hiện chưa khả dụng</span> : entry.access === 'EXTERNAL' ? <a className="inline-flex shrink-0 items-center justify-center rounded-md border bg-background px-3 py-2 text-sm font-medium hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring" href={entry.href} target="_blank" rel="noreferrer">Mở tài liệu <ExternalLink className="ml-2 size-4" aria-hidden="true" /></a> : <Button asChild variant="outline" className="shrink-0"><Link id={`creator-path-entry-${entry.id}`} href={path.schemaVersion === 2 ? withCreatorPathReturnContext(entry.href, { slug: path.slug, view: sectionsView ? 'sections' : 'graph', entryId: entry.id }) : entry.href}>{entry.kind === 'CONTENT' ? 'Học Content' : 'Mở nội dung'} <ExternalLink className="ml-2 size-4" aria-hidden="true" /></Link></Button>}
                  </div>
                </li>)}</ul>
            </section>)}
          </section>
          {path.schemaVersion === 2 && <section className="rounded-2xl border border-primary/20 bg-white/80 p-5 shadow-sm sm:flex sm:items-center sm:justify-between sm:gap-6"><div><h2 className="text-lg font-semibold">Mở toàn bộ lộ trình</h2><p className="mt-1 text-sm text-muted-foreground">Giá được tính từ Content chưa sở hữu. Sau khi thanh toán một lần, các bài trong snapshot này sẽ được mở khóa.</p></div><Button className="mt-4 shrink-0 sm:mt-0" onClick={() => { void prepareCheckout(); }}>Xem giá và tiếp tục</Button></section>}
          {path.schemaVersion !== 2 && <p className="text-xs text-muted-foreground">Lộ trình lịch sử tiếp tục mở nội dung theo quyền truy cập đã lưu trước đây.</p>}
        </>}
      </div>
      <Dialog open={checkoutLoading || Boolean(quote) || Boolean(activeOrder) || registered || Boolean(checkoutError)} onOpenChange={(open) => { if (!open && !checkoutLoading) { setQuote(null); setActiveOrder(null); setCheckoutError(null); setRegistered(false); } }}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-xl">
          <DialogHeader>
            <DialogTitle>{activeOrder ? 'Thanh toán lộ trình' : registered ? 'Đã ghi danh lộ trình' : 'Báo giá lộ trình'}</DialogTitle>
            <DialogDescription>{path?.title || 'Creator Path'}</DialogDescription>
          </DialogHeader>
          {checkoutLoading && <p role="status" className="text-sm text-muted-foreground">Đang kiểm tra quyền sở hữu và tính giá từ máy chủ…</p>}
          {checkoutError && <div role="alert" className="space-y-3 rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-sm"><p>{checkoutError}</p><Button variant="outline" size="sm" onClick={() => { void prepareCheckout(); }}>Cập nhật báo giá</Button></div>}
          {registered && <p role="status" className="rounded-lg bg-emerald-50 p-3 text-sm text-emerald-800">Lộ trình miễn phí đã được ghi danh. Bạn có thể mở từng Content theo thứ tự gợi ý.</p>}
          {quote && !activeOrder && <div className="space-y-4">
            <div className="flex items-end justify-between border-b pb-3"><div><p className="text-sm text-muted-foreground">Cần thanh toán</p><p className="text-3xl font-bold">{quote.amount.toLocaleString('vi-VN')}đ</p></div><p className="text-xs text-muted-foreground">Báo giá có hiệu lực đến {quote.expiresAt ? new Date(quote.expiresAt).toLocaleTimeString('vi-VN') : '—'}</p></div>
            <ul className="max-h-64 space-y-2 overflow-y-auto">{quote.contents.map((content) => <li key={content.contentId} className="flex items-center justify-between gap-3 rounded-lg border bg-white p-3 text-sm"><span className="min-w-0"><span className="block truncate font-medium">{content.title}</span><span className="text-xs text-muted-foreground">{content.accessAtQuote === 'ALREADY_OWNED' ? 'Đã sở hữu' : 'Content trong lộ trình'}</span></span><span className="shrink-0 font-medium">{content.chargedAmountVnd === 0 ? '0đ' : `${content.chargedAmountVnd.toLocaleString('vi-VN')}đ`}</span></li>)}</ul>
            <p className="text-xs text-muted-foreground">Nội dung và giá được lưu tại thời điểm tạo đơn. Nếu giá hoặc quyền sở hữu thay đổi, máy chủ sẽ yêu cầu xác nhận báo giá mới.</p>
            <Button className="w-full" disabled={checkoutLoading} onClick={() => { void createOrder(); }}>Tạo đơn và thanh toán một lần</Button>
          </div>}
          {activeOrder && <div className="space-y-4">
            {activeOrder.paymentInfo && <div className="grid gap-4 sm:grid-cols-[180px_1fr]"><img src={activeOrder.paymentInfo.qrCodeUrl} alt="Mã QR thanh toán lộ trình Creator" className="mx-auto aspect-square w-44 rounded-lg border bg-white object-contain p-2" /><div className="space-y-2 text-sm"><p>Chuyển khoản đúng số tiền <strong>{activeOrder.amount.toLocaleString('vi-VN')}đ</strong> với nội dung <strong className="font-mono">{activeOrder.paymentInfo.paymentCode}</strong>.</p><p>{activeOrder.paymentInfo.bankName} · {activeOrder.paymentInfo.accountNumber} · {activeOrder.paymentInfo.accountName}</p><p className="text-xs text-muted-foreground">Đơn hết hạn lúc {new Date(activeOrder.paymentInfo.expiresAt).toLocaleTimeString('vi-VN')}.</p></div></div>}
            <p role="status" aria-live="polite" className="rounded-lg border bg-muted/30 p-3 text-sm">{accessReady ? 'Đã mở khóa toàn bộ Content trong snapshot đã mua.' : orderStatus === 'COMPLETED' ? 'Đã nhận thanh toán. Đang chờ Learning xác nhận quyền cho tất cả Content…' : orderStatus === 'EXPIRED' ? 'Đơn đã hết hạn. Hãy đóng cửa sổ và lấy báo giá mới.' : 'Đang chờ xác nhận thanh toán. Quyền học sẽ hiện sau khi Learning xác nhận đủ Content.'}</p>
          </div>}
        </DialogContent>
      </Dialog>
    </main>
  );
}
