import { Module } from '@nestjs/common';
import { AuthGuard, RoleGuard } from '@lms/nestjs-common';
import { ActiveAccountGuard } from '../../auth/active-account.guard.js';
import { InstructorController } from './instructor.controller.js';

@Module({
  controllers: [InstructorController],
  providers: [AuthGuard, RoleGuard, ActiveAccountGuard],
})
export class InstructorModule {}
