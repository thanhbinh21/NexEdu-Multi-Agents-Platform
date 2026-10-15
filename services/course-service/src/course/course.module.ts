import { Module } from '@nestjs/common';
import { AuthGuard, RoleGuard } from '@lms/nestjs-common';
import { ActiveAccountGuard } from '../auth/active-account.guard.js';
import { CourseController } from './course.controller.js';
import { CourseVersionService } from './course-version.service.js';
import { CreatorReviewService } from './creator-review.service.js';

@Module({
  controllers: [CourseController],
  providers: [AuthGuard, RoleGuard, ActiveAccountGuard, CourseVersionService, CreatorReviewService],
  exports: [CourseVersionService, CreatorReviewService],
})
export class CourseModule {}
