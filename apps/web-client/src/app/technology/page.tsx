import Link from 'next/link';
import { ArrowUpRight, BookOpen, CalendarDays, Lightbulb, Rss } from 'lucide-react';
import { listTechnologyOpportunitiesAction } from '@/app/actions/technology';
import { PublicPageHeader, PublicPageShell, PublicState } from '@/components/shared/public-page';
import { Button } from '@/components/ui/button';

export default async function TechnologyPage({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const params = await searchParams;
  const page = Math.max(1, Number(params.page) || 1);
  const goalKey = params.goalKey || undefined;
  const technologyKey = params.technologyKey || undefined;
  const topic = params.topic || undefined;
  const timeWindow = params.window === '24h' || params.window === '72h' || params.window === '7d' ? params.window : undefined;
  const result = await listTechnologyOpportunitiesAction({ page, goalKey, technologyKey, topic, window: timeWindow, limit: 12 });
  const items = result.success && result.data ? result.data.items : [];
  const total = result.success && result.data ? result.data.total : 0;
  const hasPrevious = page > 1;
  const hasNext = page * 12 < total;
  const pageHref = (nextPage: number) => {
    const query = new URLSearchParams();
    query.set('page', String(nextPage));
    if (goalKey) query.set('goalKey', goalKey);
    if (technologyKey) query.set('technologyKey', technologyKey);
    if (topic) query.set('topic', topic);
    if (timeWindow) query.set('window', timeWindow);
    return `/technology?${query.toString()}`;
  };

  return (
    <PublicPageShell mainClassName="space-y-8 py-10">
      <PublicPageHeader
        eyebrow="Tech News"
        title={<><span className="text-primary">Cập nhật công nghệ</span> gắn với việc bạn muốn làm</>}
        description="Mỗi cập nhật đều có nguồn, tác động và gợi ý phần kiến thức nên hiểu. Đây là điểm bắt đầu cho một cơ hội học tập, không phải một feed headline vô tận."
      />

      {result.success && total > 0 ? <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-border/70 bg-white/70 px-4 py-3 text-sm">
        <p className="text-muted-foreground">{total} cơ hội học tập có nguồn</p>
        <div className="flex items-center gap-2">
          {hasPrevious ? <Button asChild size="sm" variant="outline"><Link href={pageHref(page - 1)}>Trang trước</Link></Button> : null}
          <span className="px-2 text-xs font-semibold text-muted-foreground">Trang {page}</span>
          {hasNext ? <Button asChild size="sm" variant="outline"><Link href={pageHref(page + 1)}>Trang sau</Link></Button> : null}
        </div>
      </div> : null}

      {!result.success ? (
        <PublicState
          icon={Rss}
          variant="error"
          action={<Button asChild><Link href="/technology">Thử lại</Link></Button>}
          title="Chưa tải được cập nhật công nghệ"
          description="Bạn có thể thử lại sau; các goal và nội dung đang học vẫn hoạt động bình thường."
        />
      ) : items.length === 0 ? (
        <PublicState
          icon={Lightbulb}
          title="Chưa có cập nhật phù hợp"
          description="Khi có nguồn được biên tập và mapping rõ ràng, NexEdu sẽ đưa chúng vào đây cùng một cơ hội học tập cụ thể."
          action={<Button asChild><Link href="/courses">Khám phá nội dung đang có</Link></Button>}
        />
      ) : (
        <div className="grid gap-6 md:grid-cols-2 xl:grid-cols-3">
          {items.map((item) => (
            <article key={item.id} className="glass-panel flex h-full flex-col rounded-3xl border-white/70 p-6 shadow-sm">
              <div className="flex items-center justify-between gap-3 text-xs font-semibold text-muted-foreground">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-primary/10 px-3 py-1 text-primary">
                  <Lightbulb className="size-3.5" /> {item.editorialLabel || (item.contentType === 'INGESTED' ? 'Tech News' : 'Learning opportunity')}
                </span>
                <span className="inline-flex items-center gap-1"><CalendarDays className="size-3.5" />{new Date(item.publishedAt).toLocaleDateString('vi-VN')}</span>
              </div>
              <h2 className="mt-5 text-xl font-bold tracking-tight">{item.title}</h2>
              <p className="mt-3 line-clamp-4 text-sm leading-6 text-muted-foreground">{item.summary}</p>
              <div className="mt-5 space-y-3 rounded-2xl bg-background/70 p-4 text-sm">
                {item.impactSummary ? <div><p className="font-semibold text-foreground">Vì sao liên quan?</p><p className="mt-1 text-muted-foreground">{item.impactSummary}</p></div> : null}
                {item.learningNeed ? <div><p className="font-semibold text-foreground">Nên hiểu phần nào?</p><p className="mt-1 text-muted-foreground">{item.learningNeed}</p></div> : null}
              </div>
              <div className="mt-auto flex flex-wrap gap-2 pt-5">
                {item.technologyKeys.slice(0, 3).map((key) => <span key={key} className="rounded-full border border-border/70 px-2.5 py-1 text-xs font-medium text-muted-foreground">{key}</span>)}
              </div>
              <div className="mt-5 flex flex-wrap gap-2">
                {item.learningUnitIds.length > 0 ? item.learningUnitIds.slice(0, 2).map((unitId, index) => <Button key={unitId} asChild className="gap-2"><Link href={`/learn/unit/${unitId}?returnTo=/technology`}><BookOpen className="size-4" />{index === 0 ? 'Học phần liên quan' : 'Xem phần tiếp theo'}</Link></Button>) : <Button asChild variant="outline" className="gap-2"><Link href="/learning-packs"><BookOpen className="size-4" />Mở learning packs</Link></Button>}
                {item.actionUrl ? <Button asChild variant="outline" className="gap-2"><a href={item.actionUrl} target="_blank" rel="noreferrer">{item.actionLabel || 'Đọc nguồn'}<ArrowUpRight className="size-4" /></a></Button> : null}
                <Button asChild variant="ghost" className="gap-2"><Link href={`/community?contextType=NEWS&contextId=${encodeURIComponent(item.id)}`}>Thảo luận</Link></Button>
              </div>
              <p className="mt-4 text-xs text-muted-foreground">Nguồn: <a className="font-semibold underline underline-offset-2" href={item.sourceUrl} target="_blank" rel="noreferrer">{item.sourceName}</a></p>
            </article>
          ))}
        </div>
      )}
    </PublicPageShell>
  );
}
