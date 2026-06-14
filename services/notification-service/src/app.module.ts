import { Module } from '@nestjs/common';
import { NotificationController } from './controllers/notification.controller.js';
import { NotificationEventsService } from './notification-events.service.js';
import { AdminGuard, AuthGuard, InternalGuard } from './common/guards/request.guards.js';

@Module({
  controllers: [NotificationController],
  providers: [NotificationEventsService, AuthGuard, AdminGuard, InternalGuard],
})
export class AppModule {}
