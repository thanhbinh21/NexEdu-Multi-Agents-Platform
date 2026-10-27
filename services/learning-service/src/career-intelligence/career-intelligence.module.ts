import { Module } from '@nestjs/common';
import { AuthGuard } from '@lms/nestjs-common';
import { ActiveAccountGuard } from '../auth/active-account.guard.js';
import { GeminiGenerationModule, GeminiGenerationService } from '../ai/gemini-generation.module.js';
import { PrismaModule } from '../prisma/prisma.module.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { CareerIntelligenceController } from './career-intelligence.controller.js';
import { CareerIntelligenceService } from './career-intelligence.service.js';

@Module({
  imports: [PrismaModule, GeminiGenerationModule],
  controllers: [CareerIntelligenceController],
  providers: [AuthGuard, ActiveAccountGuard, {
    provide: CareerIntelligenceService,
    inject: [PrismaService, GeminiGenerationService],
    useFactory: (prisma: PrismaService, gemini: GeminiGenerationService) => new CareerIntelligenceService(prisma, gemini),
  }],
})
export class CareerIntelligenceModule {}
