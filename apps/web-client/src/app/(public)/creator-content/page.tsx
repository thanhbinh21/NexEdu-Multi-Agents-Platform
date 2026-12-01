import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { BookOpen, Search, SlidersHorizontal, Users } from 'lucide-react';
import { getPublicCoursesAction } from '@/app/actions/instructor/courses';
import { PublicCourseCard } from '@/components/discovery/public-course-card';
import { PublicPageHeader, PublicPageShell, PublicState } from '@/components/shared/public-page';
import { Button } from '@/components/ui/button';
import { Select } from '@/components/ui/select';
import { normalizeReturnIntent } from '@/lib/return-intent';

export const metadata: Metadata = {
  title: 'Khóa học Creator | NEXEDU',
  description: 'Khám phá các khóa học do Creator biên soạn.',
};

export default async function CreatorContentPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const q = typeof params.q === 'string' ? params.q.slice(0, 160) : '';
  const creatorId = typeof params.creatorId === 'string' && /^[A-Za-z0-9_-]{1,100}$/.test(params.creatorId) ? params.creatorId : undefined;
  const returnTo = normalizeReturnIntent(typeof params.returnTo === 'string' ? params.returnTo : null);
  const parsedPage = typeof params.page === 'string' && /^\d+$/.test(params.page) ? Number(params.page) : 1;
  const page = Number.isSafeInteger(parsedPage) && parsedPage > 0 ? parsedPage : 1;
  const price = params.price === 'free' || params.price === 'paid' ? params.price : 'all';
  const sortBy = params.sortBy === 'title' || params.sortBy === 'price_asc' || params.sortBy === 'price_desc' ? params.sortBy : 'newest';
  const result = await getPublicCoursesAction(page, 12, q, creatorId, price, sortBy);
  const data = result.success ? result.data : null;
  const courses = data?.courses ?? [];
  const totalPages = data ? Math.max(1, Math.ceil(data.total / data.limit)) : 1;
  if (data && page > totalPages) {
    const query = new URLSearchParams({ ...(q ? { q } : {}), ...(creatorId ? { creatorId } : {}), ...(price !== 'all' ? { price } : {}), ...(sortBy !== 'newest' ? { sortBy } : {}), ...(returnTo ? { returnTo } : {}), page: String(totalPages) });
    redirect(`/creator-content?${query}`);
  }
  const pageQuery = (nextPage: number) => new URLSearchParams({ ...(q ? { q } : {}), ...(creatorId ? { creatorId } : {}), ...(price !== 'all' ? { price } : {}), ...(sortBy !== 'newest' ? { sortBy } : {}), ...(returnTo ? { returnTo } : {}), page: String(nextPage) });
  const hasActiveFilter = Boolean(q.trim() || price !== 'all' || sortBy !== 'newest' || creatorId);

  return (
    <PublicPageShell mainClassName="space-y-6 py-8 md:py-10">
      <PublicPageHeader
        eyebrow="Creator"
        title="Khóa học Creator"
        description="Khám phá các khóa học do Creator biên soạn. Giá và quyền truy cập được hiển thị cho toàn khóa học."
        actions={(
          <div className="flex flex-wrap items-center gap-2">
            <Button asChild variant="outline" className="rounded-xl font-semibold">
              <Link href="/creators">
                <Users className="mr-2 size-4" aria-hidden="true" />
                Danh sách Creator
              </Link>
            </Button>
          </div>
        )}
      />

      <form
        action="/creator-content"
        method="get"
        role="search"
        className="glass-panel rounded-2xl border-white/70 p-4 shadow-xs"
      >
        {creatorId ? <input type="hidden" name="creatorId" value={creatorId} /> : null}
        {returnTo ? <input type="hidden" name="returnTo" value={returnTo} /> : null}
        <div className="grid grid-cols-1 gap-3 lg:grid-cols-[minmax(0,1fr)_auto_auto_auto] lg:items-center">
          <div className="relative min-w-0">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
            <label htmlFor="creator-content-q" className="sr-only">Tìm khóa học</label>
            <input
              id="creator-content-q"
              name="q"
              type="search"
              defaultValue={q}
              maxLength={160}
              placeholder="Tìm theo tên khóa học hoặc chủ đề..."
              className="h-11 w-full min-w-0 rounded-xl border border-white/80 bg-white/75 pl-9 pr-4 text-sm font-medium outline-none transition-colors focus:border-primary focus:ring-2 focus:ring-primary/30"
            />
          </div>
          <div className="flex flex-wrap items-center gap-2 sm:flex-nowrap">
            <label className="sr-only" htmlFor="creator-content-price">Lọc theo giá</label>
            <Select
              id="creator-content-price"
              name="price"
              defaultValue={price}
              className="h-11 min-w-0 flex-1 rounded-xl border border-white/80 bg-white/75 px-3 text-sm font-semibold outline-none focus:border-primary focus:ring-2 focus:ring-primary/30 sm:w-40 sm:flex-none"
            >
              <option value="all">Mọi mức giá</option>
              <option value="free">Miễn phí</option>
              <option value="paid">Có phí</option>
            </Select>
            <label className="inline-flex shrink-0 items-center gap-1.5 text-xs font-semibold text-muted-foreground sm:sr-only" htmlFor="creator-content-sort">
              <SlidersHorizontal className="size-3.5" aria-hidden="true" />
              Sắp xếp
            </label>
            <Select
              id="creator-content-sort"
              name="sortBy"
              defaultValue={sortBy}
              className="h-11 min-w-0 flex-1 rounded-xl border border-white/80 bg-white/75 px-3 text-sm font-semibold outline-none focus:border-primary focus:ring-2 focus:ring-primary/30 sm:w-44 sm:flex-none"
            >
              <option value="newest">Mới nhất</option>
              <option value="title">Tên A–Z</option>
              <option value="price_asc">Giá thấp trước</option>
              <option value="price_desc">Giá cao trước</option>
            </Select>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button type="submit" className="h-11 flex-1 rounded-xl px-5 font-semibold lg:flex-none">
              Áp dụng
            </Button>
            {hasActiveFilter ? (
              <Button asChild variant="ghost" className="h-11 rounded-xl px-3 text-sm font-semibold">
                <Link href="/creator-content">Xóa lọc</Link>
              </Button>
            ) : null}
          </div>
        </div>
      </form>

      {!result.success ? (
        <PublicState
          variant="error"
          title="Chưa tải được khóa học"
          description="Hãy thử tải lại trang sau ít phút."
          action={<Button asChild variant="outline" className="rounded-xl font-semibold"><Link href="/creator-content">Thử lại</Link></Button>}
        />
      ) : courses.length === 0 ? (
        <PublicState
          icon={BookOpen}
          title={hasActiveFilter ? 'Không tìm thấy khóa học phù hợp' : 'Chưa có khóa học công khai'}
          description={hasActiveFilter ? 'Thử từ khóa khác hoặc xóa bộ lọc để xem toàn bộ danh mục.' : 'Các khóa học Creator đã xuất bản sẽ xuất hiện tại đây.'}
          action={hasActiveFilter ? (
            <Button asChild variant="outline" className="rounded-xl font-semibold">
              <Link href="/creator-content">Xóa bộ lọc</Link>
            </Button>
          ) : (
            <Button asChild variant="outline" className="rounded-xl font-semibold">
              <Link href="/creators">Xem danh sách Creator</Link>
            </Button>
          )}
        />
      ) : (
        <>
          <div className="flex flex-wrap items-center justify-between gap-2 text-sm text-muted-foreground">
            <p>
              Hiển thị <strong className="font-semibold text-foreground">{courses.length}</strong> /{' '}
              <strong className="font-semibold text-foreground">{data?.total ?? courses.length}</strong> khóa học công khai
            </p>
            {q.trim() ? (
              <p>
                Từ khóa: <span className="font-semibold text-foreground">&ldquo;{q.trim()}&rdquo;</span>
              </p>
            ) : null}
          </div>
          <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
            {courses.map((course) => (
              <div key={course.id} className="flex min-w-0 flex-col gap-2">
                <PublicCourseCard course={course} returnTo={returnTo || `/creator-content?${pageQuery(page)}`} />
                {course.creatorSlug ? (
                  <Link
                    href={`/creators/${encodeURIComponent(course.creatorSlug)}`}
                    className="inline-flex w-fit items-center px-1 text-xs font-semibold text-muted-foreground transition-colors hover:text-primary hover:underline"
                  >
                    Tác giả: {course.creatorName || 'Creator'}
                  </Link>
                ) : null}
              </div>
            ))}
          </div>
          {data && data.total > data.limit ? (
            <nav aria-label="Các trang khóa học" className="flex flex-wrap items-center justify-between gap-3 border-t border-border/70 pt-5">
              <span className="text-sm text-muted-foreground">
                Trang <strong className="font-semibold text-foreground">{data.page}</strong> / {totalPages} · {data.total} khóa học
              </span>
              <div className="flex items-center gap-2">
                {page > 1 ? (
                  <Button asChild variant="outline" className="rounded-xl font-semibold">
                    <Link href={`/creator-content?${pageQuery(page - 1)}`}>Trang trước</Link>
                  </Button>
                ) : null}
                {page < totalPages ? (
                  <Button asChild variant="outline" className="rounded-xl font-semibold">
                    <Link href={`/creator-content?${pageQuery(page + 1)}`}>Trang sau</Link>
                  </Button>
                ) : null}
              </div>
            </nav>
          ) : null}
        </>
      )}
    </PublicPageShell>
  );
}
