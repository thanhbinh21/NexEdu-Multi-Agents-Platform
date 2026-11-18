import { Module } from '@nestjs/common';
import { AuthGuard, InternalGuard, RoleGuard } from '@lms/nestjs-common';
import { ActiveAccountGuard } from '../../auth/active-account.guard.js';
import { EditorialMappingModule } from '../editorial-mapping/editorial-mapping.module.js';
import { CreatorLearningPathController } from './api/creator-learning-path.controller.js';
import { CreatorLearningPathService } from './application/creator-learning-path.service.js';
import { CreatorPathGovernanceService } from './application/creator-path-governance.service.js';

@Module({
  imports: [EditorialMappingModule],
  controllers: [CreatorLearningPathController],
  providers: [AuthGuard, InternalGuard, RoleGuard, ActiveAccountGuard, CreatorLearningPathService, CreatorPathGovernanceService],
})
export class CreatorPathModule {}
