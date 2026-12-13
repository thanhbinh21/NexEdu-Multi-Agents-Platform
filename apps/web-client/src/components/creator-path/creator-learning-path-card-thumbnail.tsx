'use client';

import Image from 'next/image';
import { useState } from 'react';
import { cn } from '@/lib/utils';
import { resolveCreatorPathAssetUrl } from '@/lib/creator/creator-path-asset-url';

type ThumbnailPalette = {
  background: string;
  circle: string;
  frame: string;
  chrome: string;
  accent: string;
  secondAccent: string;
};

const palettes: ThumbnailPalette[] = [
  {
    background: 'bg-gradient-to-br from-orange-100 via-amber-50 to-orange-200',
    circle: '#fb923c',
    frame: '#fffaf5',
    chrome: '#ffedd5',
    accent: '#f97316',
    secondAccent: '#fbbf24',
  },
  {
    background: 'bg-gradient-to-br from-sky-100 via-blue-50 to-blue-200',
    circle: '#60a5fa',
    frame: '#f8fbff',
    chrome: '#dbeafe',
    accent: '#2563eb',
    secondAccent: '#38bdf8',
  },
  {
    background: 'bg-gradient-to-br from-violet-100 via-fuchsia-50 to-violet-200',
    circle: '#a78bfa',
    frame: '#fcfaff',
    chrome: '#ede9fe',
    accent: '#7c3aed',
    secondAccent: '#c084fc',
  },
  {
    background: 'bg-gradient-to-br from-teal-100 via-emerald-50 to-teal-200',
    circle: '#5eead4',
    frame: '#f5fffd',
    chrome: '#ccfbf1',
    accent: '#0f766e',
    secondAccent: '#2dd4bf',
  },
];

function getPalette(title: string, index: number): ThumbnailPalette {
  const normalizedTitle = title.toLocaleLowerCase('vi-VN');
  if (/git|javascript|merge|phiên bản/.test(normalizedTitle)) return palettes[0];
  if (/jwt|java|fullstack|web|frontend|backend/.test(normalizedTitle)) return palettes[1];
  if (/node|typescript|express|react/.test(normalizedTitle)) return palettes[2];
  if (/mysql|database|sql|dữ liệu/.test(normalizedTitle)) return palettes[3];
  return palettes[index % palettes.length];
}

function CreatorPathArtwork({ palette }: { palette: ThumbnailPalette }) {
  return (
    <svg
      viewBox="0 0 400 188"
      className="absolute inset-0 size-full"
      aria-hidden="true"
      focusable="false"
    >
      <circle cx="330" cy="12" r="90" fill={palette.circle} opacity=".22" />
      <circle cx="30" cy="170" r="76" fill={palette.secondAccent} opacity=".24" />
      <rect x="53" y="25" width="252" height="138" rx="14" fill={palette.frame} opacity=".96" />
      <rect x="53" y="25" width="252" height="27" rx="14" fill={palette.chrome} />
      <path d="M53 39h252v13H53z" fill={palette.chrome} />
      <circle cx="70" cy="38.5" r="3.4" fill="#f87171" />
      <circle cx="82" cy="38.5" r="3.4" fill="#fbbf24" />
      <circle cx="94" cy="38.5" r="3.4" fill="#34d399" />
      <rect x="72" y="70" width="60" height="79" rx="7" fill={palette.chrome} opacity=".74" />
      <rect x="145" y="70" width="137" height="8" rx="4" fill={palette.accent} opacity=".78" />
      <rect x="145" y="89" width="105" height="6" rx="3" fill={palette.secondAccent} opacity=".82" />
      <rect x="145" y="105" width="122" height="6" rx="3" fill={palette.accent} opacity=".3" />
      <rect x="145" y="121" width="86" height="6" rx="3" fill={palette.secondAccent} opacity=".5" />
      <rect x="145" y="137" width="113" height="6" rx="3" fill={palette.accent} opacity=".2" />
      <rect x="319" y="71" width="49" height="49" rx="13" fill={palette.frame} opacity=".98" />
      <path d="m339 86-8 9 8 9m10-18 8 9-8 9m-5-21-6 24" fill="none" stroke={palette.accent} strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function SourceThumbnail({ src, title, palette, sizes }: {
  src: string;
  title: string;
  palette: ThumbnailPalette;
  sizes: string;
}) {
  const [failed, setFailed] = useState(false);
  if (failed) return <CreatorPathArtwork palette={palette} />;

  return (
    <Image
      src={src}
      alt={`Ảnh bìa lộ trình ${title}`}
      fill
      unoptimized
      sizes={sizes}
      loading="lazy"
      referrerPolicy="origin"
      className="object-cover"
      onError={() => setFailed(true)}
    />
  );
}

export function CreatorLearningPathCardThumbnail({ src, title, index, viewMode = 'grid', badgeLabel = 'Lộ trình Creator' }: {
  src?: string | null;
  title: string;
  index: number;
  viewMode?: 'grid' | 'list' | 'compact' | 'cover';
  badgeLabel?: string;
}) {
  const palette = getPalette(title, index);
  const normalizedSrc = resolveCreatorPathAssetUrl(src);
  const sizes = viewMode === 'compact'
    ? '(max-width: 768px) 96px, 112px'
    : viewMode === 'list'
      ? '(max-width: 768px) 100vw, 224px'
      : '(max-width: 768px) 100vw, (max-width: 1280px) 50vw, 33vw';

  return (
    <div className={cn(
      'relative isolate aspect-[16/7.5] w-full shrink-0 overflow-hidden',
      palette.background,
      viewMode === 'cover' && 'aspect-[15/4]',
      viewMode === 'compact' && 'aspect-auto min-h-28 w-24 md:w-28',
      viewMode === 'list' && 'md:aspect-auto md:min-h-[13rem] md:w-56',
    )}>
      {normalizedSrc ? (
        <SourceThumbnail key={normalizedSrc} src={normalizedSrc} title={title} palette={palette} sizes={sizes} />
      ) : (
        <CreatorPathArtwork palette={palette} />
      )}
      {badgeLabel ? (
        <span className="absolute left-3 top-3 z-10 rounded-full border border-white/80 bg-white/95 px-2.5 py-1 text-[10px] font-semibold leading-4 text-primary shadow-sm backdrop-blur-sm">
          {badgeLabel}
        </span>
      ) : null}
    </div>
  );
}
