import { resolveAiServiceEnv } from '@lms/env-validator';
import { loadAiPolicy } from './agent-core/policies/ai-policy.js';
import { resolveAiProcessRole } from './process-role.js';
export { applyLocalEnvDefaults, applyProviderDispatchForRole, canConsumeAiJobs, canDispatchAiJobs, canRunAiInlinePumps,
  isAiQualificationRuntime, resolveAiProcessRole } from './process-role.js';

export const AI_DEVELOPMENT_ENV_DEFAULTS = {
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
  return { port: resolveAiServiceEnv(env).PORT, processRole: resolveAiProcessRole(env),
    providerDispatchConfigured: policy.profiles.some((profile) => profile.configured) };
}
