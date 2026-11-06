import { resolveAiServiceEnv } from '@lms/env-validator';
import { loadAiPolicy } from './agent-core/policies/ai-policy.js';

export function resolveAiServiceConfig(env: NodeJS.ProcessEnv = process.env) {
  const policy = loadAiPolicy(env, false);
  return { port: resolveAiServiceEnv(env).PORT, providerDispatchConfigured: policy.profiles.some((profile) => profile.configured) };
}
