import { Module } from '@nestjs/common';
import { InternalGuard } from '@lms/nestjs-common';
import { COMPANION_BOUNDS } from '@lms/types';
import { PrismaModule } from '../infrastructure/prisma/prisma.module.js';
import { PrismaService } from '../infrastructure/prisma/prisma.service.js';
import { CapabilitiesModule } from '../capabilities/capabilities.module.js';
import { IntegrationsModule } from '../integrations/integrations.module.js';
import { AiCapabilityService } from '../capabilities/ai-capability.service.js';
import { AiRequestOptimizerService } from '../capabilities/ai-request-optimizer.service.js';
import { QUALIFICATION_CALL_BUDGET, type QualificationCallBudget } from '../capabilities/qualification-call-budget.js';
import { loadAiPolicy } from '../agent-core/policies/ai-policy.js';
import { RemoteOwnerClient } from '../integrations/learning/remote-owner.client.js';
import { AgentAccountClient } from '../integrations/auth/agent-account.client.js';
import { OperatorModule } from '../learning-operator/operator.module.js';
import { OperatorTaskService } from '../learning-operator/operator-task.service.js';
import { LearningResearchModule } from '../learning-research/learning-research.module.js';
import { ResearchDelegationService } from '../learning-research/research-delegation.service.js';
import { ResearchTaskService } from '../learning-research/research-task.service.js';
import { AiCompanionProvider } from './providers/ai-companion.provider.js';
import { CompanionAttachmentClient } from '../integrations/media/companion-attachment.client.js';
import { CompanionGrounding } from './companion-grounding.js';
import { RemoteCompanionContextResolver } from './remote-companion-context.js';
import { getPublicRoadmapCatalog } from './course-roadmap.source.js';
import { CompanionService, type CompanionRuntimeConfig } from './companion.service.js';
import { CompanionController } from './companion.controller.js';
import { AiUseGuard } from '../integrations/auth/ai-use.guard.js';
import { UnifiedCompanionService } from './unified-companion.service.js';
import { StudySessionService } from './study-session.service.js';
import { UnifiedWorkspaceService } from './unified-workspace.service.js';
import { ChildTaskService } from '../agent-core/child-task.service.js';

function loadCompanionRuntimeConfig(): CompanionRuntimeConfig {
  const policy = loadAiPolicy(process.env, true);
  const operator = policy.operator;
  const companion = policy.companion;
  const enabled = true;
  return {
    enabled,
    mode: enabled ? 'PROVIDER' : 'OFF',
    reason: enabled ? 'READY' : 'OFF',
    policyVersion: companion.policyVersion || 'companion-off',
    profileVersion: companion.profileVersion,
    termsVersion: companion.termsVersion,
    maxSlots: operator.maxSlots,
    maxLiveJobs: operator.maxLiveTasks,
    turnsPerActorDay: null,
    turnsPerProfileDay: null,
    payloadRetentionMs: (companion.payloadRetentionDays ?? 7) * 86_400_000,
    metadataRetentionMs: (companion.metadataRetentionDays ?? 30) * 86_400_000,
    leaseMs: operator.leaseMs,
    turnTimeoutMs: 150_000,
    retrievalTimeoutMs: COMPANION_BOUNDS.retrievalTimeoutMs,
    imagePolicy: companion.imagePolicy,
  };
}

@Module({
  imports: [PrismaModule, CapabilitiesModule, IntegrationsModule, OperatorModule, LearningResearchModule],
  controllers: [CompanionController],
  providers: [
    AiUseGuard,
    InternalGuard,
    CompanionGrounding,
    {
      provide: AiCompanionProvider,
      inject: [AiCapabilityService],
      useFactory: (capabilities: AiCapabilityService) => new AiCompanionProvider(capabilities),
    },
    {
      provide: RemoteCompanionContextResolver,
      inject: [RemoteOwnerClient],
      useFactory: (owner: RemoteOwnerClient) => new RemoteCompanionContextResolver(owner),
    },
    {
      provide: UnifiedCompanionService,
      inject: [PrismaService, AiCapabilityService, CompanionGrounding, RemoteCompanionContextResolver, AgentAccountClient],
      useFactory: (prisma: PrismaService, cpm: AiCapabilityService, grounding: CompanionGrounding,
        contexts: RemoteCompanionContextResolver, auth: AgentAccountClient) => {
        const runtime = new UnifiedCompanionService(prisma, cpm, grounding, contexts, {
          enabled: () => true, assertActive: actor => auth.assertActive(actor),
        });
        cpm.registerUnifiedSourceRevalidation((packet, signal, profileId) => runtime.assertPacketCurrent({
          userId: packet.ownerId, userRole: 'learner', traceId: packet.runId,
        }, packet, signal, profileId));
        return runtime;
      },
    },
    { provide: StudySessionService, inject: [UnifiedCompanionService], useFactory: (runtime: UnifiedCompanionService) => new StudySessionService(runtime) },
    { provide: ChildTaskService, inject: [UnifiedCompanionService], useFactory: (runtime: UnifiedCompanionService) => new ChildTaskService(runtime) },
    { provide: UnifiedWorkspaceService, inject: [UnifiedCompanionService, ChildTaskService],
      useFactory: (runtime: UnifiedCompanionService, children: ChildTaskService) => new UnifiedWorkspaceService(runtime, children) },
    {
      provide: CompanionService,
      inject: [
        PrismaService,
        AiCompanionProvider,
        CompanionGrounding,
        AgentAccountClient,
        OperatorTaskService,
        RemoteCompanionContextResolver,
        CompanionAttachmentClient,
        QUALIFICATION_CALL_BUDGET,
        AiRequestOptimizerService,
        ResearchDelegationService,
        ResearchTaskService,
        UnifiedCompanionService,
        StudySessionService,
        ChildTaskService,
        UnifiedWorkspaceService,
      ],
      useFactory: (
        prisma: PrismaService,
        provider: AiCompanionProvider,
        grounding: CompanionGrounding,
        auth: AgentAccountClient,
        operatorTasks: OperatorTaskService,
        contexts: RemoteCompanionContextResolver,
        attachments: CompanionAttachmentClient,
        qualificationBudget: QualificationCallBudget | undefined,
        optimizer: AiRequestOptimizerService,
        researchDelegations: ResearchDelegationService,
        researchTasks: ResearchTaskService,
        unified: UnifiedCompanionService,
        study: StudySessionService,
        children: ChildTaskService,
        workspace: UnifiedWorkspaceService,
      ) => {
        const config = loadCompanionRuntimeConfig();
        unified.attachDelegation({
          readSession: (actor, conversationId, id) => study.get(actor, conversationId, id),
          readArtifact: (actor, conversationId, id) => workspace.artifact(actor, conversationId, id),
          delegate: (actor, run, decision, packet, signal, analysis, studyPlan) => {
            const normalized = decision.schemaVersion === 2
              ? decision
              : { schemaVersion: 1 as const, kind: 'DELEGATE' as const, childKind: decision.childKind, goal: decision.goal };
            return decision.childKind === 'STUDY_COACH'
              ? study.delegateFromMain(actor, run, normalized, packet, signal, undefined, analysis, studyPlan)
              : children.delegate(actor, run, normalized, packet, studyPlan);
          },
          handoffToStudyCoach: (actor, run, decision, packet, handoffContext, signal) =>
            study.delegateFromMain(actor, run, decision, packet, signal, handoffContext),
        });
        return new CompanionService(
          prisma,
          config,
          provider,
          grounding,
          (actor) => auth.assertActive(actor),
          operatorTasks,
          contexts,
          getPublicRoadmapCatalog,
          attachments,
          undefined,
          undefined,
          qualificationBudget,
          optimizer,
          async actor => {
            if (actor) await auth.assertActive(actor);
            try {
              const current = await provider.getCurrentProfile();
              return { enabled: current.enabled && current.configured, profileVersion: current.profileVersion, termsVersion: current.termsVersion };
            } catch {
              return { enabled: false, profileVersion: null, termsVersion: null };
            }
          },
          researchDelegations,
          researchTasks,
          unified,
          study,
        );
      },
    },
  ],
  exports: [CompanionService, UnifiedCompanionService, StudySessionService, UnifiedWorkspaceService, ChildTaskService],
})
export class CompanionModule {}
