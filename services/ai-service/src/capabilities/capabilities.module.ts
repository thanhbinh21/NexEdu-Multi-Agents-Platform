import { Module } from '@nestjs/common';
import { AiCapabilityController } from './ai-capability.controller.js';
import { AiCapabilityService, AI_CLOCK } from './ai-capability.service.js';
import { AiProviderRegistry } from '../infrastructure/llm/provider-registry.js';
import { RedisGeminiQuotaStore } from '../infrastructure/llm/gemini-quota.store.js';
import { GeminiProviderTransport } from '../infrastructure/llm/gemini-transport.js';
import { OpenRouterProviderAdapter, OpenRouterProviderTransport } from '../infrastructure/llm/openrouter-provider.js';
import { RedisOpenRouterQuotaStore } from '../infrastructure/llm/openrouter-quota.store.js';
import { AI_QUALIFICATION_RUNTIME, QUALIFICATION_CALL_BUDGET, resolveAiQualificationRuntime,
  type AiQualificationRuntimeConfig } from '../qualification/qualification-runtime.js';
import { CreatorPathThumbnailController } from './creator-path-thumbnail.controller.js';
import { CreatorPathThumbnailService } from './creator-path-thumbnail.service.js';
import { developmentSession } from '../agent-core/policies/development-session.js';
import { browserLiveSession } from '../qualification/browser-live-session.js';

@Module({
  controllers: [AiCapabilityController, CreatorPathThumbnailController],
  providers: [
    AiCapabilityService,
    CreatorPathThumbnailService,
    AiProviderRegistry,
    { provide: RedisGeminiQuotaStore, useFactory: () => new RedisGeminiQuotaStore() },
    { provide: GeminiProviderTransport, useFactory: () => new GeminiProviderTransport() },
    { provide: OpenRouterProviderAdapter, inject: [AiProviderRegistry], useFactory: (registry: AiProviderRegistry) => new OpenRouterProviderAdapter(registry) },
    { provide: OpenRouterProviderTransport, useFactory: () => new OpenRouterProviderTransport() },
    { provide: RedisOpenRouterQuotaStore, useFactory: () => new RedisOpenRouterQuotaStore() },
    { provide: AI_CLOCK, useValue: Date.now },
    { provide: AI_QUALIFICATION_RUNTIME, useFactory: () => resolveAiQualificationRuntime() },
    // The validated runtime creates one shared process-only meter; ordinary serving remains uncapped.
    { provide: QUALIFICATION_CALL_BUDGET, inject: [AI_QUALIFICATION_RUNTIME],
      useFactory: (runtime: AiQualificationRuntimeConfig | undefined) => runtime?.budget ?? browserLiveSession()?.budget ?? developmentSession()?.budget },
  ],
  exports: [AiCapabilityService, AiProviderRegistry, RedisGeminiQuotaStore, GeminiProviderTransport, OpenRouterProviderAdapter,
    OpenRouterProviderTransport, RedisOpenRouterQuotaStore, QUALIFICATION_CALL_BUDGET, AI_QUALIFICATION_RUNTIME],
})
export class CapabilitiesModule {}
