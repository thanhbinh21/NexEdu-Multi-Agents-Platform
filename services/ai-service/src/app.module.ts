import { Module } from '@nestjs/common';
import { HealthController } from './health/health.controller.js';
import { PrismaModule } from './infrastructure/prisma/prisma.module.js';
import { CapabilitiesModule } from './capabilities/capabilities.module.js';
import { OperatorModule } from './learning-operator/operator.module.js';
import { CompanionModule } from './learning-companion/companion.module.js';

@Module({
  imports: [PrismaModule, CapabilitiesModule, OperatorModule, CompanionModule],
  controllers: [HealthController],
})
export class AppModule {}
