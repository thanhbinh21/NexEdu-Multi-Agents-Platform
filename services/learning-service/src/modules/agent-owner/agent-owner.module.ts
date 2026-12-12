import { Module } from '@nestjs/common';
import { InternalGuard, ServiceTokenGuard } from '@lms/nestjs-common';
import { AiProviderClient } from '@lms/nestjs-common';
import { PrismaService } from '../../prisma/prisma.service.js';
import { PersonalRoadmapService } from '../roadmap-knowledge/roadmap/personal-roadmap.service.js';
import { RoadmapProgressModule } from '../roadmap-knowledge/roadmap/roadmap-progress.module.js';
import { getPublicRoadmapCatalog, getPublicRoadmapItem } from '../roadmap-knowledge/clients/course-roadmap-client.js';
import { resolveLearnerLessonContext } from '../learning/lesson-context-access.js';
import { CompanionContextResolver, readCompanionLearningEvidence } from './companion/companion-context.js';
import { resolveAgentOwnerActor } from '../../common/auth/active-account.guard.js';
import { AgentOwnerController } from './agent-owner.controller.js';
import { AgentOwnerService } from './agent-owner.service.js';
import { loadAgentOwnerPolicy } from './policies/agent-owner.policy.js';

@Module({
  imports: [RoadmapProgressModule],
  controllers: [AgentOwnerController],
  providers: [InternalGuard, ServiceTokenGuard,
    { provide: CompanionContextResolver, inject: [PrismaService, PersonalRoadmapService],
      useFactory: (prisma: PrismaService, owner: PersonalRoadmapService) => new CompanionContextResolver({
        roadmaps: owner, catalog: getPublicRoadmapCatalog, publicItem: getPublicRoadmapItem,
        resolveLesson: (actor, ref, signal) => resolveLearnerLessonContext(prisma, actor, ref, signal),
        readLearningEvidence: (actor, itemIds, signal) => readCompanionLearningEvidence(prisma, actor, itemIds, signal),
      }) },
    { provide: AgentOwnerService, inject: [PrismaService, PersonalRoadmapService, CompanionContextResolver],
      useFactory: (prisma: PrismaService, owner: PersonalRoadmapService, contexts: CompanionContextResolver) => {
        const ai = new AiProviderClient('learning-service');
        return new AgentOwnerService(prisma, owner, loadAgentOwnerPolicy(), resolveAgentOwnerActor, contexts,
          () => ai.getCapabilityProfile('operator-decision'));
      } },
  ],
  exports: [AgentOwnerService],
})
export class AgentOwnerModule {}
