import { Injectable } from '@nestjs/common';
import { fetchBounded, serviceBodyHash } from '@lms/nestjs-common';
import { AI_REQUEST_MAX_BYTES } from '@lms/types';
import type { ProviderProfile } from '../ai/ai-policy.js';

const GEMINI_API_ROOT = 'https://generativelanguage.googleapis.com/v1beta/models';

export class GeminiProviderError extends Error {
  constructor(readonly phase: 'COUNT_TOKENS' | 'GENERATE', readonly providerStatus?: number, readonly retryAfterMs?: number) {
    super('Gemini provider request failed');
    this.name = 'GeminiProviderError';
  }
}

export type GeminiGenerationResponse = { body: unknown; responseHash: string };

function retryAfterMs(response: Response): number | undefined {
  const value = response.headers.get('retry-after');
  if (!value) return undefined;
  const seconds = /^\d+(?:\.\d+)?$/u.test(value) ? Number(value) : undefined;
  const delay = seconds === undefined ? Date.parse(value) - Date.now() : seconds * 1_000;
  return Number.isFinite(delay) ? Math.min(300_000, Math.max(1_000, Math.ceil(delay))) : undefined;
}

@Injectable()
export class GeminiProviderTransport {
  constructor(private readonly boundedFetch: typeof fetchBounded = fetchBounded) {}

  async countTokens(profile: ProviderProfile, body: string, deadlineAt: number, signal?: AbortSignal): Promise<number> {
    const response = await this.post(profile, 'COUNT_TOKENS', 'countTokens', body, deadlineAt, AI_REQUEST_MAX_BYTES, signal);
    if (!response.ok) throw new GeminiProviderError('COUNT_TOKENS', response.status, retryAfterMs(response));
    let parsed: unknown;
    try { parsed = await response.json(); } catch { throw new GeminiProviderError('COUNT_TOKENS'); }
    const totalTokens = typeof parsed === 'object' && parsed !== null && !Array.isArray(parsed)
      ? (parsed as Record<string, unknown>).totalTokens : undefined;
    if (!Number.isSafeInteger(totalTokens) || (totalTokens as number) < 0) throw new GeminiProviderError('COUNT_TOKENS');
    return totalTokens as number;
  }

  async generate(profile: ProviderProfile, body: string, deadlineAt: number, signal?: AbortSignal): Promise<GeminiGenerationResponse> {
    const response = await this.post(profile, 'GENERATE', 'generateContent', body, deadlineAt, AI_REQUEST_MAX_BYTES, signal);
    if (!response.ok) throw new GeminiProviderError('GENERATE', response.status, retryAfterMs(response));
    let text: string;
    let parsed: unknown;
    try { text = await response.text(); parsed = JSON.parse(text) as unknown; }
    catch { throw new GeminiProviderError('GENERATE'); }
    return { body: parsed, responseHash: serviceBodyHash(parsed) };
  }

  private async post(profile: ProviderProfile, phase: 'COUNT_TOKENS' | 'GENERATE', operation: string, body: string,
    deadlineAt: number, maxResponseBytes: number, signal?: AbortSignal): Promise<Response> {
    if (!profile.model || !profile.apiKey || Buffer.byteLength(body, 'utf8') > AI_REQUEST_MAX_BYTES) throw new GeminiProviderError(phase);
    try {
      return await this.boundedFetch(`${GEMINI_API_ROOT}/${encodeURIComponent(profile.model)}:${operation}`, {
        method: 'POST', headers: { 'content-type': 'application/json', 'x-goog-api-key': profile.apiKey },
        body, ...(signal ? { signal } : {}), redirect: 'error',
      }, { deadlineAt, maxRequestBytes: AI_REQUEST_MAX_BYTES, maxResponseBytes, now: Date.now });
    } catch (error) {
      if (error instanceof GeminiProviderError) throw error;
      throw new GeminiProviderError(phase);
    }
  }
}
