import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadServiceAuthConfig, loadServiceClientAuthConfig } from './integrations/service-client-auth.config.js';
import { applyAiDevelopmentDefaults } from './config.js';
import { applyLocalEnvDefaults, applyProviderDispatchForRole, resolveAiProcessRole } from './process-role.js';
import { browserLiveSession } from './qualification/browser-live-session.js';

export function loadLocalEnv(): void {
  const serviceDir = path.dirname(fileURLToPath(import.meta.url));
  const candidatePaths = [path.resolve(serviceDir, '../.env'), path.resolve(process.cwd(), 'services/ai-service/.env'), path.resolve(process.cwd(), '.env')];
  const envPath = candidatePaths.find(candidate => fs.existsSync(candidate));
  if (envPath) applyLocalEnvDefaults(fs.readFileSync(envPath, 'utf8'), process.env);
  applyAiDevelopmentDefaults(process.env);
}

export function configureAiRuntimeEnvironment() {
  const inboundAuth = loadServiceAuthConfig(process.env);
  process.env.SERVICE_AUTH_AUDIENCE = inboundAuth.audience;
  process.env.SERVICE_AUTH_KEYS = inboundAuth.keys;
  process.env.SERVICE_CLIENT_AUTH_KEYS = loadServiceClientAuthConfig(process.env);
  const processRole = resolveAiProcessRole();
  browserLiveSession();
  applyProviderDispatchForRole(processRole, process.env);
  if (processRole === 'dispatcher') {
    for (const key of Object.keys(process.env)) if (/^GEMINI_API_KEY(?:_[1-9][0-9]*)?$/u.test(key)) delete process.env[key];
    delete process.env.NEXEDU_GEMINI_PROJECTS_JSON;
    delete process.env.GROQ_API_KEY;
    delete process.env.VIBI_API_KEY;
    delete process.env.DEEPSEEK_API_KEY;
  }
  return processRole;
}
