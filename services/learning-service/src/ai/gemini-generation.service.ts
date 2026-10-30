import { randomUUID } from 'node:crypto';
import { ServiceUnavailableException } from '@nestjs/common';
import { serviceBodyHash, type AiProviderClient } from '@lms/nestjs-common';
import type { AiCapability } from '@lms/types';

export interface GeminiGenerationInput {
  purpose: Extract<AiCapability, 'creator-metadata' | 'creator-metadata-titles'>;
  prompt: string;
  schema: Record<string, unknown>;
  model?: string;
  maxOutputTokens?: number;
  requestId?: string;
}

export class GeminiGenerationService {
  constructor(private readonly ai: AiProviderClient) {}

  async generate(input: GeminiGenerationInput, traceId?: string) {
    const profile = await this.ai.getCapabilityProfile(input.purpose, traceId);
    if (!profile.enabled || !profile.configured || !profile.model || !profile.termsVersion
      || input.model && input.model !== profile.model) {
      throw new ServiceUnavailableException('Gemini generation is unavailable');
    }

    const capabilityInput = { prompt: input.prompt, schema: input.schema };
    const requestId = input.requestId && /^[0-9a-f-]{36}$/iu.test(input.requestId) ? input.requestId : randomUUID();
    const view = await this.ai.generateCapability({
      requestId,
      purpose: input.purpose,
      provenance: { source: 'LEARNING_FACADE', requestId },
      inputHash: serviceBodyHash(capabilityInput),
      inputSchema: 'gemini.text.v1',
      dataPolicy: 'GENERAL',
      consent: { termsVersion: profile.termsVersion, profileVersion: profile.profileVersion, accepted: true },
      input: capabilityInput,
      options: { maxOutputTokens: Math.min(input.maxOutputTokens ?? profile.maxOutputTokens, profile.maxOutputTokens) },
      deadlineAt: new Date(Date.now() + 30_000).toISOString(),
    }, traceId);

    const result = view.result;
    if (view.status !== 'SETTLED' || !result || typeof result.text !== 'string'
      || result.model !== profile.model || result.providerCalls !== 1) {
      throw new ServiceUnavailableException('Gemini generation is unavailable');
    }
    return {
      model: profile.model,
      text: result.text,
      usage: { inputTokens: view.usage?.inputTokens, outputTokens: view.usage?.outputTokens },
      providerCalls: result.providerCalls,
    };
  }
}
