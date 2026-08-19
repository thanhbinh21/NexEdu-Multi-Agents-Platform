import { Module } from '@nestjs/common';
import { AuthGuard, RoleGuard } from '@lms/nestjs-common';
import { CourseController } from './course.controller.js';
import { CourseVersionService } from './course-version.service.js';

@Module({
  controllers: [CourseController],
  providers: [AuthGuard, RoleGuard, CourseVersionService],
})
export class CourseModule {}
