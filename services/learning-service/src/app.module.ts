import { Module } from '@nestjs/common';
import { LearningController } from './learning.routes.controller.js';
import { AuthGuard, InternalGuard, RoleGuard } from './common/guards/request.guards.js';

@Module({
  controllers: [LearningController],
  providers: [AuthGuard, InternalGuard, RoleGuard],
})
export class AppModule {}
