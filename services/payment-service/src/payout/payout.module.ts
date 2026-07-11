import { Module } from '@nestjs/common';
import { AdminGuard, AuthGuard, InstructorGuard } from '@lms/nestjs-common';
import { PayoutController } from './payout.controller.js';

@Module({
  controllers: [PayoutController],
  providers: [AuthGuard, AdminGuard, InstructorGuard],
})
export class PayoutModule {}
