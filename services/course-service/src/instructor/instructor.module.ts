import { Module } from '@nestjs/common';
import { AuthGuard, RoleGuard } from '@lms/nestjs-common';
import { InstructorController } from './instructor.controller.js';

@Module({
  controllers: [InstructorController],
  providers: [AuthGuard, RoleGuard],
})
export class InstructorModule {}
