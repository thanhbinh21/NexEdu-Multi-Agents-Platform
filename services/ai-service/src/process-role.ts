import { applyEnvFileContents } from '@lms/env-validator';
import { developmentSession } from './agent-core/policies/development-session.js';

export const applyLocalEnvDefaults = applyEnvFileContents;

export type AiProcessRole = 'api' | 'dispatcher' | 'worker' | 'combined';

export function resolveAiProcessRole(env: NodeJS.ProcessEnv = process.env): AiProcessRole {
  const role = env.AI_PROCESS_ROLE ?? 'api';
  if (role !== 'api' && role !== 'dispatcher' && role !== 'worker' && role !== 'combined') {
    throw new Error('INVALID_AI_PROCESS_ROLE');
  }
  if (role === 'combined' && env.NODE_ENV !== 'development') throw new Error('AI_COMBINED_ROLE_DEVELOPMENT_ONLY');
  return role;
}

export function isAiQualificationRuntime(env: NodeJS.ProcessEnv = process.env): boolean {
  return env.AI_QUALIFICATION_MODE === 'CHECK' || env.AI_QUALIFICATION_MODE === 'LIVE' || env.AI_QUALIFICATION_MODE === 'VIBI';
}
export function canRunAiInlinePumps(role: AiProcessRole): boolean {
  return !isAiQualificationRuntime() && process.env.NEXEDU_AGENT_BROWSER_LIVE_JSON === undefined && !developmentSession() && role === 'combined';
}
export function canDispatchAiJobs(role: AiProcessRole): boolean { return !isAiQualificationRuntime() && (role === 'dispatcher' || role === 'combined'); }
export function canConsumeAiJobs(role: AiProcessRole): boolean { return !isAiQualificationRuntime() && (role === 'worker' || role === 'combined'); }

export function applyProviderDispatchForRole(role: AiProcessRole, env: NodeJS.ProcessEnv): void {
  if (role === 'dispatcher') {
    env.AI_PROVIDER_DISPATCH_ENABLED = 'false';
    for (const key of Object.keys(env)) {
      if (/^NEXEDU_AI_SECRET_/iu.test(key)) delete env[key];
    }
  }
}


