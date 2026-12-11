import Link from 'next/link';
import { ArrowRight, BookOpen, CheckCircle2, Clock3, Info, Lock, Route } from 'lucide-react';
import type { CreatorLearningPathPublicCardDto, CreatorLearningPathPublicDto } from '@lms/types';
import { InstructorAvatar } from '@/components/creator-directory/instructor-avatar';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { cn } from '@/lib/utils';
import type { CreatorPathEnrollmentStatus } from '@/lib/creator/creator-path-discovery';
import { getCreatorPathListedPrice } from '@/lib/creator/creator-path-pricing';
import { resolveCreatorPathAssetUrl } from '@/lib/creator/creator-path-asset-url';
import { CreatorLearningPathCardThumbnail } from './creator-learning-path-card-thumbnail';

type CreatorLearningPathCardProps = {
  paths: Array<CreatorLearningPathPublicDto | CreatorLearningPathPublicCardDto>;
  headingLevel?: 2 | 3;
  viewMode?: 'grid' | 'list' | 'compact';
  enrollmentStatuses?: ReadonlyMap<string, CreatorPathEnrollmentStatus>;
};

const ENROLLMENT_TONE_CLASSES: Record<CreatorPathEnrollmentStatus['tone'], string> = {
  enrolled: 'border-emerald-200 bg-emerald-50 text-emerald-900',
  partial: 'border-sky-200 bg-sky-50 text-sky-900',
  free: 'border-slate-200 bg-slate-50 text-slate-800',
  locked: 'border-slate-200 bg-slate-100/90 text-slate-700',
  neutral: 'border-border/80 bg-muted/50 text-muted-foreground',
};

function EnrollmentStatusBadge({ status }: { status: CreatorPathEnrollmentStatus }) {
  const Icon =
    status.tone === 'enrolled' || status.tone === 'partial'
      ? CheckCircle2
      : status.tone === 'free'
        ? BookOpen
        : status.tone === 'locked'
          ? Lock
          : Info;

  return (
    <div className="space-y-1 pt-0.5">
      <div
        className={cn(
          'inline-flex max-w-full items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-semibold',
          ENROLLMENT_TONE_CLASSES[status.tone],
        )}
      >
        <Icon className="size-3.5 shrink-0" aria-hidden="true" />
        <span className="truncate">{status.label}</span>
      </div>
      {status.hint ? (
        <p className="text-xs font-medium text-primary/90">{status.hint}</p>
      ) : null}
    </div>
  );
}

export function CreatorLearningPathCards({
  paths,
  headingLevel = 2,
  viewMode = 'grid',
  enrollmentStatuses,
}: CreatorLearningPathCardProps) {
  const Heading = headingLevel === 3 ? 'h3' : 'h2';
  const isCompact = viewMode === 'compact';

  return paths.map((path, index) => {
    const cardSummary = 'stageCount' in path;
    const listedPrice = cardSummary
      ? typeof path.listedPrice === 'number' && Number.isSafeInteger(path.listedPrice) && path.listedPrice >= 0
        ? path.listedPrice
        : null
      : getCreatorPathListedPrice(path);
    const contentById = new Set<string>();
    let contentCount = 0;

    if (cardSummary) {
      contentCount = path.contentCount;
    } else if (path.schemaVersion === 2) {
      for (const stage of path.stages) {
        for (const entry of stage.entries) {
          if (entry.kind === 'CONTENT' && entry.contentId) contentById.add(entry.contentId);
        }
      }
      contentCount = contentById.size;
    } else {
      contentCount = path.stages.reduce((total, stage) => total + stage.entries.length, 0);
    }

    const stageCount = cardSummary ? path.stageCount : path.stages.length;
    const contentLabel = path.schemaVersion === 2 ? 'Content' : 'nội dung';
    const detailHref = `/creator-paths/${encodeURIComponent(path.slug)}`;
    const creatorName = path.creatorName || 'Creator NexEdu';
    const isLegacyPath = path.schemaVersion !== 2;
    const enrollmentStatus = enrollmentStatuses?.get(path.id);

    return (
      <Card
        key={path.id}
        className={cn(
          'group relative flex min-w-0 overflow-hidden rounded-xl border border-border/70 bg-white shadow-sm transition-colors hover:border-primary/35 hover:shadow-md',
          viewMode === 'grid' ? 'h-full flex-col' : isCompact ? 'flex-row items-stretch' : 'flex-col md:flex-row',
        )}
      >
        {isCompact ? (
          <Link
            href={detailHref}
            aria-label={`Mở lộ trình ${path.title}`}
            className="absolute inset-0 z-10 rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary/60"
          />
        ) : null}
        <CreatorLearningPathCardThumbnail
          src={path.thumbnailUrl}
          title={path.title}
          index={index}
          viewMode={viewMode}
          badgeLabel={isCompact ? '' : isLegacyPath ? 'Lộ trình lịch sử' : 'Lộ trình Creator'}
        />

        <CardContent className={cn(
          'flex min-w-0 flex-1 flex-col gap-2.5 p-3.5 sm:p-4',
          isCompact && 'flex-row items-center gap-3 p-3',
          viewMode === 'list' && 'md:flex-row md:items-center md:justify-between md:gap-6',
        )}>
          <div className={cn('min-w-0 space-y-2', isCompact && 'flex-1 space-y-1')}>
            <Heading className="line-clamp-2 min-h-10 text-sm font-bold leading-5 tracking-tight text-foreground transition-colors group-hover:text-primary">
              {path.title}
            </Heading>
            {!isCompact && (
              <p className="line-clamp-2 min-h-8 text-xs leading-4 text-muted-foreground">
                {path.goal || path.description || 'Lộ trình học do Creator biên soạn.'}
              </p>
            )}

            {!isCompact && <div className="flex min-w-0 items-center gap-2 pt-0.5">
              <InstructorAvatar
                src={resolveCreatorPathAssetUrl(path.creatorAvatar)}
                alt={path.creatorName ? `Ảnh đại diện ${path.creatorName}` : ''}
                className="size-6"
              />
              {path.creatorProfileSlug ? (
                <Link
                  href={`/creators/${encodeURIComponent(path.creatorProfileSlug)}`}
                  className="min-w-0 truncate text-xs font-semibold text-foreground hover:text-primary hover:underline focus-visible:rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  {creatorName}
                </Link>
              ) : (
                <span className="min-w-0 truncate text-xs font-semibold text-foreground">{creatorName}</span>
              )}
            </div>}

            <ul aria-label="Thông tin lộ trình" className={cn('flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1 text-[11px] leading-4 text-muted-foreground', isCompact && 'gap-x-2 text-[10px]')}>
              <li className="inline-flex items-center gap-1">
                <Route className="size-3.5 shrink-0" aria-hidden="true" />
                {stageCount} chặng
              </li>
              <li className="inline-flex items-center gap-1">
                <BookOpen className="size-3.5 shrink-0" aria-hidden="true" />
                {contentCount} {contentLabel}
              </li>
              {typeof path.estimatedHours === 'number' && Number.isFinite(path.estimatedHours) && (
                <li className="inline-flex items-center gap-1">
                  <Clock3 className="size-3.5 shrink-0" aria-hidden="true" />
                  {path.estimatedHours.toLocaleString('vi-VN')} giờ
                </li>
              )}
              <li className="text-xs text-slate-600">
                {path.learningMode === 'SEQUENTIAL' ? 'Học theo thứ tự' : 'Tự chọn bài'}
              </li>
            </ul>

            {!isCompact && enrollmentStatus ? <EnrollmentStatusBadge status={enrollmentStatus} /> : null}
          </div>

          <div className={cn(
            'mt-auto flex min-w-0 items-center justify-between gap-3 border-t border-border/70 pt-2.5',
            viewMode === 'list' && 'md:w-56 md:shrink-0 md:flex-col md:items-stretch md:justify-center md:border-l md:border-t-0 md:pl-5 md:pt-0',
            isCompact && 'mt-0 w-auto shrink-0 flex-col items-end justify-center gap-2 border-0 pt-0',
          )}>
            {path.schemaVersion === 2 && (
              <div className="min-w-0">
                {!isCompact && <p className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">Giá trọn lộ trình</p>}
                <p className={cn(
                  'truncate font-bold leading-6 tabular-nums',
                  isCompact ? 'text-xs' : 'mt-0.5 text-lg',
                  listedPrice === 0 ? 'text-emerald-700' : listedPrice === null ? 'text-muted-foreground' : 'text-foreground',
                )}>
                  {listedPrice === null ? 'Đang cập nhật' : listedPrice === 0 ? 'Miễn phí' : `${listedPrice.toLocaleString('vi-VN')}đ`}
                </p>
              </div>
            )}

            {isCompact ? (
              <span className="grid size-8 shrink-0 place-items-center rounded-full bg-primary/10 text-primary" aria-hidden="true">
                <ArrowRight className="size-4" />
              </span>
            ) : (
              <Button asChild size="sm" className={cn('h-8 shrink-0 rounded-lg px-3 text-xs', path.schemaVersion === 2 && 'ml-auto')}>
                <Link href={detailHref} aria-label={isLegacyPath ? 'Xem lộ trình' : 'Xem chi tiết & giá'}>
                  {isLegacyPath ? 'Xem lộ trình' : 'Xem chi tiết'}
                  <ArrowRight className="size-3.5" aria-hidden="true" />
                </Link>
              </Button>
            )}
          </div>
        </CardContent>
      </Card>
    );
  });
}
