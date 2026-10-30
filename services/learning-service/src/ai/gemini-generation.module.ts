import { Module } from '@nestjs/common';
import { AiProviderClient } from '@lms/nestjs-common';
import { GeminiGenerationController } from './gemini-generation.controller.js';
import { GeminiGenerationService } from './gemini-generation.service.js';
export { GeminiGenerationService } from './gemini-generation.service.js';

@Module({
  controllers: [GeminiGenerationController],
  providers: [
    { provide: AiProviderClient, useFactory: () => new AiProviderClient('learning-service') },
    { provide: GeminiGenerationService, inject: [AiProviderClient], useFactory: (ai: AiProviderClient) => new GeminiGenerationService(ai) },
  ],
  exports: [GeminiGenerationService, AiProviderClient],
})
export class GeminiGenerationModule {}
