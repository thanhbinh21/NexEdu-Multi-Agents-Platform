'use client';

import { useEffect, useRef, useState, type RefObject } from 'react';
import dynamic from 'next/dynamic';
import type { MuxPlayerRefAttributes } from '@mux/mux-player-react';
import { Loader2, RefreshCw } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { getMediaDeliveryAction } from '@/app/actions/learning';
import { resolveLessonVideoSource, type MuxSignedPlayback } from '@/lib/learning/lesson-media-delivery';

const SignedPlayback = dynamic(
  () => import('@/components/learning/lesson/mux-signed-playback-player').then((module) => module.MuxSignedPlaybackPlayer),
  { ssr: false },
);

export type CreatorVideoPreviewStatus = 'loading' | 'processing' | 'ready' | 'error';

const PROCESSING_POLL_INTERVAL_MS = 2_500;
const MAX_PROCESSING_POLLS = 36;

export function CreatorVideoPreview({
  mediaAssetId,
  title,
  playerRef,
  onStatusChange,
}: {
  mediaAssetId: string;
  title: string;
  playerRef?: RefObject<MuxPlayerRefAttributes | null>;
  onStatusChange?: (status: CreatorVideoPreviewStatus) => void;
}) {
  const [playback, setPlayback] = useState<MuxSignedPlayback | null>(null);
  const [status, setStatus] = useState<CreatorVideoPreviewStatus>('loading');
  const [retry, setRetry] = useState(0);
  const tokenRefreshes = useRef(0);

  useEffect(() => {
    onStatusChange?.(status);
  }, [status, onStatusChange]);

  useEffect(() => {
    tokenRefreshes.current = 0;
  }, [mediaAssetId]);

  useEffect(() => {
    let active = true;
    let pollTimer: ReturnType<typeof setTimeout> | undefined;
    let pollAttempts = 0;

    const resolveDelivery = async () => {
      try {
        const result = await getMediaDeliveryAction(mediaAssetId);
        if (!active) return;

        const source = result.success && result.data
          ? resolveLessonVideoSource({ mediaAssetId, delivery: result.data })
          : null;

        if (source?.signedPlayback) {
          setPlayback(source.signedPlayback);
          setStatus('ready');
          return;
        }

        if (!result.success && result.code === 503 && pollAttempts < MAX_PROCESSING_POLLS) {
          pollAttempts += 1;
          setPlayback(null);
          setStatus('processing');
          pollTimer = setTimeout(() => {
            if (active) void resolveDelivery();
          }, PROCESSING_POLL_INTERVAL_MS);
          return;
        }

        setPlayback(null);
        setStatus('error');
      } catch {
        if (active) {
          setPlayback(null);
          setStatus('error');
        }
      }
    };

    void resolveDelivery();

    return () => {
      active = false;
      if (pollTimer) clearTimeout(pollTimer);
    };
  }, [mediaAssetId, retry]);

  const reloadPreview = () => {
    setPlayback(null);
    setStatus('loading');
    setRetry((value) => value + 1);
  };

  if (status === 'error') {
    return (
      <div role="status" className="flex aspect-video flex-col items-center justify-center gap-3 rounded-lg border border-border/60 bg-muted p-4 text-center text-sm">
        <p className="text-foreground">
          Chưa phát được video. {playerRef ? 'Bạn vẫn có thể lưu nội dung đang biên tập.' : 'Vui lòng thử lại sau.'}
        </p>
        <Button type="button" variant="outline" size="sm" onClick={reloadPreview}>
          <RefreshCw className="size-4" aria-hidden="true" />
          Thử phát lại
        </Button>
      </div>
    );
  }

  if (status === 'processing') {
    return (
      <div role="status" className="flex aspect-video flex-col items-center justify-center gap-3 rounded-lg border border-border/60 bg-muted/70 p-4 text-center text-sm">
        <Loader2 className="size-5 animate-spin text-primary" aria-hidden="true" />
        <div className="space-y-1">
          <p className="font-medium text-foreground">Video đang được xử lý để phát trực tiếp…</p>
          <p className="text-xs text-muted-foreground">Quá trình xử lý thường mất vài giây sau khi tải lên.</p>
        </div>
        <Button type="button" variant="outline" size="sm" onClick={reloadPreview}>
          <RefreshCw className="size-4" aria-hidden="true" />
          Kiểm tra lại
        </Button>
      </div>
    );
  }

  if (!playback) {
    return (
      <div role="status" className="flex aspect-video items-center justify-center gap-2 rounded-lg border border-border/60 bg-muted p-4 text-sm text-muted-foreground">
        <Loader2 className="size-4 animate-spin text-primary" aria-hidden="true" />
        Đang xác nhận quyền phát video…
      </div>
    );
  }

  return (
    <div className="relative aspect-video overflow-hidden rounded-lg bg-black" aria-label={title}>
      <SignedPlayback
        playerRef={playerRef}
        playback={playback}
        title={title}
        onError={() => {
          if (tokenRefreshes.current < 1) {
            tokenRefreshes.current += 1;
            reloadPreview();
            return;
          }
          setStatus('error');
        }}
      />
    </div>
  );
}
