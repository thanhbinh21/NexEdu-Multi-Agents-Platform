import { Module } from '@nestjs/common';
import { AiCapabilityController } from './ai-capability.controller.js';
import { AiCapabilityService, AI_CLOCK } from './ai-capability.service.js';
import { AiRequestOptimizerService } from './ai-request-optimizer.service.js';
import { AiProviderRegistry } from '../infrastructure/llm/provider-registry.js';
import { OpenAiCompatibleProviderAdapter, OpenAiCompatibleProviderTransport } from '../infrastructure/llm/openai-compatible-provider.js';
import { AI_QUALIFICATION_RUNTIME, QUALIFICATION_CALL_BUDGET, resolveAiQualificationRuntime,
  type AiQualificationRuntimeConfig } from '../qualification/qualification-runtime.js';
import { CreatorPathThumbnailController } from './creator-path-thumbnail.controller.js';
import { CreatorPathThumbnailService } from './creator-path-thumbnail.service.js';
import { developmentSession } from '../agent-core/policies/development-session.js';
import { browserLiveSession } from '../qualification/browser-live-session.js';
import { AiGovernanceService } from './ai-governance.service.js';
import { IntegrationsModule } from '../integrations/integrations.module.js';

@Module({
  controllers: [AiCapabilityController, CreatorPathThumbnailController],
  imports: [IntegrationsModule],
  providers: [
    AiGovernanceService,
    AiCapabilityService,
    { provide: AiRequestOptimizerService, useFactory: () => new AiRequestOptimizerService() },
    CreatorPathThumbnailService,
    AiProviderRegistry,
    { provide: OpenAiCompatibleProviderAdapter, inject: [AiProviderRegistry], useFactory: (registry: AiProviderRegistry) => new OpenAiCompatibleProviderAdapter(registry) },
    { provide: OpenAiCompatibleProviderTransport, useFactory: () => new OpenAiCompatibleProviderTransport() },
    { provide: AI_CLOCK, useValue: Date.now },
    { provide: AI_QUALIFICATION_RUNTIME, useFactory: () => resolveAiQualificationRuntime() },
    // The validated runtime creates one shared process-only meter; ordinary serving remains uncapped.
    { provide: QUALIFICATION_CALL_BUDGET, inject: [AI_QUALIFICATION_RUNTIME],
      useFactory: (runtime: AiQualificationRuntimeConfig | undefined) => runtime?.budget ?? browserLiveSession()?.budget ?? developmentSession()?.budget },
  ],
  exports: [AiGovernanceService, AiCapabilityService, AiRequestOptimizerService, AiProviderRegistry, OpenAiCompatibleProviderAdapter,
    OpenAiCompatibleProviderTransport, QUALIFICATION_CALL_BUDGET, AI_QUALIFICATION_RUNTIME],
})
export class CapabilitiesModule {}
