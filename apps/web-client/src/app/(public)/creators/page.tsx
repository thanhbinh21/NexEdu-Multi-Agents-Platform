import Link from 'next/link';
import { redirect } from 'next/navigation';
import { ArrowRight, BookOpen, GraduationCap, Route, ShieldCheck } from 'lucide-react';
import { listInstructorsAction, type InstructorDirectoryFilters } from '@/app/actions/instructor';
import { Button } from '@/components/ui/button';
import { PublicPageShell, PublicState } from '@/components/shared/public-page';
import { InstructorAvatar } from '@/components/creator-directory/instructor-avatar';
import { InstructorDirectoryToolbar, InstructorFilters } from '@/components/creator-directory/instructor-filters';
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
  expertise: string;
  verified: boolean;
  hasPaths: boolean;
  view: 'grid' | 'list';
  returnTo: string;
}) {
  const params = new URLSearchParams();
  if (values.q) params.set('q', values.q);
  if (values.sortBy !== 'newest') params.set('sortBy', values.sortBy);
  if (values.expertise) params.set('expertise', values.expertise);
  if (values.verified) params.set('verified', 'true');
  if (values.hasPaths) params.set('hasPaths', 'true');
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
  const expertise = firstParam(params, 'expertise').trim().slice(0, 3000);
  const verified = firstParam(params, 'verified') === 'true';
  const hasPaths = firstParam(params, 'hasPaths') === 'true';
  const view = firstParam(params, 'view') === 'list' ? 'list' : 'grid';
  const origin = normalizeReturnIntent(firstParam(params, 'returnTo'));
  const filters: InstructorDirectoryFilters = {
    ...(expertise ? { expertise } : {}),
    ...(verified ? { verified: 'true' as const } : {}),
    ...(hasPaths ? { hasPaths: 'true' as const } : {}),
  };

  const result = await listInstructorsAction(page, PAGE_SIZE, q || undefined, sortBy, filters);
  const items = result.success && result.data ? result.data.items : [];
  const total = result.success && result.data ? result.data.total : 0;
  const totalPages = result.success && result.data ? Math.max(1, Math.ceil(total / result.data.limit)) : 1;
  if (result.success && result.data && page > totalPages) {
    redirect(buildPageHref(totalPages, { q, sortBy, expertise, verified, hasPaths, view, returnTo: origin ?? '' }));
  }
  const facets = result.success && result.data?.facets ? result.data.facets : { expertise: [], verified: 0, hasPaths: 0 };
  const first = total > 0 ? (page - 1) * PAGE_SIZE + 1 : 0;
  const last = Math.min(page * PAGE_SIZE, total);
  const clearHref = origin ? `/creators?${new URLSearchParams({ returnTo: origin })}` : '/creators';

  return (
    <PublicPageShell publicPresentation="discovery" mainClassName="py-6 md:py-10">
      <div className="grid min-w-0 gap-x-6 gap-y-6 lg:grid-cols-[224px_minmax(0,1fr)]">
        <InstructorFilters
          key={`${q}:${expertise}:${verified}:${hasPaths}`}
          initialQ={q}
          selectedExpertise={expertise}
          isVerified={verified}
          hasPaths={hasPaths}
          facets={facets}
        />

        <section className="flex min-w-0 flex-col gap-4 lg:col-start-2 lg:row-start-2" aria-label="Kết quả Creator">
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
              title={q || expertise || verified || hasPaths ? 'Không tìm thấy Creator phù hợp' : 'Chưa có Creator công khai'}
              description={q || expertise || verified || hasPaths
                ? 'Thử thay đổi từ khóa hoặc bộ lọc để xem thêm hồ sơ.'
                : 'Hồ sơ Creator công khai sẽ xuất hiện tại đây. Bạn có thể gửi hồ sơ để xin quyền đóng góp nội dung.'}
              action={q || expertise || verified || hasPaths ? (
                <Button asChild variant="outline"><Link href={clearHref}>Xóa bộ lọc</Link></Button>
              ) : (
                <Button asChild className="rounded-xl font-semibold shadow-xs">
                  <Link href="/contribute"><GraduationCap data-icon="inline-start" />Trở thành Creator</Link>
                </Button>
              )}
            />
          ) : null}

          {result.success && items.length > 0 ? (
            <div className={cn('grid min-w-0 gap-4', view === 'grid' ? 'sm:grid-cols-2 xl:grid-cols-3' : 'grid-cols-1')}>
              {items.map((instructor) => {
                const isDemo = /demo phát triển/i.test(`${instructor.bio ?? ''} ${instructor.headline ?? ''}`);
                const verifiedCreator = instructor.creatorCredibility?.status === 'REVIEWED' || instructor.creatorCredibility?.status === 'APPROVED';
                const tags = Array.from(new Set([
                  instructor.creatorCredibility?.expertise,
                  instructor.creatorCredibility?.specialization,
                ].map((tag) => tag?.trim()).filter((tag): tag is string => Boolean(tag))));
                return (
                  <Link
                    key={instructor.id}
                    href={withNestedReturnIntent(`/creators/${instructor.slug}`, origin)}
                    className="group min-w-0 rounded-2xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
                  >
                    <article
                      className={cn(
                        'glass-panel glass-card-hover !bg-white/85 flex h-full min-w-0 flex-col rounded-2xl border-white/80 p-4 shadow-xs transition-all duration-normal hover:-translate-y-0.5 hover:shadow-glass',
                        view === 'list' && 'sm:flex-row sm:items-center sm:gap-6',
                      )}
                    >
                      <div className="flex min-w-0 items-start gap-3">
                        <span className="relative size-12 shrink-0">
                          <InstructorAvatar
                            src={resolveCreatorPathAssetUrl(instructor.avatar)}
                            alt={instructor.displayName}
                            className="size-12 rounded-full border-2 border-white object-cover shadow-xs"
                          />
                          {verifiedCreator ? (
                            <span
                              title="Creator đã xác minh"
                              className="absolute -right-1 -top-1 flex size-5 items-center justify-center rounded-full border border-white bg-emerald-600 text-white"
                            >
                              <ShieldCheck className="size-3" aria-hidden="true" />
                              <span className="sr-only">Creator đã xác minh</span>
                            </span>
                          ) : null}
                        </span>
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <h2 className="line-clamp-1 text-base font-bold text-foreground transition-colors group-hover:text-primary">
                              {instructor.displayName}
                            </h2>
                            {isDemo ? (
                              <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs font-semibold text-slate-700">
                                Hồ sơ demo
                              </span>
                            ) : null}
                          </div>
                          <p className="mt-0.5 line-clamp-1 text-xs font-semibold text-primary">
                            {instructor.headline || 'Creator NexEdu'}
                          </p>
                          <p className="mt-1.5 line-clamp-2 min-h-10 text-xs leading-5 text-muted-foreground">
                            {instructor.bio || 'Chưa có thông tin giới thiệu chi tiết.'}
                          </p>
                        </div>
                      </div>

                      <div className={cn('mt-3 flex min-w-0 flex-1 flex-col gap-2.5', view === 'list' && 'sm:mt-0')}>
                        {tags.length > 0 ? (
                          <div className="flex min-h-6 flex-wrap gap-1.5">
                            {tags.slice(0, 3).map((tag) => (
                              <span
                                key={tag}
                                title={tag}
                                className="max-w-full truncate rounded-full border border-primary/15 bg-primary/[0.06] px-2.5 py-0.5 text-xs font-semibold text-primary"
                              >
                                {tag}
                              </span>
                            ))}
                          </div>
                        ) : null}

                        <div className="mt-auto flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-border/60 pt-2.5 text-xs font-medium text-muted-foreground">
                          <span className="inline-flex items-center gap-1.5">
                            <Route className="size-3.5 text-primary" aria-hidden="true" />
                            <strong className="text-foreground tabular-nums">{instructor.pathCount.toLocaleString('vi-VN')}</strong> lộ trình
                          </span>
                          <span className="inline-flex items-center gap-1.5">
                            <BookOpen className="size-3.5 text-primary" aria-hidden="true" />
                            <strong className="text-foreground tabular-nums">{instructor.courseCount.toLocaleString('vi-VN')}</strong> khóa học
                          </span>
                        </div>

                        <span className="flex min-h-10 items-center justify-center gap-1.5 rounded-xl border border-primary/15 bg-primary/[0.07] px-3 text-xs font-bold text-primary transition-colors group-hover:border-primary group-hover:bg-primary group-hover:text-primary-foreground">
                          Xem hồ sơ <ArrowRight className="size-3.5" aria-hidden="true" />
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
