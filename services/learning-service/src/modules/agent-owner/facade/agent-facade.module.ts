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
import { AgentWorkspaceDraftFacadeController } from './agent-workspace-draft.controller.js';
import { AGENT_QUALIFICATION_POLICY, AgentQualificationGuard, CompanionQualificationBindings, parseAgentQualificationPolicy } from './qualification-guard.js';

@Module({
  imports: [AgentOwnerModule],
  controllers: [
    LearningOperatorFacadeController,
    LearningCompanionFacadeController,
    CompanionAttachmentAuthorizationController,
    AgentWorkspaceDraftFacadeController,
  ],
  providers: [
    AuthGuard,
    AgentAccountGuard,
    InternalGuard,
    AgentQualificationGuard,
    { provide: AGENT_QUALIFICATION_POLICY, useFactory: () => parseAgentQualificationPolicy() },
    CompanionQualificationBindings,
    {
      provide: AgentAiClient,
      useFactory: () => new AgentAiClient(),
    },
  ],
  exports: [AgentAiClient],
})
export class AgentFacadeModule {}
