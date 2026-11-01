import { describe, expect, it } from 'vitest';
import { GEMINI_TEXT_TRANSCRIPTION_MODEL, readTranscriptionConfig, segmentsSchema, selectDraftTranscripts, groupWords } from '../../src/transcription/transcription-contract.js';

describe('Creator transcription contracts', () => {
  it('fails closed without explicit free-tier qualification and a dedicated key', () => {
    expect(readTranscriptionConfig({ NODE_ENV: 'development', COURSE_TRANSCRIPTION_ENABLED: 'true' }).enabled).toBe(false);
    expect(readTranscriptionConfig({ NODE_ENV: 'production', COURSE_TRANSCRIPTION_MODE: 'mock', COURSE_TRANSCRIPTION_ENABLED: 'true' }).enabled).toBe(false);
  });
  it('allows an explicitly enabled unqualified Gemini test only in development with Free Tier and a key', () => {
    const testEnv = {
      NODE_ENV: 'development', COURSE_TRANSCRIPTION_ENABLED: 'true', COURSE_TRANSCRIPTION_MODE: 'gemini',
      COURSE_TRANSCRIPTION_QUALIFIED: 'false', COURSE_TRANSCRIPTION_FREE_TIER_CONFIRMED: 'true',
      COURSE_TRANSCRIPTION_GEMINI_API_KEY: 'test-key', COURSE_TRANSCRIPTION_UNQUALIFIED_TEST_ENABLED: 'true',
    };
    const config = readTranscriptionConfig(testEnv);
    expect(config.enabled).toBe(true);
    expect(config.model).toBe(GEMINI_TEXT_TRANSCRIPTION_MODEL);
    expect(config.unqualifiedTest).toBe(true);
    expect(readTranscriptionConfig({ ...testEnv, COURSE_TRANSCRIPTION_UNQUALIFIED_TEST_ENABLED: undefined }).enabled).toBe(false);
    expect(readTranscriptionConfig({ ...testEnv, NODE_ENV: 'production' }).enabled).toBe(false);
    expect(readTranscriptionConfig({ ...testEnv, COURSE_TRANSCRIPTION_UNQUALIFIED_TEST_ENABLED: 'false' }).enabled).toBe(false);
    expect(readTranscriptionConfig({ ...testEnv, COURSE_TRANSCRIPTION_FREE_TIER_CONFIRMED: 'false' }).enabled).toBe(false);
    expect(readTranscriptionConfig({ ...testEnv, COURSE_TRANSCRIPTION_GEMINI_API_KEY: '' }).enabled).toBe(false);
  });
  it('rejects inverted, overlapping and out-of-range segments', () => {
    expect(segmentsSchema(10).safeParse([{ start: 4, end: 3, text: 'bad' }]).success).toBe(false);
    expect(segmentsSchema(10).safeParse([{ start: 0, end: 4, text: 'a' }, { start: 3, end: 5, text: 'b' }]).success).toBe(false);
    expect(segmentsSchema(10).safeParse([{ start: 9, end: 11, text: 'bad' }]).success).toBe(false);
  });
  it('never falls back to manual when the explicitly selected AI draft is unapproved or stale', () => {
    const manual = { id: 'manual', language: 'vi', sourceType: 'MANUAL', status: 'READY', reviewStatus: 'APPROVED', contentKind: 'VERBATIM_TRANSCRIPT', fullText: 'old' };
    const ai = { ...manual, id: 'ai', sourceType: 'AUTO_STT', mediaAssetId: 'video-a', reviewStatus: 'PENDING' };
    const lesson = { mediaAssetId: 'video-a', transcriptSelections: { vi: 'ai' } };
    expect(selectDraftTranscripts(lesson, [manual, ai])).toEqual([]);
    expect(selectDraftTranscripts(lesson, [manual, { ...ai, reviewStatus: 'APPROVED' }])).toHaveLength(1);
    expect(selectDraftTranscripts({ ...lesson, mediaAssetId: 'video-b' }, [manual, { ...ai, reviewStatus: 'APPROVED' }])).toEqual([]);
    expect(selectDraftTranscripts({}, [manual])).toEqual([manual]);
    expect(selectDraftTranscripts({}, [{ ...ai, reviewStatus: 'APPROVED' }])).toEqual([]);
  });
  it('groups provider word timing without inventing caption timestamps', () => {
    const result = groupWords([{ start: 1, end: 1.4, text: 'Hello' }, { start: 1.5, end: 2, text: 'world.' }, { start: 4, end: 5, text: 'Next' }]);
    expect(result).toEqual([{ start: 1, end: 2, text: 'Hello world.' }, { start: 4, end: 5, text: 'Next' }]);
  });
});
