import { Module } from '@nestjs/common';
import { AuthGuard, InternalGuard, RoleGuard } from '@lms/nestjs-common';
import { ActiveAccountGuard } from '../../auth/active-account.guard.js';
import { RoadmapModule } from '../../roadmap/roadmap.module.js';
import { CreatorLearningPathController } from './api/creator-learning-path.controller.js';
import { CreatorLearningPathService } from './application/creator-learning-path.service.js';

@Module({
  imports: [RoadmapModule],
  controllers: [CreatorLearningPathController],
  providers: [AuthGuard, InternalGuard, RoleGuard, ActiveAccountGuard, CreatorLearningPathService],
})
export class CreatorPathModule {}
