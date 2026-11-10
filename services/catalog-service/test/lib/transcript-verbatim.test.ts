import { describe, it, expect } from 'vitest';
import {
  pickBestVerbatimTranscript,
  pickBestTranscript,
  type TranscriptCandidate,
} from '../../src/lib/transcript-context.js';

describe('Media & Transcript Contracts (P2-09)', () => {
  it('should exclude AUTO_CONTEXT from learner verbatim captions', () => {
    const candidates: TranscriptCandidate[] = [
      {
        id: 'trans-auto',
        sourceType: 'AUTO_CONTEXT',
        contentKind: 'AI_CONTEXT',
        status: 'READY',
        fullText: 'AI summary and keyword expansions for internal chatbot.',
        updatedAt: new Date('2026-08-19T10:00:00Z'),
      },
    ];

    const learnerTranscript = pickBestVerbatimTranscript(candidates);
    expect(learnerTranscript).toBeUndefined();

    // Legacy context rows are neither learner-facing nor selectable as a transcript.
    const internalTranscript = pickBestTranscript(candidates);
    expect(internalTranscript).toBeUndefined();
  });

  it('should select highest priority approved verbatim transcript for learner captions', () => {
    const candidates: TranscriptCandidate[] = [
      {
        id: 'trans-stt',
        sourceType: 'AUTO_STT',
        contentKind: 'VERBATIM_TRANSCRIPT',
        status: 'READY',
        reviewStatus: 'PENDING',
        fullText: 'Speech-to-text generated verbatim text.',
        updatedAt: new Date('2026-08-19T08:00:00Z'),
      },
      {
        id: 'trans-manual',
        sourceType: 'MANUAL',
        contentKind: 'VERBATIM_TRANSCRIPT',
        status: 'READY',
        reviewStatus: 'APPROVED',
        fullText: 'Instructor reviewed manual transcript.',
        updatedAt: new Date('2026-08-19T09:00:00Z'),
      },
      {
        id: 'trans-auto',
        sourceType: 'AUTO_CONTEXT',
        contentKind: 'AI_CONTEXT',
        status: 'READY',
        reviewStatus: 'NOT_REQUIRED',
        fullText: 'Keyword expansion context.',
        updatedAt: new Date('2026-08-19T10:00:00Z'),
      },
    ];

    const selected = pickBestVerbatimTranscript(candidates);
    expect(selected?.id).toBe('trans-manual'); // MANUAL has higher priority than AUTO_STT
  });

  it('should not expose an unreviewed verbatim transcript to learners', () => {
    const selected = pickBestVerbatimTranscript([{
      id: 'pending-manual', sourceType: 'MANUAL', contentKind: 'VERBATIM_TRANSCRIPT',
      status: 'READY', reviewStatus: 'PENDING', fullText: 'Not reviewed yet.',
    }]);
    expect(selected).toBeUndefined();
  });
});
