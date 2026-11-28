'use client';

import { useMemo } from 'react';
import { useRouter } from 'next/navigation';
import { useSearchParams } from 'next/navigation';
import { BookOpen, CircleDollarSign, Compass, Route } from 'lucide-react';
import type { CreatorLearningPathPublicCardDto, CreatorLearningPathPublicDto } from '@lms/types';
import { CreatorLearningPathCards } from '@/components/creator-path/creator-learning-path-cards';
import { PublicState, RetryButton } from '@/components/shared/public-page';
import { Button } from '@/components/ui/button';
import { SearchBar } from './SearchBar';
import { getCreatorPathListedPrice } from '@/lib/creator/creator-path-pricing';

type PriceFilter = 'ALL' | 'FREE' | 'PAID';

interface DiscoveryLayoutProps {
  paths: Array<CreatorLearningPathPublicCardDto | CreatorLearningPathPublicDto> | null;
  creatorScoped?: boolean;
  totalCount?: number;
  priceCounts?: { all: number; free: number; paid: number };
}

const learningSteps = [
  { title: 'Mục tiêu rõ ràng', description: 'Biết lộ trình phù hợp với ai và hướng tới điều gì.', Icon: Compass },
  { title: 'Thứ tự học rõ ràng', description: 'Mỗi lộ trình ghi rõ bạn có thể tự chọn bài hay cần học theo thứ tự.', Icon: Route },
  { title: 'Content thực tế', description: 'Xem từng bài video hoặc bài đọc/PDF trước khi chọn.', Icon: BookOpen },
];

export function DiscoveryLayout({ paths, creatorScoped = false, totalCount, priceCounts }: DiscoveryLayoutProps) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const selectedPrice = searchParams.get('price');
  const priceFilter: PriceFilter = selectedPrice === 'free' ? 'FREE' : selectedPrice === 'paid' ? 'PAID' : 'ALL';

  const pathPrices = useMemo(
    () => (paths ?? []).map((path) => ({ path, price: 'stageCount' in path ? path.listedPrice : getCreatorPathListedPrice(path) })),
    [paths],
  );
  const counts = {
    all: priceCounts?.all ?? pathPrices.length,
    free: priceCounts?.free ?? pathPrices.filter(({ price }) => price === 0).length,
    paid: priceCounts?.paid ?? pathPrices.filter(({ price }) => price !== null && price > 0).length,
  };
  const visiblePaths = pathPrices
    .filter(({ price }) => Boolean(priceCounts) || (priceFilter === 'ALL'
      || (priceFilter === 'FREE' && price === 0)
      || (priceFilter === 'PAID' && price !== null && price > 0)))
    .map(({ path }) => path);
  const changePriceFilter = (filter: PriceFilter) => {
    const params = new URLSearchParams(searchParams.toString());
    if (filter === 'ALL') params.delete('price');
    else params.set('price', filter === 'FREE' ? 'free' : 'paid');
    params.delete('page');
    router.push(params.size ? `/creator-paths?${params}` : '/creator-paths');
  };
  const changeSort = (sortBy: string) => {
    const params = new URLSearchParams(searchParams.toString());
    if (sortBy === 'newest') params.delete('sortBy');
    else params.set('sortBy', sortBy);
    params.delete('page');
    router.push(params.size ? `/creator-paths?${params}` : '/creator-paths');
  };

  return (
    <div className="space-y-12">
      <section className="grid items-center gap-8 lg:grid-cols-[minmax(0,1.1fr)_minmax(20rem,0.9fr)] lg:gap-12">
        <div className="space-y-6">
          <div className="max-w-2xl space-y-4">
            <h1 className="text-4xl font-bold tracking-tight text-foreground sm:text-5xl">
              Chọn mục tiêu. Học cùng Creator.
            </h1>
            <p className="max-w-2xl text-base leading-relaxed text-muted-foreground">
              Xem các chặng, bài học và giá trọn gói trước khi bắt đầu. Lộ trình gợi ý thứ tự học,
              và cho biết bạn có thể tự chọn bài hay cần học theo thứ tự.
            </p>
          </div>

          <SearchBar />

          <div className="flex flex-wrap gap-x-5 gap-y-2 text-sm font-medium text-foreground/75">
            <span className="inline-flex items-center gap-2"><BookOpen className="size-4 text-primary" aria-hidden="true" />Bài học do Creator biên soạn</span>
            <span className="inline-flex items-center gap-2"><CircleDollarSign className="size-4 text-primary" aria-hidden="true" />Giá trọn gói, thanh toán một lần</span>
          </div>
        </div>

        <aside className="rounded-2xl border border-white/80 bg-white/65 p-5 shadow-sm sm:p-7" aria-labelledby="creator-path-preview-title">
          <div className="flex items-start justify-between gap-4">
            <div>
              <h2 id="creator-path-preview-title" className="text-xl font-semibold tracking-tight">Một lộ trình, rõ từng bước</h2>
              <p className="mt-1 text-sm text-muted-foreground">Từ điều bạn muốn học đến từng bài cụ thể.</p>
            </div>
            <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-primary/10 text-primary">
              <Route className="size-5" aria-hidden="true" />
            </span>
          </div>

          <ol className="mt-6 divide-y divide-border/70">
            {learningSteps.map(({ title, description, Icon }) => (
              <li key={title} className="flex gap-3 py-4 first:pt-0 last:pb-0">
                <span className="grid size-9 shrink-0 place-items-center rounded-full bg-primary/10 text-primary">
                  <Icon className="size-4" aria-hidden="true" />
                </span>
                <div className="min-w-0">
                  <p className="font-semibold">{title}</p>
                  <p className="mt-1 text-sm leading-relaxed text-muted-foreground">{description}</p>
                </div>
              </li>
            ))}
          </ol>

          <p className="mt-5 border-t border-border/70 pt-4 text-sm font-medium text-primary">
            Bạn có thể học từng bài hoặc mở khóa phần chưa sở hữu bằng một lần thanh toán.
          </p>
        </aside>
      </section>

      <section id="creator-path-catalog" aria-labelledby="creator-path-catalog-title" className="space-y-6 scroll-mt-24">
        <div className="flex flex-col gap-4 border-b border-border/70 pb-5 lg:flex-row lg:items-end lg:justify-between">
          <div>
            <h2 id="creator-path-catalog-title" className="text-2xl font-bold tracking-tight sm:text-3xl">
              {creatorScoped ? 'Lộ trình của Creator này' : 'Lộ trình dành cho mục tiêu của bạn'}
            </h2>
            <p className="mt-2 text-sm text-muted-foreground">
              {paths === null ? 'Tìm lộ trình được Creator biên soạn.' : String(totalCount ?? paths.length) + ' lộ trình Creator đang mở.'}
            </p>
          </div>

          {paths !== null && (
            <div className="flex flex-wrap items-center gap-2">
              <label htmlFor="path-sort" className="sr-only">Sắp xếp lộ trình Creator</label>
              <select id="path-sort" value={searchParams.get('sortBy') || 'newest'} onChange={(event) => changeSort(event.target.value)} className="h-9 rounded-lg border bg-background px-2 text-sm">
                <option value="newest">Mới nhất</option><option value="title">Tên A–Z</option><option value="price_asc">Giá thấp trước</option><option value="price_desc">Giá cao trước</option>
              </select>
              <div className="flex flex-wrap gap-2" role="group" aria-label="Lọc lộ trình theo giá">
              {([
                { id: 'ALL', label: 'Tất cả', count: counts.all },
                { id: 'FREE', label: 'Miễn phí', count: counts.free },
                { id: 'PAID', label: 'Có phí', count: counts.paid },
              ] as const).map((filter) => (
                <Button
                  key={filter.id}
                  type="button"
                  size="sm"
                  variant={priceFilter === filter.id ? 'default' : 'outline'}
                  aria-pressed={priceFilter === filter.id}
                  onClick={() => changePriceFilter(filter.id)}
                >
                  {filter.label}<span className="ml-1.5 tabular-nums opacity-75">{filter.count}</span>
                </Button>
              ))}
              </div>
            </div>
          )}
        </div>

        {paths === null ? (
          <PublicState
            variant="error"
            title="Chưa tải được lộ trình Creator"
            description="Vui lòng thử lại để xem các lộ trình đã xuất bản."
            action={<RetryButton onClick={() => router.refresh()} label="Thử tải lại" />}
          />
        ) : paths.length === 0 && priceFilter !== 'ALL' ? (
          <div className="rounded-2xl border border-dashed border-border bg-white/45 px-6 py-12 text-center">
            <h3 className="text-lg font-semibold">Chưa có lộ trình ở mức giá này</h3>
            <p className="mt-2 text-sm text-muted-foreground">Chọn mức giá khác để xem các lộ trình Creator.</p>
            <Button className="mt-4" variant="outline" onClick={() => changePriceFilter('ALL')}>Xem mọi mức giá</Button>
          </div>
        ) : paths.length === 0 ? (
          <PublicState
            title="Lộ trình mới đang được chuẩn bị"
            description="Creator đang biên soạn các hành trình học mới. Hãy thử tìm theo chủ đề khác."
            icon={Route}
          />
        ) : visiblePaths.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-border bg-white/45 px-6 py-12 text-center">
            <h3 className="text-lg font-semibold">Chưa có lộ trình theo mức giá này</h3>
            <p className="mt-2 text-sm text-muted-foreground">Thử một lựa chọn khác để xem thêm nội dung.</p>
            <Button className="mt-4" variant="outline" onClick={() => changePriceFilter('ALL')}>Xem tất cả lộ trình</Button>
          </div>
        ) : (
          <div className="space-y-6">
            <div className="grid min-w-0 gap-5 md:grid-cols-2 xl:grid-cols-3">
              <CreatorLearningPathCards paths={visiblePaths} headingLevel={3} />
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
