import { Module } from '@nestjs/common';
import { AuthGuard, RoleGuard } from '@lms/nestjs-common';
import { ActiveAccountGuard } from '../auth/active-account.guard.js';
import { CourseController } from './course.controller.js';
import { CourseVersionService } from './course-version.service.js';
import { CreatorReviewService } from './creator-review.service.js';
import { RoadmapModule } from '../roadmap/roadmap.module.js';
import { CreatorLearningPathController } from './creator-learning-path.controller.js';
import { CreatorLearningPathService } from './creator-learning-path.service.js';

@Module({
  imports: [RoadmapModule],
  controllers: [CourseController, CreatorLearningPathController],
  providers: [AuthGuard, RoleGuard, ActiveAccountGuard, CourseVersionService, CreatorReviewService, CreatorLearningPathService],
  exports: [CourseVersionService, CreatorReviewService],
})
export class CourseModule {}
