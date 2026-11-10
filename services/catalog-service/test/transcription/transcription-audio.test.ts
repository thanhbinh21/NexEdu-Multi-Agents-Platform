import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { mkdtemp, rm, stat, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { extractTranscriptionAudio, probeTranscriptionTools } from '../../src/modules/transcription/transcription-audio.js';
const run = promisify(execFile);
describe('Bounded local audio extraction with installed development tools', () => {
  let directory: string;
  beforeAll(async () => { directory = await mkdtemp(join(tmpdir(), 'nexedu-audio-test-')); });
  afterAll(async () => { if (directory) await rm(directory, { recursive: true, force: true }); });
  it('extracts a real uploaded-format video into a bounded FLAC', async () => {
    expect(await probeTranscriptionTools()).toBe(true);
    const target = join(directory, 'audio.flac');
    const duration = await extractTranscriptionAudio(resolve('../../tests/fixtures/media/http-request-narrated.mp4'), target, AbortSignal.timeout(30_000));
    expect(duration).toBeGreaterThan(5); expect(duration).toBeLessThan(6); expect((await stat(target)).size).toBeGreaterThan(100);
  });
  it('rejects an upload without an audio track', async () => {
    const source = join(directory, 'silent.mp4');
    await run('ffmpeg', ['-nostdin', '-loglevel', 'error', '-f', 'lavfi', '-i', 'color=size=16x16:rate=1', '-t', '1', '-an', source], { windowsHide: true });
    await expect(extractTranscriptionAudio(source, join(directory, 'missing.flac'), AbortSignal.timeout(30_000))).rejects.toThrow('NO_AUDIO_TRACK');
  });
  it('rejects a video above 30 minutes before transcription', async () => {
    const source = join(directory, 'too-long.mp4');
    await run('ffmpeg', ['-nostdin', '-loglevel', 'error', '-f', 'lavfi', '-i', 'color=size=16x16:rate=1', '-t', '1801', '-an', source], { windowsHide: true });
    await expect(extractTranscriptionAudio(source, join(directory, 'long.flac'), AbortSignal.timeout(30_000))).rejects.toThrow('VIDEO_TOO_LONG');
  });
  it('rejects a playlist instead of resolving external media references', async () => {
    const source = join(directory, 'playlist.m3u8');
    await writeFile(source, '#EXTM3U\n#EXT-X-TARGETDURATION:10\n#EXTINF:10,\nhttp://127.0.0.1:1/private\n#EXT-X-ENDLIST\n');
    await expect(extractTranscriptionAudio(source, join(directory, 'playlist.flac'), AbortSignal.timeout(10_000))).rejects.toThrow();
  });
});
