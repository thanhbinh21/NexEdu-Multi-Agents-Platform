import { MiddlewareConsumer, Module, NestModule } from '@nestjs/common';
import { PrismaModule } from './prisma/prisma.module.js';
import { HealthController } from './controllers/health.controller.js';
import { EarningsController } from './controllers/earnings.controller.js';
import { EventHistoryController } from './controllers/event-history.controller.js';
import { OrderController } from './controllers/order.controller.js';
import { PayoutController } from './controllers/payout.controller.js';
import { VNPayController } from './controllers/vnpay.controller.js';
import { AdminGuard, AuthGuard, InstructorGuard } from './common/guards/request.guards.js';
import { LoggingMiddleware } from './common/middleware/logging.middleware.js';

@Module({
  imports: [PrismaModule],
  controllers: [
    HealthController,
    EarningsController,
    EventHistoryController,
    OrderController,
    PayoutController,
    VNPayController,
  ],
  providers: [AuthGuard, AdminGuard, InstructorGuard],
})
export class AppModule implements NestModule {
  configure(consumer: MiddlewareConsumer): void {
    consumer.apply(LoggingMiddleware).forRoutes('*');
  }
}
