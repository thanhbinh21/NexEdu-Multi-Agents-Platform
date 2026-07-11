import { Module } from '@nestjs/common';
import { AuthGuard } from '@lms/nestjs-common';
import { EnrollmentController } from './enrollment.controller.js';

@Module({
  controllers: [EnrollmentController],
  providers: [AuthGuard],
})
export class EnrollmentModule {}
