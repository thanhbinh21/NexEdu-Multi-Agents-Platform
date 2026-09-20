import { Module } from '@nestjs/common';
import { AdminGuard, AuthGuard, InstructorGuard, InternalGuard } from '@lms/nestjs-common';
import { FoundationController, FoundationFeatureInterceptor } from './foundation.controller.js';
import { RetrievalDefinitionController } from './retrieval-definition.controller.js';
import { ObservationController } from './observation.controller.js';
import { KnowledgeStateService } from './knowledge-state.service.js';
import { GoalJourneyService } from './goal-journey.service.js';

@Module({
  controllers: [FoundationController, ObservationController, RetrievalDefinitionController],
  providers: [AdminGuard, AuthGuard, InstructorGuard, InternalGuard, FoundationFeatureInterceptor, KnowledgeStateService, GoalJourneyService],
})
export class FoundationModule {}
