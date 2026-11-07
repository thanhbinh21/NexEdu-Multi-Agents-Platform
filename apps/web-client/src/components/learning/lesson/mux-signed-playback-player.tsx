'use client';

import { forwardRef, useEffect, useId, useState } from 'react';
import MuxPlayer, { type MuxPlayerRefAttributes } from '@mux/mux-player-react';
import type { MuxSignedPlayback } from '@/lib/learning/lesson-media-delivery';

const WATERMARK_POSITIONS = [
  'left-4 top-4',
  'right-4 bottom-16',
  'right-4 top-4',
  'left-4 bottom-16',
] as const;

export interface MuxSignedPlaybackPlayerProps {
  playback: MuxSignedPlayback;
  title: string;
  startTime?: number;
  playbackRate?: number;
  onTimeUpdate?: () => void;
  onLoadedMetadata?: () => void;
  onError?: () => void;
}

export const MuxSignedPlaybackPlayer = forwardRef<MuxPlayerRefAttributes, MuxSignedPlaybackPlayerProps>(function MuxSignedPlaybackPlayer({
  playback,
  title,
  startTime = 0,
  playbackRate = 1,
  onTimeUpdate,
  onLoadedMetadata,
  onError,
}, ref) {
  const [watermarkPosition, setWatermarkPosition] = useState(0);
  const fullscreenContainerId = `nexedu-mux-fullscreen-${useId().replace(/:/g, '')}`;

  useEffect(() => {
    const timer = window.setInterval(() => {
      setWatermarkPosition((position) => (position + 1) % WATERMARK_POSITIONS.length);
    }, 8_000);
    return () => window.clearInterval(timer);
  }, []);

  return (
    <div id={fullscreenContainerId} className="absolute inset-0 bg-black">
      <MuxPlayer
        ref={ref}
        className="absolute inset-0 h-full w-full bg-black"
        style={{ height: '100%', width: '100%' }}
        playbackId={playback.playbackId}
        fullscreenElement={fullscreenContainerId}
        tokens={{
          playback: playback.playbackToken,
          ...(playback.thumbnailToken ? { thumbnail: playback.thumbnailToken } : {}),
          ...(playback.storyboardToken ? { storyboard: playback.storyboardToken } : {}),
        }}
        startTime={Math.max(0, startTime)}
        playbackRate={playbackRate}
        playbackRates={[0.5, 0.75, 1, 1.25, 1.5, 1.75, 2]}
        streamType="on-demand"
        preload="metadata"
        playsInline
        poster=""
        videoTitle={title}
        disableTracking
        disableCookies
        disablePictureInPicture
        onTimeUpdate={onTimeUpdate}
        onLoadedMetadata={onLoadedMetadata}
        onError={onError}
      />
      <div
        aria-hidden="true"
        className={`pointer-events-none absolute z-20 select-none rounded bg-black/50 px-2 py-1 text-[11px] font-semibold tracking-wide text-white/90 [text-shadow:0_1px_2px_rgba(0,0,0,0.9)] ${WATERMARK_POSITIONS[watermarkPosition]}`}
      >
        NEXEDU · {playback.watermarkLabel}
      </div>
    </div>
  );
});
