import { Module } from '@nestjs/common';
import { AuthGuard, InternalGuard, RoleGuard, ServiceTokenGuard } from '@lms/nestjs-common';
import { ActiveAccountGuard } from '../../auth/active-account.guard.js';
import { KnowledgeResourceCompatibilityModule } from '../editorial-mapping/knowledge-compat/knowledge-resource-compatibility.module.js';
import { RoadmapController } from './api/roadmap.controller.js';
import { RoadmapService } from './application/roadmap.service.js';

@Module({
  imports: [KnowledgeResourceCompatibilityModule],
  controllers: [RoadmapController],
  providers: [RoadmapService, AuthGuard, InternalGuard, ServiceTokenGuard, RoleGuard, ActiveAccountGuard],
  exports: [RoadmapService],
})
export class RoadmapCatalogModule {}
