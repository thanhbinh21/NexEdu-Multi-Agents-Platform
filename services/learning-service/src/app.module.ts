import { Module } from '@nestjs/common';
import { PrismaModule } from './prisma/prisma.module.js';
import { HealthController } from './controllers/health.controller.js';
import { DlqController } from './controllers/dlq.controller.js';
import { EnrollmentController } from './controllers/enrollment.controller.js';
import { LearningController } from './controllers/learning.controller.js';
import { AuthGuard, InternalGuard, RoleGuard } from './common/guards/request.guards.js';

@Module({
  imports: [PrismaModule],
  controllers: [
    HealthController,
    DlqController,
    EnrollmentController,
    LearningController,
  ],
  providers: [AuthGuard, InternalGuard, RoleGuard],
})
export class AppModule {}
