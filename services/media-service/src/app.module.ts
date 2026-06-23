import { MiddlewareConsumer, Module, NestModule } from '@nestjs/common';
import { UploadController } from './controllers/upload.controller.js';
import { MediaController } from './controllers/media.controller.js';
import { LoggingMiddleware } from './common/middleware/logging.middleware.js';
import { AuthGuard, LocalUploadRoutesGuard, RolesGuard } from './common/guards/request.guards.js';
import { PrismaModule } from './prisma/prisma.module.js';
import { StorageModule } from './storage/storage.module.js';

@Module({
  imports: [PrismaModule, StorageModule],
  controllers: [UploadController, MediaController],
  providers: [AuthGuard, RolesGuard, LocalUploadRoutesGuard],
})
export class AppModule implements NestModule {
  configure(consumer: MiddlewareConsumer): void {
    consumer.apply(LoggingMiddleware).forRoutes('*');
  }
}
