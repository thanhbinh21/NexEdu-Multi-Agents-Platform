import Link from 'next/link';
import { redirect } from 'next/navigation';
import { UserCircle, GraduationCap, ShieldCheck, Star } from 'lucide-react';
import { listInstructorsAction } from '@/app/actions/instructor';
import { Button } from '@/components/ui/button';
import { PublicPageHeader, PublicPageShell, PublicState } from '@/components/shared/public-page';
import { InstructorAvatar } from '@/components/creator-directory/instructor-avatar';
import { InstructorFilters } from '@/components/creator-directory/instructor-filters';
import { CreatorDirectoryError } from '@/components/creator-directory/creator-directory-error';
import { withNestedReturnIntent, normalizeReturnIntent } from '@/lib/return-intent';

export default async function InstructorsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string>>;
}) {
  const params = await searchParams;
  const requestedPage = params.page ? Number(params.page) : 1;
  const page = Number.isSafeInteger(requestedPage) && requestedPage > 0 ? requestedPage : 1;
  const q = params.q || '';
  const sortBy = params.sortBy || 'newest';
  const origin = normalizeReturnIntent(params.returnTo);

  const result = await listInstructorsAction(page, 20, q, sortBy);
  const items = result.success && result.data ? result.data.items : [];
  if (result.success && result.data && page > Math.max(1, Math.ceil(result.data.total / result.data.limit))) {
    const query = new URLSearchParams({ ...(q ? { q } : {}), ...(sortBy ? { sortBy } : {}), ...(origin ? { returnTo: origin } : {}), page: String(Math.max(1, Math.ceil(result.data.total / result.data.limit))) });
    redirect(`/creators?${query}`);
  }

  return (
    <PublicPageShell mainClassName="space-y-8 py-10">
      <PublicPageHeader
        centered
        eyebrow="Creator"
        title={<><span className="text-primary">Danh sách</span> Creator</>}
        description="Khám phá hồ sơ và lĩnh vực chuyên môn của các Creator trên NexEdu."
        actions={<div className="flex flex-wrap gap-2">
          <Button asChild><Link href="/creator-content">Content đã xuất bản</Link></Button>
          <Button asChild variant="outline"><Link href="/creator-paths">Lộ trình Creator</Link></Button>
        </div>}
      />

      {/* Bộ lọc tìm kiếm và sắp xếp */}
      <InstructorFilters initialQ={q} initialSortBy={sortBy} />

      {q ? (
        <p className="text-sm font-semibold text-muted-foreground">
          Kết quả tìm kiếm cho <span className="text-foreground">&ldquo;{q}&rdquo;</span>
        </p>
      ) : null}

      {/* Lỗi gọi API kết nối hệ thống */}
      {!result.success ? (
        <CreatorDirectoryError />
      ) : null}

      {/* Không có dữ liệu Creator */}
      {result.success && items.length === 0 ? (
        <PublicState
          icon={UserCircle}
          title={q ? 'Không tìm thấy Creator phù hợp' : 'Chưa có Creator công khai'}
          description={q ? 'Thử tìm bằng tên khác hoặc bỏ bộ lọc tìm kiếm.' : 'Hồ sơ Creator công khai sẽ xuất hiện tại đây. Bạn có thể gửi hồ sơ để xin quyền đóng góp nội dung.'}
          action={
            <Button asChild className="rounded-xl font-semibold shadow-xs">
              <Link href="/contribute">
                <GraduationCap className="mr-2 size-4" />
                Trở thành Creator
              </Link>
            </Button>
          }
        />
      ) : null}

      {/* Hiển thị danh sách Creator thành công */}
      {result.success && items.length > 0 ? (
        <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-4">
          {items.map((instructor) => {
            const isDemo = /demo phát triển/i.test(`${instructor.bio ?? ''} ${instructor.headline ?? ''}`);
            return (
            <Link key={instructor.id} href={withNestedReturnIntent(`/creators/${instructor.slug}`, origin)} className="group rounded-2xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2">
              <article className="glass-panel glass-card-hover h-full rounded-2xl border-white/70 p-6 flex flex-col justify-between transition-all duration-normal hover:-translate-y-1 hover:shadow-glass">
                <div className="flex flex-col items-center text-center">
                  <div className="relative size-24 overflow-hidden rounded-full border-4 border-white bg-white shadow-xs flex items-center justify-center">
                    <InstructorAvatar
                      src={instructor.avatar}
                      alt={instructor.displayName}
                      className="size-full object-cover"
                      fallbackClassName="size-full text-primary/30"
                    />
                  </div>
                  <h2 className="mt-4 line-clamp-1 text-base font-bold text-foreground transition-colors group-hover:text-primary">
                    {instructor.displayName}
                  </h2>
                  {isDemo && <span className="mt-2 text-sm text-muted-foreground">Hồ sơ demo phát triển</span>}
                  {(instructor.creatorCredibility?.status === 'REVIEWED' || instructor.creatorCredibility?.status === 'APPROVED') ? (
                    <span className="mt-2 inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-emerald-700">
                      <ShieldCheck className="size-3.5" /> Đã duyệt quyền đóng góp nội dung
                    </span>
                  ) : null}
                  <p className="mt-1 line-clamp-2 min-h-8 text-xs font-bold uppercase tracking-wide text-primary">
                    {instructor.headline || 'Creator NEXEDU'}
                  </p>

                  <p className="mt-2 line-clamp-3 text-xs leading-relaxed text-muted-foreground min-h-[3rem]">
                    {instructor.bio || 'Chưa có thông tin giới thiệu chi tiết.'}
                  </p>
                </div>

                <div className="mt-5">
                  <div className="grid grid-cols-3 gap-2 border-t border-white/60 pt-4 text-center">
                    <div>
                      <p className="text-lg font-extrabold text-foreground">{instructor.contentCount}</p>
                      <p className="text-overline text-muted-foreground">Content</p>
                    </div>
                    <div>
                      <p className="text-lg font-extrabold text-foreground">{instructor.pathCount}</p>
                      <p className="text-overline text-muted-foreground">Lộ trình</p>
                    </div>
                    {isDemo ? <div className="text-sm text-muted-foreground">Đánh giá ẩn</div> : instructor.reviewCount > 0 ? <div>
                      <p className="inline-flex items-center justify-center gap-1 text-lg font-extrabold text-amber-600">
                        <Star className="size-4 fill-current" />
                        {instructor.averageRating.toFixed(1)}
                      </p>
                      <p className="text-overline text-muted-foreground">Trung bình {instructor.reviewCount} đánh giá</p>
                    </div> : <div className="text-sm font-medium text-muted-foreground">Chưa có đánh giá</div>}
                  </div>

                  <div className="mt-5 w-full">
                    <span className="flex h-10 w-full items-center justify-center rounded-xl border text-sm font-bold transition-all group-hover:border-primary group-hover:bg-primary group-hover:text-primary-foreground">
                      Xem hồ sơ
                    </span>
                  </div>
                </div>
              </article>
            </Link>
          ); })}
        </div>
      ) : null}

      {result.success && result.data && result.data.total > result.data.limit ? (
        <nav aria-label="Các trang Creator" className="flex items-center justify-between gap-3 border-t border-border/70 pt-5">
          <span className="text-sm text-muted-foreground">Trang {result.data.page} · {result.data.total} Creator</span>
          {page > 1 ? <Button asChild variant="outline"><Link href={`/creators?${new URLSearchParams({ ...(q ? { q } : {}), ...(sortBy ? { sortBy } : {}), ...(origin ? { returnTo: origin } : {}), page: String(page - 1) })}`}>Trang trước</Link></Button> : <span />}
          {page * result.data.limit < result.data.total ? <Button asChild variant="outline"><Link href={`/creators?${new URLSearchParams({ ...(q ? { q } : {}), ...(sortBy ? { sortBy } : {}), ...(origin ? { returnTo: origin } : {}), page: String(page + 1) })}`}>Trang sau</Link></Button> : null}
        </nav>
      ) : null}
    </PublicPageShell>
  );
}
