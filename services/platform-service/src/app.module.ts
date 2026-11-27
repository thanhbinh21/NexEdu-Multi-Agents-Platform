import { Module } from '@nestjs/common';
import { DrainModule, LoggingMiddleware } from '@lms/nestjs-common';
import type { MiddlewareConsumer, NestModule } from '@nestjs/common';
import { HealthController, PlatformHealthController } from './health/health.controller.js';
import { NotificationModule } from './notification/notification.module.js';
import { PrismaModule } from './prisma/prisma.module.js';
import { MediaModule } from './media/media.module.js';
import { StorageModule } from './storage/storage.module.js';

@Module({
  imports: [DrainModule, PrismaModule, StorageModule, MediaModule, NotificationModule],
  controllers: [HealthController, PlatformHealthController],
})
export class AppModule implements NestModule {
  configure(consumer: MiddlewareConsumer): void {
    consumer.apply(LoggingMiddleware).forRoutes('*');
  }
}
