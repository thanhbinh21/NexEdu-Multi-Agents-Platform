import { Module } from '@nestjs/common';
import { AuthGuard, RoleGuard } from '@lms/nestjs-common';
import { ActiveAccountGuard } from '../auth/active-account.guard.js';
import { AdminController } from './admin.controller.js';
import { CourseModule } from '../modules/course/course.module.js';

@Module({
  imports: [CourseModule],
  controllers: [AdminController],
  providers: [AuthGuard, RoleGuard, ActiveAccountGuard],
})
export class AdminModule {}
