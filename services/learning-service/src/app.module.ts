import { Module } from '@nestjs/common';
import { DlqModule } from './dlq/dlq.module.js';
import { EnrollmentModule } from './enrollment/enrollment.module.js';
import { HealthController } from './health/health.controller.js';
import { LearningModule } from './learning/learning.module.js';
import { PrismaModule } from './prisma/prisma.module.js';
import { AssessmentModule } from './assessment/assessment.module.js';

@Module({
  imports: [PrismaModule, EnrollmentModule, LearningModule, DlqModule, AssessmentModule],
  controllers: [HealthController],
})
export class AppModule {}
