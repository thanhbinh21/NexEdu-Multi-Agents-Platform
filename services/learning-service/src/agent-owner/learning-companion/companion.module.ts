import { CompanionContextResolver } from './companion-context.js';
import { PersonalRoadmapService } from '../../roadmap-knowledge/roadmap/personal-roadmap.service.js';
import { getPublicRoadmapCatalog, getPublicRoadmapItem } from '../../roadmap-knowledge/roadmap/course-roadmap-client.js';
import { resolveLearnerLessonContext } from '../../learning/lesson-context-access.js';
import { Module } from '@nestjs/common';
import { getCacheClient } from '@lms/cache';
import { AuthGuard, InternalGuard } from '@lms/nestjs-common';
import { COMPANION_BOUNDS } from '@lms/types';
import { AI_POLICY, invalidAiEnvironmentKeys } from '../ai/ai-policy.js';
import { AgentAccountGuard, assertAgentLearningActor } from '../../auth/active-account.guard.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import { loadOperatorBudgetConfig, loadOperatorPolicy } from '../learning-operator/operator-policy.js';
import type { OperatorBudgetConfig, OperatorPolicy } from '../learning-operator/operator-policy.js';
import { OperatorBudgetService } from '../learning-operator/operator-budget.service.js';
import { GeminiOperatorProvider, type GeminiFunctionProviderConfig } from '../learning-operator/gemini-operator-provider.js';
import { RedisGeminiQuotaStore } from '../learning-operator/gemini-quota-store.js';
import { CompanionAttachmentAuthorizationController, CompanionController } from './companion.controller.js';
import { CompanionService, type CompanionRuntimeConfig } from './companion.service.js';
import { CompanionGrounding } from './companion-grounding.js';
import { CompanionProvider, type CompanionProviderConfig } from './companion-provider.js';

import { OperatorModule } from '../learning-operator/operator.module.js';
import { OperatorTaskService } from '../learning-operator/operator-task.service.js';

type Env = Record<string, string | undefined>;
export type LoadedCompanionConfig = {
  runtime: CompanionRuntimeConfig;
  provider: CompanionProviderConfig;
  gemini?: GeminiFunctionProviderConfig;
  budget?: OperatorBudgetConfig;
};

function list(value: string | undefined): string[] {
  if (!value?.trim()) return [];
  const items = value.split(',').map((item) => item.trim());
  return items.every(Boolean) ? [...new Set(items)] : [];
}

function approved(env: Env, name: string) { return env[name]?.trim() === 'true'; }

const IMAGE_REQUEST_BYTES = 8 * 1024 * 1024;

function companionBudget(policy: OperatorPolicy, profileVersion: string, termsVersion: string, routeKey: string,
  maxProtocolBytes: number): OperatorBudgetConfig | undefined {
  return loadOperatorBudgetConfig({
    ...policy,
    providerEnabled: true,
    maxCalls: 1,
    provider: {
      ...policy.provider,
      id: 'gemini',
      apiKey: routeKey,
      model: AI_POLICY.geminiTasks.companion,
      profileVersion,
      termsVersion,
      maxInputTokens: COMPANION_BOUNDS.inputTokens,
      maxProtocolBytes,
      maxOutputTokens: COMPANION_BOUNDS.answerTokens,
    },
  });
}

export function loadCompanionConfig(env: Env = process.env): LoadedCompanionConfig {
  const operator = loadOperatorPolicy(env);
  const requestedMode = env.NEXEDU_COMPANION_PROVIDER?.trim().toLowerCase() ?? 'disabled';
  const nodeEnv = env.NODE_ENV?.trim() ?? '';
  const allowedActors = list(env.NEXEDU_COMPANION_ALLOWED_ACTORS);
  const { profileVersion, termsVersion, policyVersion, payloadRetentionDays, metadataRetentionDays } = AI_POLICY.companion;
  const profileApproved = env.NEXEDU_COMPANION_APPROVED_POLICY?.trim() === AI_POLICY.companion.approvalVersion
    && !invalidAiEnvironmentKeys(env).some(key => key.startsWith('NEXEDU_COMPANION_') || key === 'COMPANION_APPROVED_SOURCE_USE_BASES');
  const maxSlots = operator.maxSlots;
  const maxLiveJobs = operator.maxLiveTasks;
  const commonConfigReady = Boolean(policyVersion && profileVersion && profileVersion.length <= 60 && termsVersion
    && termsVersion.length <= 100 && payloadRetentionDays === COMPANION_BOUNDS.payloadRetentionDays
    && metadataRetentionDays === COMPANION_BOUNDS.metadataRetentionDays && operator.maxActorTasks === 1 && maxSlots >= 1 && maxSlots <= 2
    && maxLiveJobs >= 1 && maxLiveJobs <= 20 && operator.leaseMs > 0 && operator.leaseMs <= 30_000);

  let reason: CompanionRuntimeConfig['reason'] = 'OFF';
  let mode: CompanionRuntimeConfig['mode'] = 'OFF';
  let provider: CompanionProviderConfig = { mode: 'disabled' };
  let gemini: GeminiFunctionProviderConfig | undefined;
  let budget: OperatorBudgetConfig | undefined;

  if (approved(env, 'NEXEDU_COMPANION_ENABLED')) {
    if (!profileApproved) {
      reason = 'POLICY_NOT_APPROVED';
    } else if (!commonConfigReady || !['scripted', 'gemini'].includes(requestedMode) || requestedMode === 'scripted' && !allowedActors.length) {
      reason = 'CONFIG_MISSING';
    } else if (nodeEnv !== 'development') {
      reason = 'POLICY_NOT_APPROVED';
    } else if (requestedMode === 'scripted') {
      if (!approved(env, 'NEXEDU_COMPANION_SCRIPTED_MODE_APPROVED')) reason = 'POLICY_NOT_APPROVED';
      else {
        mode = 'SCRIPTED'; reason = 'READY';
        provider = { mode: 'scripted', nodeEnv, scriptModeApproved: true };
      }
    } else if (!approved(env, 'NEXEDU_COMPANION_PROVIDER_OPERATION_APPROVED')) {
      reason = 'POLICY_NOT_APPROVED';
    } else {
      const route = operator.geminiRoute;
      const projectId = env.NEXEDU_COMPANION_GEMINI_PROJECT_ID?.trim();
      const project = projectId ? route?.projects.find(p => p.projectId === projectId) : route?.projects[0];
      const model = AI_POLICY.geminiTasks.companion;
      const routeKey = project ? env[project.apiKeyEnv]?.trim() ?? '' : '';
      const textProtocolBytes = operator.provider.maxProtocolBytes;
      budget = routeKey && textProtocolBytes ? companionBudget(operator, profileVersion, termsVersion, routeKey, IMAGE_REQUEST_BYTES) : undefined;
      if (!route || !route.projects.length || !route.projects.every((project) => project.freeTier && project.verified && project.authorized)
        || !project || !model || !route.chain.includes(model as typeof route.chain[number])
        || !routeKey || !textProtocolBytes || !env.CACHE_REDIS_URL?.trim() || !budget) {
        reason = 'DEPENDENCY_UNAVAILABLE';
        budget = undefined;
      } else {
        // Explicit route selection; exhaustion never rotates projects or models.
        const chain = route.chain.filter(candidate => candidate === model);
        const companionRoute = { ...route, enabled: true, projects: [project], chain,
          capabilities: { provider: 'gemini' as const, enabled: true, chain, projectCount: 1 } };
        gemini = { enabled: true, profileVersion, apiKey: routeKey, maxInputTokens: COMPANION_BOUNDS.inputTokens,
          maxProtocolBytes: IMAGE_REQUEST_BYTES, maxOutputTokens: COMPANION_BOUNDS.answerTokens, route: companionRoute };
        provider = { mode: 'gemini', nodeEnv, enabled: true, operationApproved: true,
          maxProtocolBytes: textProtocolBytes, maxImageProtocolBytes: IMAGE_REQUEST_BYTES };
        mode = 'GEMINI'; reason = 'READY';
      }
    }
  }

  return {
    runtime: {
      enabled: reason === 'READY', mode, reason, policyVersion: policyVersion || 'companion-off',
      profileVersion, termsVersion, allowedActors,
      maxSlots, maxLiveJobs, turnsPerActorDay: null, turnsPerProfileDay: null,
      payloadRetentionMs: (payloadRetentionDays ?? 0) * 86_400_000,
      metadataRetentionMs: (metadataRetentionDays ?? 0) * 86_400_000,
      leaseMs: operator.leaseMs, turnTimeoutMs: COMPANION_BOUNDS.turnTimeoutMs, retrievalTimeoutMs: COMPANION_BOUNDS.retrievalTimeoutMs,
      imagePolicy: AI_POLICY.companion.imagePolicy,
    },
    provider,
    ...(gemini ? { gemini } : {}),
    ...(budget ? { budget } : {}),
  };
}

@Module({
  imports: [OperatorModule],
  controllers: [CompanionController, CompanionAttachmentAuthorizationController],
  providers: [AuthGuard, AgentAccountGuard, InternalGuard, CompanionGrounding,
    {
      provide: CompanionService,
      inject: [PrismaService, CompanionGrounding, OperatorTaskService],
      useFactory: (prisma: PrismaService, grounding: CompanionGrounding, operatorTasks: OperatorTaskService) => {
        const config = loadCompanionConfig();
        const gemini = config.gemini
          ? new GeminiOperatorProvider(config.gemini, fetch, undefined, undefined, new RedisGeminiQuotaStore(() => getCacheClient()))
          : undefined;
        const roadmapService = new PersonalRoadmapService(prisma);
        return new CompanionService(prisma, config.runtime, new CompanionProvider(config.provider, gemini),
          grounding, config.budget ? new OperatorBudgetService(prisma, config.budget) : undefined, assertAgentLearningActor, operatorTasks,
          new CompanionContextResolver({roadmaps: roadmapService, catalog: getPublicRoadmapCatalog,
            publicItem: getPublicRoadmapItem, resolveLesson: (actor, ref, signal) => resolveLearnerLessonContext(prisma, actor, ref, signal)}),
          roadmapService);
      },
    },
  ],
})
export class CompanionModule {}
