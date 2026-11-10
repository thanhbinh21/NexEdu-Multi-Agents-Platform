import { Module } from '@nestjs/common';
import { AuthGuard, InternalGuard, RoleGuard } from '@lms/nestjs-common';
import { ActiveAccountGuard } from '../../auth/active-account.guard.js';
import { CourseController } from './course.controller.js';
import { CourseVersionService } from './application/course-version.service.js';
import { CreatorReviewService } from './application/creator-review.service.js';
import { CoursePublishService } from './application/course-publish.service.js';
import { CreatorPathModule } from '../creator-path/creator-path.module.js';
import { CreatorMetadataAssistanceController } from '../../course/creator-metadata-assistance.controller.js';
import { CreatorMetadataAssistanceService } from '../../course/creator-metadata-assistance.service.js';
import { CourseQueryService } from './application/course-query.service.js';
import { CourseManagementService } from './application/course-management.service.js';

@Module({
  imports: [CreatorPathModule],
  controllers: [CourseController, CreatorMetadataAssistanceController],
  providers: [AuthGuard, InternalGuard, RoleGuard, ActiveAccountGuard, CourseVersionService, CreatorReviewService, CoursePublishService, CreatorMetadataAssistanceService, CourseQueryService, CourseManagementService],
  exports: [CourseVersionService, CreatorReviewService],
})
export class CourseModule {}
