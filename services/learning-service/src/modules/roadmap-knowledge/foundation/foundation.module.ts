import { Module } from '@nestjs/common';
import { AdminGuard, AuthGuard, CreatorGuard, InternalGuard } from '@lms/nestjs-common';
import { FoundationController, FoundationFeatureInterceptor } from './foundation.controller.js';
import { RetrievalDefinitionController } from '../knowledge/retrieval-definition.controller.js';
import { ObservationController } from './observation.controller.js';
import { ActiveAccountGuard } from '../../../common/auth/active-account.guard.js';

@Module({
  controllers: [FoundationController, ObservationController, RetrievalDefinitionController],
  providers: [AdminGuard, AuthGuard, CreatorGuard, InternalGuard, ActiveAccountGuard, FoundationFeatureInterceptor],
})
export class FoundationModule {}
