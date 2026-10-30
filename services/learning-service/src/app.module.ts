import { Module } from '@nestjs/common';
import { DlqModule } from './dlq/dlq.module.js';
import { EnrollmentModule } from './enrollment/enrollment.module.js';
import { HealthController } from './health/health.controller.js';
import { LearningModule } from './learning/learning.module.js';
import { PrismaModule } from './prisma/prisma.module.js';
import { AssessmentModule } from './assessment/assessment.module.js';
import { OperationsMetricsModule } from './observability/operations-metrics.module.js';
import { FoundationModule } from './foundation/foundation.module.js';
import { MetricsModule } from './metrics/metrics.module.js';
import { PracticeCoachModule } from './coach/practice-coach.module.js';
import { CommunityModule } from './community/community.module.js';
import { ReconciliationModule } from './reconciliation/reconciliation.module.js';
import { KnowledgeLearningModule } from './knowledge/knowledge-learning.module.js';
import { RoadmapProgressModule } from './roadmap/roadmap-progress.module.js';
import { CareerIntelligenceModule } from './career-intelligence/career-intelligence.module.js';
import { AgentFacadeModule } from './agent-facade/agent-facade.module.js';
import { GeminiGenerationModule } from './ai/gemini-generation.module.js';
import { AgentOwnerModule } from './agent-owner/agent-owner.module.js';

@Module({
  imports: [PrismaModule, EnrollmentModule, LearningModule, AssessmentModule, DlqModule, OperationsMetricsModule, FoundationModule, KnowledgeLearningModule, RoadmapProgressModule, CareerIntelligenceModule, AgentFacadeModule, AgentOwnerModule, GeminiGenerationModule, MetricsModule, PracticeCoachModule, CommunityModule, ReconciliationModule],
  controllers: [HealthController],
})
export class AppModule {}
