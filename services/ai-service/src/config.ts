import { resolveAiServiceEnv } from '@lms/env-validator';
import { loadAiPolicy, validateProviderConfiguration } from './agent-core/policies/ai-policy.js';
import { resolveAiProcessRole } from './process-role.js';
export { applyLocalEnvDefaults, applyProviderDispatchForRole, canConsumeAiJobs, canDispatchAiJobs, canRunAiInlinePumps,
  isAiQualificationRuntime, resolveAiProcessRole } from './process-role.js';

export const AI_DEVELOPMENT_ENV_DEFAULTS = {
  NEXEDU_RESEARCH_QUALITY_ENABLED: 'true',
  NEXEDU_RESEARCH_GRAPH_ENABLED: 'true',
  NEXEDU_RESEARCH_V2_ENABLED: 'true',
  NEXEDU_MULTI_AGENT_V1_ENABLED: 'true',
  NEXEDU_INFERENCE_FALLBACK_ENABLED: 'true',
  AUTH_SERVICE_URL: 'http://localhost:3001',
  COURSE_SERVICE_URL: 'http://localhost:3002',
  LEARNING_SERVICE_URL: 'http://localhost:3006',
  PLATFORM_SERVICE_URL: 'http://localhost:3004',
} as const;

export function applyAiDevelopmentDefaults(env: NodeJS.ProcessEnv): void {
  if (env.NODE_ENV !== 'development') return;
  for (const [key, value] of Object.entries(AI_DEVELOPMENT_ENV_DEFAULTS)) {
    if (env[key] === undefined) env[key] = value;
  }
}

export function resolveAiServiceConfig(env: NodeJS.ProcessEnv = process.env) {
  const policy = loadAiPolicy(env, false);
  const providerValidation = validateProviderConfiguration(env,policy.canonicalRoutes?.status ?? null);
  if (!providerValidation.valid && !policy.canonicalRoutes) {
    throw new Error(`INVALID_AI_PROVIDER_CONFIG:${providerValidation.errors.join(',')}`);
  }
  return { port: resolveAiServiceEnv(env).PORT, processRole: resolveAiProcessRole(env),
    providerDispatchConfigured: policy.canonicalRoutes?.status === 'READY' || policy.profiles.some((profile) => profile.configured),
    ...(policy.canonicalRoutes ? {canonicalProviderConfigStatus:policy.canonicalRoutes.status} : {}),
    providerDiagnostics: policy.diagnostics };
}
