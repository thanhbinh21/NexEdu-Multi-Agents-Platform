import { describe, expect, it } from 'vitest';
import { readTranscriptionConfig, segmentsSchema, selectDraftTranscripts, groupWords, createJobSchema } from '../../src/modules/transcription/transcription-contract.js';
import { pickBestVerbatimTranscript, pickBestCaptionTranscript } from '../../src/lib/transcript-context.js';

describe('Creator transcription contracts', () => {
  it('keeps transcription job creation development-only and disabled by default', () => {
    expect(readTranscriptionConfig({ NODE_ENV: 'development', COURSE_TRANSCRIPTION_ENABLED: 'true' }).enabled).toBe(false);
    expect(readTranscriptionConfig({ NODE_ENV: 'production', COURSE_TRANSCRIPTION_MODE: 'mock', COURSE_TRANSCRIPTION_ENABLED: 'true' }).enabled).toBe(false);
  });
  it('accepts configured Cloudflare transcription in development and production', () => {
    expect(readTranscriptionConfig({ NODE_ENV: 'development', COURSE_TRANSCRIPTION_ENABLED: 'true', COURSE_TRANSCRIPTION_MODE: 'cloudflare' }))
      .toMatchObject({ enabled: true, mode: 'cloudflare', provider: 'cloudflare' });
    expect(readTranscriptionConfig({ NODE_ENV: 'production', COURSE_TRANSCRIPTION_ENABLED: 'true', COURSE_TRANSCRIPTION_MODE: 'cloudflare' }))
      .toMatchObject({ enabled: true, mode: 'cloudflare', provider: 'cloudflare' });
  });
  it('accepts configured OpenAI-compatible transcription in development and production', () => {
    const testEnv = { NODE_ENV: 'development', COURSE_TRANSCRIPTION_ENABLED: 'true', COURSE_TRANSCRIPTION_MODE: 'openai-compatible' };
    const config = readTranscriptionConfig(testEnv);
    expect(config.enabled).toBe(true);
    expect(config.model).toBe('ai-service:transcription');
    expect(config.provider).toBe('groq');
    expect(config.mode).toBe('openai-compatible');
    expect(readTranscriptionConfig({ ...testEnv, NODE_ENV: 'production' }))
      .toMatchObject({ enabled: true, mode: 'openai-compatible', provider: 'groq' });
    expect(readTranscriptionConfig({ ...testEnv, COURSE_TRANSCRIPTION_ENABLED: 'false' }).enabled).toBe(false);
  });
  it('refuses mock transcription in production while retaining the development mock', () => {
    expect(readTranscriptionConfig({ NODE_ENV: 'development', COURSE_TRANSCRIPTION_ENABLED: 'true', COURSE_TRANSCRIPTION_MODE: 'mock' }))
      .toMatchObject({ enabled: true, mode: 'mock', provider: 'mock' });
    expect(readTranscriptionConfig({ NODE_ENV: 'production', COURSE_TRANSCRIPTION_ENABLED: 'true', COURSE_TRANSCRIPTION_MODE: 'mock' }))
      .toMatchObject({ enabled: false, mode: 'disabled', provider: 'disabled' });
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
  it('allows explicitly selected approved translations to publish without classifying them as verbatim', () => {
    const translation = { id: 'translated', language: 'vi', sourceType: 'AUTO_STT', contentKind: 'TRANSLATED_TRANSCRIPT',
      status: 'READY', reviewStatus: 'APPROVED', fullText: 'Xin chào.', mediaAssetId: 'video' };
    const lesson = { mediaAssetId: 'video', transcriptSelections: { vi: translation.id } };
    expect(selectDraftTranscripts(lesson, [translation])).toEqual([translation]);
    expect(selectDraftTranscripts(lesson, [{ ...translation, reviewStatus: 'PENDING' }])).toEqual([]);
    expect(pickBestVerbatimTranscript([translation])).toBeUndefined();
    expect(pickBestCaptionTranscript([translation])).toEqual(translation);
  });
  it('keeps legacy language hints compatible and validates a distinct target language', () => {
    const command = { commandId: '11111111-1111-4111-8111-111111111111', expectedRevision: 0, language: 'auto', providerConsent: true };
    expect(createJobSchema.parse(command)).not.toHaveProperty('targetLanguage');
    expect(createJobSchema.parse({ ...command, targetLanguage: 'vi' })).toMatchObject({ language: 'auto', targetLanguage: 'vi' });
    expect(createJobSchema.safeParse({ ...command, targetLanguage: 'auto' }).success).toBe(false);
  });
});
