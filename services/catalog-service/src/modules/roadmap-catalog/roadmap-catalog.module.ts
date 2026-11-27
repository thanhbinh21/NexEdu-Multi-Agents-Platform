import { Module } from '@nestjs/common';
import { AuthGuard, InternalGuard, RoleGuard, ServiceTokenGuard } from '@lms/nestjs-common';
import { ActiveAccountGuard } from '../../auth/active-account.guard.js';
import { RoadmapController } from './api/roadmap.controller.js';
import { RoadmapService } from './application/roadmap.service.js';

@Module({
  controllers: [RoadmapController],
  providers: [RoadmapService, AuthGuard, InternalGuard, ServiceTokenGuard, RoleGuard, ActiveAccountGuard],
  exports: [RoadmapService],
})
export class RoadmapCatalogModule {}
