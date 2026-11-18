import { Module } from '@nestjs/common';
import { InternalGuard } from '@lms/nestjs-common';
import { PrismaModule } from '../infrastructure/prisma/prisma.module.js';
import { PrismaService } from '../infrastructure/prisma/prisma.service.js';
import { CapabilitiesModule } from '../capabilities/capabilities.module.js';
import { IntegrationsModule } from '../integrations/integrations.module.js';
import { AiCapabilityError, AiCapabilityService } from '../capabilities/ai-capability.service.js';
import { QUALIFICATION_CALL_BUDGET, type QualificationCallBudget } from '../capabilities/qualification-call-budget.js';
import { AI_QUALIFICATION_RUNTIME, type AiQualificationRuntimeConfig } from '../qualification/qualification-runtime.js';
import { loadAiPolicy } from '../agent-core/policies/ai-policy.js';
import { CoursePublicClient } from '../integrations/course/course-public.client.js';
import { RemoteOwnerClient } from '../integrations/learning/remote-owner.client.js';
import { AgentAccountClient } from '../integrations/auth/agent-account.client.js';
import { operatorError, OperatorTaskService } from './operator-task.service.js';
import { OperatorTools } from './operator-tools.js';
import { AiDecisionProvider } from './providers/ai-decision.provider.js';
import { RemoteOperatorWriteBoundary } from './remote-operator-write.boundary.js';
import { OperatorRunnerService } from './operator-runner.service.js';
import { OperatorController } from './operator.controller.js';
import { AgentJobOutboxService } from './jobs/agent-job-outbox.service.js';

@Module({
  imports: [PrismaModule, CapabilitiesModule, IntegrationsModule],
  controllers: [OperatorController],
  providers: [
    InternalGuard,
    AgentJobOutboxService,
    {
      provide: RemoteOperatorWriteBoundary,
      inject: [PrismaService, RemoteOwnerClient],
      useFactory: (prisma: PrismaService, owner: RemoteOwnerClient) =>
        new RemoteOperatorWriteBoundary(prisma, owner),
    },
    {
      provide: AiDecisionProvider,
      inject: [AiCapabilityService],
      useFactory: (capabilities: AiCapabilityService) =>
        new AiDecisionProvider(capabilities),
    },
    {
      provide: OperatorTools,
      inject: [RemoteOwnerClient, CoursePublicClient],
      useFactory: (owner: RemoteOwnerClient, course: CoursePublicClient) =>
        new OperatorTools(owner, {
          getPublicRoadmapSnapshot: (requestId: string, traceId: string) =>
            course.getAgentSnapshot(requestId, traceId),
        }),
    },
    {
      provide: OperatorTaskService,
      inject: [PrismaService, AiCapabilityService],
      useFactory: (prisma: PrismaService, capabilities: AiCapabilityService) => {
        const policy = loadAiPolicy(process.env).operator;
        return new OperatorTaskService(prisma, policy, async () => {
          try { await capabilities.assertCapabilityAvailable('operator-decision', ['ai:operator:use']); }
          catch (error) {
            throw operatorError(error instanceof AiCapabilityError && error.code === 'QUOTA_EXCEEDED' ? 'CAPACITY_UNAVAILABLE' : 'UNAVAILABLE',
              error instanceof AiCapabilityError ? error.statusCode : 503);
          }
        }, requestId => capabilities.getUsageProjection('ai-service', requestId));
      },
    },
    {
      provide: OperatorRunnerService,
      inject: [
        OperatorTaskService,
        OperatorTools,
        AiDecisionProvider,
        RemoteOperatorWriteBoundary,
        RemoteOwnerClient,
        AgentAccountClient,
        QUALIFICATION_CALL_BUDGET,
        AI_QUALIFICATION_RUNTIME,
      ],
      useFactory: (
        tasks: OperatorTaskService,
        tools: OperatorTools,
        provider: AiDecisionProvider,
        boundary: RemoteOperatorWriteBoundary,
        owner: RemoteOwnerClient,
        auth: AgentAccountClient,
        qualificationBudget: QualificationCallBudget | undefined,
        qualificationRuntime: AiQualificationRuntimeConfig | undefined,
      ) =>
        new OperatorRunnerService(
          tasks,
          tools,
          provider,
          boundary,
          owner,
          (actor) => auth.assertActive(actor),
          qualificationBudget,
          qualificationRuntime,
        ),
    },
  ],
  exports: [OperatorTaskService, OperatorRunnerService],
})
export class OperatorModule {}
