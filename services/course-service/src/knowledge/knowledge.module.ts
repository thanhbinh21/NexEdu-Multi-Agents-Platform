import { Module } from '@nestjs/common';
import { AuthGuard, InternalGuard, RoleGuard } from '@lms/nestjs-common';
import { ActiveAccountGuard } from '../auth/active-account.guard.js';
import { KnowledgeController } from './knowledge.controller.js';
import { KnowledgeService } from './knowledge.service.js';
import { KnowledgeResourceMappingController } from './resource-mapping.controller.js';
import { KnowledgeResourceMappingService } from './resource-mapping.service.js';

@Module({
  controllers: [KnowledgeController, KnowledgeResourceMappingController],
  providers: [KnowledgeService, KnowledgeResourceMappingService, AuthGuard, InternalGuard, RoleGuard, ActiveAccountGuard],
  exports: [KnowledgeService, KnowledgeResourceMappingService],
})
export class KnowledgeModule {}
