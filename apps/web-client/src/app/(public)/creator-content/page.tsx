import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { getPublicCoursesAction } from '@/app/actions/instructor/courses';
import { PublicCourseCard } from '@/components/discovery/public-course-card';
import { PublicPageHeader, PublicPageShell, PublicState } from '@/components/shared/public-page';
import { Button } from '@/components/ui/button';

export const metadata: Metadata = {
  title: 'Nội dung Creator | NEXEDU',
  description: 'Khám phá video và bài đọc do Creator biên soạn.',
};

export default async function CreatorContentPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const q = typeof params.q === 'string' ? params.q.slice(0, 160) : '';
  const creatorId = typeof params.creatorId === 'string' && /^[A-Za-z0-9_-]{1,100}$/.test(params.creatorId) ? params.creatorId : undefined;
  const parsedPage = typeof params.page === 'string' && /^\d+$/.test(params.page) ? Number(params.page) : 1;
  const page = Number.isSafeInteger(parsedPage) && parsedPage > 0 ? parsedPage : 1;
  const price = params.price === 'free' || params.price === 'paid' ? params.price : 'all';
  const sortBy = params.sortBy === 'title' || params.sortBy === 'price_asc' || params.sortBy === 'price_desc' ? params.sortBy : 'newest';
  const result = await getPublicCoursesAction(page, 12, q, 'CONTENT', creatorId, price, sortBy);
  const data = result.success ? result.data : null;
  const courses = data?.courses ?? [];
  if (data && page > Math.max(1, Math.ceil(data.total / data.limit))) {
    const query = new URLSearchParams({ ...(q ? { q } : {}), ...(creatorId ? { creatorId } : {}), ...(price !== 'all' ? { price } : {}), ...(sortBy !== 'newest' ? { sortBy } : {}), page: String(Math.max(1, Math.ceil(data.total / data.limit))) });
    redirect(`/creator-content?${query}`);
  }
  const pageQuery = (nextPage: number) => new URLSearchParams({ ...(q ? { q } : {}), ...(creatorId ? { creatorId } : {}), ...(price !== 'all' ? { price } : {}), ...(sortBy !== 'newest' ? { sortBy } : {}), page: String(nextPage) });

  return (
    <PublicPageShell mainClassName="space-y-6 py-8 md:py-10">
      <PublicPageHeader
        eyebrow="Creator"
        title="Nội dung Creator"
        description="Khám phá từng bài video hoặc bài đọc. Một số bài có thể cần mở khóa trước khi học."
        actions={<Button asChild variant="outline"><Link href={creatorId ? `/creator-paths?creatorId=${encodeURIComponent(creatorId)}` : '/creator-paths'}>Xem lộ trình Creator</Link></Button>}
      />
      <nav aria-label="Loại nội dung Creator" className="flex flex-wrap gap-2 border-b pb-4">
        <span aria-current="page" className="rounded-lg bg-primary px-3 py-2 text-sm font-semibold text-primary-foreground">Content</span>
        <Link className="rounded-lg px-3 py-2 text-sm font-medium text-muted-foreground hover:bg-muted" href="/creator-paths">Lộ trình</Link>
      </nav>
      <form action="/creator-content" method="get" role="search" className="flex gap-2">
        {creatorId ? <input type="hidden" name="creatorId" value={creatorId} /> : null}
        <label htmlFor="creator-content-q" className="sr-only">Tìm Content</label>
        <input id="creator-content-q" name="q" defaultValue={q} maxLength={160} placeholder="Tìm theo tên hoặc chủ đề" className="h-11 min-w-0 flex-1 rounded-xl border bg-background px-3 text-sm" />
        <label className="sr-only" htmlFor="creator-content-price">Lọc theo giá</label>
        <select id="creator-content-price" name="price" defaultValue={price} className="h-11 rounded-xl border bg-background px-3 text-sm"><option value="all">Mọi mức giá</option><option value="free">Miễn phí</option><option value="paid">Có phí</option></select>
        <label className="sr-only" htmlFor="creator-content-sort">Sắp xếp Content</label>
        <select id="creator-content-sort" name="sortBy" defaultValue={sortBy} className="h-11 rounded-xl border bg-background px-3 text-sm"><option value="newest">Mới nhất</option><option value="title">Tên A–Z</option><option value="price_asc">Giá thấp trước</option><option value="price_desc">Giá cao trước</option></select>
        <Button type="submit" variant="outline">Áp dụng</Button>
      </form>
      {!result.success ? (
        <PublicState variant="error" title="Chưa tải được Content" description="Hãy thử tải lại trang sau ít phút." action={<Button asChild variant="outline"><Link href="/creator-content">Thử lại</Link></Button>} />
      ) : courses.length === 0 ? (
        <PublicState title={q ? 'Không tìm thấy Content phù hợp' : 'Chưa có Content công khai'} description={q ? 'Thử từ khóa khác hoặc xóa nội dung tìm kiếm.' : 'Các bài học do Creator xuất bản sẽ xuất hiện tại đây.'} />
      ) : (
        <>
          <p className="text-sm text-muted-foreground">{data?.total ?? courses.length} Content công khai</p>
          <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
            {courses.map((course) => (
              <div key={course.id} className="min-w-0">
                <PublicCourseCard course={course} />
                {course.creatorSlug ? <Link href={`/creators/${encodeURIComponent(course.creatorSlug)}`} className="mt-2 inline-block text-sm font-semibold text-primary hover:underline">Tác giả: {course.creatorName || 'Creator'}</Link> : null}
              </div>
            ))}
          </div>
          <nav aria-label="Các trang Content" className="flex items-center justify-between">
            <span className="text-sm text-muted-foreground">Trang {data?.page ?? page}</span>
            {page > 1 ? <Button asChild variant="outline"><Link href={`/creator-content?${pageQuery(page - 1)}`}>Trang trước</Link></Button> : <span />}
            {data && page * data.limit < data.total ? <Button asChild variant="outline"><Link href={`/creator-content?${pageQuery(page + 1)}`}>Trang sau</Link></Button> : null}
          </nav>
        </>
      )}
    </PublicPageShell>
  );
}
