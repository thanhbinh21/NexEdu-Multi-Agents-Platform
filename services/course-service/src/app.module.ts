import { MiddlewareConsumer, Module, NestModule } from '@nestjs/common';
import { AuthGuard, InternalGuard, RoleGuard } from './common/guards/request.guards.js';
import { FaultInjectionMiddleware, LoggingMiddleware } from './common/middleware/request.middleware.js';
import { PrismaModule } from './prisma/prisma.module.js';
import { AdminController } from './controllers/admin.controller.js';
import { CategoryController } from './controllers/category.controller.js';
import { ChapterController } from './controllers/chapter.controller.js';
import { CourseController } from './controllers/course.controller.js';
import { DlqController } from './controllers/dlq.controller.js';
import { InstructorController } from './controllers/instructor.controller.js';
import { InternalController } from './controllers/internal.controller.js';
import { LessonController } from './controllers/lesson.controller.js';
import { HealthController } from './controllers/health.controller.js';

@Module({
  imports: [PrismaModule],
  controllers: [
    AdminController,
    CategoryController,
    ChapterController,
    CourseController,
    DlqController,
    InstructorController,
    InternalController,
    LessonController,
    HealthController,
  ],
  providers: [AuthGuard, InternalGuard, RoleGuard],
})
export class AppModule implements NestModule {
  configure(consumer: MiddlewareConsumer): void {
    consumer.apply(FaultInjectionMiddleware, LoggingMiddleware).forRoutes('*');
  }
}
