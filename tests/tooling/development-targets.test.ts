import { describe, expect, it, vi } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import pg from 'pg';
import {
  assertAiHistorySourceUrl,
  assertDevelopmentTargetUrl,
  DEVELOPMENT_SERVICE_TARGETS,
  resolveDevelopmentTarget,
  resolveAndVerifyDevelopmentTargets,
  targetEnvironment,
  verifyDevelopmentTarget,
} from '../../scripts/lib/development-targets.mjs';

const authUrl = (host = 'ep-odd-dew-a1dd5hjf.c-2.us-east-1.aws.neon.tech', query = 'sslmode=require&schema=public', database = 'nexedu_auth') =>
  `postgresql://user:password@${host}/${database}?${query}`;
const aiUrl = (host = 'ep-red-resonance-a1s78pyx-pooler.ap-southeast-1.aws.neon.tech', query = 'sslmode=require&schema=public', database = 'nexedu_ai') =>
  `postgresql://user:password@${host}/${database}?${query}`;

const migrationTargetCases = [
  ['auth', 'auth-service', 'postgresql://runtime:runtime-password@ep-odd-dew-a1dd5hjf.c-2.us-east-1.aws.neon.tech/nexedu_auth?sslmode=require&schema=public', 'postgresql://migration:migration-password@ep-odd-dew-a1dd5hjf.c-2.us-east-1.aws.neon.tech/nexedu_auth?sslmode=require&schema=public'],
  ['course', 'catalog-service', 'postgresql://runtime:runtime-password@127.0.0.1:5433/nexedu_catalog?schema=public', 'postgresql://migration:migration-password@127.0.0.1:5433/nexedu_catalog?schema=public'],
  ['learning', 'learning-service', 'postgresql://runtime:runtime-password@ep-delicate-recipe-aofisngl.c-2.us-east-1.aws.neon.tech/nexedu_learning?sslmode=require&schema=public', 'postgresql://migration:migration-password@ep-delicate-recipe-aofisngl.c-2.us-east-1.aws.neon.tech/nexedu_learning?sslmode=require&schema=public'],
  ['payment', 'payment-service', 'postgresql://runtime:runtime-password@ep-wandering-voice-a1z3qqaq.c-2.us-east-1.aws.neon.tech/nexedu_payment?sslmode=require&schema=public', 'postgresql://migration:migration-password@ep-wandering-voice-a1z3qqaq.c-2.us-east-1.aws.neon.tech/nexedu_payment?sslmode=require&schema=public'],
  ['platform', 'platform-service', 'postgresql://runtime:runtime-password@ep-winter-frost-a1bhgaxo.c-2.us-east-1.aws.neon.tech/nexedu_platform?sslmode=require&schema=public', 'postgresql://migration:migration-password@ep-winter-frost-a1bhgaxo.c-2.us-east-1.aws.neon.tech/nexedu_platform?sslmode=require&schema=public'],
  ['ai', 'ai-service', 'postgresql://nexedu_ai_runtime:runtime-password@127.0.0.1:5433/nexedu_ai?schema=public', 'postgresql://nexedu_ai_migrator:migration-password@127.0.0.1:5433/nexedu_ai?schema=public'],
] as const;

describe('development database target gate', () => {
  it('keeps multi-owner workflows independent of generic URL leakage from imported Prisma clients', async () => {
    const projectRoot = fs.mkdtempSync(path.join(process.cwd(), '.tmp-multi-owner-target-'));
    const serviceDirectory = path.join(projectRoot, 'services', 'auth-service');
    fs.mkdirSync(serviceDirectory, { recursive: true });
    fs.writeFileSync(path.join(serviceDirectory, '.env'), `NODE_ENV=development\nDIRECT_URL=${authUrl()}\n`);
    const connect = vi.spyOn(pg.Client.prototype, 'connect').mockRejectedValue(new Error('unit connection intentionally blocked'));
    const end = vi.spyOn(pg.Client.prototype, 'end').mockResolvedValue(undefined);
    try {
      await expect(resolveAndVerifyDevelopmentTargets(['auth'], { projectRoot, env: { DATABASE_URL: aiUrl(), NEON_PROJECT_ID: 'foreign-project', NEON_BRANCH_ID: 'foreign-branch' } }))
        .rejects.toThrow('Unable to verify auth-service read-only target');
      expect(connect).toHaveBeenCalledOnce();
    } finally {
      connect.mockRestore(); end.mockRestore();
      fs.rmSync(projectRoot, { recursive: true, force: true });
    }
  });
  it.each(migrationTargetCases)('%s uses its direct migration-only credential file', (service, serviceDirectory, runtimeUrl, migrationUrl) => {
    const projectRoot = fs.mkdtempSync(path.join(process.cwd(), '.tmp-migration-target-'));
    const ownerDirectory = path.join(projectRoot, 'services', serviceDirectory);
    fs.mkdirSync(ownerDirectory, { recursive: true });
    const runtimeEnv = service === 'ai'
      ? `NODE_ENV=development\nDATABASE_URL_AI=${runtimeUrl}\nDIRECT_URL_AI=${runtimeUrl.replace('-pooler.', '.')}`
      : service === 'course'
        ? `NODE_ENV=development\nDATABASE_TARGET_MODE=local\nDATABASE_URL=${runtimeUrl}\nDIRECT_URL=${runtimeUrl}`
        : `NODE_ENV=development\nDATABASE_URL=${runtimeUrl}\nDIRECT_URL=${runtimeUrl}`;
    fs.writeFileSync(path.join(ownerDirectory, '.env'), runtimeEnv);
    fs.writeFileSync(path.join(ownerDirectory, '.env.migration.local'), `${service === 'ai' ? 'DIRECT_URL_AI' : 'DIRECT_URL'}=${migrationUrl}\n`);
    try {
      const target = resolveDevelopmentTarget(service, { projectRoot, env: { NODE_ENV: 'development' }, useMigrationTarget: true });
      expect(target.connectionString).toBe(migrationUrl);
      expect(new URL(target.connectionString).username).toBe(service === 'ai' ? 'nexedu_ai_migrator' : 'migration');
      if (service !== 'course' && service !== 'ai') expect(target.endpointType).toBe('direct');
    } finally {
      fs.rmSync(projectRoot, { recursive: true, force: true });
    }
  });

  it.each(migrationTargetCases.map(([service, directory]) => [service, directory]))('%s requires its migration credential file', (service, serviceDirectory) => {
    const projectRoot = fs.mkdtempSync(path.join(process.cwd(), '.tmp-migration-fallback-'));
    const ownerDirectory = path.join(projectRoot, 'services', serviceDirectory);
    fs.mkdirSync(ownerDirectory, { recursive: true });
    const runtimeUrl = migrationTargetCases.find(([owner]) => owner === service)![2];
    const runtimeEnv = service === 'ai'
      ? `NODE_ENV=development\nDATABASE_URL_AI=${runtimeUrl}\nDIRECT_URL_AI=${runtimeUrl.replace('-pooler.', '.')}`
      : service === 'course'
        ? `NODE_ENV=development\nDATABASE_TARGET_MODE=local\nDATABASE_URL=${runtimeUrl}\nDIRECT_URL=${runtimeUrl}`
        : `NODE_ENV=development\nDATABASE_URL=${runtimeUrl}\nDIRECT_URL=${runtimeUrl}`;
    fs.writeFileSync(path.join(ownerDirectory, '.env'), runtimeEnv);
    try {
      expect(() => resolveDevelopmentTarget(service, { projectRoot, env: { NODE_ENV: 'development' }, useMigrationTarget: true }))
        .toThrow(/DIRECT_URL/);
      fs.writeFileSync(path.join(ownerDirectory, '.env.migration.local'), 'NODE_ENV=development\n');
      expect(() => resolveDevelopmentTarget(service, { projectRoot, env: { NODE_ENV: 'development' }, useMigrationTarget: true }))
        .toThrow(/DIRECT_URL/);
    } finally {
      fs.rmSync(projectRoot, { recursive: true, force: true });
    }
  });

  it('rejects a migration file that reuses the runtime role', () => {
    const projectRoot = fs.mkdtempSync(path.join(process.cwd(), '.tmp-migration-role-'));
    const ownerDirectory = path.join(projectRoot, 'services', 'payment-service');
    fs.mkdirSync(ownerDirectory, { recursive: true });
    const runtimeUrl = 'postgresql://runtime:runtime-password@ep-wandering-voice-a1z3qqaq.c-2.us-east-1.aws.neon.tech/nexedu_payment?sslmode=require&schema=public';
    fs.writeFileSync(path.join(ownerDirectory, '.env'), `NODE_ENV=development\nDATABASE_URL=${runtimeUrl}\nDIRECT_URL=${runtimeUrl}\n`);
    fs.writeFileSync(path.join(ownerDirectory, '.env.migration.local'), `DIRECT_URL=${runtimeUrl}\n`);
    try {
      expect(() => resolveDevelopmentTarget('payment', { projectRoot, env: { NODE_ENV: 'development' }, useMigrationTarget: true })).toThrow(/distinct named database role/);
    } finally {
      fs.rmSync(projectRoot, { recursive: true, force: true });
    }
  });

  it.each([
    ['a different database', 'postgresql://migration:migration-password@ep-odd-dew-a1dd5hjf.c-2.us-east-1.aws.neon.tech/neondb?sslmode=require&schema=public'],
    ['a pooled endpoint', 'postgresql://migration:migration-password@ep-odd-dew-a1dd5hjf-pooler.c-2.us-east-1.aws.neon.tech/nexedu_auth?sslmode=require&schema=public'],
  ])('rejects migration credentials bound to %s', (_reason, migrationUrl) => {
    const projectRoot = fs.mkdtempSync(path.join(process.cwd(), '.tmp-migration-binding-'));
    const ownerDirectory = path.join(projectRoot, 'services', 'auth-service');
    fs.mkdirSync(ownerDirectory, { recursive: true });
    const runtimeUrl = 'postgresql://runtime:runtime-password@ep-odd-dew-a1dd5hjf.c-2.us-east-1.aws.neon.tech/nexedu_auth?sslmode=require&schema=public';
    fs.writeFileSync(path.join(ownerDirectory, '.env'), `NODE_ENV=development\nDATABASE_URL=${runtimeUrl}\nDIRECT_URL=${runtimeUrl}\n`);
    fs.writeFileSync(path.join(ownerDirectory, '.env.migration.local'), `DIRECT_URL=${migrationUrl}\n`);
    try {
      expect(() => resolveDevelopmentTarget('auth', { projectRoot, env: { NODE_ENV: 'development' }, useMigrationTarget: true })).toThrow();
    } finally {
      fs.rmSync(projectRoot, { recursive: true, force: true });
    }
  });

  it('pins an explicitly configured local Neon endpoint while preserving Course isolation', () => {
    const projectRoot = fs.mkdtempSync(path.join(process.cwd(), '.tmp-local-target-'));
    fs.writeFileSync(path.join(projectRoot, 'development-targets.local.json'), JSON.stringify({
      auth: { endpointId: 'ep-local-approved', projectId: null, branchId: null },
    }));
    try {
      expect(assertDevelopmentTargetUrl('auth', authUrl('ep-local-approved.ap-southeast-1.aws.neon.tech'), { projectRoot })).toMatchObject({ endpointId: 'ep-local-approved' });
      const ownerDirectory = path.join(projectRoot, 'services', 'auth-service');
      fs.mkdirSync(ownerDirectory, { recursive: true });
      fs.writeFileSync(path.join(ownerDirectory, '.env'), `NODE_ENV=development\nDIRECT_URL=${authUrl('ep-local-approved.ap-southeast-1.aws.neon.tech')}\n`);
      expect(resolveDevelopmentTarget('auth', { projectRoot, env: {} })).toMatchObject({ endpointId: 'ep-local-approved' });
      expect(() => resolveDevelopmentTarget('auth', { projectRoot, env: { NODE_ENV: 'production' } })).toThrow(/NODE_ENV=development/);
      expect(() => assertDevelopmentTargetUrl('auth', authUrl(), { projectRoot })).toThrow();
      expect(() => assertDevelopmentTargetUrl('auth', authUrl('ep-local-approved.attacker.neon.tech'), { projectRoot })).toThrow();
      fs.writeFileSync(path.join(projectRoot, 'development-targets.local.json'), JSON.stringify({ auth: { endpointId: 'ep-local-approved', projectId: null, branchId: null, database: 'postgres' } }));
      expect(() => assertDevelopmentTargetUrl('auth', authUrl(), { projectRoot })).toThrow(/local target configuration/);
      fs.writeFileSync(path.join(projectRoot, 'development-targets.local.json'), JSON.stringify({ course: { endpointId: 'ep-local-approved' } }));
      expect(() => assertDevelopmentTargetUrl('course', 'postgresql://user:password@127.0.0.1:5433/nexedu_catalog', { projectRoot })).toThrow(/local target configuration/);
    } finally {
      fs.rmSync(projectRoot, { recursive: true, force: true });
    }
  });

  it('accepts only the configured owner endpoint and its pooler', () => {
    expect(assertDevelopmentTargetUrl('auth', authUrl())).toMatchObject({
      projectId: 'square-violet-23854542',
      branchId: 'br-flat-night-a1du0npf',
      endpointType: 'direct',
      database: 'nexedu_auth',
      schema: 'public',
    });
    expect(assertDevelopmentTargetUrl('auth', authUrl('ep-odd-dew-a1dd5hjf-pooler.c-2.us-east-1.aws.neon.tech'))).toMatchObject({
      endpointType: 'pooler',
    });
  });

  it('pins active AI to its local database while retaining Neon only as a guarded history source', () => {
    expect(DEVELOPMENT_SERVICE_TARGETS.ai).toMatchObject({
      kind: 'local', host: '127.0.0.1', port: '5433',
      database: 'nexedu_ai',
      schema: 'public',
    });
    expect(assertAiHistorySourceUrl(aiUrl())).toMatchObject({ endpointType: 'pooler' });
    expect(assertAiHistorySourceUrl(aiUrl('ep-red-resonance-a1s78pyx.ap-southeast-1.aws.neon.tech')))
      .toMatchObject({ endpointType: 'direct' });
    expect(() => assertAiHistorySourceUrl(authUrl())).toThrow(/retained AI Neon endpoint/);
    expect(() => assertDevelopmentTargetUrl('ai', aiUrl())).toThrow(/expected local host/);

    const projectRoot = fs.mkdtempSync(path.join(process.cwd(), '.tmp-ai-target-'));
    const serviceDirectory = path.join(projectRoot, 'services', 'ai-service');
    fs.mkdirSync(serviceDirectory, { recursive: true });
    fs.writeFileSync(path.join(serviceDirectory, '.env'), 'NODE_ENV=development\n');
    try {
      expect(() => resolveDevelopmentTarget('ai', {
        projectRoot,
        env: { NODE_ENV: 'development', DATABASE_URL: authUrl() },
      })).toThrow(/ai-service (?:runtime|database) target|expected Neon/);
    } finally {
      fs.rmSync(projectRoot, { recursive: true, force: true });
    }
  });

  it('pins local AI runtime and migration targets to the existing Catalog PostgreSQL host without crossing owners', () => {
    const localRuntime = 'postgresql://nexedu_ai_runtime:runtime-password@127.0.0.1:5433/nexedu_ai?schema=public';
    const localMigration = 'postgresql://nexedu_ai_migrator:migration-password@127.0.0.1:5433/nexedu_ai?schema=public';
    expect(assertDevelopmentTargetUrl('ai', localRuntime)).toMatchObject({
      kind: 'local', host: '127.0.0.1', port: '5433', database: 'nexedu_ai', schema: 'public',
    });
    for (const url of [
      localRuntime.replace('127.0.0.1', 'localhost'),
      localRuntime.replace(':5433/', ':5434/'),
      localRuntime.replace('/nexedu_ai?', '/nexedu_catalog?'),
      localRuntime.replace('schema=public', 'schema=other'),
    ]) expect(() => assertDevelopmentTargetUrl('ai', url)).toThrow();

    const projectRoot = fs.mkdtempSync(path.join(process.cwd(), '.tmp-ai-local-target-'));
    const serviceDirectory = path.join(projectRoot, 'services', 'ai-service');
    fs.mkdirSync(serviceDirectory, { recursive: true });
    fs.writeFileSync(path.join(serviceDirectory, '.env'), [
      'NODE_ENV=development', `DATABASE_URL_AI=${localRuntime}`, `DIRECT_URL_AI=${localRuntime}`,
    ].join('\n'));
    fs.writeFileSync(path.join(serviceDirectory, '.env.migration.local'), `DIRECT_URL_AI=${localMigration}\n`);
    try {
      expect(resolveDevelopmentTarget('ai', { projectRoot, env: { NODE_ENV: 'development', DATABASE_URL: authUrl() } }))
        .toMatchObject({ kind: 'local', database: 'nexedu_ai' });
      expect(new URL(resolveDevelopmentTarget('ai', { projectRoot, env: { NODE_ENV: 'development' } }).connectionString).username)
        .toBe('nexedu_ai_runtime');
      expect(new URL(resolveDevelopmentTarget('ai', { projectRoot, env: { NODE_ENV: 'development' }, useMigrationTarget: true }).connectionString).username)
        .toBe('nexedu_ai_migrator');
    } finally {
      fs.rmSync(projectRoot, { recursive: true, force: true });
    }
  });

  it('keeps AI runtime URLs in the restricted service env and reads owner credentials only for migration targets', () => {
    const projectRoot = fs.mkdtempSync(path.join(process.cwd(), '.tmp-ai-credential-boundary-'));
    const serviceDirectory = path.join(projectRoot, 'services', 'ai-service');
    fs.mkdirSync(serviceDirectory, { recursive: true });
    const runtimePooler = 'postgresql://nexedu_ai_runtime:runtime-password@127.0.0.1:5433/nexedu_ai?schema=public';
    const runtimeDirect = runtimePooler;
    const ownerDirect = runtimeDirect.replace('nexedu_ai_runtime:runtime-password@', 'nexedu_ai_migrator:migration-password@');
    fs.writeFileSync(path.join(serviceDirectory, '.env'), [
      'NODE_ENV=development',
      `DATABASE_URL_AI=${runtimePooler}`,
      `DIRECT_URL_AI=${runtimeDirect}`,
    ].join('\n'));
    fs.writeFileSync(path.join(serviceDirectory, '.env.migration.local'), `DIRECT_URL_AI=${ownerDirect}\n`);
    try {
      const runtime = resolveDevelopmentTarget('ai', {
        projectRoot,
        env: {
          NODE_ENV: 'development',
          DATABASE_URL_AI: ownerDirect,
          DIRECT_URL_AI: ownerDirect,
          DATABASE_URL: authUrl(),
        },
      });
      expect(new URL(runtime.connectionString).username).toBe('nexedu_ai_runtime');

      const migration = resolveDevelopmentTarget('ai', {
        projectRoot,
        env: { NODE_ENV: 'development', DATABASE_URL_AI: runtimePooler, DIRECT_URL_AI: authUrl() },
        useMigrationTarget: true,
      });
      expect(new URL(migration.connectionString).username).toBe('nexedu_ai_migrator');
      expect(migration).toMatchObject({ kind: 'local', database: 'nexedu_ai' });
      expect(targetEnvironment(migration, { DATABASE_URL_AI: runtimePooler, DIRECT_URL_AI: ownerDirect }))
        .toMatchObject({ DATABASE_URL_AI: ownerDirect, DIRECT_URL_AI: ownerDirect });

      fs.writeFileSync(path.join(serviceDirectory, '.env.migration.local'), `DIRECT_URL_AI=${authUrl()}\n`);
      expect(() => resolveDevelopmentTarget('ai', {
        projectRoot,
        env: { NODE_ENV: 'development' },
        useMigrationTarget: true,
      })).toThrow(/expected local host/);
      expect(new URL(resolveDevelopmentTarget('ai', {
        projectRoot,
        env: { NODE_ENV: 'development' },
      }).connectionString).username).toBe('nexedu_ai_runtime');
    } finally {
      fs.rmSync(projectRoot, { recursive: true, force: true });
    }
  });

  it.each([
    ['another endpoint', authUrl('ep-other-endpoint.c-2.us-east-1.aws.neon.tech')],
    ['injected host label', authUrl('ep-odd-dew-a1dd5hjf.attacker.neon.tech')],
    ['injected pooler host label', authUrl('ep-odd-dew-a1dd5hjf-pooler.attacker.c-2.us-east-1.aws.neon.tech')],
    ['another database', authUrl(undefined, 'sslmode=require&schema=public', 'postgres')],
    ['another schema', authUrl(undefined, 'sslmode=require&schema=private')],
  ])('rejects %s without disclosing URL credentials', (_reason, url) => {
    expect(() => assertDevelopmentTargetUrl('auth', url)).toThrow();
    try {
      assertDevelopmentTargetUrl('auth', url);
    } catch (error) {
      expect((error as Error).message).not.toContain('password');
    }
  });

  it('pins the authorized local Course database and refuses Neon V1/V2 for active commands', () => {
    expect(assertDevelopmentTargetUrl('course', 'postgresql://user:password@127.0.0.1:5433/nexedu_catalog?schema=public')).toMatchObject({ kind: 'local', database: 'nexedu_catalog', schema: 'public' });
    expect(() => assertDevelopmentTargetUrl('course', 'postgresql://user:password@ep-quiet-smoke-b3mectpw-pooler.c-2.us-east-1.aws.neon.tech/neondb?sslmode=require')).toThrow();
    expect(() => assertDevelopmentTargetUrl('course', 'postgresql://user:password@ep-nameless-star-a1z0mm2l.c-2.us-east-1.aws.neon.tech/neondb?sslmode=require')).toThrow();
  });

  it('forces active Course commands to its local service URL despite process Neon overrides', () => {
    const projectRoot = fs.mkdtempSync(path.join(process.cwd(), '.tmp-course-target-'));
    const courseEnv = path.join(projectRoot, 'services', 'catalog-service');
    fs.mkdirSync(courseEnv, { recursive: true });
    fs.writeFileSync(path.join(courseEnv, '.env'), [
      'NODE_ENV=development',
      'DATABASE_TARGET_MODE=local',
      'DATABASE_URL=postgresql://course:local@127.0.0.1:5433/nexedu_catalog?schema=public',
      'DIRECT_URL=postgresql://course:local@127.0.0.1:5433/nexedu_catalog?schema=public',
    ].join('\n'));
    try {
      const target = resolveDevelopmentTarget('course', { projectRoot, env: {
        NODE_ENV: 'development',
        DATABASE_URL_COURSE: 'postgresql://user:password@ep-quiet-smoke-b3mectpw-pooler.c-2.us-east-1.aws.neon.tech/neondb?sslmode=require',
        DATABASE_URL: authUrl(),
      } });
      expect(target).toMatchObject({ kind: 'local', database: 'nexedu_catalog', schema: 'public' });
      expect(target.connectionString).toContain('127.0.0.1:5433/nexedu_catalog');
    } finally {
      fs.rmSync(projectRoot, { recursive: true, force: true });
    }
  });

  it('rejects a Catalog runtime URL that differs from its approved direct target', () => {
    const projectRoot = fs.mkdtempSync(path.join(process.cwd(), '.tmp-course-split-target-'));
    const ownerDirectory = path.join(projectRoot, 'services', 'catalog-service');
    fs.mkdirSync(ownerDirectory, { recursive: true });
    try {
      fs.writeFileSync(path.join(ownerDirectory, '.env'), [
        'NODE_ENV=development',
        'DATABASE_TARGET_MODE=local',
        `DATABASE_URL=${authUrl()}`,
        'DIRECT_URL=postgresql://course:local@127.0.0.1:5433/nexedu_catalog?schema=public',
      ].join('\n'));
      expect(() => resolveDevelopmentTarget('course', { projectRoot, env: {} })).toThrow(/expected local host/);
    } finally {
      fs.rmSync(projectRoot, { recursive: true, force: true });
    }
  });

  it('validates service URL overrides before selecting them', () => {
    const projectRoot = fs.mkdtempSync(path.join(process.cwd(), '.tmp-auth-override-target-'));
    const ownerDirectory = path.join(projectRoot, 'services', 'auth-service');
    fs.mkdirSync(ownerDirectory, { recursive: true });
    fs.writeFileSync(path.join(projectRoot, 'development-targets.local.json'), JSON.stringify({
      auth: { endpointId: 'ep-fixture-approved', projectId: 'fixture-project', branchId: 'fixture-branch' },
    }));
    fs.writeFileSync(path.join(ownerDirectory, '.env'), `NODE_ENV=development\nDIRECT_URL=${authUrl('ep-fixture-approved.ap-southeast-1.aws.neon.tech')}\n`);
    try {
      for (const env of [
        { NODE_ENV: 'development', DATABASE_URL_AUTH: authUrl('ep-wrong.c-2.us-east-1.aws.neon.tech') },
        { NODE_ENV: 'development', DATABASE_URL: authUrl('ep-wrong.c-2.us-east-1.aws.neon.tech') },
      ]) {
        expect(() => resolveDevelopmentTarget('auth', { projectRoot, env }))
          .toThrow(/expected Neon project fixture-project, branch fixture-branch, endpoint ep-fixture-approved/);
      }
    } finally {
      fs.rmSync(projectRoot, { recursive: true, force: true });
    }
  });

  it('routes database-facing service commands through the target gate', () => {
    const servicesRoot = path.resolve(process.cwd(), 'services');
    const serviceDirectories = fs.readdirSync(servicesRoot, { withFileTypes: true }).filter((entry) => entry.isDirectory());

    for (const directory of serviceDirectories) {
      const packagePath = path.join(servicesRoot, directory.name, 'package.json');
      if (!fs.existsSync(packagePath)) continue;
      const { scripts = {} } = JSON.parse(fs.readFileSync(packagePath, 'utf8')) as { scripts?: Record<string, string> };

      for (const [name, command] of Object.entries(scripts)) {
        if (name === 'prisma:migrate:deploy') {
          expect(command, `${directory.name} ${name}`).toContain('prisma-migrate-retry.js');
        } else if (/^prisma:(push|migrate|migrate:status|studio)$/.test(name) || /backfill/.test(name) || name === 'verify:content-readiness') {
          expect(command, `${directory.name} ${name}`).toContain('with-development-database.mjs');
        }
        if (name === 'prisma:migrate' || name === 'prisma:migrate:status') {
          expect(command, `${directory.name} ${name}`).toContain('--migration-target');
        }
      }
    }
  });

  it('routes every owner migration deploy through its migration-only credential file', () => {
    expect(fs.readFileSync(path.join(process.cwd(), 'scripts', 'prisma-migrate-retry.js'), 'utf8'))
      .toContain('useMigrationTarget: true');
  });

  it('passes the verified URL to child commands so guard and writer share one target', () => {
    const target = assertDevelopmentTargetUrl('auth', authUrl());
    const env = targetEnvironment(target, { TOKEN: 'keep' });
    expect(env).toMatchObject({
      NODE_ENV: 'development',
      DATABASE_URL: target.connectionString,
      DIRECT_URL: target.connectionString,
      DATABASE_URL_AUTH: target.connectionString,
      TOKEN: 'keep',
    });
  });

  it('passes AI database URLs only through owner-specific variables', () => {
    const target = assertDevelopmentTargetUrl('ai', 'postgresql://nexedu_ai_runtime:runtime-password@127.0.0.1:5433/nexedu_ai?schema=public');
    const env = targetEnvironment(target, {
      DATABASE_URL: authUrl(),
      DIRECT_URL: authUrl(),
      DATABASE_URL_LEARNING: authUrl(),
    });
    expect(env).toMatchObject({
      DATABASE_URL_AI: target.connectionString,
      DIRECT_URL_AI: target.connectionString,
    });
    expect(env.DATABASE_URL).toBeUndefined();
    expect(env.DIRECT_URL).toBeUndefined();
    expect(env.DATABASE_URL_LEARNING).toBeUndefined();
  });

  it('does not forward foreign database or provider credentials to an owner command', () => {
    const target = assertDevelopmentTargetUrl('auth', authUrl());
    const env = targetEnvironment(target, {
      PATH: 'system-path', JWT_SECRET: 'auth-token', GOOGLE_CLIENT_SECRET: 'auth-oauth',
      DATABASE_URL_COURSE: 'foreign-db', DIRECT_URL_COURSE: 'foreign-direct',
      DATABASE_URL_COURSE_v2: 'foreign-staging', DATABASE_URL_AI: 'legacy-db',
      GROQ_API_KEY: 'course-provider', SEPAY_WEBHOOK_SECRET: 'payment-provider',
      RESEND_API_KEY: 'notification-provider', CLOUDINARY_URL: 'media-provider',
    });
    expect(env.PATH).toBe('system-path');
    expect(env.JWT_SECRET).toBe('auth-token');
    expect(env.GOOGLE_CLIENT_SECRET).toBe('auth-oauth');
    for (const key of ['DATABASE_URL_COURSE', 'DIRECT_URL_COURSE', 'DATABASE_URL_COURSE_v2', 'DATABASE_URL_AI', 'GROQ_API_KEY', 'SEPAY_WEBHOOK_SECRET', 'RESEND_API_KEY', 'CLOUDINARY_URL']) {
      expect(env[key], key).toBeUndefined();
    }
    expect(env.DATABASE_URL_AUTH).toBe(target.connectionString);
  });

  it('checks database identity inside a read-only transaction', async () => {
    const query = vi.fn()
      .mockResolvedValueOnce({ rows: [] })
      .mockResolvedValueOnce({ rows: [{ database: 'nexedu_auth', schema: 'public' }] })
      .mockResolvedValueOnce({ rows: [] });
    const end = vi.fn();
    class ClientMock {
      connect = vi.fn();
      query = query;
      end = end;
      constructor(_options: unknown) {}
    }
    await verifyDevelopmentTarget(assertDevelopmentTargetUrl('auth', authUrl()), { ClientClass: ClientMock as any });
    expect(query.mock.calls.map(([sql]) => sql)).toEqual([
      'BEGIN READ ONLY',
      'SELECT current_database() AS database, current_schema() AS schema',
      'ROLLBACK',
    ]);
    expect(end).toHaveBeenCalledOnce();
  });

  it('reports a local Course target without undefined Neon metadata when verification fails', async () => {
    class ClientMock {
      connect = vi.fn().mockRejectedValue(new Error('connection refused'));
      query = vi.fn();
      end = vi.fn();
      constructor(_options: unknown) {}
    }
    const target = assertDevelopmentTargetUrl('course', 'postgresql://course:password@127.0.0.1:5433/nexedu_catalog?schema=public');

    await expect(verifyDevelopmentTarget(target, { ClientClass: ClientMock as any })).rejects.toThrow(
      'local host 127.0.0.1:5433, database nexedu_catalog, schema public',
    );
  });
});
