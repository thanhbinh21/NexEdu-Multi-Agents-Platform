'use client';

import { useRef, useEffect, useCallback, useState } from 'react';
import { updateLessonProgressAction, completeLessonAction } from '@/app/actions/learning';
import { CheckCircle2, Loader2, CircleDashed, Youtube } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { hasUnpersistedLessonProgress } from '@/lib/learning/lesson-progress';
import { getAllowlistedYoutubeVideoId } from '@/lib/learning/lesson-media-delivery';
import { cn } from '@/lib/utils';

const TRACK_INTERVAL_MS = 15_000;
const YOUTUBE_IFRAME_API = 'https://www.youtube.com/iframe_api';

interface YouTubePlayer {
  getCurrentTime(): number;
  getDuration(): number;
  seekTo(seconds: number, allowSeekAhead: boolean): void;
  destroy(): void;
}

interface YouTubeIframeApi {
  Player: new (
    element: HTMLElement,
    options: {
      width: string;
      height: string;
      videoId: string;
      host?: string;
      playerVars?: Record<string, string | number>;
      events: {
        onReady: (event: { target: YouTubePlayer }) => void;
        onStateChange: (event: { data: number; target: YouTubePlayer }) => void;
        onError: () => void;
      };
    },
  ) => YouTubePlayer;
  PlayerState: { PLAYING: number; PAUSED: number; ENDED: number };
}

declare global {
  interface Window {
    YT?: YouTubeIframeApi;
    onYouTubeIframeAPIReady?: () => void;
  }
}

let youtubeApiPromise: Promise<YouTubeIframeApi> | null = null;

function loadYouTubeIframeApi(): Promise<YouTubeIframeApi> {
  if (window.YT?.Player) return Promise.resolve(window.YT);
  if (youtubeApiPromise) return youtubeApiPromise;

  const pending = new Promise<YouTubeIframeApi>((resolve, reject) => {
    const previousReady = window.onYouTubeIframeAPIReady;
    const script = document.createElement('script');
    const onReady = () => {
      previousReady?.();
      if (window.YT?.Player) resolve(window.YT);
      else {
        if (window.onYouTubeIframeAPIReady === onReady) window.onYouTubeIframeAPIReady = previousReady;
        reject(new Error('YouTube IFrame API did not initialize'));
      }
    };

    window.onYouTubeIframeAPIReady = onReady;
    script.src = YOUTUBE_IFRAME_API;
    script.async = true;
    script.onerror = () => {
      if (window.onYouTubeIframeAPIReady === onReady) window.onYouTubeIframeAPIReady = previousReady;
      youtubeApiPromise = null;
      reject(new Error('YouTube IFrame API failed to load'));
    };
    document.head.appendChild(script);
  });

  youtubeApiPromise = pending;
  void pending.catch(() => {
    if (youtubeApiPromise === pending) youtubeApiPromise = null;
  });
  return pending;
}

interface VideoPlayerProps {
  lessonId: string;
  courseId: string;
  videoUrl: string;
  sourceType: 'UPLOAD' | 'YOUTUBE';
  publicExternalReference?: boolean;
  onRetryDelivery?: () => void;
  duration: number;
  lastPosition: number;
  isCompleted: boolean;
  completionRule: { type: 'WATCH_THRESHOLD' | 'ACKNOWLEDGE'; thresholdPercent?: number };
  captions?: Array<{ start: number; end: number; text: string }> | null;
  captionLanguage?: string;
  onComplete?: (payload?: {
    courseCompleted?: boolean;
    certificateNumber?: string | null;
  }) => void;
  onPositionChange?: (seconds: number) => void;
}

export function VideoPlayer({
  lessonId,
  courseId,
  videoUrl,
  sourceType,
  publicExternalReference = false,
  onRetryDelivery,
  duration,
  lastPosition,
  isCompleted: initialCompleted,
  completionRule,
  captions,
  captionLanguage,
  onComplete,
  onPositionChange,
}: VideoPlayerProps) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const captionTrackRef = useRef<HTMLTrackElement>(null);
  const youtubeContainerRef = useRef<HTMLDivElement>(null);
  const youtubePlayerRef = useRef<YouTubePlayer | null>(null);
  const youtubePollRef = useRef<number | null>(null);
  const progressQueueRef = useRef<Promise<void>>(Promise.resolve());
  const watchedRef = useRef(0);
  const positionRef = useRef(lastPosition);
  const persistedPositionRef = useRef(lastPosition);
  const initialMediaDuration = sourceType === 'YOUTUBE' ? 0 : duration;
  const mediaDurationRef = useRef(initialMediaDuration);
  const [isCompleted, setIsCompleted] = useState(initialCompleted);
  const [canComplete, setCanComplete] = useState(completionRule.type === 'ACKNOWLEDGE');
  const [completing, setCompleting] = useState(false);
  const [completionMessage, setCompletionMessage] = useState('');
  const [completionError, setCompletionError] = useState('');
  const [playerError, setPlayerError] = useState('');
  const [playbackSpeed, setPlaybackSpeed] = useState(1);
  const [watchedSeconds, setWatchedSeconds] = useState(0);
  const [mediaDurationSec, setMediaDurationSec] = useState(initialMediaDuration);
  const [playheadSeconds, setPlayheadSeconds] = useState(lastPosition);
  const [captionsEnabled, setCaptionsEnabled] = useState(true);

  const thresholdPercent = completionRule.thresholdPercent ?? 80;

  useEffect(() => {
    const track = captionTrackRef.current;
    const validCues = captions?.filter((cue) => Number.isFinite(cue.start)
      && Number.isFinite(cue.end) && cue.start >= 0 && cue.end > cue.start && cue.text.trim()) ?? [];
    if (!track || sourceType === 'YOUTUBE' || validCues.length === 0) return;

    const formatTime = (seconds: number) => {
      const milliseconds = Math.max(0, Math.round(seconds * 1000));
      const hours = Math.floor(milliseconds / 3_600_000);
      const minutes = Math.floor(milliseconds / 60_000) % 60;
      const wholeSeconds = Math.floor(milliseconds / 1000) % 60;
      const remainder = milliseconds % 1000;
      return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}:${String(wholeSeconds).padStart(2, '0')}.${String(remainder).padStart(3, '0')}`;
    };
    const escapeCueText = (text: string) => text
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');
    const vtt = `WEBVTT\n\n${validCues.map((cue) => `${formatTime(cue.start)} --> ${formatTime(cue.end)}\n${escapeCueText(cue.text)}`).join('\n\n')}\n`;
    const url = URL.createObjectURL(new Blob([vtt], { type: 'text/vtt' }));
    const markTrackReady = () => { track.track.mode = captionsEnabled ? 'showing' : 'disabled'; };
    track.addEventListener('load', markTrackReady);
    track.src = url;
    return () => {
      track.removeEventListener('load', markTrackReady);
      track.removeAttribute('src');
      URL.revokeObjectURL(url);
    };
  }, [captions, captionsEnabled, sourceType]);

  useEffect(() => {
    const track = captionTrackRef.current;
    if (track && sourceType !== 'YOUTUBE' && captions?.length) {
      track.track.mode = captionsEnabled ? 'showing' : 'disabled';
    }
  }, [captions, captionsEnabled, sourceType]);

  const updateMediaDuration = useCallback((seconds: number) => {
    const normalized = Number.isFinite(seconds) && seconds >= 1 && seconds <= 86_400
      ? Math.floor(seconds)
      : 0;
    if (normalized <= 0) return;
    mediaDurationRef.current = normalized;
    setMediaDurationSec(normalized);
    if (completionRule.type === 'WATCH_THRESHOLD') {
      setCanComplete(positionRef.current >= normalized * (thresholdPercent / 100));
    }
  }, [completionRule.type, thresholdPercent]);

  const syncProgress = useCallback(() => {
    const save = progressQueueRef.current.then(async () => {
      const position = Math.floor(positionRef.current);
      if (!hasUnpersistedLessonProgress(position, persistedPositionRef.current)) return { success: true, message: '' };
      try {
        const result = await updateLessonProgressAction(lessonId, {
          lastPosition: position,
          courseId,
          mediaDurationSec: mediaDurationRef.current || undefined,
        });
        if (result.success) persistedPositionRef.current = position;
        return { success: result.success, message: result.message };
      } catch {
        return { success: false, message: 'Không lưu được tiến độ. Hãy thử lại trước khi hoàn thành bài học.' };
      }
    });
    progressQueueRef.current = save.then(() => undefined, () => undefined);
    return save;
  }, [courseId, lessonId]);

  const updatePosition = useCallback((seconds: number, actualDuration?: number) => {
    if (typeof actualDuration === 'number') updateMediaDuration(actualDuration);
    const position = Math.max(0, Math.floor(Number.isFinite(seconds) ? seconds : 0));
    positionRef.current = position;
    setPlayheadSeconds(Math.max(0, Number.isFinite(seconds) ? seconds : 0));
    watchedRef.current = Math.max(watchedRef.current, position);
    setWatchedSeconds(watchedRef.current);
    onPositionChange?.(position);
    setCanComplete(
      completionRule.type === 'ACKNOWLEDGE'
        || (mediaDurationRef.current > 0 && position >= mediaDurationRef.current * (thresholdPercent / 100)),
    );
  }, [completionRule.type, onPositionChange, thresholdPercent, updateMediaDuration]);

  useEffect(() => {
    const timer = window.setInterval(() => { void syncProgress(); }, TRACK_INTERVAL_MS);
    return () => {
      window.clearInterval(timer);
      void syncProgress();
    };
  }, [syncProgress]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setIsCompleted(initialCompleted);
      const nextMediaDuration = sourceType === 'YOUTUBE' ? 0 : duration;
      mediaDurationRef.current = nextMediaDuration;
      setMediaDurationSec(nextMediaDuration);
      setCanComplete(completionRule.type === 'ACKNOWLEDGE'
        || (nextMediaDuration > 0 && lastPosition >= nextMediaDuration * (thresholdPercent / 100)));
      watchedRef.current = Math.max(0, lastPosition);
      positionRef.current = lastPosition;
      persistedPositionRef.current = lastPosition;
      setWatchedSeconds(Math.max(0, lastPosition));
      setPlayheadSeconds(lastPosition);
      setCaptionsEnabled(true);
      setCompletionMessage('');
      setCompletionError('');
      setPlayerError('');
    }, 0);
    return () => window.clearTimeout(timer);
  }, [lessonId, initialCompleted, lastPosition, completionRule.type, duration, sourceType, thresholdPercent]);

  useEffect(() => {
    const element = videoRef.current;
    if (element && sourceType !== 'YOUTUBE') element.playbackRate = playbackSpeed;
  }, [playbackSpeed, sourceType]);

  useEffect(() => {
    const youtubeId = sourceType === 'YOUTUBE' ? getAllowlistedYoutubeVideoId(videoUrl) : null;
    const container = youtubeContainerRef.current;
    if (sourceType !== 'YOUTUBE' || !youtubeId || !container) return;

    let disposed = false;
    let player: YouTubePlayer | null = null;
    const stopPolling = () => {
      if (youtubePollRef.current !== null) {
        window.clearInterval(youtubePollRef.current);
        youtubePollRef.current = null;
      }
    };

    void loadYouTubeIframeApi().then((api) => {
      if (disposed || !container.isConnected) return;
      player = new api.Player(container, {
        width: '100%',
        height: '100%',
        videoId: youtubeId,
        host: 'https://www.youtube-nocookie.com',
        playerVars: {
          rel: 0,
          modestbranding: 1,
          enablejsapi: 1,
          origin: window.location.origin,
          ...(lastPosition > 0 ? { start: Math.floor(lastPosition) } : {}),
        },
        events: {
          onReady: (event) => {
            if (disposed) {
              event.target.destroy();
              return;
            }
            youtubePlayerRef.current = event.target;
            const actualDuration = event.target.getDuration();
            updateMediaDuration(actualDuration);
            const resumePosition = actualDuration > 0 ? Math.min(lastPosition, actualDuration) : event.target.getCurrentTime();
            if (resumePosition > 0) event.target.seekTo(resumePosition, true);
            updatePosition(resumePosition, actualDuration);
          },
          onStateChange: (event) => {
            if (disposed) return;
            if (event.data === api.PlayerState.PLAYING) {
              stopPolling();
              youtubePollRef.current = window.setInterval(() => {
                updatePosition(event.target.getCurrentTime(), event.target.getDuration());
              }, 1_000);
            } else {
              updatePosition(event.target.getCurrentTime(), event.target.getDuration());
              stopPolling();
              if (event.data === api.PlayerState.PAUSED || event.data === api.PlayerState.ENDED) {
                void syncProgress();
              }
            }
          },
          onError: () => {
            if (!disposed) setPlayerError('Không thể tải video YouTube. Tiến độ chưa được lưu.');
          },
        },
      });
      youtubePlayerRef.current = player;
    }).catch(() => {
      if (!disposed) setPlayerError('Không thể tải trình phát YouTube. Hãy tải lại bài học để thử lại.');
    });

    return () => {
      disposed = true;
      stopPolling();
      if (youtubePlayerRef.current === player) youtubePlayerRef.current = null;
      try { player?.destroy(); } catch { /* Player may not have finished initializing. */ }
    };
  }, [videoUrl, sourceType, lastPosition, updateMediaDuration, updatePosition, syncProgress]);

  const handleTimeUpdate = () => {
    const element = videoRef.current;
    if (!element) return;
    updatePosition(element.currentTime, element.duration);
  };

  const handleVideoLoaded = () => {
    const element = videoRef.current;
    if (!element) return;
    updateMediaDuration(element.duration);
    if (lastPosition > 0) element.currentTime = lastPosition;
    updatePosition(lastPosition > 0 ? lastPosition : element.currentTime, element.duration);
  };

  const handleComplete = async () => {
    if (isCompleted || completing || !canComplete) return;

    setCompleting(true);
    setCompletionError('');
    try {
      const saved = await syncProgress();
      if (!saved.success) {
        setCompletionError(saved.message || 'Không lưu được tiến độ. Hãy thử lại.');
        return;
      }

      const result = await completeLessonAction(lessonId, courseId, mediaDurationRef.current || undefined);
      if (!result.success || !result.data) {
        setCompletionError(result.message || 'Chưa đủ điều kiện hoàn thành bài học. Hãy tiếp tục học rồi thử lại.');
        return;
      }

      setIsCompleted(true);
      setCompletionMessage(result.data.courseCompleted
        ? 'Bạn đã hoàn thành khóa học.'
        : 'Bạn đã hoàn thành bài học này.');
      window.dispatchEvent(new CustomEvent('lms:learn-progress-updated'));
      onComplete?.({
        courseCompleted: result.data.courseCompleted,
        certificateNumber: result.data.certificate?.certificateNumber ?? null,
      });
    } catch {
      setCompletionError('Không thể hoàn thành bài học lúc này. Tiến độ đã lưu nếu máy chủ xác nhận; hãy thử lại.');
    } finally {
      setCompleting(false);
    }
  };

  const watchedPercent = mediaDurationSec > 0
    ? Math.min(100, Math.round((watchedSeconds / mediaDurationSec) * 100))
    : 0;
  const youtubeId = sourceType === 'YOUTUBE' ? getAllowlistedYoutubeVideoId(videoUrl) : null;
  const activeCaption = captionsEnabled
    ? captions?.find((cue) => playheadSeconds >= cue.start && playheadSeconds < cue.end)?.text
    : undefined;
  const canShowCompletion = completionRule.type === 'ACKNOWLEDGE' || canComplete;

  return (
    <div className="space-y-4">
      <div className="relative overflow-hidden rounded-2xl bg-slate-900 shadow-2xl shadow-black/30">
        <div className="relative aspect-video w-full">
          {sourceType === 'YOUTUBE' && youtubeId ? (
            <div
              ref={youtubeContainerRef}
              className="absolute inset-0 h-full w-full"
              role="region"
              aria-label="Video bài học YouTube"
            />
          ) : sourceType !== 'YOUTUBE' ? (
            <video
              ref={videoRef}
              src={videoUrl}
              className="absolute inset-0 h-full w-full bg-black"
              controls
              controlsList="nodownload"
              onTimeUpdate={handleTimeUpdate}
              onLoadedMetadata={handleVideoLoaded}
              onError={() => setPlayerError('Không thể phát video. Quyền xem hoặc kết nối có thể đã thay đổi.')}
            >
              {Boolean(captions?.length) && (
                <track
                  ref={captionTrackRef}
                  kind="captions"
                  srcLang={captionLanguage || 'und'}
                  label={(captionLanguage || 'Transcript').toUpperCase()}
                  default
                />
              )}
            </video>
          ) : (
            <div className="absolute inset-0 flex items-center justify-center bg-slate-950 px-6 text-center text-sm text-white" role="alert">
              Không thể nhận diện video YouTube này.
            </div>
          )}
        </div>

        {sourceType === 'YOUTUBE' && activeCaption && (
          <div
            className="pointer-events-none absolute inset-x-6 bottom-14 z-10 mx-auto max-w-3xl text-center text-base font-semibold leading-relaxed text-white [text-shadow:0_1px_3px_rgba(0,0,0,0.95)] sm:text-xl"
            role="status"
            aria-live="polite"
          >
            <span className="rounded-md bg-black/75 px-3 py-1.5 box-decoration-clone">{activeCaption}</span>
          </div>
        )}

        {Boolean(captions?.length) && (
          <button
            type="button"
            aria-label={captionsEnabled ? 'Tắt phụ đề' : 'Bật phụ đề'}
            aria-pressed={captionsEnabled}
            onClick={() => setCaptionsEnabled((enabled) => !enabled)}
            className="absolute right-3 top-3 z-20 rounded-md border border-white/50 bg-black/65 px-2 py-1 text-xs font-bold text-white hover:bg-black/85 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
          >
            CC · {captionLanguage?.toLowerCase().startsWith('vi') ? 'VI' : captionLanguage?.toLowerCase().startsWith('en') ? 'EN' : 'SUB'}
          </button>
        )}

        {sourceType !== 'YOUTUBE' && (
          <div className="absolute bottom-3 right-3 z-10">
            <select
              value={playbackSpeed}
              onChange={(event) => setPlaybackSpeed(Number(event.target.value))}
              className="rounded-lg border border-white/30 bg-black/60 px-2 py-1 text-xs text-white backdrop-blur-sm focus:border-white/60 focus:outline-none"
              title="Tốc độ phát"
            >
              <option value={0.5}>0.5x</option>
              <option value={0.75}>0.75x</option>
              <option value={1}>1x</option>
              <option value={1.25}>1.25x</option>
              <option value={1.5}>1.5x</option>
              <option value={1.75}>1.75x</option>
              <option value={2}>2x</option>
            </select>
          </div>
        )}
      </div>

      {publicExternalReference && (
        <p role="note" className="inline-flex items-center gap-2 text-xs text-slate-600">
          <Youtube className="size-3.5 shrink-0 text-slate-500" />
          Video này là tham chiếu công khai từ YouTube; quyền truy cập nguồn do YouTube quản lý.
        </p>
      )}

      {!isCompleted && completionRule.type === 'WATCH_THRESHOLD' && (
        <div className="rounded-xl border border-slate-200 bg-white px-4 py-3">
          <div className="mb-2 flex items-center justify-between text-xs font-semibold text-slate-600">
            <span className="inline-flex items-center gap-1">
              {sourceType === 'YOUTUBE' ? <Youtube className="size-3.5" /> : <CircleDashed className="size-3.5" />}
              Tiến độ video
            </span>
            <span>{watchedPercent}%</span>
          </div>
          <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-200">
            <div className="h-full rounded-full bg-primary transition-all duration-300" style={{ width: `${watchedPercent}%` }} />
          </div>
          <p className="mt-2 text-[11px] text-muted-foreground">
            {mediaDurationSec > 0
              ? `Nút hoàn thành mở sau khi bạn xem tối thiểu ${thresholdPercent}% video.`
              : 'Đang xác định thời lượng video để kiểm tra điều kiện hoàn thành.'}
          </p>
        </div>
      )}

      {playerError && (
        <div role="alert" className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
          <p>{playerError}</p>
          {onRetryDelivery && (
            <Button type="button" variant="outline" onClick={onRetryDelivery} className="shrink-0 rounded-lg border-rose-300 bg-white text-rose-800 hover:bg-rose-100">
              Xác nhận lại quyền và thử lại
            </Button>
          )}
        </div>
      )}

      {completionError && <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">{completionError}</p>}

      {!isCompleted && canShowCompletion && (
        <div className="animate-fade-up">
          <Button
            onClick={handleComplete}
            disabled={completing}
            className="w-full gap-2 rounded-xl bg-emerald-600 py-6 text-base font-bold text-white shadow-lg shadow-emerald-600/30 hover:bg-emerald-500"
          >
            {completing ? <Loader2 className="size-5 animate-spin" /> : <CheckCircle2 className="size-5" />}
            Đánh dấu hoàn thành bài học
          </Button>
        </div>
      )}

      {isCompleted && (
        <div className={cn(
          'flex items-center gap-2 rounded-xl border border-emerald-200/50 bg-emerald-50/60 px-4 py-3',
          'text-sm font-semibold text-emerald-700 backdrop-blur-sm',
        )}>
          <CheckCircle2 className="size-5 text-emerald-500" />
          {completionMessage || 'Bạn đã hoàn thành bài học này'}
        </div>
      )}
    </div>
  );
}
