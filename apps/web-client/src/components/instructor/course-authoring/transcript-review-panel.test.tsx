import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { MuxPlayerRefAttributes } from '@mux/mux-player-react';
import type { CreatorTranscriptArtifact, CreatorTranscriptList } from '@lms/types';

const state = vi.hoisted(() => ({ index: 0, values: [] as unknown[], effects: [] as Array<() => unknown>, captureEffects: false }));
const transcriptionActions = vi.hoisted(() => ({
  createTranscriptionJob: vi.fn(),
  getTranscriptionCapability: vi.fn(),
  listCreatorTranscripts: vi.fn(),
  mutateCreatorTranscript: vi.fn(),
}));
vi.mock('react', async importOriginal => ({
  ...await importOriginal<typeof import('react')>(),
  useState: (initial: unknown) => {
    const index = state.index++;
    return [index < state.values.length ? state.values[index] : initial, () => undefined];
  },
  useEffect: (effect: () => unknown) => {
    if (state.captureEffects) state.effects.push(effect);
  },
}));
vi.mock('@/app/actions/instructor/transcription', () => transcriptionActions);
vi.mock('@/lib/schedule-task', () => ({ scheduleTask: (task: () => void) => { task(); return () => undefined; } }));
vi.mock('@/app/actions/instructor/transcript', () => ({ createManualTranscriptAction: vi.fn() }));
vi.mock('@/app/actions/learning', () => ({ getMediaDeliveryAction: vi.fn() }));
vi.mock('@/components/ui/soft-select', () => ({ SoftSelect: ({ value }: { value: string }) => <input aria-label="Current transcript" value={value} readOnly /> }));
vi.mock('@/components/ui/button', () => ({ Button: ({ children }: { children: React.ReactNode }) => <button>{children}</button> }));

import { seekAndPlayTranscriptSegment, TranscriptReviewPanel } from './transcript-review-panel';

const draft: CreatorTranscriptArtifact = {
  id: 'new-draft', language: 'en', sourceType: 'AUTO_STT', provider: 'cloudflare', model: '@cf/openai/whisper-large-v3-turbo',
  status: 'READY', reviewStatus: 'PENDING', fullText: 'Hello. Next.',
  segments: [{ start: 1, end: 2, text: 'Hello.' }, { start: 4, end: 5, text: 'Next.' }],
  durationSec: 10, parentTranscriptId: 'published-source', mediaAssetId: 'video', selected: false, stale: false,
  createdAt: '2026-12-08T06:00:00Z',
};
const data: CreatorTranscriptList = { revision: 1, transcripts: [draft], job: {
  id: 'job', status: 'COMPLETED', phase: 'COMPLETED', errorCode: null, transcriptId: draft.id, createdAt: draft.createdAt,
} };
beforeEach(() => { state.index = 0; state.values = []; state.effects = []; state.captureEffects = false; });

function render(list: CreatorTranscriptList, id = '', dirty = false) {
  state.values = [null, list, id, dirty ? [{ start: 1, end: 2, text: 'Unsaved edit.' }] : [], '', dirty];
  return renderToStaticMarkup(<TranscriptReviewPanel courseId="course" lessonId="lesson" mediaAssetId="video" draftRevision={1} onRevisionChange={() => undefined} />);
}

describe('Transcript result visibility', () => {
  it('explains the extracted audio limit only on failure and keeps manual entry available', () => {
    state.values = [{ enabled: true, mode: 'cloudflare', provider: 'cloudflare', actorDailySeconds: 3600, projectDailySeconds: 7200 },
      { ...data, transcripts: [], job: { ...data.job, status: 'FAILED', phase: 'FAILED', errorCode: 'AUDIO_TOO_LARGE' } }];
    const html = renderToStaticMarkup(<TranscriptReviewPanel courseId="course" lessonId="lesson" mediaAssetId="video" draftRevision={1} onRevisionChange={() => undefined} />);
    expect(html).not.toContain('Tối đa 30 phút/video');
    expect(html).toContain('role="alert"');
    expect(html).toContain('Phần âm thanh tách từ video quá lớn');
    expect(html).toContain('Nhập transcript thủ công');
    expect(html).not.toContain('25 MB');
  });

  it.each(['PROVIDER_HTTP_429', 'DAILY_AUDIO_QUOTA_EXCEEDED'])('keeps manual entry available on %s', errorCode => {
    const html = render({ ...data, transcripts: [], job: { ...data.job!, status: 'FAILED', phase: 'FAILED', errorCode, transcriptId: null } });
    expect(html).toContain('Hãy thử lại sau hoặc nhập transcript thủ công.');
    expect(html).toContain('Nhập transcript thủ công');
    expect(html).not.toContain(errorCode);
  });

  it('uses authorized playback instead of the blocked raw video content route', () => {
    const html = render(data);
    expect(html).not.toContain('/api/media/video/content');
    expect(html).toContain('Đang xác nhận quyền phát video');
  });
  it('opens completed caption output even when the viewer has no selected artifact yet', () => {
    const html = render(data);
    expect(html).toContain('Đoạn 1');
    expect(html).toContain('Đoạn 2');
    expect(html).toContain('Hello.');
    expect(html).toContain('value="new-draft"');
    expect(html).toContain('Duyệt cho học viên');
  });

  it('preserves unsaved edits when refreshed results arrive', () => {
    const html = render(data, draft.id, true);
    expect(html).toContain('Unsaved edit.');
    expect(html).not.toContain('Đoạn 2');
  });
  it('labels translated output and preserves its timestamp review controls', () => {
    const translated = { ...draft, contentKind: 'TRANSLATED_TRANSCRIPT', sourceLanguage: 'en', language: 'vi' };
    const html = render({ ...data, transcripts: [translated] });
    expect(html).toContain('Bản dịch tiếng Anh → tiếng Việt');
    expect(html).toContain('Đoạn 1');
    expect(html).toContain('Duyệt cho học viên');
  });

  it('restores an approved saved transcript on reopened draft', () => {
    const approved = { ...draft, id: 'approved-1', reviewStatus: 'APPROVED' as const, selected: true };
    const html = render({ revision: 3, transcripts: [approved], job: null }, 'approved-1');
    expect(html).toContain('Nghe 0:01');
    expect(html).toContain('Nghe 0:04');
    expect(html).toContain('value="approved-1"');
    expect(html).toContain('Đang xác nhận quyền phát video');
  });
});

describe('Transcript segment audio playback', () => {
  it('seeks to segment timestamp and plays when the player is ready', async () => {
    const play = vi.fn().mockResolvedValue(undefined);
    const player = { currentTime: 0, duration: 12, readyState: 4, play } as unknown as MuxPlayerRefAttributes;

    const result = await seekAndPlayTranscriptSegment(player, 4.25);

    expect(result).toEqual({ ok: true });
    expect(player.currentTime).toBe(4.25);
    expect(play).toHaveBeenCalledTimes(1);
  });

  it('clamps start time within media bounds and waits for metadata when readyState is 0', async () => {
    const play = vi.fn().mockResolvedValue(undefined);
    let metadataHandler: (() => void) | undefined;
    const player = {
      currentTime: 0,
      duration: 10,
      readyState: 0,
      play,
      addEventListener: (_event: string, handler: () => void) => { metadataHandler = handler; },
      removeEventListener: vi.fn(),
    } as unknown as MuxPlayerRefAttributes;

    const pending = seekAndPlayTranscriptSegment(player, 15);
    expect(player.currentTime).toBe(9.95);
    metadataHandler?.();

    const result = await pending;
    expect(result).toEqual({ ok: true });
    expect(play).toHaveBeenCalledTimes(1);
  });

  it('treats AbortError from rapid segment switching as non-fatal', async () => {
    const abortError = Object.assign(new Error('interrupted'), { name: 'AbortError' });
    const player = {
      currentTime: 0,
      duration: 10,
      readyState: 4,
      play: vi.fn().mockRejectedValue(abortError),
    } as unknown as MuxPlayerRefAttributes;

    await expect(seekAndPlayTranscriptSegment(player, 1)).resolves.toEqual({ ok: true });
  });

  it('returns NOT_READY when ref lacks play() (e.g. unforwarded dynamic ref) and PLAYBACK_FAILED on media error', async () => {
    await expect(seekAndPlayTranscriptSegment(null, 1)).resolves.toEqual({ ok: false, reason: 'NOT_READY' });
    await expect(seekAndPlayTranscriptSegment({ retry: vi.fn() } as unknown as MuxPlayerRefAttributes, 1))
      .resolves.toEqual({ ok: false, reason: 'NOT_READY' });

    const blocked = {
      currentTime: 0,
      duration: 10,
      readyState: 4,
      play: vi.fn().mockRejectedValue(new Error('NotAllowedError')),
    } as unknown as MuxPlayerRefAttributes;
    await expect(seekAndPlayTranscriptSegment(blocked, 2)).resolves.toEqual({ ok: false, reason: 'PLAYBACK_FAILED' });
  });
});

describe('Transcript revision sync', () => {
  it('syncs a newer revision from listCreatorTranscripts via onRevisionChange', async () => {
    const onRevisionChange = vi.fn();
    transcriptionActions.listCreatorTranscripts.mockResolvedValue({ success: true, code: 200, data: { revision: 5, transcripts: [draft], job: null } });
    transcriptionActions.getTranscriptionCapability.mockResolvedValue({ success: true, code: 200, data: { enabled: false, mode: 'disabled' } });
    state.captureEffects = true;

    renderToStaticMarkup(<TranscriptReviewPanel courseId="course" lessonId="lesson" mediaAssetId="video" draftRevision={2} onRevisionChange={onRevisionChange} />);
    for (const effect of state.effects) effect();
    await new Promise((resolve) => setTimeout(resolve, 25));

    expect(onRevisionChange).toHaveBeenCalledWith(5);
  });
});
