import { MiddlewareConsumer, Module, NestModule } from '@nestjs/common';
import { CourseRoutesController } from './course.routes.controller.js';
import { AuthGuard, InternalGuard, RoleGuard } from './common/guards/request.guards.js';
import { FaultInjectionMiddleware, LoggingMiddleware } from './common/middleware/request.middleware.js';

@Module({
  controllers: [CourseRoutesController],
  providers: [AuthGuard, InternalGuard, RoleGuard],
})
export class AppModule implements NestModule {
  configure(consumer: MiddlewareConsumer): void {
    consumer.apply(FaultInjectionMiddleware, LoggingMiddleware).forRoutes('*');
  }
}
