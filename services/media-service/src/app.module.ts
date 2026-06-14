import { MiddlewareConsumer, Module, NestModule } from '@nestjs/common';
import { UploadController } from './controllers/upload.controller.js';
import { MediaController } from './controllers/media.controller.js';
import { LoggingMiddleware } from './common/middleware/logging.middleware.js';
import { AuthGuard, LocalUploadRoutesGuard, RolesGuard } from './common/guards/request.guards.js';

@Module({
  controllers: [UploadController, MediaController],
  providers: [AuthGuard, RolesGuard, LocalUploadRoutesGuard],
})
export class AppModule implements NestModule {
  configure(consumer: MiddlewareConsumer): void {
    consumer.apply(LoggingMiddleware).forRoutes('*');
  }
}
