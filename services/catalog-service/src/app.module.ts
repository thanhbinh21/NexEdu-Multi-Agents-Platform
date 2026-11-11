import { DiscoveryModule } from './modules/discovery/discovery.module.js';
import { MiddlewareConsumer, Module, NestModule } from '@nestjs/common';
import { DrainModule, LoggingMiddleware } from '@lms/nestjs-common';
import { AdminModule } from './modules/admin/admin.module.js';
import { CategoryModule } from './modules/category/category.module.js';
import { FaultInjectionMiddleware } from './common/middleware/fault-injection.middleware.js';
import { CourseModule } from './modules/course/course.module.js';
import { DlqModule } from './dlq/dlq.module.js';
import { HealthController } from './health/health.controller.js';
import { InstructorModule } from './modules/instructor/instructor.module.js';
import { InternalModule } from './internal/internal.module.js';
import { ReconciliationModule } from './modules/reconciliation/reconciliation.module.js';
import { CurriculumModule } from './modules/curriculum/curriculum.module.js';
import { PrismaModule } from './infrastructure/database/prisma.module.js';
import { FoundationModule } from './modules/legacy-compat/foundation/foundation.module.js';
import { GoalPackModule } from './modules/legacy-compat/goal-pack/goal-pack.module.js';
import { TechnologyModule } from './modules/technology/technology.module.js';
import { CreatorAssistanceModule } from './modules/creator-assistance/creator-assistance.module.js';
import { CatalogModule } from './modules/legacy-compat/learning-path-catalog/catalog.module.js';
import { KnowledgeModule } from './modules/legacy-compat/knowledge/knowledge.module.js';
import { EditorialMappingModule } from './modules/editorial-mapping/editorial-mapping.module.js';
import { ScheduleModule } from '@nestjs/schedule';
import { TranscriptionModule } from './modules/transcription/transcription.module.js';

@Module({
  imports: [
    DrainModule,
    PrismaModule,
    TranscriptionModule,
    CourseModule,
    CurriculumModule,
    CategoryModule,
    InstructorModule,
    AdminModule,
    InternalModule,
    ReconciliationModule,
    DlqModule,
    FoundationModule,
    GoalPackModule,
    TechnologyModule,
    CreatorAssistanceModule,
    DiscoveryModule,
    CatalogModule,
    KnowledgeModule,
    EditorialMappingModule,
    ScheduleModule.forRoot(),
  ],
  controllers: [HealthController],
})
export class AppModule implements NestModule {
  configure(consumer: MiddlewareConsumer): void {
    consumer.apply(FaultInjectionMiddleware, LoggingMiddleware).forRoutes('*');
  }
}
