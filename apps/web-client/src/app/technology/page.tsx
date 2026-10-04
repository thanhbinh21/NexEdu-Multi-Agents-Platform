import Link from 'next/link';
import { ArrowLeft, Lightbulb, Rss } from 'lucide-react';
import { listTechnologyOpportunitiesAction } from '@/app/actions/technology';
import { PublicPageHeader, PublicPageShell, PublicState } from '@/components/shared/public-page';
import { Button } from '@/components/ui/button';
import { Pagination } from '@/components/ui/pagination';
import { RadarHero } from '@/components/technology/radar-hero';
import { RadarFilters } from '@/components/technology/radar-filters';
import { RadarCard } from '@/components/technology/radar-card';
import { normalizeReturnIntent, withNestedReturnIntent } from '@/lib/return-intent';

export default async function TechnologyPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string>>;
}) {
  const params = await searchParams;
  const returnTo = normalizeReturnIntent(typeof params.returnTo === 'string' ? params.returnTo : null);
  const page = Math.max(1, Number(params.page) || 1);
  const tab = params.tab === 'latest' ? 'latest' : 'trending';
  const topic = params.topic || undefined;
  const type = params.type || undefined;
  const timeWindow =
    params.window === '24h' || params.window === '72h' || params.window === '7d'
      ? params.window
      : undefined;

  const result = await listTechnologyOpportunitiesAction({
    page,
    tab,
    type,
    topic,
    window: timeWindow,
    limit: 12,
  });

  const items = result.success && result.data ? result.data.items : [];
  const total = result.success && result.data ? result.data.total : 0;
  const isHeroEligible = page === 1 && tab === 'trending' && !topic && !type;
  const heroItems = isHeroEligible ? items.slice(0, 3) : [];
  const feedItems = isHeroEligible ? items.slice(3) : items;

  return (
    <PublicPageShell mainClassName="space-y-8 py-10">
      {returnTo ? <Link href={returnTo} className="inline-flex items-center gap-2 text-sm font-semibold text-muted-foreground hover:text-primary"><ArrowLeft className="size-4" />Quay lại nhu cầu trước</Link> : null}
      <PublicPageHeader
        eyebrow="Technology Radar"
        title={
          <>
            Nắm bắt <span className="text-primary">công nghệ mới</span> trong vài giây
          </>
        }
        description="Khám phá miễn phí các bài viết, release, GitHub repository và công nghệ nổi bật từ nguồn bên ngoài. Tech News là nguồn tham khảo tùy chọn, tách khỏi Knowledge Foundation và các bước bắt buộc của Goal."
      />

      {/* Hero Section for Top Signal Items */}
      {isHeroEligible && heroItems.length > 0 ? (
        <RadarHero items={heroItems} returnTo={returnTo} />
      ) : null}

      {/* 2-Dimensional Filters (Type + Topic + Time Window) */}
      <RadarFilters
        currentTab={tab}
        currentType={type}
        currentTopic={topic}
        currentWindow={timeWindow}
        returnTo={returnTo}
      />

      {/* Results Header */}
      {result.success && total > 0 ? (
        <div className="glass-panel flex flex-wrap items-center justify-between gap-3 rounded-2xl border-white/70 p-4 text-sm">
          <p className="font-semibold text-muted-foreground">
            Hiển thị <span className="text-foreground">{items.length}</span> trên{' '}
            <span className="text-foreground">{total}</span> cập nhật công nghệ
          </p>
        </div>
      ) : null}

      {/* Main Grid or Empty/Error States */}
      {!result.success ? (
        <PublicState
          icon={Rss}
          variant="error"
          action={
            <Button asChild className="rounded-xl shadow-xs">
              <Link href={withNestedReturnIntent('/technology', returnTo)}>Thử lại</Link>
            </Button>
          }
          title="Chưa tải được cập nhật công nghệ"
          description="Bạn có thể thử lại sau; các nội dung khác trên NexEdu vẫn hoạt động bình thường."
        />
      ) : items.length === 0 ? (
        <PublicState
          icon={Lightbulb}
          title="Chưa có cập nhật phù hợp với bộ lọc"
          description="Không tìm thấy mục nào tương ứng với tiêu chí bạn chọn. Hãy thử chọn tất cả loại hoặc chủ đề khác."
          action={
            <Button asChild className="rounded-xl shadow-xs">
              <Link href={withNestedReturnIntent('/technology', returnTo)}>Xem tất cả cập nhật</Link>
            </Button>
          }
        />
      ) : (
        <div className="space-y-8">
          <div className="grid gap-6 md:grid-cols-2 xl:grid-cols-3">
            {feedItems.map((item) => (
              <RadarCard key={item.id} item={item} returnTo={returnTo} />
            ))}
          </div>

          <Pagination
            page={page}
            total={total}
            limit={12}
            baseUrl="/technology"
          />
        </div>
      )}
    </PublicPageShell>
  );
}
