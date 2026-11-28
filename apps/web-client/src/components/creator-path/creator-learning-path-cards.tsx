import Link from 'next/link';
import { ArrowRight, BookOpen, Clock3 } from 'lucide-react';
import type { CreatorLearningPathPublicCardDto, CreatorLearningPathPublicDto } from '@lms/types';
import { InstructorAvatar } from '@/components/creator-directory/instructor-avatar';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { getCreatorPathListedPrice } from '@/lib/creator/creator-path-pricing';
import { CreatorLearningPathCardThumbnail } from './creator-learning-path-card-thumbnail';

export function CreatorLearningPathCards({ paths, headingLevel = 2 }: {
  paths: Array<CreatorLearningPathPublicDto | CreatorLearningPathPublicCardDto>;
  headingLevel?: 2 | 3;
}) {
  const Heading = headingLevel === 3 ? 'h3' : 'h2';

  return paths.map((path) => {
    const cardSummary = 'stageCount' in path;
    const listedPrice = cardSummary ? path.listedPrice : getCreatorPathListedPrice(path);
    const contentById = new Map<string, CreatorLearningPathPublicDto['stages'][number]['entries'][number]>();
    if (!cardSummary) {
      for (const stage of path.stages) {
        for (const entry of stage.entries) {
          if (entry.kind === 'CONTENT' && entry.contentId && !contentById.has(entry.contentId)) {
            contentById.set(entry.contentId, entry);
          }
        }
      }
    }
    const uniqueContents = [...contentById.values()];
    const previewStages = cardSummary ? path.stageTitles : path.stages.slice(0, 3);
    const creatorInitial = path.creatorName?.trim().charAt(0).toLocaleUpperCase() || 'C';
    const contentLabel = path.schemaVersion === 2 ? 'Content' : 'nội dung';
    const contentCount = cardSummary ? path.contentCount : path.schemaVersion === 2
      ? uniqueContents.length
      : path.stages.reduce((total, stage) => total + stage.entries.length, 0);
    const freeContentCount = cardSummary ? path.freeContentCount
      : uniqueContents.filter((entry) => entry.availability === 'AVAILABLE' && entry.access === 'FREE').length;
    const stageCount = cardSummary ? path.stageCount : path.stages.length;

    return (
      <Card key={path.id} className="group relative flex h-full flex-col overflow-hidden rounded-2xl border border-primary/15 bg-white/85 shadow-md shadow-slate-900/[0.04] transition-all duration-300 hover:-translate-y-1 hover:border-primary/35 hover:shadow-xl hover:shadow-primary/10">
        <div className="relative isolate overflow-hidden border-b border-primary/15 bg-gradient-to-br from-primary/10 via-white/80 to-sky-100/75 px-5 pb-4 pt-5">
          <span className="pointer-events-none absolute -right-10 -top-14 size-36 rounded-full bg-primary/10 blur-2xl" aria-hidden="true" />
          <span className="pointer-events-none absolute -bottom-16 left-1/3 size-32 rounded-full bg-sky-300/20 blur-2xl" aria-hidden="true" />
          <div className="relative z-10 flex items-center justify-between gap-3">
            <span className="inline-flex rounded-full border border-white/80 bg-white/75 px-3 py-1 text-xs font-semibold text-primary shadow-sm">
              {path.schemaVersion === 2 ? 'Lộ trình Creator' : 'Lộ trình lịch sử'}
            </span>
            <div className="flex flex-wrap justify-end gap-1.5">
              <span className="rounded-full border border-white/70 bg-white/55 px-2.5 py-1 text-xs font-semibold text-foreground/70">{stageCount} chặng</span>
              <span className="rounded-full border border-white/70 bg-white/55 px-2.5 py-1 text-xs font-semibold text-foreground/70">{path.learningMode === 'SEQUENTIAL' ? 'Học theo thứ tự' : 'Tự chọn bài'}</span>
            </div>
          </div>

          <ol aria-label="Xem trước các chặng" className="relative z-10 mt-5 grid min-h-[4.25rem] grid-cols-3 gap-2">
            {previewStages.map((stage, index) => (
              <li key={typeof stage === 'string' ? `${index}-${stage}` : stage.id} className="min-w-0">
                <div className="flex items-center">
                  <span className="grid size-8 shrink-0 place-items-center rounded-full border border-white bg-gradient-to-br from-white to-primary/10 text-xs font-bold text-primary shadow-sm ring-4 ring-white/55">
                    {index + 1}
                  </span>
                  {index < previewStages.length - 1 && <span className="h-0.5 flex-1 bg-gradient-to-r from-primary/45 to-sky-400/35" aria-hidden="true" />}
                </div>
                <p className="mt-2 line-clamp-2 min-h-8 text-[11px] font-semibold leading-4 text-foreground/80">{typeof stage === 'string' ? stage : stage.title}</p>
              </li>
            ))}
            {previewStages.length === 0 && (
              <li className="col-span-3 self-center text-sm text-muted-foreground">Các chặng đang được cập nhật.</li>
            )}
          </ol>
          {stageCount > previewStages.length && (
            <p className="mt-2 text-right text-xs text-muted-foreground">+{stageCount - previewStages.length} chặng tiếp theo</p>
          )}
        </div>

        <CreatorLearningPathCardThumbnail src={path.thumbnailUrl} title={path.title} />

        <CardContent className="flex flex-1 flex-col gap-4 p-5">
          <div className="space-y-2.5">
            <Heading className="line-clamp-2 min-h-12 text-lg font-bold leading-6 tracking-tight text-foreground transition-colors group-hover:text-primary sm:text-xl">
              {path.title}
            </Heading>
            <p className="line-clamp-2 min-h-10 text-sm leading-relaxed text-muted-foreground">
              {path.goal || path.description || 'Lộ trình học do Creator biên soạn.'}
            </p>
            {path.targetAudience && (
              <p className="whitespace-normal break-words rounded-lg bg-muted/40 px-2.5 py-1.5 text-xs font-medium leading-relaxed text-foreground/70">
                Phù hợp với: {path.targetAudience}
              </p>
            )}
          </div>

          <div className="flex items-center gap-3 border-t border-border/60 pt-3">
            <span className="grid size-10 shrink-0 place-items-center overflow-hidden rounded-full bg-gradient-to-br from-primary to-blue-700 text-sm font-bold text-white shadow-sm ring-4 ring-primary/10" aria-hidden="true">
              <InstructorAvatar src={path.creatorAvatar} alt="" fallback={creatorInitial} />
            </span>
            <div className="min-w-0">
              {path.creatorProfileSlug ? <Link href={`/creators/${encodeURIComponent(path.creatorProfileSlug)}`} className="truncate text-sm font-semibold text-primary hover:underline">{path.creatorName || 'Creator NexEdu'}</Link> : <p className="truncate text-sm font-semibold">{path.creatorName || 'Creator NexEdu'}</p>}
              <p className="text-xs text-muted-foreground">Người biên soạn lộ trình</p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-border/70 bg-white/65 px-2.5 py-1.5">
              <BookOpen className="size-3.5" aria-hidden="true" />
              {contentCount} {contentLabel}
            </span>
            {path.estimatedHours !== null && (
              <span className="inline-flex items-center gap-1.5 rounded-full border border-border/70 bg-white/65 px-2.5 py-1.5">
                <Clock3 className="size-3.5" aria-hidden="true" />
                {path.estimatedHours} giờ
              </span>
            )}
            {freeContentCount > 0 && <span className="inline-flex rounded-full border border-emerald-200/80 bg-emerald-50/80 px-2.5 py-1.5 font-medium text-emerald-700">{freeContentCount} bài miễn phí</span>}
          </div>

          {path.schemaVersion === 2 && (
            <div className="mt-auto space-y-3 border-t border-border/60 pt-4">
              <div className="rounded-2xl border border-primary/15 bg-gradient-to-br from-primary/8 via-primary/5 to-white/70 p-3.5">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">Tổng giá niêm yết</p>
                    <p className="mt-1 text-2xl font-bold tracking-tight tabular-nums text-foreground">
                    {listedPrice === null ? 'Đang cập nhật' : listedPrice === 0 ? 'Miễn phí' : listedPrice.toLocaleString('vi-VN') + 'đ'}
                    </p>
                  </div>
                  {listedPrice !== null && listedPrice > 0 && (
                    <span className="rounded-full border border-white bg-white/80 px-2.5 py-1.5 text-[11px] font-semibold text-primary shadow-sm">Thanh toán một lần</span>
                  )}
                </div>
                {listedPrice !== null && listedPrice > 0 && (
                  <p className="mt-2 border-t border-primary/10 pt-2 text-xs leading-relaxed text-muted-foreground">
                    Content đã sở hữu sẽ được trừ khỏi báo giá cuối cùng.
                  </p>
                )}
              </div>
              <Button asChild className="h-11 w-full rounded-xl font-semibold shadow-sm transition-all group-hover:shadow-md">
                <Link href={'/creator-paths/' + encodeURIComponent(path.slug)}>
                  Xem chi tiết & giá <ArrowRight className="ml-2 size-4" aria-hidden="true" />
                </Link>
              </Button>
            </div>
          )}

          {path.schemaVersion !== 2 && (
            <Button asChild variant="outline" className="mt-auto w-full">
              <Link href={'/creator-paths/' + encodeURIComponent(path.slug)}>
                Xem lộ trình <ArrowRight className="ml-2 size-4" aria-hidden="true" />
              </Link>
            </Button>
          )}
        </CardContent>
      </Card>
    );
  });
}
