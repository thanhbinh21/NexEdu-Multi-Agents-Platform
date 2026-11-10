import { Module } from '@nestjs/common';
import { AuthGuard, RoleGuard } from '@lms/nestjs-common';
import { ActiveAccountGuard } from '../../../auth/active-account.guard.js';
import { KnowledgeModule } from '../../legacy-compat/knowledge/knowledge.module.js';
import { KnowledgeResourceMappingController } from './resource-mapping.controller.js';
import { KnowledgeResourceMappingService } from './resource-mapping.service.js';

@Module({
  imports: [KnowledgeModule],
  controllers: [KnowledgeResourceMappingController],
  providers: [KnowledgeResourceMappingService, AuthGuard, RoleGuard, ActiveAccountGuard],
  exports: [KnowledgeResourceMappingService],
})
export class KnowledgeResourceCompatibilityModule {}
