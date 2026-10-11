import { Module } from '@nestjs/common';
import { AuthGuard } from '@lms/nestjs-common';
import { ActiveAccountGuard } from '../auth/active-account.guard.js';
import { RoadmapProgressController } from './roadmap-progress.controller.js';
import { RoadmapProgressService } from './roadmap-progress.service.js';
import { PersonalRoadmapController } from './personal-roadmap.controller.js';
import { PersonalRoadmapService } from './personal-roadmap.service.js';

@Module({
  controllers: [RoadmapProgressController, PersonalRoadmapController],
  providers: [AuthGuard, ActiveAccountGuard, RoadmapProgressService, PersonalRoadmapService],
})
export class RoadmapProgressModule {}
