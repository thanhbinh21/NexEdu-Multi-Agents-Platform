import { Module } from '@nestjs/common';
import { AuthGuard, InternalGuard, RoleGuard } from '@lms/nestjs-common';
import { ActiveAccountGuard } from '../../../auth/active-account.guard.js';
import { LearningPathCatalogController } from './learning-path-catalog.controller.js';
import { LearningPathCatalogService } from './learning-path-catalog.service.js';

@Module({
  controllers: [LearningPathCatalogController],
  providers: [LearningPathCatalogService, AuthGuard, InternalGuard, RoleGuard, ActiveAccountGuard],
  exports: [LearningPathCatalogService],
})
export class CatalogModule {}
