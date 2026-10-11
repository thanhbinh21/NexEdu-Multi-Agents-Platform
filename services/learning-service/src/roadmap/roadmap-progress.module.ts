import { Module } from '@nestjs/common';
import { AuthGuard } from '@lms/nestjs-common';
import { ActiveAccountGuard } from '../auth/active-account.guard.js';
import { RoadmapProgressController } from './roadmap-progress.controller.js';
import { RoadmapProgressService } from './roadmap-progress.service.js';

@Module({
  controllers: [RoadmapProgressController],
  providers: [AuthGuard, ActiveAccountGuard, RoadmapProgressService],
})
export class RoadmapProgressModule {}
