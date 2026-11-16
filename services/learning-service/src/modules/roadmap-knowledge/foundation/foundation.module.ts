import { Module } from '@nestjs/common';
import { AdminGuard, AuthGuard, CreatorGuard, InternalGuard } from '@lms/nestjs-common';
import { FoundationController, FoundationFeatureInterceptor } from './foundation.controller.js';
import { RetrievalDefinitionController } from '../knowledge/retrieval-definition.controller.js';
import { ObservationController } from './observation.controller.js';
import { KnowledgeStateService } from '../knowledge/knowledge-state.service.js';
import { GoalJourneyService } from './goal-journey.service.js';
import { PersonalPathController } from './personal-path.controller.js';
import { PersonalPathService } from './personal-path.service.js';
import { ActiveAccountGuard } from '../../../common/auth/active-account.guard.js';

@Module({
  controllers: [FoundationController, PersonalPathController, ObservationController, RetrievalDefinitionController],
  providers: [AdminGuard, AuthGuard, CreatorGuard, InternalGuard, ActiveAccountGuard, FoundationFeatureInterceptor, KnowledgeStateService, GoalJourneyService, PersonalPathService],
})
export class FoundationModule {}
