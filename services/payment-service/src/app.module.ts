import { MiddlewareConsumer, Module, NestModule } from '@nestjs/common';
import { PaymentController } from './payment.controller.js';
import { AdminGuard, AuthGuard, InstructorGuard } from './common/guards/request.guards.js';
import { LoggingMiddleware } from './common/middleware/logging.middleware.js';

@Module({
  controllers: [PaymentController],
  providers: [AuthGuard, AdminGuard, InstructorGuard],
})
export class AppModule implements NestModule {
  configure(consumer: MiddlewareConsumer): void {
    consumer.apply(LoggingMiddleware).forRoutes('*');
  }
}
