import { resolveAiServiceEnv } from '@lms/env-validator';
import { loadAiPolicy } from './agent-core/policies/ai-policy.js';
import { resolveAiProcessRole } from './process-role.js';
export { applyLocalEnvDefaults, applyProviderDispatchForRole, canConsumeAiJobs, canDispatchAiJobs, canRunAiInlinePumps,
  isAiQualificationRuntime, resolveAiProcessRole } from './process-role.js';

export function resolveAiServiceConfig(env: NodeJS.ProcessEnv = process.env) {
  const policy = loadAiPolicy(env, false);
  return { port: resolveAiServiceEnv(env).PORT, processRole: resolveAiProcessRole(env),
    providerDispatchConfigured: policy.profiles.some((profile) => profile.configured) };
}
