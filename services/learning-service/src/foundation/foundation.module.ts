import { Module } from '@nestjs/common';
import { AdminGuard, AuthGuard, InstructorGuard } from '@lms/nestjs-common';
import { FoundationController, FoundationFeatureInterceptor } from './foundation.controller.js';
import { ObservationController } from './observation.controller.js';
import { KnowledgeStateService } from './knowledge-state.service.js';
import { GoalJourneyService } from './goal-journey.service.js';

@Module({
  controllers: [FoundationController, ObservationController],
  providers: [AdminGuard, AuthGuard, InstructorGuard, FoundationFeatureInterceptor, KnowledgeStateService, GoalJourneyService],
})
export class FoundationModule {}
