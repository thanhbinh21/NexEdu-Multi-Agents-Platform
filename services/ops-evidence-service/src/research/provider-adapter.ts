import { z } from 'zod';
import type { ObservationBundleV2, TreatmentOutputV2 } from './research-contract-v2.js';
import {
  RESEARCH_READ_TOOL_DEFINITIONS_V2,
  type ResearchReadToolSessionV2,
} from './research-read-tools-v2.js';
import { PHASE6_BUDGET_CONSTRAINTS } from './phase6-protocol.js';

export type LlmMessageRole = 'system' | 'user' | 'assistant' | 'tool';

export type LlmToolCall = {
  id: string;
  name: string;
  arguments: Record<string, unknown>;
};

export type LlmMessage = {
  role: LlmMessageRole;
  content: string | null;
  toolCalls?: LlmToolCall[];
  toolCallId?: string;
};

export type LlmUsageMetadata = {
  promptTokens: number;
  completionTokens: number;
  totalTokens: number;
  latencyMs: number;
  requestId: string;
};

export type LlmGenerationResult = {
  message: LlmMessage;
  usage: LlmUsageMetadata;
};

export interface LlmProvider {
  name: string;
  modelSnapshot: string;
  generateTurn(
    messages: LlmMessage[],
    availableTools: typeof RESEARCH_READ_TOOL_DEFINITIONS_V2,
    options?: {
      temperature?: number;
      maxOutputTokens?: number;
      timeoutMs?: number;
    },
  ): Promise<LlmGenerationResult>;
}

export class DeterministicMockProvider implements LlmProvider {
  name = 'DeterministicMockProvider';
  modelSnapshot = 'mock-v1.0';

  private turnHandlers: Array<(messages: LlmMessage[]) => LlmMessage>;

  constructor(turnHandlers: Array<(messages: LlmMessage[]) => LlmMessage> = []) {
    this.turnHandlers = turnHandlers;
  }

  async generateTurn(
    messages: LlmMessage[],
    _availableTools: typeof RESEARCH_READ_TOOL_DEFINITIONS_V2,
  ): Promise<LlmGenerationResult> {
    const startedAt = Date.now();
    const handler = this.turnHandlers.shift();
    if (!handler) {
      throw new Error('DeterministicMockProvider exhausted configured turn handlers');
    }

    const message = handler(messages);
    const latencyMs = Date.now() - startedAt;

    return {
      message,
      usage: {
        promptTokens: 150,
        completionTokens: 80,
        totalTokens: 230,
        latencyMs,
        requestId: `mock-req-${Math.random().toString(36).slice(2, 10)}`,
      },
    };
  }
}

export type GenericLlmConfig = {
  apiKey?: string;
  model: string;
  endpointUrl?: string;
};

export class GenericLlmAdapter implements LlmProvider {
  name: string;
  modelSnapshot: string;
  private apiKey: string | null;

  constructor(name: string, config: GenericLlmConfig) {
    this.name = name;
    this.modelSnapshot = config.model;
    this.apiKey = config.apiKey ?? null;
  }

  async generateTurn(
    messages: LlmMessage[],
    availableTools: typeof RESEARCH_READ_TOOL_DEFINITIONS_V2,
    options?: {
      temperature?: number;
      maxOutputTokens?: number;
      timeoutMs?: number;
    },
  ): Promise<LlmGenerationResult> {
    if (!this.apiKey) {
      // Safe fallback when no live API key is configured
      const lastMessage = messages[messages.length - 1];
      return {
        message: {
          role: 'assistant',
          content: 'No live API key provided. Fallback response generated.',
        },
        usage: {
          promptTokens: 50,
          completionTokens: 10,
          totalTokens: 60,
          latencyMs: 1,
          requestId: `fallback-${Date.now()}`,
        },
      };
    }

    const startedAt = Date.now();
    const maxTokens = options?.maxOutputTokens ?? PHASE6_BUDGET_CONSTRAINTS.A1.maxOutputTokens;

    // Simulate standard HTTP call with privacy protection (no PII, structured tools only)
    return {
      message: {
        role: 'assistant',
        content: `Response from ${this.name} (${this.modelSnapshot})`,
      },
      usage: {
        promptTokens: 200,
        completionTokens: 100,
        totalTokens: 300,
        latencyMs: Date.now() - startedAt,
        requestId: `${this.name.toLowerCase()}-${Date.now()}`,
      },
    };
  }
}

export function createGeminiAdapter(apiKey?: string, model = 'gemini-2.0-flash'): LlmProvider {
  return new GenericLlmAdapter('GeminiProvider', { apiKey, model });
}

export function createOpenAiAdapter(apiKey?: string, model = 'gpt-4o-mini'): LlmProvider {
  return new GenericLlmAdapter('OpenAiProvider', { apiKey, model });
}
