import { Module } from '@nestjs/common';
import { AuthGuard, InternalGuard, RoleGuard } from '@lms/nestjs-common';
import { ActiveAccountGuard } from '../../../auth/active-account.guard.js';
import { KnowledgeController } from './knowledge.controller.js';
import { KnowledgeService } from './knowledge.service.js';

@Module({
  controllers: [KnowledgeController],
  providers: [KnowledgeService, AuthGuard, InternalGuard, RoleGuard, ActiveAccountGuard],
  exports: [KnowledgeService],
})
export class KnowledgeModule {}
