import { Module } from '@nestjs/common';
import { AiCapabilityController } from './ai-capability.controller.js';
import { AiCapabilityService, AI_CLOCK } from './ai-capability.service.js';
import { AiProviderRegistry } from '../infrastructure/llm/provider-registry.js';
import { RedisGeminiQuotaStore } from '../infrastructure/llm/gemini-quota.store.js';
import { GeminiProviderTransport } from '../infrastructure/llm/gemini-transport.js';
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
  ],
  exports: [AiCapabilityService, AiProviderRegistry, RedisGeminiQuotaStore, GeminiProviderTransport],
})
export class CapabilitiesModule {}
