import { Module } from '@nestjs/common';
import { AuthGuard, InternalGuard, RoleGuard } from '@lms/nestjs-common';
import { ActiveAccountGuard } from '../auth/active-account.guard.js';
import { KnowledgeModule } from '../knowledge/knowledge.module.js';
import { RoadmapController } from './roadmap.controller.js';
import { RoadmapService } from './roadmap.service.js';

@Module({
  imports: [KnowledgeModule],
  controllers: [RoadmapController],
  providers: [RoadmapService, AuthGuard, InternalGuard, RoleGuard, ActiveAccountGuard],
})
export class RoadmapModule {}
