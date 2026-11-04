'use client';

import { useEffect, useRef, useState } from 'react';
import { Captions } from 'lucide-react';
import type { MuxPlayerRefAttributes } from '@mux/mux-player-react';
import { MuxSignedPlaybackPlayer } from './mux-signed-playback-player';
import type { MuxSignedPlayback } from '@/lib/learning/lesson-media-delivery';

type CaptionTrack = { language: string; label: string; src: string };
type Cue = { start: number; end: number; text: string };

function parseVtt(value: string): Cue[] {
  return value.replace(/^WEBVTT[^\n]*\n/, '').split(/\n\s*\n/).flatMap((block) => {
    const lines = block.split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
    const timingIndex = lines.findIndex((line) => line.includes('-->'));
    if (timingIndex < 0) return [];
    const [startRaw, endRaw] = lines[timingIndex].split('-->').map((time) => time.trim().split(/\s+/)[0]);
    const toSeconds = (time: string) => {
      const parts = time.replace(',', '.').split(':').map(Number);
      if (parts.some((part) => !Number.isFinite(part))) return Number.NaN;
      return parts.length === 3 ? parts[0] * 3600 + parts[1] * 60 + parts[2]
        : parts.length === 2 ? parts[0] * 60 + parts[1]
          : Number.NaN;
    };
    const start = toSeconds(startRaw);
    const end = toSeconds(endRaw);
    const text = lines.slice(timingIndex + 1).join('\n');
    return Number.isFinite(start) && Number.isFinite(end) && end > start && text ? [{ start, end, text }] : [];
  });
}

export function PublicPreviewPlayer({ playback, title, captions = [] }: {
  playback: MuxSignedPlayback;
  title: string;
  captions?: CaptionTrack[];
}) {
  const playerRef = useRef<MuxPlayerRefAttributes>(null);
  const lastUpdateRef = useRef(0);
  const [playhead, setPlayhead] = useState(0);
  const [captionCues, setCaptionCues] = useState<Cue[]>([]);
  const [captionsEnabled, setCaptionsEnabled] = useState(true);

  useEffect(() => {
    let active = true;
    void (async () => {
      for (const caption of captions) {
        try {
          const response = await fetch(caption.src, { cache: 'no-store', credentials: 'omit' });
          if (!response.ok) continue;
          const cues = parseVtt(await response.text());
          if (active && cues.length) {
            setCaptionCues(cues);
            return;
          }
        } catch {
          // Captions are optional; video playback remains available.
        }
      }
    })();
    return () => { active = false; };
  }, [captions]);

  const activeCaption = captionsEnabled ? captionCues.find((cue) => playhead >= cue.start && playhead < cue.end)?.text : undefined;
  const updatePlayhead = () => {
    const now = Date.now();
    if (now - lastUpdateRef.current < 500) return;
    lastUpdateRef.current = now;
    setPlayhead(playerRef.current?.currentTime || 0);
  };

  return (
    <div className="space-y-2">
      <div className="relative aspect-video w-full overflow-hidden rounded-lg bg-black">
        <MuxSignedPlaybackPlayer ref={playerRef} playback={playback} title={title} onTimeUpdate={updatePlayhead} />
        {activeCaption && (
          <div className="pointer-events-none absolute inset-x-6 bottom-14 z-20 mx-auto max-w-3xl text-center text-base font-semibold leading-relaxed text-white [text-shadow:0_1px_3px_rgba(0,0,0,0.95)] sm:text-xl" role="status" aria-live="polite">
            <span className="rounded-md bg-black/75 px-3 py-1.5 box-decoration-clone">{activeCaption}</span>
          </div>
        )}
      </div>
      {captionCues.length > 0 && (
        <button
          type="button"
          aria-label={captionsEnabled ? 'Tắt phụ đề' : 'Bật phụ đề'}
          aria-pressed={captionsEnabled}
          onClick={() => setCaptionsEnabled((enabled) => !enabled)}
          className="rounded-md border border-slate-300 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
        >
          <Captions aria-hidden="true" className="mr-1 inline size-3.5" />
          Phụ đề · {captions[0]?.label || captions[0]?.language?.toUpperCase() || 'CC'}
        </button>
      )}
    </div>
  );
}
