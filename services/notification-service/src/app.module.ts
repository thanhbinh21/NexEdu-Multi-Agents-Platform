import { Module } from '@nestjs/common';
import { PrismaModule } from './prisma/prisma.module.js';
import { NotificationController } from './controllers/notification.controller.js';
import { NotificationEventsService } from './notification-events.service.js';
import { AdminGuard, AuthGuard, InternalGuard } from './common/guards/request.guards.js';

@Module({
  imports: [PrismaModule],
  controllers: [NotificationController],
  providers: [NotificationEventsService, AuthGuard, AdminGuard, InternalGuard],
})
export class AppModule {}
