'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { Award, CheckCircle2, ChevronDown, Clock3, Lock, PlayCircle } from 'lucide-react';
import type { LearnChapterDto } from '@/app/actions/learning';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { withNestedReturnIntent } from '@/lib/return-intent';

function formatDuration(seconds: number) {
  if (!seconds) return '';
  const minutes = Math.ceil(seconds / 60);
  return `${minutes} phút`;
}

export interface CurriculumSidebarProps {
  courseId: string;
  chapters: LearnChapterDto[];
  enrolled: boolean;
  completedLessons: number;
  totalLessons: number;
  progressPercent: number;
  certificateNumber?: string | null;
  returnTo?: string | null;
  onNavigate?: () => void;
}

export function CurriculumSidebar({
  courseId,
  chapters,
  enrolled,
  completedLessons,
  totalLessons,
  progressPercent,
  certificateNumber,
  returnTo,
  onNavigate,
}: CurriculumSidebarProps) {
  const params = useParams();
  const currentLessonId = params.lessonId as string | undefined;
  const [chapterExpansionOverrides, setChapterExpansionOverrides] = useState<Record<string, boolean>>({});
  const activeChapterId = chapters.find((chapter) => chapter.lessons.some((lesson) => lesson.id === currentLessonId))?.id;

  const isChapterExpanded = (chapterId: string, overrides = chapterExpansionOverrides) => overrides[chapterId]
    ?? (chapterId === activeChapterId || chapterId === chapters[0]?.id);

  const toggleChapter = (chapterId: string) => {
    setChapterExpansionOverrides((previous) => ({
      ...previous,
      [chapterId]: !isChapterExpanded(chapterId, previous),
    }));
  };

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="border-b border-white/60 p-4 bg-white/40">
        <div className="mb-2 flex items-center justify-between text-xs font-bold text-foreground">
          <span>{completedLessons}/{totalLessons} bài hoàn thành</span>
          <span className="text-emerald-700">{progressPercent}%</span>
        </div>
        <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-200/80">
          <div
            className="h-full rounded-full bg-emerald-500 transition-all duration-700"
            style={{ width: `${progressPercent}%` }}
          />
        </div>
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto">
        {chapters.map((chapter) => {
          const isExpanded = isChapterExpanded(chapter.id);
          const chapterCompleted =
            chapter.lessons.length > 0 &&
            chapter.lessons.every((lesson) => lesson.progress?.isCompleted);
          const chapterLessonsDone = chapter.lessons.filter(
            (lesson) => lesson.progress?.isCompleted
          ).length;

          return (
            <div key={chapter.id} className="border-b border-white/40">
              <button
                type="button"
                onClick={() => toggleChapter(chapter.id)}
                className="flex w-full items-center gap-3 px-4 py-3 text-left transition-colors hover:bg-white/40"
              >
                <ChevronDown
                  className={cn(
                    'size-4 shrink-0 text-muted-foreground transition-transform duration-200',
                    isExpanded && 'rotate-180'
                  )}
                />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[13px] font-semibold text-foreground">
                    {chapter.title}
                  </p>
                  <p className="mt-0.5 text-[11px] font-medium text-muted-foreground">
                    {chapterLessonsDone}/{chapter.lessons.length} bài
                  </p>
                </div>
                {chapterCompleted ? (
                  <CheckCircle2 className="size-4 shrink-0 text-emerald-600" />
                ) : null}
              </button>

              {isExpanded ? (
                <div className="pb-1 bg-white/20">
                  {chapter.lessons.map((lesson) => {
                    const isCurrent = lesson.id === currentLessonId;
                    const isCompleted = Boolean(lesson.progress?.isCompleted);
                    const isAccessible = enrolled || lesson.isFree;

                    return (
                      <Link
                        key={lesson.id}
                        href={isAccessible
                          ? withNestedReturnIntent(`/learn/${courseId}/lesson/${lesson.id}`, returnTo)
                          : '#'}
                        aria-current={isCurrent ? 'page' : undefined}
                        className={cn(
                          'group flex items-center gap-3 border-l-2 px-4 py-2.5 pl-10 transition-all',
                          isCurrent
                            ? 'border-primary bg-primary/10 text-primary font-semibold'
                            : 'border-transparent text-slate-700 hover:bg-white/50 hover:text-foreground',
                          !isAccessible && 'cursor-not-allowed opacity-50'
                        )}
                        onClick={(event) => {
                          if (!isAccessible) event.preventDefault();
                          else onNavigate?.();
                        }}
                      >
                        <div className="shrink-0">
                          {isCompleted ? (
                            <CheckCircle2 className="size-4 text-emerald-600" />
                          ) : isCurrent ? (
                            <PlayCircle className="size-4 text-primary" />
                          ) : !isAccessible ? (
                            <Lock className="size-3.5 text-muted-foreground" />
                          ) : (
                            <div className="size-4 rounded-full border-2 border-slate-300" />
                          )}
                        </div>
                        <p
                          className={cn(
                            'min-w-0 flex-1 truncate text-[13px]',
                            isCurrent && 'text-primary font-bold',
                            isCompleted && !isCurrent && 'text-slate-600'
                          )}
                        >
                          {lesson.title}
                        </p>
                        {lesson.duration > 0 ? (
                          <span className="flex shrink-0 items-center gap-1 text-[11px] text-muted-foreground">
                            <Clock3 className="size-3" />
                            {formatDuration(lesson.duration)}
                          </span>
                        ) : null}
                      </Link>
                    );
                  })}
                </div>
              ) : null}
            </div>
          );
        })}
      </div>

      {certificateNumber ? (
        <div className="shrink-0 border-t border-white/70 bg-white/45 p-3">
          <Button asChild className="h-11 w-full justify-start px-3 text-sm">
            <Link
              href={`/certificates/${encodeURIComponent(certificateNumber)}`}
              onClick={onNavigate}
            >
              <Award aria-hidden="true" />
              <span className="truncate">Xem chứng chỉ khóa học</span>
            </Link>
          </Button>
        </div>
      ) : null}
    </div>
  );
}
