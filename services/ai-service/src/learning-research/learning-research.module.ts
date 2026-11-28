import { Module } from '@nestjs/common';
import { InternalGuard, ServiceTokenGuard } from '@lms/nestjs-common';
import { PrismaModule } from '../infrastructure/prisma/prisma.module.js';
import { PrismaService } from '../infrastructure/prisma/prisma.service.js';
import { CapabilitiesModule } from '../capabilities/capabilities.module.js';
import { AiCapabilityService } from '../capabilities/ai-capability.service.js';
import { AiRequestOptimizerService } from '../capabilities/ai-request-optimizer.service.js';
import { ResearchTaskService } from './research-task.service.js';
import { AiUseGuard } from '../integrations/auth/ai-use.guard.js';
import { ResearchRunnerService } from './research-runner.service.js';
import { ResearchHandoffService } from './research-handoff.service.js';
import { ResearchGraphService } from './research-graph.js';
import { ResearchController } from './research.controller.js';
import { ResearchPdfRendererService } from './report/research-pdf-renderer.service.js';

@Module({
  imports: [PrismaModule, CapabilitiesModule],
  controllers: [ResearchController],
  providers: [
    AiUseGuard,
    ServiceTokenGuard,
    InternalGuard,
    ResearchGraphService,
    ResearchPdfRendererService,
    {
      provide: ResearchTaskService,
      inject: [PrismaService, AiRequestOptimizerService, AiCapabilityService],
      useFactory: (
        prisma: PrismaService,
        optimizer: AiRequestOptimizerService,
        capabilityService: AiCapabilityService,
      ) => new ResearchTaskService(prisma, optimizer, capabilityService),
    },
    {
      provide: ResearchRunnerService,
      inject: [PrismaService, AiCapabilityService, ResearchTaskService, ResearchGraphService],
      useFactory: (
        prisma: PrismaService,
        capabilities: AiCapabilityService,
        tasks: ResearchTaskService,
        graph: ResearchGraphService,
      ) => new ResearchRunnerService(prisma, capabilities, tasks, graph),
    },
    {
      provide: ResearchHandoffService,
      inject: [PrismaService],
      useFactory: (prisma: PrismaService) => new ResearchHandoffService(prisma),
    },
  ],
  exports: [ResearchTaskService, ResearchRunnerService, ResearchHandoffService, ResearchPdfRendererService],
})
export class LearningResearchModule {}
