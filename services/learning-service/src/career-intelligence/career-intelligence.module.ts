import { Module } from '@nestjs/common';
import { AiProviderClient, AuthGuard } from '@lms/nestjs-common';
import { ActiveAccountGuard } from '../auth/active-account.guard.js';
import { GeminiGenerationModule } from '../ai/gemini-generation.module.js';
import { CareerIntelligenceController } from './career-intelligence.controller.js';
import { CareerIntelligenceService } from './career-intelligence.service.js';

@Module({
  imports: [GeminiGenerationModule],
  controllers: [CareerIntelligenceController],
  providers: [AuthGuard, ActiveAccountGuard, {
    provide: CareerIntelligenceService,
    inject: [AiProviderClient],
    useFactory: (ai: AiProviderClient) => new CareerIntelligenceService(ai),
  }],
})
export class CareerIntelligenceModule {}
