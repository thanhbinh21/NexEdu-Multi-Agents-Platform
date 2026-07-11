import { Module } from '@nestjs/common';
import { AuthGuard, InstructorGuard } from '@lms/nestjs-common';
import { EarningsController } from './earnings.controller.js';

@Module({
  controllers: [EarningsController],
  providers: [AuthGuard, InstructorGuard],
})
export class EarningsModule {}
