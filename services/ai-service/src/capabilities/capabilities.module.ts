import { Module } from '@nestjs/common';
import { AiCapabilityController } from './ai-capability.controller.js';
import { AiCapabilityService, AI_CLOCK } from './ai-capability.service.js';
import { AiProviderRegistry } from '../infrastructure/llm/provider-registry.js';
import { RedisGeminiQuotaStore } from '../infrastructure/llm/gemini-quota.store.js';
import { GeminiProviderTransport } from '../infrastructure/llm/gemini-transport.js';
import { AI_QUALIFICATION_RUNTIME, QUALIFICATION_CALL_BUDGET, resolveAiQualificationRuntime,
  type AiQualificationRuntimeConfig } from '../qualification/qualification-runtime.js';
import { CreatorPathThumbnailController } from './creator-path-thumbnail.controller.js';
import { CreatorPathThumbnailService } from './creator-path-thumbnail.service.js';

@Module({
  controllers: [AiCapabilityController, CreatorPathThumbnailController],
  providers: [
    AiCapabilityService,
    CreatorPathThumbnailService,
    AiProviderRegistry,
    { provide: RedisGeminiQuotaStore, useFactory: () => new RedisGeminiQuotaStore() },
    { provide: GeminiProviderTransport, useFactory: () => new GeminiProviderTransport() },
    { provide: AI_CLOCK, useValue: Date.now },
    { provide: AI_QUALIFICATION_RUNTIME, useFactory: () => resolveAiQualificationRuntime() },
    // The validated runtime creates one shared process-only meter; ordinary serving remains uncapped.
    { provide: QUALIFICATION_CALL_BUDGET, inject: [AI_QUALIFICATION_RUNTIME],
      useFactory: (runtime: AiQualificationRuntimeConfig | undefined) => runtime?.budget },
  ],
  exports: [AiCapabilityService, AiProviderRegistry, RedisGeminiQuotaStore, GeminiProviderTransport, QUALIFICATION_CALL_BUDGET, AI_QUALIFICATION_RUNTIME],
})
export class CapabilitiesModule {}
