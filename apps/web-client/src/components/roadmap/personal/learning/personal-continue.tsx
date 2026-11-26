import Link from 'next/link';
import { ArrowRight, CheckCircle2, Compass, PlayCircle, Sparkles, Target } from 'lucide-react';
import type { PersonalRoadmapView } from '@lms/types';
import { personalRoadmapNextPlacement } from '@lms/types';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { getTechTheme } from '../../reader/roadmap-tech-theme';

export function PersonalContinue({ view, onCustomize }: { view: PersonalRoadmapView; onCustomize?: () => void }) {
  if (view.status !== 'ACTIVE') return null;

  const placementId = personalRoadmapNextPlacement(view.document, view.progress, view.resolutions);
  const placement = placementId ? view.document.placements.find((item) => item.id === placementId) : null;
  const onlyUnsupported =
    view.document.placements.length > 0 &&
    view.document.placements.every(
      (p) =>
        p.ref.kind === 'PRIVATE' &&
        view.document.privateItems.some(
          (item) => p.ref.kind === 'PRIVATE' && item.id === p.ref.privateItemId && item.purpose === 'UNSUPPORTED_SKILL',
        ),
    );

  const completed = view.summary.requiredCompleted + view.summary.recommendedCompleted + view.summary.optionalCompleted;
  const total = view.summary.requiredTotal + view.summary.recommendedTotal + view.summary.optionalTotal;
  const percent = view.summary.percent;

  let nextTitle = placement?.context ?? 'mục tiếp theo';
  let nextItemId = placement?.id ?? 'item';
  const ref = placement?.ref;
  if (ref?.kind === 'CANONICAL') {
    nextItemId = ref.itemId;
    nextTitle = view.resolutions.find((r) => r.itemId === ref.itemId)?.title ?? nextTitle;
  } else if (ref?.kind === 'PRIVATE') {
    nextTitle = view.document.privateItems.find((i) => i.id === ref.privateItemId)?.title ?? nextTitle;
  }

  const theme = getTechTheme(nextItemId, nextTitle);
  const ThemeIcon = theme.icon;

  return (
    <section
      className="relative overflow-hidden rounded-2xl border border-primary/25 bg-gradient-to-br from-primary/[0.08] via-card/95 to-background p-5 sm:p-6 shadow-xs backdrop-blur-md transition-all"
      aria-label="Tiến trình học tập cá nhân"
    >
      <div className="flex flex-col gap-5 md:flex-row md:items-center md:justify-between">
        {/* Left: Journey Status and Next Milestone */}
        <div className="space-y-3 min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="secondary" className="bg-primary/10 text-blue-700 border-primary/20 font-bold text-xs py-1 px-2.5 rounded-lg">
              <Compass className="mr-1.5 size-3.5" /> Hành trình cá nhân hóa
            </Badge>
            {view.summary.requiredTotal > 0 && completed > 0 && completed === total && !view.summary.unresolvedRequiredChoices.length ? (
              <Badge variant="outline" className="text-emerald-700 bg-emerald-50/80 border-emerald-500/30 text-xs font-semibold py-1 px-2.5 rounded-lg">
                <CheckCircle2 className="mr-1.5 size-3.5 text-emerald-600" /> Đã hoàn thành toàn bộ lộ trình
              </Badge>
            ) : placement ? (
              <Badge variant="outline" className="text-xs font-semibold text-foreground/80 border-border/80 bg-background/80 py-1 px-2.5 rounded-lg">
                <Sparkles className="mr-1.5 size-3.5 text-amber-500" /> {view.progress.cursorPlacementId === placement.id ? 'Vị trí đã lưu' : 'Mục tiếp theo'}: {nextTitle}
              </Badge>
            ) : null}
            {placement && (
              <Badge variant="outline" className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground/80 border-border/60 py-0.5 px-2 rounded-md">
                {theme.domainLabel}
              </Badge>
            )}
          </div>

          <div className="flex items-start sm:items-center gap-3.5">
            {placement && (
              <span className={`flex size-12 shrink-0 items-center justify-center rounded-2xl ${theme.iconStyles} shadow-xs border border-white/20`}>
                <ThemeIcon className="size-6" />
              </span>
            )}
            <div className="min-w-0 space-y-1">
              <div className="flex items-center gap-2">
                {placement && <span className="text-xs font-bold uppercase tracking-wider text-primary flex items-center gap-1"><Target className="size-3" /> Mục tiêu kế tiếp:</span>}
              </div>
              <h2 className="text-xl sm:text-2xl font-extrabold tracking-tight text-foreground truncate">
                {placement ? nextTitle : view.title}
              </h2>
              <p className="text-xs sm:text-sm font-semibold text-foreground/90">
                {view.summary.percent === null
                  ? view.summary.unresolvedRequiredChoices.length
                    ? 'Chọn tuyến học để xác định tiến độ mục bắt buộc.'
                    : 'Chưa có phần bắt buộc để tính tiến độ.'
                  : `Đã hoàn thành ${view.summary.requiredCompleted}/${view.summary.requiredTotal} mục bắt buộc (${percent}%)`}
              </p>
              <p className="text-xs text-muted-foreground leading-relaxed">{`Khuyến nghị: ${view.summary.recommendedCompleted}/${view.summary.recommendedTotal} · Tùy chọn: ${view.summary.optionalCompleted}/${view.summary.optionalTotal}. Tiến độ tự báo cáo; bỏ qua không tính hoàn thành.`}</p>
            </div>
          </div>

          {/* Micro Progress Bar */}
          {percent !== null && (
            <div className="max-w-md pt-1">
              <div
                className="h-2.5 w-full overflow-hidden rounded-full bg-muted/80"
                role="progressbar"
                aria-label="Tiến độ phần bắt buộc"
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={percent}
              >
                <div
                  className="h-full rounded-full bg-gradient-to-r from-primary to-blue-500 transition-all duration-500"
                  style={{ width: `${percent}%` }}
                />
              </div>
            </div>
          )}
        </div>

        {/* Right: Primary Action CTA */}
        <div className="flex shrink-0 items-center gap-3 pt-2 md:pt-0">
          {placement ? (
            <Button asChild size="lg" className="rounded-xl shadow-md font-bold px-6 h-12 bg-primary hover:bg-primary/90 text-primary-foreground transition-all duration-200 hover:scale-[1.02]">
              <Link prefetch={false} href={`/my-roadmaps/${view.id}/items/${encodeURIComponent(placement.id)}`}>
                <PlayCircle className="mr-2 size-5" />
                Tiếp tục học
                <ArrowRight className="ml-2 size-4" />
              </Link>
            </Button>
          ) : view.document.placements.length === 0 && onCustomize ? (
            <Button type="button" variant="outline" onClick={onCustomize} className="rounded-xl font-semibold">
              Thêm mục học
            </Button>
          ) : (
            <div className="text-right text-xs text-muted-foreground max-w-[200px]">
              {onlyUnsupported
                ? 'Lộ trình gồm kỹ năng chưa hỗ trợ; chưa có bài học để bắt đầu.'
                : view.summary.unresolvedRequiredChoices.length
                ? 'Chọn tuyến học ở sơ đồ bên dưới.'
                : 'Chọn mục bất kỳ trong sơ đồ để đọc hoặc ôn tập.'}
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
