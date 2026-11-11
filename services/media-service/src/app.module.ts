import { MiddlewareConsumer, Module, NestModule } from '@nestjs/common';
import { DrainModule, LoggingMiddleware } from '@lms/nestjs-common';
import { MediaModule } from './media/media.module.js';
import { PrismaModule } from './prisma/prisma.module.js';
import { StorageModule } from './storage/storage.module.js';

@Module({
  imports: [DrainModule,PrismaModule, StorageModule, MediaModule],
})
export class AppModule implements NestModule {
  configure(consumer: MiddlewareConsumer): void {
    consumer.apply(LoggingMiddleware).forRoutes('*');
  }
}
