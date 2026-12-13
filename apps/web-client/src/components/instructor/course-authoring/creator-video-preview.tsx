'use client';

import { useEffect, useState, type RefObject } from 'react';
import dynamic from 'next/dynamic';
import type { MuxPlayerRefAttributes } from '@mux/mux-player-react';
import { Button } from '@/components/ui/button';
import { getMediaDeliveryAction } from '@/app/actions/learning';
import { resolveLessonVideoSource, type MuxSignedPlayback } from '@/lib/learning/lesson-media-delivery';

const SignedPlayback = dynamic(() => import('@/components/learning/lesson/mux-signed-playback-player').then(module => module.MuxSignedPlaybackPlayer), { ssr: false });

export function CreatorVideoPreview({ mediaAssetId, title, playerRef }: { mediaAssetId: string; title: string; playerRef?: RefObject<MuxPlayerRefAttributes | null> }) {
  const [playback, setPlayback] = useState<MuxSignedPlayback | null>(null);
  const [failed, setFailed] = useState(false);
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    let active = true;
    void getMediaDeliveryAction(mediaAssetId).then(result => {
      if (!active) return;
      const source = result.success && result.data ? resolveLessonVideoSource({ mediaAssetId, delivery: result.data }) : null;
      setPlayback(source?.signedPlayback ?? null);
      setFailed(!source?.signedPlayback);
    }).catch(() => { if (active) setFailed(true); });
    return () => { active = false; };
  }, [mediaAssetId, retry]);
  if (failed) return <div role="status" className="flex aspect-video flex-col items-center justify-center gap-3 rounded-lg bg-muted p-4 text-center text-sm"><p>Chưa phát được video. {playerRef ? 'Bạn vẫn có thể lưu nội dung đang biên tập.' : 'Vui lòng thử lại sau.'}</p><Button type="button" variant="outline" size="sm" onClick={() => { setPlayback(null); setFailed(false); setRetry(value => value + 1); }}>Thử phát lại</Button></div>;
  if (!playback) return <div role="status" className="flex aspect-video items-center justify-center rounded-lg bg-muted p-4 text-sm">Đang xác nhận quyền phát video…</div>;
  return <div className="relative aspect-video overflow-hidden rounded-lg" aria-label={title}><SignedPlayback ref={playerRef} playback={playback} title={title} onError={() => setFailed(true)} /></div>;
}
