import { Module, Optional, type OnModuleDestroy, type OnModuleInit } from '@nestjs/common';
import { InternalGuard, ServiceTokenGuard } from '@lms/nestjs-common';
import { PrismaModule } from '../../infrastructure/prisma/prisma.module.js';
import { PrismaService } from '../../infrastructure/prisma/prisma.service.js';
import { CapabilitiesModule } from '../../capabilities/capabilities.module.js';
import { AiCapabilityService } from '../../capabilities/ai-capability.service.js';
import { IntegrationsModule } from '../../integrations/integrations.module.js';
import { AdminActorClient } from '../../integrations/auth/admin-actor.client.js';
import { OperatorModule } from '../operator.module.js';
import { OperatorTaskService } from '../operator-task.service.js';
import { CompanionModule } from '../../learning-companion/companion.module.js';
import { CompanionService } from '../../learning-companion/companion.service.js';
import { ChildTaskService } from '../../agent-core/child-task.service.js';
import { LearningResearchModule } from '../../learning-research/learning-research.module.js';
import { ResearchTaskService } from '../../learning-research/research-task.service.js';
import { ResearchRunnerService } from '../../learning-research/research-runner.service.js';
import { ResearchHandoffService } from '../../learning-research/research-handoff.service.js';
import { BackgroundJobsController } from './background-jobs.controller.js';
import { BackgroundJobRecoveryService } from './background-job-recovery.service.js';
import { BackgroundJobDispatcherService } from './background-job-dispatcher.service.js';
import { BackgroundJobWorkerService } from './background-job-worker.service.js';
import { OperatorRunnerService } from '../operator-runner.service.js';
import { resolveAiProcessRole, canDispatchAiJobs, canConsumeAiJobs } from '../../process-role.js';
import { AI_QUALIFICATION_RUNTIME, type AiQualificationRuntimeConfig } from '../../qualification/qualification-runtime.js';

@Module({
  imports: [PrismaModule, CapabilitiesModule, IntegrationsModule, OperatorModule, CompanionModule, LearningResearchModule],
  controllers: [BackgroundJobsController],
  providers: [ServiceTokenGuard, InternalGuard,
    {
      provide: BackgroundJobRecoveryService,
      inject: [PrismaService, AdminActorClient, AiCapabilityService, OperatorTaskService, CompanionService],
      useFactory: (prisma: PrismaService, auth: AdminActorClient, capabilities: AiCapabilityService,
        tasks: OperatorTaskService, companion: CompanionService) =>
        new BackgroundJobRecoveryService(prisma, auth, capabilities, tasks, companion),
    },
    {
      provide: BackgroundJobDispatcherService,
      inject: [PrismaService, BackgroundJobRecoveryService],
      useFactory: (prisma: PrismaService, recovery: BackgroundJobRecoveryService) =>
        new BackgroundJobDispatcherService(prisma, undefined, undefined, resolveAiProcessRole(), recovery),
    },
    {
      provide: BackgroundJobWorkerService,
      inject: [PrismaService, OperatorTaskService, CompanionService, OperatorRunnerService, BackgroundJobRecoveryService, AI_QUALIFICATION_RUNTIME, ResearchTaskService, ResearchRunnerService, ResearchHandoffService, ChildTaskService],
      useFactory: (prisma: PrismaService, tasks: OperatorTaskService, companion: CompanionService,
        runner: OperatorRunnerService, recovery: BackgroundJobRecoveryService, qualification: AiQualificationRuntimeConfig | undefined,
        researchTasks: ResearchTaskService, researchRunner: ResearchRunnerService, researchHandoff: ResearchHandoffService, children: ChildTaskService) =>
        new BackgroundJobWorkerService(prisma, tasks, companion, runner, undefined, recovery, resolveAiProcessRole(), undefined, qualification, researchTasks, researchRunner, researchHandoff, children),
    },
  ],
})
export class BackgroundJobsModule implements OnModuleInit, OnModuleDestroy {
  private readonly unsubscribes: Array<() => void> = [];

  constructor(
    private readonly dispatcher: BackgroundJobDispatcherService,
    @Optional() private readonly tasks?: OperatorTaskService,
    @Optional() private readonly companion?: CompanionService,
    @Optional() private readonly worker?: BackgroundJobWorkerService,
    @Optional() private readonly capabilityService?: AiCapabilityService,
    @Optional() private readonly researchTasks?: ResearchTaskService,
  ) {}

  onModuleInit(): void {
    const notify = () => this.dispatcher.notifyDue();
    if (this.tasks?.onJobEnqueued) this.unsubscribes.push(this.tasks.onJobEnqueued(notify));
    if (this.companion?.onJobEnqueued) this.unsubscribes.push(this.companion.onJobEnqueued(notify));
    if (this.researchTasks?.onJobEnqueued) this.unsubscribes.push(this.researchTasks.onJobEnqueued(notify));
    if (this.capabilityService?.registerBackgroundReadinessProbe) {
      const role = resolveAiProcessRole();
      if (canDispatchAiJobs(role) || canConsumeAiJobs(role)) {
        this.unsubscribes.push(this.capabilityService.registerBackgroundReadinessProbe(() => {
          if (canDispatchAiJobs(role) && !this.dispatcher.isReady()) return false;
          if (canConsumeAiJobs(role) && !this.worker?.isReady()) return false;
          return true;
        }));
      }
    }
  }

  onModuleDestroy(): void {
    while (this.unsubscribes.length) this.unsubscribes.pop()?.();
  }
}
