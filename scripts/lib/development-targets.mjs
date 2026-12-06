import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import pg from 'pg';
import { ownerCommandEnvironment } from './runtime-environment.mjs';

const { Client } = pg;
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');

// Retained only as recovery identities; active Course commands use the authorized local development database.
export const COURSE_V1_RECOVERY_TARGET = Object.freeze({ projectId: 'dawn-tooth-70396865', branchId: 'br-raspy-shadow-a1pugygt', endpointId: 'ep-nameless-star-a1z0mm2l', database: 'neondb', schema: 'public' });
export const COURSE_V2_RECOVERY_TARGET = Object.freeze({ projectId: null, branchId: null, endpointId: 'ep-quiet-smoke-b3mectpw', database: 'neondb', schema: 'public' });
export const COURSE_LOCAL_TARGET = Object.freeze({ kind: 'local', host: '127.0.0.1', port: '5433', database: 'nexedu_catalog', schema: 'public' });
export const AI_LOCAL_TARGET = Object.freeze({ kind: 'local', host: '127.0.0.1', port: '5433', database: 'nexedu_ai', schema: 'public' });

// Retained as recovery/source identities after Phase 1 & Phase 2 single-pass reconstruction (legacy neondb / course_db).
export const LEGACY_SOURCE_TARGETS = Object.freeze({
  auth: Object.freeze({ projectId: 'square-violet-23854542', branchId: 'br-flat-night-a1du0npf', endpointId: 'ep-odd-dew-a1dd5hjf', database: 'neondb', schema: 'public' }),
  ai: Object.freeze({ projectId: null, branchId: null, endpointId: 'ep-red-resonance-a1s78pyx', database: 'nexedu_ai', schema: 'public' }),
  course: Object.freeze({ kind: 'local', host: '127.0.0.1', port: '5433', database: 'course_db', schema: 'public' }),
  learning: Object.freeze({ projectId: 'purple-silence-92746698', branchId: 'br-cool-wave-aomwg864', endpointId: 'ep-delicate-recipe-aofisngl', database: 'neondb', schema: 'public' }),
  payment: Object.freeze({ projectId: 'twilight-silence-40516889', branchId: 'br-steep-night-a1z3qqaq', endpointId: 'ep-wandering-voice-a1z3qqaq', database: 'neondb', schema: 'public' }),
  media: Object.freeze({ projectId: 'falling-king-59735451', branchId: 'br-bitter-cell-a1os48o3', endpointId: 'ep-crimson-cake-a1f3018y', database: 'neondb', schema: 'public' }),
  notification: Object.freeze({ projectId: 'spring-night-94402267', branchId: 'br-gentle-wind-a1rem290', endpointId: 'ep-winter-frost-a1bhgaxo', database: 'neondb', schema: 'public' }),
});

export const DEVELOPMENT_SERVICE_TARGETS = Object.freeze({
  auth: Object.freeze({ projectId: 'square-violet-23854542', branchId: 'br-flat-night-a1du0npf', endpointId: 'ep-odd-dew-a1dd5hjf', database: 'nexedu_auth', schema: 'public' }),
  ai: AI_LOCAL_TARGET,
  course: COURSE_LOCAL_TARGET,
  learning: Object.freeze({ projectId: 'purple-silence-92746698', branchId: 'br-cool-wave-aomwg864', endpointId: 'ep-delicate-recipe-aofisngl', database: 'nexedu_learning', schema: 'public' }),
  payment: Object.freeze({ projectId: 'twilight-silence-40516889', branchId: 'br-steep-night-a1z3qqaq', endpointId: 'ep-wandering-voice-a1z3qqaq', database: 'nexedu_payment', schema: 'public' }),
  platform: Object.freeze({ projectId: 'spring-night-94402267', branchId: 'br-gentle-wind-a1rem290', endpointId: 'ep-winter-frost-a1bhgaxo', database: 'nexedu_platform', schema: 'public' }),
});

export const DEVELOPMENT_SERVICES = Object.freeze(Object.keys(DEVELOPMENT_SERVICE_TARGETS));

function parseEnvFile(filePath) {
  if (!fs.existsSync(filePath)) return {};
  return Object.fromEntries(
    fs.readFileSync(filePath, 'utf8')
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter((line) => line && !line.startsWith('#') && line.includes('='))
      .map((line) => {
        const index = line.indexOf('=');
        const key = line.slice(0, index).trim();
        const rawValue = line.slice(index + 1).trim();
        const value = rawValue.replace(/^(['"])(.*)\1$/, '$2');
        return [key, value];
      }),
  );
}

function expectedFor(service, projectRoot) {
  const expected = DEVELOPMENT_SERVICE_TARGETS[service];
  if (!expected) throw new Error(`Unknown owner service: ${service}`);
  const configPath = projectRoot && path.join(projectRoot, 'development-targets.local.json');
  if (configPath && fs.existsSync(configPath)) {
    let overrides;
    try {
      overrides = JSON.parse(fs.readFileSync(configPath, 'utf8'));
      if (!overrides || typeof overrides !== 'object' || Array.isArray(overrides)) throw new Error();
      for (const [owner, target] of Object.entries(overrides)) {
        if (owner === 'course' || !Object.hasOwn(DEVELOPMENT_SERVICE_TARGETS, owner)
          || !target || typeof target !== 'object' || Array.isArray(target)
          || Object.keys(target).some((key) => !['endpointId', 'projectId', 'branchId'].includes(key))
          || !/^ep-[a-z0-9]+(?:-[a-z0-9]+)*$/.test(target.endpointId)
          || target.endpointId.endsWith('-pooler')
          || ![target.projectId, target.branchId].every((value) => value === null || (typeof value === 'string' && /^[a-z0-9-]+$/.test(value)))) throw new Error();
      }
    } catch {
      throw new Error('Invalid local target configuration; only explicit Neon owner endpoint/project/branch identities are allowed. Course must remain local.');
    }
    if (Object.hasOwn(overrides, service)) return { ...expected, ...overrides[service] };
  }
  return expected;
}

export function assertDevelopmentTargetUrl(service, connectionString, { projectRoot } = {}) {
  const expected = expectedFor(service, projectRoot);
  let parsed;
  try {
    parsed = new URL(connectionString);
  } catch {
    throw new Error(`Refusing ${service}-service database target: URL is missing or invalid.`);
  }

  if (service === 'course' || service === 'ai') {
    const actualDatabase = decodeURIComponent(parsed.pathname.replace(/^\//, ''));
    const actualSchema = parsed.searchParams.get('schema') || 'public';
    if (!['postgres:', 'postgresql:'].includes(parsed.protocol)
      || parsed.hostname !== expected.host
      || parsed.port !== expected.port
      || actualDatabase !== expected.database
      || actualSchema !== expected.schema) {
      throw new Error(`Refusing ${service}-service database target: expected local host ${expected.host}:${expected.port}, database ${expected.database}, schema ${expected.schema}.`);
    }
    return Object.freeze({ service, ...expected, connectionString });
  }

  const endpointLabel = parsed.hostname.split('.')[0];
  const expectedHostLabels = new Set([expected.endpointId, `${expected.endpointId}-pooler`]);
  const actualDatabase = decodeURIComponent(parsed.pathname.replace(/^\//, ''));
  const actualSchema = parsed.searchParams.get('schema') || 'public';
  if (
    !['postgres:', 'postgresql:'].includes(parsed.protocol)
    || !/^[^.]+\.(?:c-\d+\.)?[a-z]{2}(?:-[a-z]+)+-\d+\.(?:aws|azure)\.neon\.tech$/.test(parsed.hostname)
    || !expectedHostLabels.has(endpointLabel)
    || actualDatabase !== expected.database
    || actualSchema !== expected.schema
  ) {
    throw new Error(`Refusing ${service}-service database target: expected Neon project ${expected.projectId}, branch ${expected.branchId}, endpoint ${expected.endpointId}, database ${expected.database}, schema ${expected.schema}.`);
  }

  return Object.freeze({ service, ...expected, endpointType: endpointLabel.endsWith('-pooler') ? 'pooler' : 'direct', connectionString });
}

/** Read-only importer boundary for the retained Neon AI usage source. */
export function assertAiHistorySourceUrl(connectionString) {
  let parsed;
  try { parsed = new URL(connectionString); } catch {
    throw new Error('Refusing AI usage-history source: URL is missing or invalid.');
  }
  const expected = LEGACY_SOURCE_TARGETS.ai;
  const endpointLabel = parsed.hostname.split('.')[0];
  if (!['postgres:', 'postgresql:'].includes(parsed.protocol)
    || !/^[^.]+\.(?:c-\d+\.)?[a-z]{2}(?:-[a-z]+)+-\d+\.(?:aws|azure)\.neon\.tech$/.test(parsed.hostname)
    || !new Set([expected.endpointId, `${expected.endpointId}-pooler`]).has(endpointLabel)
    || decodeURIComponent(parsed.pathname.replace(/^\//, '')) !== expected.database
    || (parsed.searchParams.get('schema') || 'public') !== expected.schema) {
    throw new Error('Refusing AI usage-history source: expected the retained AI Neon endpoint, database nexedu_ai, schema public.');
  }
  return Object.freeze({ service: 'ai', ...expected,
    endpointType: endpointLabel.endsWith('-pooler') ? 'pooler' : 'direct', connectionString });
}

export function resolveDevelopmentTarget(service, { env = process.env, projectRoot = root, includeGenericOverrides = true, includeServiceOverride = true, useMigrationTarget = false } = {}) {
  const serviceDirectory = service === 'course' ? 'catalog-service' : `${service}-service`;
  const serviceEnv = parseEnvFile(path.join(projectRoot, 'services', serviceDirectory, '.env'));
  const processMode = env.NODE_ENV;
  if ((processMode && processMode !== 'development') || serviceEnv.NODE_ENV !== 'development') {
    throw new Error(`Refusing development workflow: ${service}-service must use NODE_ENV=development.`);
  }

  if (useMigrationTarget) {
    const migrationEnvPath = path.join(projectRoot, 'services', serviceDirectory, '.env.migration.local');
    const migrationEnv = parseEnvFile(migrationEnvPath);
    const key = service === 'ai' ? 'DIRECT_URL_AI' : 'DIRECT_URL';
    const connectionString = migrationEnv[key];
    if (!connectionString?.trim()) {
      throw new Error(`Refusing ${service}-service migration target: ${key} is required in ${serviceDirectory}/.env.migration.local.`);
    }
    const target = assertDevelopmentTargetUrl(service, connectionString.trim(), { projectRoot });
    if (target.kind !== 'local' && target.endpointType !== 'direct') {
      throw new Error(`Refusing ${service}-service migration target: ${key} must use the approved direct database target.`);
    }
    const runtimeTarget = resolveDevelopmentTarget(service, {
      env, projectRoot, includeGenericOverrides, includeServiceOverride, useMigrationTarget: false,
    });
    const runtimeUrls = [runtimeTarget.connectionString, serviceEnv.DATABASE_URL, serviceEnv.DIRECT_URL,
      serviceEnv.DATABASE_URL_AI, serviceEnv.DIRECT_URL_AI].filter(Boolean);
    const runtimeUsers = new Set(runtimeUrls.map(url => decodeURIComponent(new URL(url).username)));
    const migrationUser = decodeURIComponent(new URL(target.connectionString).username);
    if (!migrationUser || !runtimeUsers.size || runtimeUsers.has(migrationUser)) {
      throw new Error(`Refusing ${service}-service migration target: ${key} must use a distinct named database role from runtime.`);
    }
    return target;
  }

  if (service === 'course' && serviceEnv.DATABASE_TARGET_MODE === 'local') {
    const urls = [serviceEnv.DIRECT_URL, serviceEnv.DATABASE_URL];
    if (urls.some((value) => typeof value !== 'string' || !value.trim())) {
      throw new Error('Refusing development workflow: course-service requires local DATABASE_URL and DIRECT_URL.');
    }
    return urls.map((value) => assertDevelopmentTargetUrl(service, value.trim(), { projectRoot }))[0];
  }

  const expected = expectedFor(service, projectRoot);
  if (service === 'ai') {
    const urls = [serviceEnv.DATABASE_URL_AI, serviceEnv.DIRECT_URL_AI]
      .filter((value) => typeof value === 'string' && value.trim());
    if (urls.length !== 2) {
      throw new Error('Refusing ai-service runtime target: DATABASE_URL_AI and DIRECT_URL_AI are required in services/ai-service/.env; generic overrides are not accepted.');
    }
    const targets = urls.map((value) => assertDevelopmentTargetUrl('ai', value.trim(), { projectRoot }));
    const identity = ({ endpointId, database, schema }) => `${endpointId}/${database}/${schema}`;
    if (targets.some((target) => target.kind !== 'local' || identity(target) !== identity(targets[0]))
      || targets.some((target) => decodeURIComponent(new URL(target.connectionString).username) !== 'nexedu_ai_runtime')) {
      throw new Error('Refusing ai-service runtime target: DATABASE_URL_AI and DIRECT_URL_AI must use the restricted local AI runtime role and identify the same approved database and schema.');
    }
    return targets[0];
  }

  const serviceOverride = includeServiceOverride ? env[`DATABASE_URL_${service.toUpperCase()}`] : undefined;
  const genericOverrides = includeGenericOverrides ? [env.DIRECT_URL, env.DATABASE_URL] : [];
  const connectionString = [serviceOverride, ...genericOverrides, serviceEnv.DIRECT_URL, serviceEnv.DATABASE_URL]
    .find((value) => typeof value === 'string' && value.trim());
  if (!connectionString) {
    throw new Error(`Refusing development workflow: ${service}-service has no database target for project ${expected.projectId}, branch ${expected.branchId}.`);
  }

  const target = assertDevelopmentTargetUrl(service, connectionString.trim(), { projectRoot });
  const metadata = {
    project: (includeGenericOverrides ? env.NEON_PROJECT_ID : undefined) ?? serviceEnv.NEON_PROJECT_ID,
    branch: (includeGenericOverrides ? env.NEON_BRANCH_ID : undefined) ?? serviceEnv.NEON_BRANCH_ID,
  };
  if ((metadata.project && target.projectId && metadata.project !== target.projectId) || (metadata.branch && target.branchId && metadata.branch !== target.branchId)) {
    throw new Error(`Refusing ${service}-service database target: configured Neon project or branch metadata does not match the verified baseline.`);
  }
  return target;
}

export function resolveDevelopmentTargets({ env = process.env, projectRoot = root } = {}) {
  return DEVELOPMENT_SERVICES.map((service) => resolveDevelopmentTarget(service, {
    env,
    projectRoot,
    includeGenericOverrides: false,
    includeServiceOverride: false,
  }));
}

export async function resolveAndVerifyDevelopmentTargets(services, options = {}) {
  if (!Array.isArray(services) || services.length === 0) {
    throw new Error('At least one owner service is required for a development database workflow.');
  }
  const targets = services.map((service) => resolveDevelopmentTarget(service, { includeGenericOverrides: false, ...options }));
  await verifyDevelopmentTargets(targets);
  return targets;
}

export function targetEnvironment(target, env = process.env) {
  const environment = {
    ...ownerCommandEnvironment(target.service, env),
    NODE_ENV: 'development',
    [`DATABASE_URL_${target.service.toUpperCase()}`]: target.connectionString,
    [`DIRECT_URL_${target.service.toUpperCase()}`]: target.connectionString,
  };
  if (target.service !== 'ai') {
    environment.DATABASE_URL = target.connectionString;
    environment.DIRECT_URL = target.connectionString;
  }
  return environment;
}

export async function verifyDevelopmentTarget(target, { ClientClass = Client } = {}) {
  const client = new ClientClass({ connectionString: target.connectionString, connectionTimeoutMillis: 15_000 });
  try {
    await client.connect();
    await client.query('BEGIN READ ONLY');
    const { rows } = await client.query('SELECT current_database() AS database, current_schema() AS schema');
    await client.query('ROLLBACK');
    if (rows[0]?.database !== target.database || rows[0]?.schema !== target.schema) {
      throw new Error('connected database identity differs from configured target');
    }
  } catch {
    if (target.kind === 'local') {
      throw new Error(`Unable to verify ${target.service}-service read-only target: local host ${target.host}:${target.port}, database ${target.database}, schema ${target.schema}.`);
    }
    throw new Error(`Unable to verify ${target.service}-service read-only target for Neon project ${target.projectId}, branch ${target.branchId}, endpoint ${target.endpointId}, database ${target.database}, schema ${target.schema}.`);
  } finally {
    try { await client.end(); } catch { /* Preserve the sanitized verification result. */ }
  }
}

export async function verifyDevelopmentTargets(targets) {
  for (const target of targets) await verifyDevelopmentTarget(target);
}
