'use client';

import { useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { BookOpen, CircleDollarSign, Compass, Route } from 'lucide-react';
import type { CreatorLearningPathPublicDto } from '@lms/types';
import { CreatorLearningPathCards } from '@/components/creator-path/creator-learning-path-cards';
import { PublicState, RetryButton } from '@/components/shared/public-page';
import { Button } from '@/components/ui/button';
import { SearchBar } from './SearchBar';
import { getCreatorPathListedPrice } from '@/lib/creator/creator-path-pricing';

type PriceFilter = 'ALL' | 'FREE' | 'PAID';

interface DiscoveryLayoutProps {
  paths: CreatorLearningPathPublicDto[] | null;
  creatorScoped?: boolean;
}

const learningSteps = [
  { title: 'Mục tiêu rõ ràng', description: 'Biết lộ trình phù hợp với ai và hướng tới điều gì.', Icon: Compass },
  { title: 'Các chặng gợi ý', description: 'Creator sắp xếp bài học; bạn vẫn có thể mở bài bất kỳ.', Icon: Route },
  { title: 'Content thực tế', description: 'Xem từng bài video hoặc bài đọc/PDF trước khi chọn.', Icon: BookOpen },
];

export function DiscoveryLayout({ paths, creatorScoped = false }: DiscoveryLayoutProps) {
  const router = useRouter();
  const [priceFilter, setPriceFilter] = useState<PriceFilter>('ALL');
  const [visibleLimit, setVisibleLimit] = useState(12);

  const pathPrices = useMemo(
    () => (paths ?? []).map((path) => ({ path, price: getCreatorPathListedPrice(path) })),
    [paths],
  );
  const counts = {
    all: pathPrices.length,
    free: pathPrices.filter(({ price }) => price === 0).length,
    paid: pathPrices.filter(({ price }) => price !== null && price > 0).length,
  };
  const visiblePaths = pathPrices
    .filter(({ price }) => priceFilter === 'ALL'
      || (priceFilter === 'FREE' && price === 0)
      || (priceFilter === 'PAID' && price !== null && price > 0))
    .map(({ path }) => path);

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
              còn bạn được chọn mở Content phù hợp với mình.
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
              {paths === null ? 'Tìm lộ trình được Creator biên soạn.' : String(counts.all) + ' lộ trình Creator đang mở.'}
            </p>
          </div>

          {paths !== null && paths.length > 0 && (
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
                  onClick={() => setPriceFilter(filter.id)}
                >
                  {filter.label}<span className="ml-1.5 tabular-nums opacity-75">{filter.count}</span>
                </Button>
              ))}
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
            <Button className="mt-4" variant="outline" onClick={() => setPriceFilter('ALL')}>Xem tất cả lộ trình</Button>
          </div>
        ) : (
          <div className="space-y-6">
            <div className="grid min-w-0 gap-5 md:grid-cols-2 xl:grid-cols-3">
              <CreatorLearningPathCards paths={visiblePaths.slice(0, visibleLimit)} headingLevel={3} />
            </div>
            {visiblePaths.length > visibleLimit && (
              <div className="flex justify-center pt-2">
                <Button
                  type="button"
                  variant="outline"
                  className="rounded-xl bg-white/80 font-semibold"
                  onClick={() => setVisibleLimit((prev) => prev + 12)}
                >
                  Xem thêm lộ trình ({visiblePaths.length - visibleLimit} còn lại)
                </Button>
              </div>
            )}
          </div>
        )}
      </section>
    </div>
  );
}
