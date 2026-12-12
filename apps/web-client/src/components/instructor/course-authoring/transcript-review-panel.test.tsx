import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { CreatorTranscriptArtifact, CreatorTranscriptList } from '@lms/types';

const state = vi.hoisted(() => ({ index: 0, values: [] as unknown[] }));
vi.mock('react', async importOriginal => ({
  ...await importOriginal<typeof import('react')>(),
  useState: (initial: unknown) => {
    const index = state.index++;
    return [index < state.values.length ? state.values[index] : initial, () => undefined];
  },
}));
vi.mock('@/app/actions/instructor/transcription', () => ({
  createTranscriptionJob: vi.fn(), getTranscriptionCapability: vi.fn(), listCreatorTranscripts: vi.fn(), mutateCreatorTranscript: vi.fn(),
}));
vi.mock('@/app/actions/instructor/transcript', () => ({ createManualTranscriptAction: vi.fn() }));
vi.mock('@/app/actions/learning', () => ({ getMediaDeliveryAction: vi.fn() }));
vi.mock('@/components/ui/soft-select', () => ({ SoftSelect: ({ value }: { value: string }) => <input aria-label="Current transcript" value={value} readOnly /> }));
vi.mock('@/components/ui/button', () => ({ Button: ({ children }: { children: React.ReactNode }) => <button>{children}</button> }));

import { TranscriptReviewPanel } from './transcript-review-panel';

const draft: CreatorTranscriptArtifact = {
  id: 'new-draft', language: 'en', sourceType: 'AUTO_STT', provider: 'gemini', model: 'gemini-3.5-flash-lite',
  status: 'READY', reviewStatus: 'PENDING', fullText: 'Hello. Next.',
  segments: [{ start: 1, end: 2, text: 'Hello.' }, { start: 4, end: 5, text: 'Next.' }],
  durationSec: 10, parentTranscriptId: 'published-source', mediaAssetId: 'video', selected: false, stale: false,
  createdAt: '2026-12-08T06:00:00Z',
};
const data: CreatorTranscriptList = { revision: 1, transcripts: [draft], job: {
  id: 'job', status: 'COMPLETED', phase: 'COMPLETED', errorCode: null, transcriptId: draft.id, createdAt: draft.createdAt,
} };
beforeEach(() => { state.index = 0; state.values = []; });

function render(list: CreatorTranscriptList, id = '', dirty = false) {
  state.values = [null, list, id, dirty ? [{ start: 1, end: 2, text: 'Unsaved edit.' }] : [], '', dirty];
  return renderToStaticMarkup(<TranscriptReviewPanel courseId="course" lessonId="lesson" mediaAssetId="video" draftRevision={1} onRevisionChange={() => undefined} />);
}

describe('Transcript result visibility', () => {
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
});
