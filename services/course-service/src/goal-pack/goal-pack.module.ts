import { Module } from '@nestjs/common';
import { AuthGuard, InternalGuard, RoleGuard } from '@lms/nestjs-common';
import { GoalPackController } from './goal-pack.controller.js';

@Module({
  controllers: [GoalPackController],
  providers: [AuthGuard, InternalGuard, RoleGuard],
})
export class GoalPackModule {}
