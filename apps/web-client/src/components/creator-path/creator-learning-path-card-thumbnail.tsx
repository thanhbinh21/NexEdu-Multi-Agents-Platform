'use client';

import { useEffect, useState } from 'react';

export function CreatorLearningPathCardThumbnail({ src, title }: { src?: string | null; title: string }) {
  const [failed, setFailed] = useState(false);
  useEffect(() => setFailed(false), [src]);
  if (!src || failed) return null;
  return (
    <div className="mx-5 mt-5 overflow-hidden rounded-xl border border-primary/10 bg-muted/40">
      <img src={src} alt={`Ảnh bìa lộ trình ${title}`} onError={() => setFailed(true)} className="aspect-[15/4] w-full object-cover" loading="lazy" />
    </div>
  );
}
