import { Module } from '@nestjs/common';
import { HealthController } from './health/health.controller.js';
import { NotificationModule } from './notification/notification.module.js';
import { PrismaModule } from './prisma/prisma.module.js';

@Module({
  imports: [PrismaModule, NotificationModule],
  controllers: [HealthController],
})
export class AppModule {}
