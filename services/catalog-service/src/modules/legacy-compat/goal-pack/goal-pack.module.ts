import { Module } from '@nestjs/common';
import { AuthGuard, InternalGuard, RoleGuard } from '@lms/nestjs-common';
import { ActiveAccountGuard } from '../../../auth/active-account.guard.js';
import { GoalPackController } from './goal-pack.controller.js';

@Module({
  controllers: [GoalPackController],
  providers: [AuthGuard, InternalGuard, RoleGuard, ActiveAccountGuard],
})
export class GoalPackModule {}
