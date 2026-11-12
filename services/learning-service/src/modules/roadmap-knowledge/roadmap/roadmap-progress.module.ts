import { Module } from '@nestjs/common';
import { AuthGuard } from '@lms/nestjs-common';
import { ActiveAccountGuard } from '../../../common/auth/active-account.guard.js';
import { RoadmapProgressController } from './roadmap-progress.controller.js';
import { RoadmapProgressService } from './roadmap-progress.service.js';
import { PersonalRoadmapController } from './personal-roadmap.controller.js';
import { PersonalRoadmapService } from './personal-roadmap.service.js';
import { CreatorResourceAccessController } from './creator-resource-access.controller.js';
import { CreatorResourceAccessService } from './creator-resource-access.service.js';

@Module({
  controllers: [
    RoadmapProgressController,
    PersonalRoadmapController,
    CreatorResourceAccessController,
  ],
  providers: [
    AuthGuard,
    ActiveAccountGuard,
    RoadmapProgressService,
    PersonalRoadmapService,
    CreatorResourceAccessService,
  ],
  exports: [PersonalRoadmapService, CreatorResourceAccessService],
})
export class RoadmapProgressModule {}
