import { describe, expect, it, vi, afterEach } from 'vitest';
import { parseGeminiTranscript, parseGeminiTextTranscript, parseGeminiGenerateTranscript, transcribeGeminiCaptions, deleteGeminiFile, TranscriptionProviderError } from '../../src/transcription/transcription-provider.js';
import { GEMINI_TEXT_TRANSCRIPTION_MODEL } from '../../src/transcription/transcription-contract.js';
import { writeFile, unlink } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import { tmpdir } from 'node:os';
import path from 'node:path';
afterEach(() => vi.unstubAllGlobals());
describe('Verbatim Gemini transcription output', () => {
  it('reads REST model output text while excluding user input and thoughts', () => {
    expect(parseGeminiTextTranscript({ status: 'completed', steps: [
      { type: 'user_input', content: [{ type: 'text', text: 'Not a transcript' }] },
      { type: 'model_output', content: [{ type: 'thought', text: 'Private reasoning' }, { type: 'text', text: 'Xin ' }, { type: 'text', text: 'chào.' }] },
    ] })).toBe('Xin chào.');
  });
  it('reads legacy REST outputs without requiring SDK output_text', () => {
    expect(parseGeminiTextTranscript({ status: 'completed', outputs: [{ type: 'text', text: ' Transcript thuần. ' }] })).toBe('Transcript thuần.');
  });
  it('distinguishes empty text from unsupported output and logs only safe structure', () => {
    expect(() => parseGeminiTextTranscript({ status: 'completed', steps: [{ type: 'model_output', content: [{ type: 'text', text: '' }] }] })).toThrow('NO_TRANSCRIPT_TEXT');
    try {
      parseGeminiTextTranscript({ status: 'completed', steps: [{ type: 'user_input', content: [{ type: 'text', text: 'Do not log this input' }] }] });
      throw new Error('Expected provider error');
    } catch (error) {
      expect(error).toBeInstanceOf(TranscriptionProviderError);
      expect((error as TranscriptionProviderError).code).toBe('UNRECOGNIZED_PROVIDER_RESPONSE');
      expect((error as TranscriptionProviderError).diagnostics).toEqual({ hasSteps: true, stepCount: 1, modelOutputCount: 0,
        textBlockCount: 0, hasOutputs: false, legacyTextBlockCount: 0, sdkTextPresent: false,
        stepTypes: ['user_input'], contentTypes: ['text'], outputTokens: null, audioInputTokens: null });
    }
  });
  it('identifies the observed metadata-only completed response as empty provider output', () => {
    expect(() => parseGeminiTextTranscript({ status: 'completed', usage: {
      total_output_tokens: 0, input_tokens_by_modality: [{ modality: 'audio', tokens: 727 }],
    } })).toThrow('PROVIDER_EMPTY_OUTPUT');
  });
  it('accepts complete structured transcripts and rejects blocked, empty or truncated results', () => {
    const segments = [{ start: 0.25, end: 1.8, text: 'Xin chào.' }];
    const response = { candidates: [{ finishReason: 'STOP', content: { parts: [{ text: JSON.stringify({ segments }) }] } }] };
    expect(parseGeminiGenerateTranscript(response, 3)).toEqual({ fullText: 'Xin chào.', segments });
    expect(() => parseGeminiGenerateTranscript({ candidates: [{ ...response.candidates[0], finishReason: 'MAX_TOKENS' }] }, 3)).toThrow('PROVIDER_OUTPUT_INCOMPLETE');
    expect(() => parseGeminiGenerateTranscript({ promptFeedback: { blockReason: 'SAFETY' } }, 3)).toThrow('PROVIDER_BLOCKED');
    expect(() => parseGeminiGenerateTranscript({ candidates: [{ finishReason: 'STOP', content: { parts: [{ text: '{"segments":[]}' }] } }] }, 3)).toThrow('NO_SPEECH_DETECTED');
  });
  it('rejects invalid caption times without fabricating or repairing provider boundaries', () => {
    for (const segments of [
      [{ start: 2, end: 1, text: 'bad' }],
      [{ start: 0, end: 4, text: 'past duration' }],
      [{ start: 0, end: 2, text: 'first' }, { start: 1, end: 2.5, text: 'overlap' }],
    ]) {
      expect(() => parseGeminiGenerateTranscript({ candidates: [{ finishReason: 'STOP', content: { parts: [{ text: JSON.stringify({ segments }) }] } }] }, 3)).toThrow('INVALID_PROVIDER_TIMESTAMPS');
    }
  });
  it('requests structured captions from Flash-Lite and cleans uploaded audio', async () => {
    const file = path.join(tmpdir(), `nexedu-provider-${randomUUID()}.flac`);
    const fetch = vi.fn<typeof globalThis.fetch>()
      .mockResolvedValueOnce(new Response(null, { headers: { 'x-goog-upload-url': 'https://generativelanguage.googleapis.com/upload-test' } }))
      .mockResolvedValueOnce(Response.json({ file: { name: 'files/test_audio', uri: 'https://generativelanguage.googleapis.com/v1beta/files/test_audio' } }))
      .mockResolvedValueOnce(Response.json({ candidates: [{ finishReason: 'STOP', content: { parts: [{ text: '{"segments":[{"start":0.25,"end":1.8,"text":"Xin chào."}]}' }] } }] }))
      .mockResolvedValueOnce(new Response(null));
    vi.stubGlobal('fetch', fetch);
    const onUploaded = vi.fn(async () => {});
    try {
      await writeFile(file, 'fixture');
      expect(await transcribeGeminiCaptions({ file, duration: 3, language: 'vi', key: 'test-key', signal: AbortSignal.timeout(5000), onUploaded })).toEqual({ fullText: 'Xin chào.', segments: [{ start: 0.25, end: 1.8, text: 'Xin chào.' }] });
      expect(fetch.mock.calls[2][0]).toBe(`https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_TEXT_TRANSCRIPTION_MODEL}:generateContent`);
      const body = JSON.parse(fetch.mock.calls[2][1]?.body as string);
      expect(body.generationConfig.responseMimeType).toBe('application/json');
      expect(body.generationConfig.responseSchema.properties.segments.items.required).toEqual(['start', 'end', 'text']);
      expect(JSON.stringify(body)).not.toContain('timestamp_granularities');
      expect(onUploaded.mock.calls).toEqual([['files/test_audio'], [null]]);
      expect(fetch).toHaveBeenCalledTimes(4);
    } finally { await unlink(file).catch(() => {}); }
  });
  it('reads documented word_info annotations and keeps timing', () => {
    expect(parseGeminiTranscript({ status: 'completed', steps: [{ content: [{ annotations: [
      { type: 'word_info', text: 'React', start_offset: '0.100s', end_offset: '0.400s' },
      { type: 'word_info', text: 'hooks.', start_offset: '0.500s', end_offset: '0.900s' },
    ] }] }] }, 3)).toEqual([{ start: .1, end: .9, text: 'React hooks.' }]);
  });
  it('rejects untimed text rather than fabricating captions', () => {
    expect(() => parseGeminiTranscript({ status: 'completed', output_text: 'invented' }, 3)).toThrow('NO_SPEECH_OR_TIMESTAMPS');
  });
  it('accepts overlapping word spans inside one caption while preserving real boundaries', () => {
    expect(parseGeminiTranscript({ status: 'completed', steps: [{ content: [{ annotations: [
      { type: 'word_info', text: 'Xin', start_offset: '0.100s', end_offset: '0.400s' },
      { type: 'word_info', text: 'chào.', start_offset: '0.350s', end_offset: '0.900s' },
    ] }] }] }, 3)).toEqual([{ start: .1, end: .9, text: 'Xin chào.' }]);
  });
  it('does not delete arbitrary provider URLs during cleanup', async () => {
    const fetch = vi.fn(); vi.stubGlobal('fetch', fetch);
    expect(await deleteGeminiFile('https://example.org/secret', 'key')).toBe(false);
    expect(fetch).not.toHaveBeenCalled();
  });
});
