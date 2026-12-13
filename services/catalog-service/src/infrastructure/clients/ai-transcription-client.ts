import { internalHeaders } from '@lms/nestjs-common';
import { fetchWithTimeout } from '../../lib/http.js';
import { segmentsSchema } from '../../modules/transcription/transcription-contract.js';

const AI_SERVICE_URL = (process.env.AI_SERVICE_URL || 'http://localhost:3007').replace(/\/$/, '');

export type AiTranscriptionProfile = {
  enabled: boolean;
  configured: boolean;
  mode: 'disabled' | 'openai-compatible' | 'gemini';
  provider: 'disabled' | 'groq' | 'gemini';
  model: string | null;
  qualified: boolean;
  unqualifiedTest: boolean;
  message: string;
};

export class AiTranscriptionClientError extends Error {
  constructor(readonly code: 'AI_TRANSCRIPTION_UNAVAILABLE' | 'AI_TRANSCRIPTION_INVALID' | 'NO_SPEECH_OR_TIMESTAMPS' | 'PROVIDER_HTTP_429' = 'AI_TRANSCRIPTION_UNAVAILABLE') {
    super(code);
    this.name = 'AiTranscriptionClientError';
  }
}

function isProfile(value: unknown): value is AiTranscriptionProfile {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  const profile = value as Record<string, unknown>;
  return typeof profile.enabled === 'boolean' && typeof profile.configured === 'boolean'
    && (profile.mode === 'disabled' || profile.mode === 'openai-compatible' || profile.mode === 'gemini')
    && (profile.provider === 'disabled' || profile.provider === 'groq' || profile.provider === 'gemini')
    && (profile.model === null || typeof profile.model === 'string')
    && typeof profile.qualified === 'boolean' && typeof profile.unqualifiedTest === 'boolean'
    && typeof profile.message === 'string';
}

export async function getAiTranscriptionProfile(traceId?: string): Promise<AiTranscriptionProfile | null> {
  try {
    const response = await fetchWithTimeout(`${AI_SERVICE_URL}/internal/ai/transcriptions/profile`, {
      method: 'GET', headers: internalHeaders('course-service', traceId),
    }, 5_000, { dependency: 'ai', capability: 'transcription-profile', operation: 'READ' });
    const envelope = await response.json() as { success?: unknown; code?: unknown; data?: unknown };
    if (!response.ok || envelope.success !== true || envelope.code !== response.status || !isProfile(envelope.data)) return null;
    return envelope.data;
  } catch {
    return null;
  }
}

export async function requestAiTranscription(input: {
  requestId: string;
  audio: Buffer;
  duration: number;
  language: 'vi' | 'en' | 'auto';
  targetLanguage?: 'vi' | 'en';
  expectedModel: string;
  traceId?: string;
  signal?: AbortSignal;
  deadlineAt?: number;
}): Promise<{ provider: 'groq' | 'gemini'; model: string; fullText: string; sourceLanguage?: 'vi' | 'en'; segments: Array<{ start: number; end: number; text: string }> }> {
  let response: Response;
  try {
    response = await fetchWithTimeout(`${AI_SERVICE_URL}/internal/ai/transcriptions/generate`, {
      method: 'POST',
      signal: input.signal,
      headers: { ...internalHeaders('course-service', input.traceId), 'Content-Type': 'application/json' },
      body: JSON.stringify({ requestId: input.requestId, audioBase64: input.audio.toString('base64'),
        duration: input.duration, language: input.language, expectedModel: input.expectedModel,
        ...(input.targetLanguage ? { targetLanguage: input.targetLanguage } : {}) }),
    }, Math.min(600_000, (input.deadlineAt ?? Date.now() + 600_000) - Date.now()),
    { dependency: 'ai', capability: 'transcription-generate', operation: 'UNSAFE_WRITE', maxRequestBytes: 36 * 1024 * 1024 });
  } catch {
    throw new AiTranscriptionClientError();
  }
  let envelope: { success?: unknown; code?: unknown; data?: unknown };
  try { envelope = await response.json() as typeof envelope; } catch { throw new AiTranscriptionClientError(); }
  if (!response.ok || envelope.success !== true || envelope.code !== response.status || !envelope.data || typeof envelope.data !== 'object') {
    const reason = envelope.data && typeof envelope.data === 'object' && !Array.isArray(envelope.data)
      ? (envelope.data as Record<string, unknown>).reason : undefined;
    if (reason === 'PROVIDER_HTTP_429') throw new AiTranscriptionClientError(reason);
    if (reason === 'INVALID_INPUT') throw new AiTranscriptionClientError('AI_TRANSCRIPTION_INVALID');
    if (reason === 'INVALID_PROVIDER_TIMESTAMPS') throw new AiTranscriptionClientError('NO_SPEECH_OR_TIMESTAMPS');
    throw new AiTranscriptionClientError();
  }
  const result = envelope.data as Record<string, unknown>;
  if ((result.provider !== 'groq' && result.provider !== 'gemini') || typeof result.model !== 'string' || typeof result.fullText !== 'string'
    || !Array.isArray(result.segments) || !result.segments.every((segment) => segment && typeof segment === 'object'
      && typeof (segment as Record<string, unknown>).start === 'number'
      && typeof (segment as Record<string, unknown>).end === 'number'
      && typeof (segment as Record<string, unknown>).text === 'string')) throw new AiTranscriptionClientError();
  if (input.targetLanguage && result.sourceLanguage !== 'vi' && result.sourceLanguage !== 'en') {
    throw new AiTranscriptionClientError('AI_TRANSCRIPTION_INVALID');
  }
  if (!segmentsSchema(input.duration).safeParse(result.segments).success) {
    throw new AiTranscriptionClientError('NO_SPEECH_OR_TIMESTAMPS');
  }
  return result as { provider: 'groq' | 'gemini'; model: string; fullText: string; sourceLanguage?: 'vi' | 'en'; segments: Array<{ start: number; end: number; text: string }> };
}

export async function deleteAiTranscriptionProviderFile(name: string, traceId?: string): Promise<boolean> {
  if (!/^files\/[A-Za-z0-9_-]+$/.test(name)) return false;
  try {
    const response = await fetchWithTimeout(`${AI_SERVICE_URL}/internal/ai/transcriptions/provider-files/delete`, {
      method: 'POST', headers: { ...internalHeaders('course-service', traceId), 'Content-Type': 'application/json' },
      body: JSON.stringify({ name }),
    }, 15_000, { dependency: 'ai', capability: 'transcription-file-delete', operation: 'UNSAFE_WRITE' });
    const envelope = await response.json() as { success?: unknown; code?: unknown; data?: { deleted?: unknown } };
    return response.ok && envelope.success === true && envelope.code === response.status && envelope.data?.deleted === true;
  } catch {
    return false;
  }
}
