import { Module } from '@nestjs/common';
import { AnomalyModule } from './anomaly/anomaly.module.js';
import { EvidenceModule } from './evidence/evidence.module.js';
import { HealthController } from './health/health.controller.js';
import { JourneyModule } from './journey/journey.module.js';
import { MetricsModule } from './metrics/metrics.module.js';
import { PrismaModule } from './prisma/prisma.module.js';
import { ReplayModule } from './replay/replay.module.js';

@Module({ imports: [PrismaModule, MetricsModule, EvidenceModule, AnomalyModule, JourneyModule, ReplayModule], controllers: [HealthController] })
export class AppModule {}
