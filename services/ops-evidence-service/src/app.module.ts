import { Module } from '@nestjs/common';
import { EvidenceModule } from './evidence/evidence.module.js';
import { HealthController } from './health/health.controller.js';
import { PrismaModule } from './prisma/prisma.module.js';

@Module({ imports: [PrismaModule, EvidenceModule], controllers: [HealthController] })
export class AppModule {}
