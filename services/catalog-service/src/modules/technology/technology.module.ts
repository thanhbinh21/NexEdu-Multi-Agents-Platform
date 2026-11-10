import { Module } from '@nestjs/common';
import { AuthGuard, InternalGuard, RoleGuard } from '@lms/nestjs-common';
import { ActiveAccountGuard } from '../../auth/active-account.guard.js';
import { TechnologyController } from './technology.controller.js';
import { TechnologyInternalController } from './technology-internal.controller.js';
import { TechnologyIngestionService } from './technology-ingestion.service.js';
import { TechnologyRetentionService } from './technology-retention.service.js';
import { TechnologyContextQueryService } from './application/technology-context-query.service.js';

@Module({
  controllers: [TechnologyController, TechnologyInternalController],
  providers: [AuthGuard, RoleGuard, InternalGuard, ActiveAccountGuard, TechnologyIngestionService, TechnologyRetentionService, TechnologyContextQueryService],
  exports: [TechnologyIngestionService, TechnologyRetentionService, TechnologyContextQueryService],
})
export class TechnologyModule {}
