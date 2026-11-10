import { Module } from '@nestjs/common';
import { AuthGuard, InternalGuard, RoleGuard, ServiceTokenGuard } from '@lms/nestjs-common';
import { ActiveAccountGuard } from '../../auth/active-account.guard.js';
import { RoadmapCatalogModule } from '../roadmap-catalog/roadmap-catalog.module.js';
import { CreatorItemMappingController } from './api/creator-item-mapping.controller.js';
import { CreatorResourceController } from './api/creator-resource.controller.js';
import { CreatorItemMappingService } from './application/creator-item-mapping.service.js';
import { CreatorResourceResolver } from './application/creator-resource-resolver.js';
import { KnowledgeResourceCompatibilityModule } from './knowledge-compat/knowledge-resource-compatibility.module.js';

@Module({
  imports: [RoadmapCatalogModule, KnowledgeResourceCompatibilityModule],
  controllers: [CreatorItemMappingController, CreatorResourceController],
  providers: [CreatorItemMappingService, CreatorResourceResolver, AuthGuard, InternalGuard, RoleGuard, ServiceTokenGuard, ActiveAccountGuard],
  exports: [RoadmapCatalogModule, CreatorItemMappingService, CreatorResourceResolver],
})
export class EditorialMappingModule {}
