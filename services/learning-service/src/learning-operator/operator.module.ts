import { Module } from '@nestjs/common';
import { getCacheClient } from '@lms/cache';
import { AuthGuard } from '@lms/nestjs-common';
import { ActiveAccountGuard, assertActiveLearningActor } from '../auth/active-account.guard.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { RoadmapProgressModule } from '../roadmap/roadmap-progress.module.js';
import { PersonalRoadmapService } from '../roadmap/personal-roadmap.service.js';
import { loadOperatorPolicy, loadOperatorBudgetConfig } from './operator-policy.js';
import { OperatorProvider } from './operator-provider.js';
import { GeminiOperatorProvider } from './gemini-operator-provider.js';
import { RedisGeminiQuotaStore } from './gemini-quota-store.js';
import { OperatorBudgetService } from './operator-budget.service.js';
import { OperatorTaskService } from './operator-task.service.js';
import { OperatorTools } from './operator-tools.js';
import { OperatorWriteBoundary } from './operator-write-boundary.js';
import { OperatorRunnerService } from './operator-runner.service.js';
import { OperatorController } from './operator.controller.js';

@Module({ imports: [RoadmapProgressModule], controllers: [OperatorController], providers: [AuthGuard, ActiveAccountGuard,
  { provide: OperatorTaskService, inject: [PrismaService], useFactory: (prisma: PrismaService) => new OperatorTaskService(prisma, loadOperatorPolicy()) },
  { provide: OperatorWriteBoundary, inject: [PrismaService, PersonalRoadmapService, OperatorTaskService],
    useFactory: (prisma: PrismaService, owner: PersonalRoadmapService, tasks: OperatorTaskService) => new OperatorWriteBoundary(prisma, owner, tasks.policy, assertActiveLearningActor) },
  { provide: OperatorRunnerService, inject: [OperatorTaskService, PersonalRoadmapService, OperatorWriteBoundary],
    useFactory: (tasks: OperatorTaskService, owner: PersonalRoadmapService, boundary: OperatorWriteBoundary) => {
      const policy = loadOperatorPolicy();
      const config = loadOperatorBudgetConfig(policy);
      const provider = policy.provider.id === 'gemini'
        ? new GeminiOperatorProvider(policy, fetch, undefined, undefined, new RedisGeminiQuotaStore(() => getCacheClient()))
        : new OperatorProvider(policy);
      return new OperatorRunnerService(tasks, new OperatorTools(owner), provider, boundary,
        assertActiveLearningActor, config ? new OperatorBudgetService(tasks.prisma, config) : undefined);
    } },
  ],
  exports: [OperatorTaskService],
})
export class OperatorModule {}
