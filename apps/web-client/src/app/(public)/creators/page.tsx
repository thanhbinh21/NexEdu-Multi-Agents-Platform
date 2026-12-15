import Link from 'next/link';
import { redirect } from 'next/navigation';
import { ArrowRight, BookOpen, GraduationCap, Route, ShieldCheck, Star } from 'lucide-react';
import { listInstructorsAction } from '@/app/actions/instructor';
import { Button } from '@/components/ui/button';
import { PublicPageShell, PublicState } from '@/components/shared/public-page';
import { InstructorAvatar } from '@/components/creator-directory/instructor-avatar';
import { InstructorDirectoryToolbar, CreatorDirectorySearch } from '@/components/creator-directory/instructor-filters';
import { CreatorDirectoryError } from '@/components/creator-directory/creator-directory-error';
import { resolveCreatorPathAssetUrl } from '@/lib/creator/creator-path-asset-url';
import { withNestedReturnIntent, normalizeReturnIntent } from '@/lib/return-intent';
import { Pagination } from '@/components/ui/pagination';
import { cn } from '@/lib/utils';

const PAGE_SIZE = 12;
const SORTS = new Set(['newest', 'courses', 'rating']);
type SearchParams = Record<string, string | string[] | undefined>;

function firstParam(params: SearchParams, key: string) {
  const value = params[key];
  return Array.isArray(value) ? value[0] ?? '' : value ?? '';
}

function buildPageHref(page: number, values: {
  q: string;
  sortBy: string;
  view: 'grid' | 'list';
  returnTo: string;
}) {
  const params = new URLSearchParams();
  if (values.q) params.set('q', values.q);
  if (values.sortBy !== 'newest') params.set('sortBy', values.sortBy);
  if (values.view === 'list') params.set('view', 'list');
  if (values.returnTo) params.set('returnTo', values.returnTo);
  params.set('page', String(page));
  return `/creators?${params.toString()}`;
}

export default async function InstructorsPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const params = await searchParams;
  const requestedPage = Number(firstParam(params, 'page') || '1');
  const page = Number.isSafeInteger(requestedPage) && requestedPage > 0 ? requestedPage : 1;
  const q = firstParam(params, 'q').trim().slice(0, 120);
  const requestedSort = firstParam(params, 'sortBy');
  const sortBy = SORTS.has(requestedSort) ? requestedSort : 'newest';
  const view = firstParam(params, 'view') === 'list' ? 'list' : 'grid';
  const origin = normalizeReturnIntent(firstParam(params, 'returnTo'));
  const result = await listInstructorsAction(page, PAGE_SIZE, q || undefined, sortBy);
  const items = result.success && result.data ? result.data.items : [];
  const total = result.success && result.data ? result.data.total : 0;
  const totalPages = result.success && result.data ? Math.max(1, Math.ceil(total / result.data.limit)) : 1;
  if (result.success && result.data && page > totalPages) {
    redirect(buildPageHref(totalPages, { q, sortBy, view, returnTo: origin ?? '' }));
  }
  const first = total > 0 ? (page - 1) * PAGE_SIZE + 1 : 0;
  const last = Math.min(page * PAGE_SIZE, total);
  const clearHref = origin ? `/creators?${new URLSearchParams({ returnTo: origin })}` : '/creators';

  return (
    <PublicPageShell publicPresentation="discovery" mainClassName="space-y-6 py-6 md:py-10">
      <div className="space-y-6 md:space-y-8">
        <CreatorDirectorySearch initialQ={q} />

        <section className="flex min-w-0 flex-col gap-4" aria-labelledby="creator-directory-catalog-title">
          {q ? (
            <p className="text-sm text-muted-foreground">
              Kết quả tìm kiếm cho <span className="font-semibold text-foreground">“{q}”</span>
            </p>
          ) : null}
          <InstructorDirectoryToolbar first={first} last={last} total={total} sortBy={sortBy} view={view} />
          {!result.success ? <CreatorDirectoryError /> : null}

          {result.success && items.length === 0 ? (
            <PublicState
              icon={BookOpen}
              title={q ? 'Không tìm thấy Creator phù hợp' : 'Chưa có Creator công khai'}
              description={q
                ? 'Thử thay đổi từ khóa để xem thêm hồ sơ.'
                : 'Hồ sơ Creator công khai sẽ xuất hiện tại đây. Bạn có thể gửi hồ sơ để xin quyền đóng góp nội dung.'}
              action={q ? (
                <Button asChild variant="outline" className="rounded-xl">
                  <Link href={clearHref}>Xóa tìm kiếm</Link>
                </Button>
              ) : (
                <Button asChild className="rounded-xl font-semibold shadow-xs">
                  <Link href="/contribute"><GraduationCap data-icon="inline-start" />Trở thành Creator</Link>
                </Button>
              )}
            />
          ) : null}

          {result.success && items.length > 0 ? (
            <div className={cn(view === 'grid' ? 'grid min-w-0 grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3' : 'flex min-w-0 flex-col gap-3')}>
              {items.map((instructor) => {
                const isDemo = /demo phát triển/i.test(`${instructor.bio ?? ''} ${instructor.headline ?? ''}`);
                const verifiedCreator = instructor.creatorCredibility?.status === 'REVIEWED' || instructor.creatorCredibility?.status === 'APPROVED';
                const tags = Array.from(new Set([
                  instructor.creatorCredibility?.expertise,
                  instructor.creatorCredibility?.specialization,
                ].map((tag) => tag?.trim()).filter((tag): tag is string => Boolean(tag))));
                const hasRating = instructor.reviewCount > 0 && Number.isFinite(instructor.averageRating) && instructor.averageRating > 0;

                return (
                  <Link
                    key={instructor.id}
                    href={withNestedReturnIntent(`/creators/${instructor.slug}`, origin)}
                    className="group min-w-0 rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
                  >
                    <article
                      className={cn(
                        'flex min-w-0 overflow-hidden rounded-xl border border-border/70 bg-white shadow-sm transition-colors hover:border-primary/35 hover:shadow-md',
                        view === 'grid' ? 'h-full flex-col p-4 sm:p-5' : 'flex-col gap-4 p-4 sm:p-5 md:flex-row md:items-center md:justify-between md:gap-6',
                      )}
                    >
                      <div className={cn('min-w-0 space-y-3', view === 'list' && 'flex-1')}>
                        <div className="flex min-w-0 items-start gap-3.5">
                          <span className="relative size-14 shrink-0">
                            <InstructorAvatar
                              src={resolveCreatorPathAssetUrl(instructor.avatar)}
                              alt={instructor.displayName}
                              className="size-14 rounded-full border-2 border-white object-cover shadow-sm ring-1 ring-primary/10"
                            />
                            {verifiedCreator ? (
                              <span
                                title="Creator đã xác minh"
                                className="absolute -bottom-0.5 -right-0.5 flex size-5 items-center justify-center rounded-full border-2 border-white bg-emerald-600 text-white shadow-xs"
                              >
                                <ShieldCheck className="size-3" aria-hidden="true" />
                                <span className="sr-only">Creator đã xác minh</span>
                              </span>
                            ) : null}
                          </span>
                          <div className="min-w-0 flex-1 space-y-1">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <h3 className="line-clamp-1 text-base font-bold leading-5 tracking-tight text-foreground transition-colors group-hover:text-primary">
                                {instructor.displayName}
                              </h3>
                              {isDemo ? (
                                <span className="inline-flex items-center rounded-md border border-slate-200 bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-700">
                                  Hồ sơ demo
                                </span>
                              ) : null}
                              {verifiedCreator ? (
                                <span className="inline-flex items-center rounded-md border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-800">
                                  Đã xác minh
                                </span>
                              ) : null}
                            </div>
                            <p className="line-clamp-1 text-xs font-semibold text-primary">
                              {instructor.headline || 'Creator NexEdu'}
                            </p>
                          </div>
                        </div>

                        <p className={cn('line-clamp-2 text-xs leading-relaxed text-muted-foreground', view === 'grid' && 'min-h-10')}>
                          {instructor.bio || 'Creator chia sẻ kiến thức và lộ trình thực hành trên NexEdu.'}
                        </p>

                        {tags.length > 0 ? (
                          <div className="flex flex-wrap gap-1.5">
                            {tags.slice(0, 3).map((tag) => (
                              <span
                                key={tag}
                                title={tag}
                                className="max-w-full truncate rounded-full border border-primary/15 bg-primary/[0.06] px-2.5 py-0.5 text-[11px] font-semibold text-primary"
                              >
                                {tag}
                              </span>
                            ))}
                          </div>
                        ) : null}
                      </div>

                      <div
                        className={cn(
                          'mt-4 flex min-w-0 flex-col gap-3 border-t border-border/70 pt-3',
                          view === 'grid' && 'mt-auto pt-3',
                          view === 'list' && 'md:mt-0 md:w-64 md:shrink-0 md:justify-center md:border-l md:border-t-0 md:pl-5 md:pt-0',
                        )}
                      >
                        <ul aria-label="Thông tin hoạt động của Creator" className="flex min-w-0 flex-wrap items-center gap-x-3.5 gap-y-1 text-xs font-medium text-muted-foreground">
                          <li className="inline-flex items-center gap-1.5">
                            <Route className="size-3.5 shrink-0 text-primary" aria-hidden="true" />
                            <span>
                              <strong className="font-semibold text-foreground tabular-nums">{instructor.pathCount.toLocaleString('vi-VN')}</strong> lộ trình
                            </span>
                          </li>
                          <li className="inline-flex items-center gap-1.5">
                            <BookOpen className="size-3.5 shrink-0 text-primary" aria-hidden="true" />
                            <span>
                              <strong className="font-semibold text-foreground tabular-nums">{instructor.courseCount.toLocaleString('vi-VN')}</strong> khóa học
                            </span>
                          </li>
                          {hasRating ? (
                            <li className="inline-flex items-center gap-1">
                              <Star className="size-3.5 shrink-0 fill-amber-400 text-amber-500" aria-hidden="true" />
                              <strong className="font-semibold text-foreground tabular-nums">
                                {instructor.averageRating.toFixed(1)}
                              </strong>
                              <span>({instructor.reviewCount.toLocaleString('vi-VN')})</span>
                            </li>
                          ) : null}
                        </ul>

                        <span className="flex min-h-10 items-center justify-center gap-1.5 rounded-xl bg-primary px-3.5 text-xs font-semibold text-primary-foreground shadow-xs transition-colors group-hover:bg-primary/90">
                          Xem hồ sơ <ArrowRight className="size-3.5 transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
                        </span>
                      </div>
                    </article>
                  </Link>
                );
              })}
            </div>
          ) : null}

          {result.success && total > PAGE_SIZE ? (
            <div className="flex flex-col items-center gap-2 border-t border-border/70 pt-4 sm:flex-row sm:justify-between">
              <p className="text-xs text-muted-foreground">
                Trang <span className="font-semibold text-foreground">{page}</span> / {totalPages}
              </p>
              <Pagination page={page} totalPages={totalPages} className="pt-0" />
            </div>
          ) : null}
        </section>
      </div>
    </PublicPageShell>
  );
}
