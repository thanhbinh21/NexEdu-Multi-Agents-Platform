import { DrainModule, LoggingMiddleware } from '@lms/nestjs-common';
import { MiddlewareConsumer, Module, NestModule } from '@nestjs/common';
import { DlqModule } from './infrastructure/recovery/dlq.module.js';
import { EnrollmentModule } from './modules/enrollment/enrollment.module.js';
import { HealthController } from './infrastructure/observability/health.controller.js';
import { LearningModule } from './modules/learning/learning.module.js';
import { PrismaModule } from './prisma/prisma.module.js';
import { AssessmentModule } from './modules/assessment/assessment.module.js';
import { OperationsMetricsModule } from './infrastructure/observability/operations-metrics.module.js';
import { FoundationModule } from './modules/roadmap-knowledge/foundation/foundation.module.js';
import { MetricsModule } from './modules/measurement/metrics.module.js';
import { CommunityModule } from './modules/community/community.module.js';
import { RoadmapProgressModule } from './modules/roadmap-knowledge/roadmap/roadmap-progress.module.js';
import { CareerIntelligenceModule } from './modules/roadmap-knowledge/career-intelligence/career-intelligence.module.js';
import { AgentFacadeModule } from './modules/agent-owner/facade/agent-facade.module.js';
import { CreatorPracticeSubmissionModule } from './modules/learning/creator-practice-submission/creator-practice-submission.module.js';

@Module({
  imports: [DrainModule,PrismaModule, EnrollmentModule, LearningModule, AssessmentModule, DlqModule, OperationsMetricsModule, FoundationModule, RoadmapProgressModule, CareerIntelligenceModule, AgentFacadeModule, MetricsModule, CommunityModule, CreatorPracticeSubmissionModule],
  controllers: [HealthController],
})
export class AppModule implements NestModule {
  configure(consumer: MiddlewareConsumer): void {
    consumer.apply(LoggingMiddleware).forRoutes('*');
  }
}
