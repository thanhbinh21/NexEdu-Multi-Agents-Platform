import { Module } from '@nestjs/common';
import { AuthGuard } from '@lms/nestjs-common';
import { EnrollmentController } from './enrollment.controller.js';
import { ActiveAccountGuard } from '../auth/active-account.guard.js';

@Module({
  controllers: [EnrollmentController],
  providers: [AuthGuard, ActiveAccountGuard],
})
export class EnrollmentModule {}
