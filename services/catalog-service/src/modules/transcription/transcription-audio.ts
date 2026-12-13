import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { stat } from 'node:fs/promises';
import { MAX_AUDIO_BYTES, MAX_VIDEO_SECONDS } from './transcription-contract.js';
const run = promisify(execFile);
// Uploaded media is decoded locally; it must never open network/playlist inputs.
const inputRestrictions = ['-protocol_whitelist', 'file,pipe', '-format_whitelist', 'mov,matroska,avi,mpeg,mpegts,ogg,flv'];
const tool = (name: 'ffmpeg' | 'ffprobe') => process.env[name === 'ffmpeg' ? 'COURSE_TRANSCRIPTION_FFMPEG_PATH' : 'COURSE_TRANSCRIPTION_FFPROBE_PATH'] || name;
let cached: { at: number; ready: boolean } | undefined;
export async function probeTranscriptionTools() {
  if (cached && Date.now() - cached.at < 30_000) return cached.ready;
  try {
    await Promise.all(['ffmpeg', 'ffprobe'].map(name => run(tool(name as 'ffmpeg' | 'ffprobe'), ['-version'], { timeout: 5000, windowsHide: true, maxBuffer: 100_000 })));
    cached = { at: Date.now(), ready: true };
  } catch { cached = { at: Date.now(), ready: false }; }
  return cached.ready;
}
export async function extractTranscriptionAudio(source: string, target: string, signal: AbortSignal) {
  const { stdout } = await run(tool('ffprobe'), ['-v', 'error', ...inputRestrictions, '-show_entries', 'format=duration:stream=codec_type', '-of', 'json', source], {
    timeout: 30_000, windowsHide: true, maxBuffer: 500_000, signal,
  });
  const probe = JSON.parse(stdout) as { format?: { duration?: string }; streams?: { codec_type: string }[] };
  const duration = Number(probe.format?.duration);
  if (!Number.isFinite(duration) || duration <= 0) throw new Error('INVALID_MEDIA_DURATION');
  if (duration > MAX_VIDEO_SECONDS) throw new Error('VIDEO_TOO_LONG');
  if (!probe.streams?.some(s => s.codec_type === 'audio')) throw new Error('NO_AUDIO_TRACK');
  await run(tool('ffmpeg'), ['-nostdin', '-hide_banner', '-loglevel', 'error', ...inputRestrictions, '-i', source, '-map', '0:a:0', '-vn', '-ac', '1', '-ar', '16000', '-c:a', 'flac', '-y', target], {
    timeout: 180_000, windowsHide: true, maxBuffer: 100_000, signal,
  });
  if ((await stat(target)).size > MAX_AUDIO_BYTES) throw new Error('AUDIO_TOO_LARGE');
  return duration;
}
