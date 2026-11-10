import { Module } from '@nestjs/common';
import { AuthGuard, InternalGuard, RoleGuard } from '@lms/nestjs-common';
import { ActiveAccountGuard } from '../../auth/active-account.guard.js';
import { CourseController } from './course.controller.js';
import { CourseVersionService } from '../../course/course-version.service.js';
import { CreatorReviewService } from '../../course/creator-review.service.js';
import { RoadmapModule } from '../../roadmap/roadmap.module.js';
import { CreatorLearningPathController } from '../../course/creator-learning-path.controller.js';
import { CreatorLearningPathService } from '../../course/creator-learning-path.service.js';
import { CreatorMetadataAssistanceController } from '../../course/creator-metadata-assistance.controller.js';
import { CreatorMetadataAssistanceService } from '../../course/creator-metadata-assistance.service.js';
import { CourseQueryService } from './application/course-query.service.js';
import { CourseManagementService } from './application/course-management.service.js';

@Module({
  imports: [RoadmapModule],
  controllers: [CourseController, CreatorLearningPathController, CreatorMetadataAssistanceController],
  providers: [AuthGuard, InternalGuard, RoleGuard, ActiveAccountGuard, CourseVersionService, CreatorReviewService, CreatorLearningPathService, CreatorMetadataAssistanceService, CourseQueryService, CourseManagementService],
  exports: [CourseVersionService, CreatorReviewService],
})
export class CourseModule {}
