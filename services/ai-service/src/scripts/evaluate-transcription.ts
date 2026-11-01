import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { transcribeGemini, transcribeGroq, type Segment } from '../transcription/transcription-provider.js';

type Fixture = { id: string; file: string; group: 'vi' | 'en' | 'mixed' | 'noise' | 'silence' | 'long'; duration: number;
  reference: string; terms: string[]; tailTerms?: string[]; anchors: { word: string; start: number }[] };
const tokens = (value: string) => value.normalize('NFC').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim().split(/\s+/).filter(Boolean);
function wer(reference: string, actual: string) {
  const expected = tokens(reference), found = tokens(actual); let row = Array.from({ length: found.length + 1 }, (_, index) => index);
  for (let i = 1; i <= expected.length; i += 1) {
    const next = [i];
    for (let j = 1; j <= found.length; j += 1) next[j] = Math.min(next[j - 1] + 1, row[j] + 1, row[j - 1] + (expected[i - 1] === found[j - 1] ? 0 : 1));
    row = next;
  }
  return expected.length ? row[found.length] / expected.length : found.length ? 1 : 0;
}

const manifestFile = process.argv[2], provider = process.argv[3];
if (!manifestFile || !['gemini', 'groq'].includes(provider)) throw new Error('Usage: evaluate-transcription <fixture-manifest.json> <gemini|groq>');
if (process.env.AI_TRANSCRIPTION_FREE_TIER_CONFIRMED !== 'true') throw new Error('Explicit Free Tier confirmation required');
const key = process.env[provider === 'gemini' ? 'AI_TRANSCRIPTION_GEMINI_API_KEY' : 'AI_TRANSCRIPTION_GROQ_API_KEY'];
if (!key) throw new Error('Dedicated evaluation credential missing');
const fixtures = JSON.parse((await readFile(resolve(manifestFile), 'utf8')).replace(/^\uFEFF/, '')) as Fixture[];
const results: { id: string; group: string; duration: number; wer: number; termAccuracy: number; timestampP95Sec: number | null; tailPresent: boolean; pass: boolean; errorCode: string | null; latencyMs: number }[] = [];
for (const fixture of fixtures) {
  const started = Date.now(); let segments: Segment[] = [], code: string | null = null;
  try {
    segments = provider === 'gemini'
      ? await transcribeGemini({ audio: await readFile(resolve(fixture.file)), duration: fixture.duration,
        language: fixture.group === 'vi' ? 'vi' : fixture.group === 'en' ? 'en' : 'auto', key,
        signal: AbortSignal.timeout(600_000) })
      : await transcribeGroq(resolve(fixture.file), key, fixture.duration, AbortSignal.timeout(600_000));
  } catch (error) {
    code = error instanceof Error && /^[A-Z0-9_]+$/.test(error.message) ? error.message : 'EVALUATION_ERROR';
    if (fixture.group === 'silence' && code === 'NO_SPEECH_OR_TIMESTAMPS') code = null;
  }
  const text = segments.map(segment => segment.text).join(' '), normalized = tokens(text).join(' ');
  const termAccuracy = fixture.terms.length ? fixture.terms.filter(term => normalized.includes(tokens(term).join(' '))).length / fixture.terms.length : 1;
  const errors = fixture.anchors.map(anchor => {
    const match = segments.find(segment => tokens(segment.text)[0] === tokens(anchor.word)[0]);
    return match ? Math.abs(match.start - anchor.start) : Infinity;
  }).sort((a, b) => a - b);
  const p95 = errors.length ? errors[Math.min(errors.length - 1, Math.ceil(errors.length * .95) - 1)] : null;
  const tailPresent = (fixture.tailTerms || []).every(term => normalized.includes(tokens(term).join(' ')));
  const rate = wer(fixture.reference, text);
  const pass = !code && rate <= .2 && termAccuracy >= .85 && (fixture.group === 'silence' ? !text : p95 !== null && p95 <= 1) && tailPresent;
  results.push({ id: fixture.id, group: fixture.group, duration: fixture.duration, wer: rate, termAccuracy, timestampP95Sec: Number.isFinite(p95) ? p95 : null,
    tailPresent, pass, errorCode: code, latencyMs: Date.now() - started });
  console.log(JSON.stringify(results[results.length - 1]));
  if (code && /^PROVIDER_HTTP_(400|401|403|404|429)$/.test(code)) break;
}
const required = ['vi', 'en', 'mixed', 'noise', 'silence', 'long'];
const qualified = required.every(group => results.some(row => row.group === group && row.pass)) && results.length === fixtures.length
  && results.every(row => row.pass) && results.some(row => row.group === 'long' && row.duration >= 1740 && row.duration <= 1800);
console.log(JSON.stringify({ provider, qualified, requiredGroups: required, completedFixtures: results.length, fixtureCount: fixtures.length,
  evidence: 'technical/development fixtures; not human validation' }));
if (!qualified) process.exitCode = 1;
