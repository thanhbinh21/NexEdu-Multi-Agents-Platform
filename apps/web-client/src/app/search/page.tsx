import Link from 'next/link';
import type { ApiResponse, PublicDiscoveryPage } from '@lms/types';
import { PublicPageShell } from '@/components/shared/public-page';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';

const labels = { COURSE: 'Khóa học', PACK: 'Learning Pack', UNIT: 'Unit', CREATOR: 'Creator' };

export default async function SearchPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const params = await searchParams;
  const query = typeof params.q === 'string' ? params.q.trim().slice(0, 160) : '';
  const kind = typeof params.kind === 'string' && ['COURSE', 'PACK', 'UNIT', 'CREATOR'].includes(params.kind) ? params.kind : '';
  const rawPage = Number(params.page);
  const page = Number.isInteger(rawPage) && rawPage > 0 && rawPage <= 1_000_000 ? rawPage : 1;
  let data: PublicDiscoveryPage | null = null;
  let failed = false;
  if (query) {
    try {
      const search = new URLSearchParams({ q: query, page: String(page), limit: '20' });
      if (kind) search.set('kind', kind);
      const response = await fetch(`${process.env.GATEWAY_URL || 'http://localhost:8000'}/course/api/public/discovery?${search}`, { cache: 'no-store', signal: AbortSignal.timeout(15_000) });
      const body = await response.json() as ApiResponse<PublicDiscoveryPage>;
      if (response.ok && body.success && body.data) data = body.data;
      else failed = true;
    } catch { failed = true; }
  }
  const pageHref = (nextPage: number) => `/search?${new URLSearchParams({ q: query, kind, page: String(nextPage) })}`;
  return <PublicPageShell mainClassName="space-y-6 py-8 md:py-10">
    <div className="space-y-2"><h1 className="text-h1">Tìm nội dung học</h1><p className="text-muted-foreground">Tìm khóa học, Learning Pack và Unit công khai bằng từ khóa.</p></div>
    <form action="/search" method="get" className="flex flex-wrap items-end gap-3">
      <div className="min-w-48 flex-1 space-y-2"><label htmlFor="search-query" className="text-sm font-medium">Từ khóa</label><Input id="search-query" name="q" defaultValue={query} maxLength={160} required placeholder="Ví dụ: HTTP, lập trình" /></div>
      <div className="space-y-2"><label htmlFor="search-kind" className="block text-sm font-medium">Loại nội dung</label><select id="search-kind" name="kind" defaultValue={kind} className="h-10 rounded-xl border border-input bg-background px-3 text-sm"><option value="">Tất cả nội dung</option><option value="COURSE">Khóa học</option><option value="PACK">Learning Pack</option><option value="UNIT">Unit</option><option value="CREATOR">Creator</option></select></div>
      <Button type="submit">Tìm kiếm</Button>
    </form>
    {!query && <p className="text-muted-foreground">Nhập tên nội dung hoặc chủ đề để bắt đầu.</p>}
    {failed && <div role="alert" className="space-y-2 rounded-xl border border-destructive/30 p-4"><p>Chưa tải được kết quả. Thử lại với từ khóa hiện tại.</p><Link href={pageHref(page)} className="text-primary underline">Thử lại</Link></div>}
    {data && <>
      <p role="status" className="text-sm text-muted-foreground">{data.total} kết quả trong phạm vi đã tìm. Trang {page}{data.pageCount ? ` / ${data.pageCount}` : ''}.</p>
      {Object.values(data.coverage.byKind).some(item => item.capped) && <p className="text-sm text-muted-foreground">Phạm vi tìm kiếm đang giới hạn. Dùng tên hoặc chủ đề cụ thể hơn để thu hẹp kết quả.</p>}
      {data.coverage.capabilities.CREATOR.state === 'UNAVAILABLE' && <p className="text-xs text-muted-foreground">Tìm Creator hiện chưa khả dụng.</p>}
      {data.items.length === 0 && <p>Không có kết quả trên trang này. Thử từ khóa khác hoặc về trang trước.</p>}
      <ul className="divide-y divide-border">{data.items.map(item => <li key={`${item.kind}:${item.id}:${item.versionId}`} className="space-y-2 py-4"><span className="text-xs text-muted-foreground">{labels[item.kind]}</span><h2 className="text-lg font-semibold"><Link href={item.href} className="text-primary hover:underline">{item.title}</Link></h2>{item.snippet && <p className="line-clamp-3 text-sm text-muted-foreground">{item.snippet}</p>}</li>)}</ul>
      <nav aria-label="Trang kết quả tìm kiếm" className="flex gap-4">{page > 1 && <Link href={pageHref(page - 1)} className="text-primary underline">Trang trước</Link>}{data.hasMore && <Link href={pageHref(page + 1)} className="text-primary underline">Trang sau</Link>}</nav>
    </>}
  </PublicPageShell>;
}
