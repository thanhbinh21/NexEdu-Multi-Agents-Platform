import { Module } from '@nestjs/common';
import { HealthController } from './health/health.controller.js';
import { PrismaModule } from './prisma/prisma.module.js';
import { AiModule } from './ai/ai.module.js';
import { OperatorModule } from './learning-operator/operator.module.js';
import { CompanionModule } from './learning-companion/companion.module.js';

@Module({
  imports: [PrismaModule, AiModule, OperatorModule, CompanionModule],
  controllers: [HealthController],
})
export class AppModule {}
