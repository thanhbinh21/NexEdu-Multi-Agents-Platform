import { Module } from '@nestjs/common';
import { AuthGuard, InternalGuard } from '@lms/nestjs-common';
import { AgentAccountGuard } from '../../../common/auth/active-account.guard.js';
import { AgentOwnerModule } from '../agent-owner.module.js';
import { AgentAiClient } from '../clients/ai-service-client.js';
import {
  CompanionAttachmentAuthorizationController,
  LearningCompanionFacadeController,
  LearningOperatorFacadeController,
} from './agent-facade.controller.js';

@Module({
  imports: [AgentOwnerModule],
  controllers: [
    LearningOperatorFacadeController,
    LearningCompanionFacadeController,
    CompanionAttachmentAuthorizationController,
  ],
  providers: [
    AuthGuard,
    AgentAccountGuard,
    InternalGuard,
    {
      provide: AgentAiClient,
      useFactory: () => new AgentAiClient(),
    },
  ],
  exports: [AgentAiClient],
})
export class AgentFacadeModule {}
