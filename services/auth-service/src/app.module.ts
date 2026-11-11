import { Module, MiddlewareConsumer, NestModule } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { ScheduleModule } from '@nestjs/schedule';
import { PrismaModule } from './prisma/prisma.module';
import { HealthController } from './health/health.controller';
import { AuthModule } from './auth/auth.module';
import { AdminModule } from './admin/admin.module';
import { InternalModule } from './internal/internal.module';
import { InstructorRequestModule } from './instructor-request/instructor-request.module';
import { SupportModule } from './support/support.module';
import { CleanupModule } from './cleanup/cleanup.module';
import { DrainModule, LoggingMiddleware } from '@lms/nestjs-common';

@Module({
  imports: [DrainModule,
    ConfigModule.forRoot({ isGlobal: true }),
    ScheduleModule.forRoot(),
    PrismaModule,
    AuthModule,
    AdminModule,
    InternalModule,
    InstructorRequestModule,
    SupportModule,
    CleanupModule,
  ],
  controllers: [HealthController],
})
export class AppModule implements NestModule {
  configure(consumer: MiddlewareConsumer) {
    consumer.apply(LoggingMiddleware).forRoutes('*');
  }
}
