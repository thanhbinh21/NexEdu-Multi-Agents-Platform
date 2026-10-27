import { Module } from '@nestjs/common';
import { GeminiGenerationController } from './gemini-generation.controller.js';
import { GeminiGenerationService } from './gemini-generation.service.js';
export { GeminiGenerationService } from './gemini-generation.service.js';

@Module({
  controllers: [GeminiGenerationController],
  providers: [{ provide: GeminiGenerationService, useFactory: () => new GeminiGenerationService() }],
  exports: [GeminiGenerationService],
})
export class GeminiGenerationModule {}
