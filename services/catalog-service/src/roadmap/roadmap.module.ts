import { Module } from '@nestjs/common';
import { AuthGuard, InternalGuard, RoleGuard, ServiceTokenGuard } from '@lms/nestjs-common';
import { ActiveAccountGuard } from '../auth/active-account.guard.js';
import { KnowledgeModule } from '../knowledge/knowledge.module.js';
import { RoadmapCatalogModule } from '../modules/roadmap-catalog/roadmap-catalog.module.js';
import { CreatorItemMappingController } from './creator-item-mapping.controller.js';
import { CreatorItemMappingService } from './creator-item-mapping.service.js';
import { CreatorResourceController } from './creator-resource.controller.js';
import { CreatorResourceResolver } from './creator-resource-resolver.js';

@Module({
  imports: [KnowledgeModule, RoadmapCatalogModule],
  controllers: [CreatorItemMappingController, CreatorResourceController],
  providers: [
    CreatorItemMappingService,
    CreatorResourceResolver,
    AuthGuard,
    InternalGuard,
    ServiceTokenGuard,
    RoleGuard,
    ActiveAccountGuard,
  ],
  exports: [RoadmapCatalogModule, CreatorItemMappingService, CreatorResourceResolver],
})
export class RoadmapModule {}
