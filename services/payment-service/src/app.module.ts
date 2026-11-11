import { MiddlewareConsumer, Module, NestModule } from '@nestjs/common';
import { DrainModule, LoggingMiddleware } from '@lms/nestjs-common';
import { EarningsModule } from './earnings/earnings.module.js';
import { EventHistoryModule } from './event-history/event-history.module.js';
import { HealthController } from './health/health.controller.js';
import { OrderModule } from './order/order.module.js';
import { PayoutModule } from './payout/payout.module.js';
import { PrismaModule } from './prisma/prisma.module.js';
import { SePayModule } from './sepay/sepay.module.js';
import { OperationsMetricsModule } from './observability/operations-metrics.module.js';
import { DlqReplayModule } from './dlq-replay/dlq-replay.module.js';
import { ReconciliationModule } from './reconciliation/reconciliation.module.js';

@Module({
  imports: [DrainModule,
    PrismaModule,
    OrderModule,
    SePayModule,
    PayoutModule,
    EarningsModule,
    EventHistoryModule,
    OperationsMetricsModule,
    DlqReplayModule,
    ReconciliationModule,
  ],
  controllers: [HealthController],
})
export class AppModule implements NestModule {
  configure(consumer: MiddlewareConsumer): void {
    consumer.apply(LoggingMiddleware).forRoutes('*');
  }
}
