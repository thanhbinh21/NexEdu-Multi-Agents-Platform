import { Module } from '@nestjs/common';
import { DrainModule, LoggingMiddleware } from '@lms/nestjs-common';
import type { MiddlewareConsumer, NestModule } from '@nestjs/common';
import { HealthController } from './health/health.controller.js';
import { NotificationModule } from './notification/notification.module.js';
import { PrismaModule } from './prisma/prisma.module.js';

@Module({
  imports: [DrainModule, PrismaModule, NotificationModule],
  controllers: [HealthController],
})
export class AppModule implements NestModule {
  configure(consumer: MiddlewareConsumer): void {
    consumer.apply(LoggingMiddleware).forRoutes('*');
  }
}
