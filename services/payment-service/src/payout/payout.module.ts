import { Module } from '@nestjs/common';
import { AdminGuard, AuthGuard, InstructorGuard } from '@lms/nestjs-common';
import { ActiveAccountGuard } from '../auth/active-account.guard.js';
import { PayoutController } from './payout.controller.js';

@Module({
  controllers: [PayoutController],
  providers: [AuthGuard, AdminGuard, InstructorGuard, ActiveAccountGuard],
})
export class PayoutModule {}
