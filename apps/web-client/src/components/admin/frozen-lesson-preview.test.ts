import { describe, expect, it } from 'vitest';
import {
  approvedFrozenTranscripts,
  approvedTranscriptSegments,
  protectedMediaUrl,
  safeExternalVideoUrl,
} from './frozen-lesson-preview';

describe('frozen lesson preview contracts', () => {
  it('uses the authenticated media BFF for uploaded assets', () => {
    expect(protectedMediaUrl('asset-id')).toBe('/api/media/asset-id/content');
  });

  it('only allows HTTPS external video references', () => {
    expect(safeExternalVideoUrl('https://video.example/watch')).toBe('https://video.example/watch');
    expect(safeExternalVideoUrl('http://video.example/watch')).toBeNull();
    expect(safeExternalVideoUrl('not a URL')).toBeNull();
  });

  it('displays approved ready transcript snapshots and ignores malformed segments', () => {
    const ready = { id: 'approved', language: 'vi', status: 'READY', reviewStatus: 'APPROVED', fullText: 'snapshot text' };
    const unapproved = { id: 'pending', language: 'vi', status: 'READY', reviewStatus: 'PENDING' };
    expect(approvedFrozenTranscripts({ type: 'VIDEO', transcripts: [ready, unapproved] })).toEqual([ready]);
    expect(approvedTranscriptSegments([
      { start: 10, end: 12, text: 'Frozen caption' },
      { start: '10', end: 12, text: 'Malformed' },
      null,
    ])).toEqual([{ start: 10, end: 12, text: 'Frozen caption' }]);
  });
});
