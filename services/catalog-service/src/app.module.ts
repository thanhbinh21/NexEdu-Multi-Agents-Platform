import { PublicDiscoveryModule } from './discovery/public-discovery.module.js';
import { MiddlewareConsumer, Module, NestModule } from '@nestjs/common';
import { LoggingMiddleware } from '@lms/nestjs-common';
import { AdminModule } from './admin/admin.module.js';
import { CategoryModule } from './modules/category/category.module.js';
import { ChapterModule } from './chapter/chapter.module.js';
import { FaultInjectionMiddleware } from './common/middleware/fault-injection.middleware.js';
import { CourseModule } from './modules/course/course.module.js';
import { DlqModule } from './dlq/dlq.module.js';
import { HealthController } from './health/health.controller.js';
import { InstructorModule } from './modules/instructor/instructor.module.js';
import { InternalModule } from './internal/internal.module.js';
import { ReconciliationModule } from './reconciliation/reconciliation.module.js';
import { LessonModule } from './lesson/lesson.module.js';
import { PrismaModule } from './prisma/prisma.module.js';
import { FoundationModule } from './foundation/foundation.module.js';
import { GoalPackModule } from './goal-pack/goal-pack.module.js';
import { TechnologyModule } from './technology/technology.module.js';
import { DraftAssistanceModule } from './draft-assistance/draft-assistance.module.js';
import { CatalogModule } from './catalog/catalog.module.js';
import { KnowledgeModule } from './knowledge/knowledge.module.js';
import { RoadmapModule } from './roadmap/roadmap.module.js';
import { ScheduleModule } from '@nestjs/schedule';
import { TranscriptionModule } from './transcription/transcription.module.js';

@Module({
  imports: [
    PrismaModule,
    TranscriptionModule,
    CourseModule,
    ChapterModule,
    LessonModule,
    CategoryModule,
    InstructorModule,
    AdminModule,
    InternalModule,
    ReconciliationModule,
    DlqModule,
    FoundationModule,
    GoalPackModule,
    TechnologyModule,
    DraftAssistanceModule,
    PublicDiscoveryModule,
    CatalogModule,
    KnowledgeModule,
    RoadmapModule,
    ScheduleModule.forRoot(),
  ],
  controllers: [HealthController],
})
export class AppModule implements NestModule {
  configure(consumer: MiddlewareConsumer): void {
    consumer.apply(FaultInjectionMiddleware, LoggingMiddleware).forRoutes('*');
  }
}
