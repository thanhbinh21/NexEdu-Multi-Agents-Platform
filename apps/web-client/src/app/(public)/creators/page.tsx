import Link from 'next/link';
import { redirect } from 'next/navigation';
import { UserCircle, GraduationCap, ShieldCheck } from 'lucide-react';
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
  const totalPages = result.success && result.data ? Math.max(1, Math.ceil(result.data.total / result.data.limit)) : 1;
  if (result.success && result.data && page > totalPages) {
    const query = new URLSearchParams({ ...(q ? { q } : {}), ...(sortBy ? { sortBy } : {}), ...(origin ? { returnTo: origin } : {}), page: String(totalPages) });
    redirect(`/creators?${query}`);
  }

  return (
    <PublicPageShell mainClassName="space-y-6 py-8 md:py-10">
      <PublicPageHeader
        eyebrow="Creator"
        title="Danh sách Creator"
        description="Khám phá hồ sơ và lĩnh vực chuyên môn của các Creator trên NexEdu."
        actions={(
          <div className="flex flex-wrap items-center gap-2">
            <Button asChild variant="outline" className="rounded-xl font-semibold">
              <Link href="/creator-content">Khóa học Creator</Link>
            </Button>
          </div>
        )}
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
        <>
          <div className="flex flex-wrap items-center justify-between gap-2 text-sm text-muted-foreground">
            <p>
              Hiển thị <strong className="font-semibold text-foreground">{items.length}</strong> /{' '}
              <strong className="font-semibold text-foreground">{result.data?.total ?? items.length}</strong> Creator
            </p>
          </div>
          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {items.map((instructor) => {
              const isDemo = /demo phát triển/i.test(`${instructor.bio ?? ''} ${instructor.headline ?? ''}`);
              return (
              <Link key={instructor.id} href={withNestedReturnIntent(`/creators/${instructor.slug}`, origin)} className="group rounded-2xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2">
                <article className="glass-panel glass-card-hover flex h-full flex-col justify-between rounded-2xl border-white/70 p-5 transition-all duration-normal hover:-translate-y-0.5 hover:shadow-glass">
                  <div className="flex flex-col items-center text-center">
                    <div className="relative flex size-20 items-center justify-center overflow-hidden rounded-full border-4 border-white bg-white shadow-xs">
                      <InstructorAvatar
                        src={instructor.avatar}
                        alt={instructor.displayName}
                        className="size-full object-cover"
                        fallbackClassName="size-full text-primary/30"
                      />
                    </div>
                    <h2 className="mt-3.5 line-clamp-1 text-base font-bold text-foreground transition-colors group-hover:text-primary">
                      {instructor.displayName}
                    </h2>
                    <p className="mt-1 line-clamp-1 text-xs font-bold uppercase tracking-wide text-primary">
                      {instructor.headline || 'Creator NEXEDU'}
                    </p>
                    <div className="mt-2 flex flex-wrap items-center justify-center gap-1.5">
                      {(instructor.creatorCredibility?.status === 'REVIEWED' || instructor.creatorCredibility?.status === 'APPROVED') ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-emerald-700">
                          <ShieldCheck className="size-3.5" aria-hidden="true" /> Đã xác minh Creator
                        </span>
                      ) : null}
                      {isDemo ? (
                        <span className="inline-flex items-center rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-600">
                          Hồ sơ demo
                        </span>
                      ) : null}
                    </div>

                    <p className="mt-2.5 line-clamp-2 min-h-[2.5rem] text-xs leading-relaxed text-muted-foreground">
                      {instructor.bio || 'Chưa có thông tin giới thiệu chi tiết.'}
                    </p>
                  </div>

                  <div className="mt-4">
                    <div className="flex items-center justify-center gap-2 border-t border-white/60 pt-3.5 text-center">
                      <span className="text-base font-extrabold tabular-nums text-foreground">{instructor.courseCount}</span>
                      <span className="text-xs font-medium text-muted-foreground">khóa học công khai</span>
                    </div>

                    <div className="mt-3.5 w-full">
                      <span className="flex h-10 w-full items-center justify-center rounded-xl border border-border/70 bg-white/60 text-sm font-semibold text-foreground transition-all group-hover:border-primary group-hover:bg-primary group-hover:text-primary-foreground">
                        Xem hồ sơ
                      </span>
                    </div>
                  </div>
                </article>
              </Link>
            ); })}
          </div>
        </>
      ) : null}

      {result.success && result.data && result.data.total > result.data.limit ? (
        <nav aria-label="Các trang Creator" className="flex flex-wrap items-center justify-between gap-3 border-t border-border/70 pt-5">
          <span className="text-sm text-muted-foreground">
            Trang <strong className="font-semibold text-foreground">{result.data.page}</strong> / {totalPages} · {result.data.total} Creator
          </span>
          <div className="flex items-center gap-2">
            {page > 1 ? (
              <Button asChild variant="outline" className="rounded-xl font-semibold">
                <Link href={`/creators?${new URLSearchParams({ ...(q ? { q } : {}), ...(sortBy ? { sortBy } : {}), ...(origin ? { returnTo: origin } : {}), page: String(page - 1) })}`}>Trang trước</Link>
              </Button>
            ) : null}
            {page < totalPages ? (
              <Button asChild variant="outline" className="rounded-xl font-semibold">
                <Link href={`/creators?${new URLSearchParams({ ...(q ? { q } : {}), ...(sortBy ? { sortBy } : {}), ...(origin ? { returnTo: origin } : {}), page: String(page + 1) })}`}>Trang sau</Link>
              </Button>
            ) : null}
          </div>
        </nav>
      ) : null}
    </PublicPageShell>
  );
}
