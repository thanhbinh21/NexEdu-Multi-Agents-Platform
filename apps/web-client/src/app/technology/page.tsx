import Link from 'next/link';
import { ArrowLeft, Lightbulb, Rss } from 'lucide-react';
import { listTechnologyOpportunitiesAction } from '@/app/actions/technology';
import { PublicPageHeader, PublicPageShell, PublicState } from '@/components/shared/public-page';
import { Button } from '@/components/ui/button';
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
  const tab = params.tab === 'latest' ? 'latest' : 'notable';
  const topic = params.topic || undefined;
  const type = params.type || undefined;
  const timeWindow =
    params.window === '24h' || params.window === '72h' || params.window === '7d'
      ? params.window
      : undefined;

  const result = await listTechnologyOpportunitiesAction({
    tab,
    type,
    topic,
    window: timeWindow,
    limit: 10,
  });

  const items = result.success && result.data ? result.data.items : [];
  const total = result.success && result.data ? result.data.total : 0;
  const isHeroEligible = tab === 'notable' && !topic && !type;
  const heroItems = isHeroEligible ? items.slice(0, 3) : [];
  const feedItems = isHeroEligible ? items.slice(3) : items;
  const windowLabel = timeWindow === '24h' ? '24 giờ' : timeWindow === '72h' ? '72 giờ' : '7 ngày';

  return (
    <PublicPageShell mainClassName="space-y-8 py-10">
      {returnTo ? <Link href={returnTo} className="inline-flex items-center gap-2 text-sm font-semibold text-muted-foreground hover:text-primary"><ArrowLeft className="size-4" />Quay lại nhu cầu trước</Link> : null}
      <PublicPageHeader
        eyebrow="Cập nhật công nghệ"
        title={
          <>
            Nắm bắt <span className="text-primary">công nghệ mới</span> trong vài giây
          </>
        }
        description="Đọc bài viết, bản phát hành và công cụ từ các nguồn bên ngoài. Đây là tài liệu tham khảo tùy chọn, không phải lộ trình học bắt buộc."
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
      {result.success && result.data && (result.data.stale || result.data.sourceStatus.state !== 'healthy') ? (
        <div role="status" className="rounded-xl border border-amber-500/30 bg-amber-500/5 px-4 py-3 text-sm text-foreground">
          <p className="font-semibold">
            {result.data.stale || result.data.sourceStatus.state === 'stale'
              ? 'Đang hiển thị bản tin cũ gần nhất.'
              : result.data.sourceStatus.state === 'unavailable'
                ? 'Chưa có trạng thái cập nhật từ nguồn.'
                : 'Một số nguồn chưa cập nhật được; các nguồn còn lại vẫn hiển thị.'}
          </p>
          <p className="mt-1 text-xs text-muted-foreground">
            {result.data.sourceStatus.lastSuccessAt
              ? `Lần cập nhật thành công gần nhất: ${new Date(result.data.sourceStatus.lastSuccessAt).toLocaleString('vi-VN')}.`
              : 'Danh sách này không xác nhận mức độ phổ biến hay độ nóng của công nghệ.'}
          </p>
        </div>
      ) : null}

      {result.success && total > 0 ? (
        <div className="glass-panel flex flex-wrap items-center justify-between gap-3 rounded-2xl border-white/70 p-4 text-sm">
          <p className="font-semibold text-muted-foreground">
            Đang hiển thị tối đa <span className="text-foreground">{items.length}</span> cập nhật gần đây
          </p>
          <p className="text-xs text-muted-foreground">
            Bản phát hành trong {windowLabel}; repository/công cụ được quan sát trong {timeWindow ? windowLabel : '14 ngày'}.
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
          description="Bạn có thể thử lại sau; các nội dung khác trên NEXT Edu vẫn hoạt động bình thường."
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

        </div>
      )}
    </PublicPageShell>
  );
}
