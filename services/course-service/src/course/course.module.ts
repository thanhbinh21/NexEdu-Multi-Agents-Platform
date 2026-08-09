import { Module } from '@nestjs/common';
import { AuthGuard, RoleGuard } from '@lms/nestjs-common';
import { CourseController } from './course.controller.js';

@Module({
  controllers: [CourseController],
  providers: [AuthGuard, RoleGuard],
})
export class CourseModule {}
