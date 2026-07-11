import { Module } from '@nestjs/common';
import { AdminGuard, AuthGuard, InternalGuard } from '@lms/nestjs-common';
import { NotificationController } from './notification.controller.js';
import { NotificationEventsService } from './notification-events.service.js';

@Module({
  controllers: [NotificationController],
  providers: [NotificationEventsService, AuthGuard, AdminGuard, InternalGuard],
})
export class NotificationModule {}
