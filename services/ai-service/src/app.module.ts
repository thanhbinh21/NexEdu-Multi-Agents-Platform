import { Module } from '@nestjs/common';
import type { MiddlewareConsumer, NestModule } from '@nestjs/common';
import { DrainModule, LoggingMiddleware } from '@lms/nestjs-common';
import { HealthController } from './health/health.controller.js';
import { AdminAiController } from './admin/admin-ai.controller.js';
import { AdminAiGovernanceController } from './admin/admin-ai-governance.controller.js';
import { InternalAdminLearningOverviewController } from './admin/internal-admin-learning-overview.controller.js';
import { AdminGuard, InternalGuard } from '@lms/nestjs-common';
import { PrismaModule } from './infrastructure/prisma/prisma.module.js';
import { CapabilitiesModule } from './capabilities/capabilities.module.js';
import { OperatorModule } from './learning-operator/operator.module.js';
import { CompanionModule } from './learning-companion/companion.module.js';
import { BackgroundJobsModule } from './learning-operator/jobs/background-jobs.module.js';
import { TranscriptionModule } from './transcription/transcription.module.js';
import { AgentWorkspaceModule } from './agent-core/agent-workspace.module.js';
import { LearningResearchModule } from './learning-research/learning-research.module.js';
import { IntegrationsModule } from './integrations/integrations.module.js';
import { AiRuntimeMetricsService } from './observability/ai-runtime-metrics.service.js';

@Module({
  imports: [DrainModule, PrismaModule, IntegrationsModule, CapabilitiesModule, OperatorModule, CompanionModule, BackgroundJobsModule, TranscriptionModule,
    AgentWorkspaceModule, LearningResearchModule],
  controllers: [HealthController, AdminAiController, AdminAiGovernanceController, InternalAdminLearningOverviewController],
  providers: [AdminGuard, InternalGuard, AiRuntimeMetricsService],
})
export class AppModule implements NestModule {
  configure(consumer: MiddlewareConsumer): void {
    consumer.apply(LoggingMiddleware).forRoutes('*');
  }
}
