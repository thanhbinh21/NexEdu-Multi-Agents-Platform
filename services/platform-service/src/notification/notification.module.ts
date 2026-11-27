import { Module } from '@nestjs/common';
import { AdminGuard, AuthGuard, InternalGuard } from '@lms/nestjs-common';
import { NotificationController } from './notification.controller.js';
import { NotificationEventsService } from './notification-events.service.js';
import { NotificationBroadcastService } from './notification-broadcast.service.js';
import { NotificationService } from './notification.service.js';
import { AuthSecurityEmailService } from './auth-security-email.service.js';
import { EmailDeliveryService } from './email-delivery.service.js';

@Module({
  controllers: [NotificationController],
  providers: [NotificationService, AuthSecurityEmailService, EmailDeliveryService, NotificationEventsService, NotificationBroadcastService, AuthGuard, AdminGuard, InternalGuard],
  exports: [EmailDeliveryService, NotificationEventsService, NotificationBroadcastService],
})
export class NotificationModule {}
