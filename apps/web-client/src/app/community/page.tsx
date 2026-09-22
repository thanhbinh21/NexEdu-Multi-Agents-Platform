import Link from 'next/link';
import { MessageCircle, Plus, Search, SlidersHorizontal } from 'lucide-react';
import { getCommunityTopicsAction, listCommunityThreadsAction } from '@/app/actions/community';
import { PublicPageHeader, PublicPageShell, PublicState } from '@/components/shared/public-page';
import { Button } from '@/components/ui/button';

function buildHref(params: { search?: string; topic?: string; type?: string; sort?: string; contextType?: string; contextId?: string; page?: number }) {
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) if (value) query.set(key, String(value));
  return query.toString() ? `/community?${query.toString()}` : '/community';
}

function composerHref(params: { contextType?: string; contextId?: string }) {
  const href = buildHref(params);
  return href === '/community' ? '/community/new' : href.replace('/community?', '/community/new?');
}

export default async function CommunityPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const params = await searchParams;
  const query = {
    search: params.search,
    topic: params.topic,
    type: params.type === 'QUESTION' || params.type === 'DISCUSSION' ? params.type : undefined,
    sort: params.sort === 'active' || params.sort === 'unanswered' ? params.sort : 'latest',
    contextType: params.contextType === 'COURSE' || params.contextType === 'NEWS' ? params.contextType : undefined,
    contextId: params.contextId,
    page: Math.max(1, Number(params.page) || 1),
    limit: 12,
  } as const;
  const [result, topicsResult] = await Promise.all([listCommunityThreadsAction(query), getCommunityTopicsAction()]);
  const topics = topicsResult.success && topicsResult.data ? topicsResult.data.topics : [];
  const items = result.success && result.data ? result.data.items : [];
  const pagination = result.success && result.data ? result.data.pagination : null;

  return (
    <PublicPageShell mainClassName="space-y-8 py-10">
      <PublicPageHeader
        eyebrow="NexEdu Community"
        title="Hỏi đúng, chia sẻ thật, học cùng nhau."
        description="Khám phá các cuộc thảo luận công khai từ người học và Creator. Đọc trước khi đăng nhập, tham gia khi bạn đã sẵn sàng."
        actions={<Button asChild className="rounded-xl font-semibold"><Link href={composerHref(query)}><Plus className="mr-2 size-4" />Tạo bài viết</Link></Button>}
      />

      <form action="/community" className="glass-panel grid gap-3 rounded-2xl border-white/70 p-4 md:grid-cols-[1fr_auto_auto_auto]">
        {query.contextType ? <input type="hidden" name="contextType" value={query.contextType} /> : null}
        {query.contextId ? <input type="hidden" name="contextId" value={query.contextId} /> : null}
        <label className="relative block">
          <span className="sr-only">Tìm kiếm Community</span>
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <input name="search" defaultValue={params.search} placeholder="Tìm trong tiêu đề và nội dung" className="h-10 w-full rounded-xl border border-border/70 bg-white/80 pl-9 pr-3 text-sm outline-none ring-primary/30 focus:ring-2" />
        </label>
        <label>
          <span className="sr-only">Loại bài viết</span>
          <select name="type" defaultValue={params.type || ''} className="h-10 rounded-xl border border-border/70 bg-white/80 px-3 text-sm font-semibold outline-none focus:ring-2 focus:ring-primary/30">
            <option value="">Tất cả loại bài</option>
            <option value="QUESTION">Câu hỏi</option>
            <option value="DISCUSSION">Thảo luận</option>
          </select>
        </label>
        <label>
          <span className="sr-only">Sắp xếp</span>
          <select name="sort" defaultValue={query.sort} className="h-10 rounded-xl border border-border/70 bg-white/80 px-3 text-sm font-semibold outline-none focus:ring-2 focus:ring-primary/30">
            <option value="latest">Mới nhất</option>
            <option value="active">Đang thảo luận</option>
            <option value="unanswered">Chưa có câu trả lời</option>
          </select>
        </label>
        <Button type="submit" variant="outline" className="h-10 rounded-xl bg-white/70 font-semibold"><SlidersHorizontal className="mr-2 size-4" />Lọc</Button>
      </form>

      {topics.length > 0 ? (
        <nav aria-label="Chủ đề Community" className="flex flex-wrap gap-2">
          <Link href={buildHref({ search: params.search, type: params.type, sort: params.sort, contextType: query.contextType, contextId: query.contextId })} className={`rounded-full px-3 py-1.5 text-xs font-bold ${!params.topic ? 'bg-primary text-primary-foreground' : 'bg-primary/10 text-primary hover:bg-primary/15'}`}>Tất cả chủ đề</Link>
          {topics.map((topic) => <Link key={topic} href={buildHref({ search: params.search, topic, type: params.type, sort: params.sort, contextType: query.contextType, contextId: query.contextId })} className={`rounded-full px-3 py-1.5 text-xs font-bold ${params.topic === topic ? 'bg-primary text-primary-foreground' : 'bg-primary/10 text-primary hover:bg-primary/15'}`}>{topic}</Link>)}
        </nav>
      ) : null}

      {!result.success ? (
        <PublicState icon={MessageCircle} variant="error" title="Community tạm thời chưa khả dụng" description="Không thể tải danh sách lúc này. Bạn có thể thử lại hoặc quay lại sau." action={<Button asChild variant="outline" className="rounded-xl"><Link href={buildHref(query)}>Thử lại</Link></Button>} />
      ) : items.length === 0 ? (
        <PublicState icon={MessageCircle} title="Chưa có bài viết phù hợp" description="Hãy thử một bộ lọc khác hoặc bắt đầu cuộc thảo luận đầu tiên." action={<Button asChild className="rounded-xl"><Link href={composerHref(query)}>Tạo bài viết</Link></Button>} />
      ) : (
        <section aria-label="Danh sách thread Community" className="space-y-3">
          {items.map((item) => (
            <article key={item.id} className="glass-panel rounded-2xl border-white/70 p-5 transition hover:-translate-y-0.5 hover:shadow-md">
              <div className="flex flex-wrap items-center gap-2 text-xs font-semibold text-muted-foreground">
                <span className="rounded-full bg-primary/10 px-2.5 py-1 text-primary">{item.kind === 'QUESTION' ? 'Câu hỏi' : 'Thảo luận'}</span>
                {item.topicKey ? <span>{item.topicKey}</span> : null}
                <span>•</span>
                <time dateTime={item.createdAt}>{new Date(item.createdAt).toLocaleDateString('vi-VN')}</time>
                <span>•</span>
                <span>{item.replyCount} phản hồi</span>
              </div>
              <h2 className="mt-3 text-xl font-bold tracking-tight"><Link href={`/community/threads/${item.id}`} className="hover:text-primary">{item.title}</Link></h2>
              <p className="mt-2 line-clamp-2 text-sm leading-6 text-muted-foreground">{item.content}</p>
              <div className="mt-4 flex flex-wrap items-center justify-between gap-3 text-xs font-semibold text-muted-foreground">
                <Link href={item.author.profilePath} className="hover:text-primary">{item.author.name}</Link>
                <div className="flex flex-wrap gap-1.5">{item.tags.map((tag) => <span key={tag} className="rounded-full bg-muted px-2 py-1">#{tag}</span>)}</div>
              </div>
            </article>
          ))}
        </section>
      )}

      {pagination && pagination.totalPages > 1 ? (
        <nav aria-label="Phân trang Community" className="flex items-center justify-between gap-3 text-sm font-semibold">
          <span className="text-muted-foreground">{pagination.total} bài viết</span>
          <div className="flex gap-2">
            {pagination.page > 1 ? <Button asChild variant="outline" className="rounded-xl"><Link href={buildHref({ ...query, page: pagination.page - 1 })}>Trang trước</Link></Button> : null}
            {pagination.page < pagination.totalPages ? <Button asChild variant="outline" className="rounded-xl"><Link href={buildHref({ ...query, page: pagination.page + 1 })}>Trang sau</Link></Button> : null}
          </div>
        </nav>
      ) : null}
    </PublicPageShell>
  );
}
