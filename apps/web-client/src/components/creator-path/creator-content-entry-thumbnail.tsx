'use client';

import { useState } from 'react';
import { BookOpen, ExternalLink, FileText, Map as MapIcon, PlayCircle } from 'lucide-react';
import type { CreatorLearningPathEntry } from '@lms/types';
import { cn } from '@/lib/utils';
import { resolveCreatorPathAssetUrl } from '@/lib/creator/creator-path-asset-url';

const KIND_LABELS: Record<CreatorLearningPathEntry['kind'], string> = {
  CONTENT: 'Content',
  COURSE: 'Khóa học',
  SYSTEM_ITEM: 'Roadmap',
  EXTERNAL_FREE: 'Liên kết ngoài',
};

function EntryPlaceholder({
  kind,
  contentFormat,
  compactLabel,
}: {
  kind: CreatorLearningPathEntry['kind'];
  contentFormat?: 'VIDEO' | 'ARTICLE' | null;
  compactLabel?: string;
}) {
  const Icon =
    kind === 'COURSE'
      ? BookOpen
      : kind === 'SYSTEM_ITEM'
        ? MapIcon
        : kind === 'EXTERNAL_FREE'
          ? ExternalLink
          : contentFormat === 'ARTICLE'
            ? FileText
            : PlayCircle;

  return (
    <div className="flex size-full flex-col items-center justify-center gap-1.5 bg-gradient-to-br from-sky-50 via-blue-50/90 to-indigo-100/80 px-2 text-center text-primary/80">
      <Icon className="size-6 shrink-0" aria-hidden="true" />
      <span className="text-[11px] font-medium leading-tight text-slate-700">{compactLabel}</span>
    </div>
  );
}

function LoadedThumbnail({
  src,
  title,
  onError,
}: {
  src: string;
  title: string;
  onError: () => void;
}) {
  return (
    <img
      src={src}
      alt={`Ảnh xem trước ${title}`}
      loading="lazy"
      decoding="async"
      referrerPolicy="origin"
      className="size-full object-cover"
      onError={onError}
    />
  );
}

export function CreatorContentEntryThumbnail({
  src,
  title,
  kind,
  contentFormat,
  className,
}: {
  src?: string | null;
  title: string;
  kind: CreatorLearningPathEntry['kind'];
  contentFormat?: 'VIDEO' | 'ARTICLE' | null;
  className?: string;
}) {
  const normalizedSrc = resolveCreatorPathAssetUrl(src);
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const showImage = Boolean(normalizedSrc && failedSrc !== normalizedSrc);

  const badgeText =
    kind === 'CONTENT'
      ? contentFormat === 'ARTICLE'
        ? 'Bài đọc'
        : contentFormat === 'VIDEO'
          ? 'Video'
          : 'Content'
      : KIND_LABELS[kind];

  return (
    <div
      className={cn(
        'relative isolate aspect-video w-36 shrink-0 overflow-hidden rounded-xl border border-border/70 bg-slate-100 sm:w-44',
        className,
      )}
    >
      {showImage && normalizedSrc ? (
        <LoadedThumbnail
          key={normalizedSrc}
          src={normalizedSrc}
          title={title}
          onError={() => setFailedSrc(normalizedSrc)}
        />
      ) : (
        <EntryPlaceholder kind={kind} contentFormat={contentFormat} compactLabel={badgeText} />
      )}
      {showImage ? (
        <span className="absolute bottom-1.5 right-1.5 z-10 rounded-md bg-slate-900/75 px-1.5 py-0.5 text-[10px] font-medium text-white backdrop-blur-xs">
          {badgeText}
        </span>
      ) : null}
    </div>
  );
}
