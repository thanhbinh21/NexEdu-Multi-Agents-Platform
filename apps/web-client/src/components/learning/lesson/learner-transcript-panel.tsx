'use client';

import { useEffect, useId, useMemo, useRef, useState, type RefObject } from 'react';
import { ChevronDown, ChevronUp, CircleDot, FileText, Loader2, Search } from 'lucide-react';
import { getLearnerTranscriptsAction, type LearnerTranscriptDto } from '@/app/actions/learning';
import { IconButton } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { SoftSelect } from '@/components/ui/soft-select';
import { scheduleTask } from '@/lib/schedule-task';

type TranscriptLoadStatus = 'idle' | 'loading' | 'error' | 'success';

type TranscriptRequestState = {
  requestKey: string;
  status: TranscriptLoadStatus;
  transcripts: LearnerTranscriptDto[];
};

type TranscriptSearchRange = {
  start: number;
  end: number;
};

type TranscriptSearchResult = {
  segmentIndex: number;
  ranges: TranscriptSearchRange[];
};

type TranscriptRenderMode = 'disclosure' | 'sidebar';

function timestamp(seconds: number) {
  const safe = Math.max(0, Math.floor(seconds));
  return `${Math.floor(safe / 60)}:${String(safe % 60).padStart(2, '0')}`;
}

function transcriptLanguageLabel(language: string) {
  const normalized = language.toLowerCase();
  if (normalized.startsWith('vi')) return 'Tiếng Việt';
  if (normalized.startsWith('en')) return 'English';
  if (normalized === 'und' || normalized === 'auto') return 'Chưa xác định';
  return language.toUpperCase();
}

function findTranscriptSearchResults(transcript: LearnerTranscriptDto, rawQuery: string): TranscriptSearchResult[] {
  const query = rawQuery.trim().toLocaleLowerCase();
  if (!query) return [];

  const searchableSegments = transcript.segments?.length
    ? transcript.segments.map((segment, index) => ({ segmentIndex: index, text: segment.text }))
    : transcript.fullText.trim()
      ? [{ segmentIndex: -1, text: transcript.fullText }]
      : [];
  const results: TranscriptSearchResult[] = [];

  for (const segment of searchableSegments) {
    const normalizedText = segment.text.toLocaleLowerCase();
    const ranges: TranscriptSearchRange[] = [];
    let offset = 0;

    while (offset <= normalizedText.length - query.length) {
      const start = normalizedText.indexOf(query, offset);
      if (start === -1) break;
      ranges.push({ start, end: start + query.length });
      offset = start + Math.max(query.length, 1);
    }

    if (ranges.length > 0) results.push({ segmentIndex: segment.segmentIndex, ranges });
  }

  return results;
}

function HighlightedTranscriptText({
  text,
  result,
  isCurrentResult,
}: {
  text: string;
  result?: TranscriptSearchResult;
  isCurrentResult: boolean;
}) {
  if (!result?.ranges.length) return <>{text}</>;

  const parts: React.ReactNode[] = [];
  let cursor = 0;

  for (const range of result.ranges) {
    if (range.start > cursor) parts.push(text.slice(cursor, range.start));
    parts.push(
      <mark
        key={`${range.start}-${range.end}`}
        className={
          isCurrentResult
            ? 'rounded-sm bg-amber-200 px-0.5 text-amber-950 ring-1 ring-amber-500/40'
            : 'rounded-sm bg-amber-100 px-0.5 text-amber-950'
        }
      >
        {text.slice(range.start, range.end)}
      </mark>,
    );
    cursor = range.end;
  }

  if (cursor < text.length) parts.push(text.slice(cursor));
  return <>{parts}</>;
}

function isVisibleForInteraction(element: HTMLElement | null): element is HTMLElement {
  if (!element || element.closest('[hidden]') || typeof window === 'undefined') return false;
  const style = window.getComputedStyle(element);
  return style.display !== 'none' && style.visibility !== 'hidden';
}

function scrollCueWithinList(container: HTMLDivElement | null, segmentIndex: number) {
  if (!isVisibleForInteraction(container)) return;
  const cue = container.querySelector<HTMLElement>(`[data-transcript-index="${segmentIndex}"]`);
  if (!cue) return;

  const containerRect = container.getBoundingClientRect();
  const cueRect = cue.getBoundingClientRect();
  const visibleTop = containerRect.top + container.clientTop;
  let targetTop = container.scrollTop;

  if (cueRect.top < visibleTop) {
    targetTop += cueRect.top - visibleTop;
  } else if (cueRect.bottom > containerRect.bottom) {
    targetTop += cueRect.bottom - containerRect.bottom;
  }

  if (targetTop === container.scrollTop) return;
  const behavior = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth';
  if (typeof container.scrollTo === 'function') container.scrollTo({ top: targetTop, behavior });
  else container.scrollTop = targetTop;
}

function TranscriptCueList({
  transcript,
  activeSegment,
  onSeekVideo,
  searchResults,
  activeSearchIndex,
  mode,
  autoFollow,
}: {
  transcript: LearnerTranscriptDto;
  activeSegment: number;
  onSeekVideo?: (seconds: number) => void;
  searchResults: TranscriptSearchResult[];
  activeSearchIndex: number;
  mode: TranscriptRenderMode;
  autoFollow: boolean;
}) {
  const listRef = useRef<HTMLDivElement>(null);
  const searchResultBySegment = new Map<number, { result: TranscriptSearchResult; resultIndex: number }>();
  searchResults.forEach((result, resultIndex) => {
    searchResultBySegment.set(result.segmentIndex, { result, resultIndex });
  });
  const activeSearchResult = searchResults[activeSearchIndex];

  useEffect(() => {
    if (autoFollow && mode === 'sidebar' && activeSegment >= 0) {
      scrollCueWithinList(listRef.current, activeSegment);
    }
  }, [activeSegment, autoFollow, mode]);

  useEffect(() => {
    if (mode !== 'sidebar' || !activeSearchResult) return;
    scrollCueWithinList(listRef.current, activeSearchResult.segmentIndex);
  }, [activeSearchResult, mode]);

  const segments = transcript.segments ?? [];
  const listClassName =
    mode === 'sidebar'
      ? 'max-h-[min(52dvh,480px)] min-h-0 overflow-y-auto overscroll-contain pr-1 [scrollbar-width:thin]'
      : '';

  if (segments.length === 0) {
    return (
      <div
        ref={listRef}
        className={listClassName}
        aria-label="Bản chép lời"
      >
        {transcript.fullText.trim() ? (
          <p data-transcript-index={-1} className="whitespace-pre-wrap leading-relaxed">
            <HighlightedTranscriptText
              text={transcript.fullText}
              result={searchResultBySegment.get(-1)?.result}
              isCurrentResult={searchResultBySegment.get(-1)?.resultIndex === activeSearchIndex}
            />
          </p>
        ) : (
          <p role="note" className="rounded-xl bg-slate-50 px-3 py-4 text-sm text-slate-600">
            Bản chép lời đã duyệt chưa có nội dung hiển thị.
          </p>
        )}
      </div>
    );
  }

  return (
    <div ref={listRef} className={listClassName}>
      <ol className={mode === 'disclosure' ? 'space-y-2' : 'space-y-1'} aria-label="Transcript theo thời gian">
        {segments.map((segment, index) => {
          const searchMatch = searchResultBySegment.get(index);
          const isActive = index === activeSegment;
          const isCurrentSearchResult = searchMatch?.resultIndex === activeSearchIndex;
          const sidebarClasses =
            index === activeSegment
              ? 'border-primary bg-primary/10 text-slate-900 ring-1 ring-primary/10'
              : 'border-transparent hover:bg-slate-50';

          return (
            <li
              key={`${segment.start}-${index}`}
              data-transcript-index={index}
              data-search-result-active={isCurrentSearchResult || undefined}
              aria-current={isActive ? 'time' : undefined}
              className={
                mode === 'disclosure'
                  ? isActive
                    ? 'rounded-lg bg-primary/10 p-2'
                    : 'p-2'
                  : `grid grid-cols-[3.25rem_minmax(0,1fr)] gap-x-3 rounded-xl border-l-2 px-3 py-2.5 text-sm leading-relaxed transition-colors ${sidebarClasses}`
              }
            >
              {onSeekVideo ? (
                <button
                  type="button"
                  onClick={() => onSeekVideo(segment.start)}
                  aria-label={`Phát từ ${timestamp(segment.start)}`}
                  className={
                    mode === 'disclosure'
                      ? 'mr-2 rounded px-1 font-mono text-xs text-primary underline-offset-2 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring'
                      : 'self-start rounded px-0.5 font-mono text-xs font-semibold tabular-nums text-primary underline-offset-2 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring'
                  }
                >
                  {timestamp(segment.start)}
                </button>
              ) : (
                <span
                  className={
                    mode === 'disclosure'
                      ? 'mr-2 font-mono text-xs text-slate-500'
                      : 'self-start font-mono text-xs font-semibold tabular-nums text-primary'
                  }
                >
                  {timestamp(segment.start)}
                </span>
              )}
              <span className={mode === 'disclosure' ? undefined : 'min-w-0'}>
                <HighlightedTranscriptText
                  text={segment.text}
                  result={searchMatch?.result}
                  isCurrentResult={isCurrentSearchResult}
                />
              </span>
            </li>
          );
        })}
      </ol>
    </div>
  );
}

function TranscriptSearchInput({
  inputRef,
  value,
  onChange,
}: {
  inputRef: RefObject<HTMLInputElement | null>;
  value: string;
  onChange: (value: string) => void;
}) {
  const inputId = useId();

  return (
    <div className="flex min-w-0 items-center gap-2 rounded-xl border border-slate-200 bg-white/85 px-3 focus-within:border-primary/40 focus-within:ring-4 focus-within:ring-primary/10">
      <label htmlFor={inputId} className="sr-only">
        Tìm kiếm trong bản chép lời
      </label>
      <Search aria-hidden="true" className="size-4 shrink-0 text-slate-500" />
      <Input
        ref={inputRef}
        id={inputId}
        type="search"
        aria-label="Tìm kiếm trong bản chép lời"
        placeholder="Tìm kiếm trong bản chép lời..."
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className="h-10 min-w-0 flex-1 rounded-none border-0 bg-transparent px-0 py-0 text-sm shadow-none focus-visible:ring-0 focus-visible:ring-offset-0"
      />
      <kbd className="shrink-0 rounded-md bg-slate-100 px-2 py-1 text-[10px] font-semibold text-slate-600">
        Ctrl + F
      </kbd>
    </div>
  );
}

function TranscriptLanguagePicker({
  transcripts,
  selectedLanguage,
  onValueChange,
}: {
  transcripts: LearnerTranscriptDto[];
  selectedLanguage: string;
  onValueChange: (language: string) => void;
}) {
  if (transcripts.length <= 1) return null;

  return (
    <label className="flex flex-wrap items-center gap-2 text-xs font-semibold text-slate-600">
      Ngôn ngữ phụ đề
      <SoftSelect
        aria-label="Ngôn ngữ phụ đề"
        size="sm"
        className="min-w-40"
        value={selectedLanguage}
        onValueChange={onValueChange}
        options={transcripts.map((item) => ({
          value: item.language,
          label: `${transcriptLanguageLabel(item.language)}${item.contentKind === 'TRANSLATED_TRANSCRIPT' ? ' · Bản dịch' : ''}`,
        }))}
      />
    </label>
  );
}

function TranscriptControls({
  autoFollow,
  onToggleAutoFollow,
}: {
  autoFollow: boolean;
  onToggleAutoFollow: () => void;
}) {
  return (
    <div className="flex w-full min-w-0 items-center">
      <button
        type="button"
        role="switch"
        aria-label="Tự động cuộn theo video"
        aria-checked={autoFollow}
        onClick={onToggleAutoFollow}
        className="flex min-h-11 w-full min-w-0 flex-1 items-center gap-2 rounded-xl border border-slate-200/80 bg-white/70 px-3 text-left text-xs font-semibold text-slate-800 transition-colors hover:bg-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        <CircleDot aria-hidden="true" className="size-4 shrink-0 text-primary" />
        <span className="min-w-0 flex-1 truncate">Tự động cuộn theo video</span>
        <span
          aria-hidden="true"
          className={`flex h-6 w-11 shrink-0 items-center rounded-full p-0.5 transition-colors ${autoFollow ? 'bg-primary' : 'bg-slate-300'}`}
        >
          <span
            className={`size-5 rounded-full bg-white shadow-sm transition-transform ${autoFollow ? 'translate-x-5' : 'translate-x-0'}`}
          />
        </span>
      </button>
    </div>
  );
}

function TranscriptSearchNavigation({
  query,
  resultCount,
  activeIndex,
  onPrevious,
  onNext,
}: {
  query: string;
  resultCount: number;
  activeIndex: number;
  onPrevious: () => void;
  onNext: () => void;
}) {
  const resultLabel =
    query.trim() && resultCount > 0
      ? `${activeIndex + 1} / ${resultCount} kết quả`
      : query.trim()
        ? '0 kết quả'
        : '0 kết quả';

  return (
    <div className="flex items-center justify-between gap-3 border-t border-slate-100 pt-2">
      <div className="flex items-center gap-1">
        <IconButton
          type="button"
          variant="outline"
          size="icon-sm"
          aria-label="Kết quả trước"
          disabled={resultCount === 0}
          onClick={onPrevious}
          className="border-slate-200 bg-white/80 text-slate-700 shadow-none"
        >
          <ChevronUp aria-hidden="true" />
        </IconButton>
        <IconButton
          type="button"
          variant="outline"
          size="icon-sm"
          aria-label="Kết quả tiếp theo"
          disabled={resultCount === 0}
          onClick={onNext}
          className="border-slate-200 bg-white/80 text-slate-700 shadow-none"
        >
          <ChevronDown aria-hidden="true" />
        </IconButton>
      </div>
      <span aria-live="polite" aria-atomic="true" className="text-xs font-semibold tabular-nums text-slate-500">
        {resultLabel}
      </span>
    </div>
  );
}

export function LearnerTranscriptPanel({
  lessonId,
  lessonVersionId,
  currentTimeSec,
  onTranscriptChange,
  onSeekVideo,
  variant = 'disclosure',
}: {
  lessonId: string;
  lessonVersionId?: string;
  currentTimeSec?: number;
  onTranscriptChange?: (transcript: LearnerTranscriptDto | null) => void;
  onSeekVideo?: (seconds: number) => void;
  variant?: 'disclosure' | 'sidebar';
}) {
  const requestKey = `${lessonId}\u0000${lessonVersionId ?? ''}`;
  const [requestState, setRequestState] = useState<TranscriptRequestState>(() => ({
    requestKey,
    status: lessonVersionId ? 'loading' : 'idle',
    transcripts: [],
  }));
  const [selectedLanguage, setSelectedLanguage] = useState('');
  const [loadAttempt, setLoadAttempt] = useState(0);
  const [searchQuery, setSearchQuery] = useState('');
  const [activeSearchIndex, setActiveSearchIndex] = useState(0);
  const [autoFollow, setAutoFollow] = useState(true);
  const panelRef = useRef<HTMLDivElement>(null);
  const mainSearchInputRef = useRef<HTMLInputElement>(null);
  const isSidebar = variant === 'sidebar';

  useEffect(() => {
    if (!lessonVersionId) return;

    const currentLessonVersionId = lessonVersionId;
    let active = true;
    const cancel = scheduleTask(() => {
      if (!active) return;
      setSelectedLanguage('');
      setRequestState({ requestKey, status: 'loading', transcripts: [] });
      void getLearnerTranscriptsAction(lessonId, currentLessonVersionId)
        .then((result) => {
          if (!active) return;
          if (!result.success) {
            setRequestState({ requestKey, status: 'error', transcripts: [] });
            return;
          }
          const transcripts = result.data ?? [];
          const preferred =
            transcripts.find((transcript) => transcript.language.toLowerCase().startsWith('vi')) ??
            transcripts[0];
          setSelectedLanguage(preferred?.language ?? '');
          setRequestState({ requestKey, status: 'success', transcripts });
        })
        .catch(() => {
          if (active) setRequestState({ requestKey, status: 'error', transcripts: [] });
        });
    });

    return () => {
      active = false;
      cancel();
    };
  }, [lessonId, lessonVersionId, loadAttempt, requestKey]);

  useEffect(() => {
    const cancel = scheduleTask(() => {
      setSearchQuery('');
      setActiveSearchIndex(0);
      setAutoFollow(true);
    });
    return cancel;
  }, [requestKey]);

  const currentRequestState: TranscriptRequestState =
    requestState.requestKey === requestKey
      ? requestState
      : {
          requestKey,
          status: lessonVersionId ? 'loading' : 'idle',
          transcripts: [],
        };
  const transcripts = currentRequestState.transcripts;
  const preferredTranscript =
    transcripts.find((transcript) => transcript.language.toLowerCase().startsWith('vi')) ?? transcripts[0];
  const transcript =
    transcripts.find((item) => item.language === selectedLanguage) ?? preferredTranscript ?? null;
  const effectiveLanguage = transcript?.language ?? '';
  const loadError = currentRequestState.status === 'error';
  const loading = currentRequestState.status === 'loading';
  const isEmpty = !loading && !loadError && !transcript;
  const activeSegment =
    transcript && currentTimeSec !== undefined
      ? transcript.segments?.findIndex(
          (segment) => currentTimeSec >= segment.start && currentTimeSec < segment.end,
        ) ?? -1
      : -1;
  const searchResults = useMemo(
    () => (transcript ? findTranscriptSearchResults(transcript, searchQuery) : []),
    [searchQuery, transcript],
  );
  const safeActiveSearchIndex =
    searchResults.length > 0 ? activeSearchIndex % searchResults.length : 0;

  useEffect(() => {
    onTranscriptChange?.(transcript);
  }, [onTranscriptChange, transcript]);

  useEffect(() => {
    if (!isSidebar) return;

    const onFindShortcut = (event: KeyboardEvent) => {
      if (
        event.defaultPrevented ||
        event.altKey ||
        event.shiftKey ||
        !(event.ctrlKey || event.metaKey) ||
        event.key.toLowerCase() !== 'f'
      ) {
        return;
      }

      const eventTarget = event.target instanceof HTMLElement ? event.target : null;
      const activeElement = document.activeElement instanceof HTMLElement ? document.activeElement : null;
      const isEditable = (element: HTMLElement | null) =>
        Boolean(
          element &&
            (element.isContentEditable ||
              element.matches('input, textarea, select, [role="textbox"]')),
        );
      if (isEditable(eventTarget) || isEditable(activeElement)) return;

      const input = mainSearchInputRef.current;
      const visibleTarget = panelRef.current;
      if (!input || !isVisibleForInteraction(visibleTarget)) return;

      event.preventDefault();
      input.focus();
      input.select();
    };

    window.addEventListener('keydown', onFindShortcut);
    return () => window.removeEventListener('keydown', onFindShortcut);
  }, [isSidebar]);

  const retry = () => {
    if (!lessonVersionId) return;
    setSelectedLanguage('');
    setRequestState({ requestKey, status: 'loading', transcripts: [] });
    setLoadAttempt((attempt) => attempt + 1);
  };

  const selectSearchResult = (direction: 1 | -1) => {
    if (searchResults.length === 0) return;
    setActiveSearchIndex(
      (current) => (current + direction + searchResults.length) % searchResults.length,
    );
  };

  if (!isSidebar) {
    if (!lessonVersionId || (currentRequestState.status === 'success' && transcripts.length === 0)) {
      return null;
    }

    return (
      <details className="rounded-2xl border border-slate-200 bg-white shadow-sm">
        <summary className="flex cursor-pointer list-none items-center gap-2 px-5 py-4 font-semibold text-slate-800">
          <FileText aria-hidden="true" className="size-4 text-primary" />
          Phụ đề và bản chép lời đã duyệt
          {loading && <Loader2 className="ml-auto size-4 animate-spin" aria-label="Đang tải transcript" />}
        </summary>
        {!loading && loadError && (
          <div
            role="alert"
            className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 px-5 py-4 text-sm text-rose-700"
          >
            <span>Không tải được phụ đề. Thử lại để kiểm tra kết nối.</span>
            <button
              type="button"
              onClick={retry}
              className="rounded-lg border border-rose-200 bg-white px-3 py-2 font-semibold text-rose-700 hover:bg-rose-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              Thử lại
            </button>
          </div>
        )}
        {!loading && transcript && (
          <div className="border-t border-slate-100 px-5 py-4 text-sm leading-relaxed text-slate-700">
            <TranscriptLanguagePicker
              transcripts={transcripts}
              selectedLanguage={effectiveLanguage}
              onValueChange={setSelectedLanguage}
            />
            {['und', 'auto'].includes(transcript.language.toLowerCase()) && (
              <p role="note" className="mb-3 text-xs text-slate-500">
                Transcript đã duyệt này chưa có nhãn ngôn ngữ; hiện chưa có bản dịch riêng để chọn.
              </p>
            )}
            <TranscriptCueList
              transcript={transcript}
              activeSegment={activeSegment}
              onSeekVideo={onSeekVideo}
              searchResults={[]}
              activeSearchIndex={0}
              mode="disclosure"
              autoFollow={false}
            />
          </div>
        )}
      </details>
    );
  }

  return (
    <div ref={panelRef} className="space-y-3">
      {loading && (
        <p role="status" className="flex items-center gap-2 py-3 text-sm text-slate-600">
          <Loader2 aria-hidden="true" className="size-4 animate-spin text-primary" />
          Đang tải phụ đề đã duyệt...
        </p>
      )}
      {!loading && loadError && (
        <div role="alert" className="flex flex-wrap items-center justify-between gap-3 text-sm text-rose-700">
          <span>Không tải được phụ đề. Thử lại để kiểm tra kết nối.</span>
          <button
            type="button"
            onClick={retry}
            className="rounded-lg border border-rose-200 bg-white px-3 py-2 font-semibold text-rose-700 hover:bg-rose-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            Thử lại
          </button>
        </div>
      )}
      {isEmpty && (
        <p role="note" className="rounded-xl bg-slate-50 px-3 py-4 text-sm text-slate-600">
          Chưa có bản chép lời được duyệt cho bài học này.
        </p>
      )}
      {!loading && !loadError && transcript && (
        <>
          <TranscriptSearchInput
            inputRef={mainSearchInputRef}
            value={searchQuery}
            onChange={(value) => {
              setSearchQuery(value);
              setActiveSearchIndex(0);
            }}
          />
          <TranscriptLanguagePicker
            transcripts={transcripts}
            selectedLanguage={effectiveLanguage}
            onValueChange={setSelectedLanguage}
          />
          <TranscriptControls
            autoFollow={autoFollow}
            onToggleAutoFollow={() => setAutoFollow((value) => !value)}
          />
          {['und', 'auto'].includes(transcript.language.toLowerCase()) && (
            <p role="note" className="text-xs text-slate-500">
              Transcript đã duyệt này chưa có nhãn ngôn ngữ; hiện chưa có bản dịch riêng để chọn.
            </p>
          )}
          <TranscriptCueList
            transcript={transcript}
            activeSegment={activeSegment}
            onSeekVideo={onSeekVideo}
            searchResults={searchResults}
            activeSearchIndex={safeActiveSearchIndex}
            mode="sidebar"
            autoFollow={autoFollow}
          />
          <TranscriptSearchNavigation
            query={searchQuery}
            resultCount={searchResults.length}
            activeIndex={safeActiveSearchIndex}
            onPrevious={() => selectSearchResult(-1)}
            onNext={() => selectSearchResult(1)}
          />
        </>
      )}

    </div>
  );
}