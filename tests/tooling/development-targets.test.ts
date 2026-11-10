import { describe, expect, it, vi } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import {
  assertDevelopmentTargetUrl,
  DEVELOPMENT_SERVICE_TARGETS,
  resolveDevelopmentTarget,
  targetEnvironment,
  verifyDevelopmentTarget,
} from '../../scripts/lib/development-targets.mjs';

const authUrl = (host = 'ep-odd-dew-a1dd5hjf.c-2.us-east-1.aws.neon.tech', query = 'sslmode=require&schema=public', database = 'neondb') =>
  `postgresql://user:password@${host}/${database}?${query}`;
const aiUrl = (host = 'ep-red-resonance-a1s78pyx-pooler.ap-southeast-1.aws.neon.tech', query = 'sslmode=require&schema=public', database = 'neondb') =>
  `postgresql://user:password@${host}/${database}?${query}`;

describe('development database target gate', () => {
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
      expect(() => assertDevelopmentTargetUrl('course', 'postgresql://user:password@127.0.0.1:5433/course_db', { projectRoot })).toThrow(/local target configuration/);
    } finally {
      fs.rmSync(projectRoot, { recursive: true, force: true });
    }
  });

  it('accepts only the configured owner endpoint and its pooler', () => {
    expect(assertDevelopmentTargetUrl('auth', authUrl())).toMatchObject({
      projectId: 'square-violet-23854542',
      branchId: 'br-flat-night-a1du0npf',
      endpointType: 'direct',
      database: 'neondb',
      schema: 'public',
    });
    expect(assertDevelopmentTargetUrl('auth', authUrl('ep-odd-dew-a1dd5hjf-pooler.c-2.us-east-1.aws.neon.tech'))).toMatchObject({
      endpointType: 'pooler',
    });
  });

  it('pins AI to its own Neon endpoint and never falls back to generic DATABASE_URL', () => {
    expect(DEVELOPMENT_SERVICE_TARGETS.ai).toMatchObject({
      endpointId: 'ep-red-resonance-a1s78pyx',
      database: 'neondb',
      schema: 'public',
    });
    expect(assertDevelopmentTargetUrl('ai', aiUrl())).toMatchObject({ endpointType: 'pooler' });
    expect(assertDevelopmentTargetUrl('ai', aiUrl('ep-red-resonance-a1s78pyx.ap-southeast-1.aws.neon.tech')))
      .toMatchObject({ endpointType: 'direct' });
    expect(() => assertDevelopmentTargetUrl('ai', authUrl())).toThrow(/expected Neon/);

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

  it('keeps AI runtime URLs in the restricted service env and reads owner credentials only for migration targets', () => {
    const projectRoot = fs.mkdtempSync(path.join(process.cwd(), '.tmp-ai-credential-boundary-'));
    const serviceDirectory = path.join(projectRoot, 'services', 'ai-service');
    fs.mkdirSync(serviceDirectory, { recursive: true });
    const pooler = aiUrl(undefined, 'sslmode=require&schema=public');
    const runtimePooler = pooler.replace('user:password@', 'nexedu_ai_runtime:runtime-password@');
    const runtimeDirect = runtimePooler.replace('-pooler.ap-southeast-1', '.ap-southeast-1');
    const ownerDirect = runtimeDirect.replace('nexedu_ai_runtime:runtime-password@', 'owner:owner-password@');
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
      expect(new URL(migration.connectionString).username).toBe('owner');
      expect(migration.endpointId).toBe('ep-red-resonance-a1s78pyx');
      expect(targetEnvironment(migration, { DATABASE_URL_AI: runtimePooler, DIRECT_URL_AI: ownerDirect }))
        .toMatchObject({ DATABASE_URL_AI: ownerDirect, DIRECT_URL_AI: ownerDirect });

      fs.writeFileSync(path.join(serviceDirectory, '.env.migration.local'), `DIRECT_URL_AI=${authUrl()}\n`);
      expect(() => resolveDevelopmentTarget('ai', {
        projectRoot,
        env: { NODE_ENV: 'development' },
        useMigrationTarget: true,
      })).toThrow(/expected Neon project/);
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
    expect(assertDevelopmentTargetUrl('course', 'postgresql://user:password@127.0.0.1:5433/course_db?schema=public')).toMatchObject({ kind: 'local', database: 'course_db', schema: 'public' });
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
      'DATABASE_URL=postgresql://course:local@127.0.0.1:5433/course_db?schema=public',
      'DIRECT_URL=postgresql://course:local@127.0.0.1:5433/course_db?schema=public',
    ].join('\n'));
    try {
      const target = resolveDevelopmentTarget('course', { projectRoot, env: {
        NODE_ENV: 'development',
        DATABASE_URL_COURSE: 'postgresql://user:password@ep-quiet-smoke-b3mectpw-pooler.c-2.us-east-1.aws.neon.tech/neondb?sslmode=require',
        DATABASE_URL: authUrl(),
      } });
      expect(target).toMatchObject({ kind: 'local', database: 'course_db', schema: 'public' });
      expect(target.connectionString).toContain('127.0.0.1:5433/course_db');
    } finally {
      fs.rmSync(projectRoot, { recursive: true, force: true });
    }
  });

  it('validates service URL overrides before selecting them', () => {
    expect(() => resolveDevelopmentTarget('auth', {
      env: { NODE_ENV: 'development', DATABASE_URL_AUTH: authUrl('ep-wrong.c-2.us-east-1.aws.neon.tech') },
    })).toThrow(/expected Neon project/);
    expect(() => resolveDevelopmentTarget('auth', {
      env: { NODE_ENV: 'development', DATABASE_URL: authUrl('ep-wrong.c-2.us-east-1.aws.neon.tech') },
    })).toThrow(/expected Neon project/);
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
      }
    }
  });

  it('requires AI migration scripts to opt into the migration-only credential file', () => {
    const { scripts } = JSON.parse(fs.readFileSync(path.join(process.cwd(), 'services', 'ai-service', 'package.json'), 'utf8')) as { scripts: Record<string, string> };
    expect(scripts['prisma:migrate']).toContain('--migration-target');
    expect(scripts['prisma:migrate:status']).toContain('--migration-target');
    expect(fs.readFileSync(path.join(process.cwd(), 'scripts', 'prisma-migrate-retry.js'), 'utf8'))
      .toContain('useMigrationTarget: service === "ai"');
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
    const target = assertDevelopmentTargetUrl('ai', aiUrl());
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
      SMTP_PASS: 'notification-provider', CLOUDINARY_URL: 'media-provider',
    });
    expect(env.PATH).toBe('system-path');
    expect(env.JWT_SECRET).toBe('auth-token');
    expect(env.GOOGLE_CLIENT_SECRET).toBe('auth-oauth');
    for (const key of ['DATABASE_URL_COURSE', 'DIRECT_URL_COURSE', 'DATABASE_URL_COURSE_v2', 'DATABASE_URL_AI', 'GROQ_API_KEY', 'SEPAY_WEBHOOK_SECRET', 'SMTP_PASS', 'CLOUDINARY_URL']) {
      expect(env[key], key).toBeUndefined();
    }
    expect(env.DATABASE_URL_AUTH).toBe(target.connectionString);
  });

  it('checks database identity inside a read-only transaction', async () => {
    const query = vi.fn()
      .mockResolvedValueOnce({ rows: [] })
      .mockResolvedValueOnce({ rows: [{ database: 'neondb', schema: 'public' }] })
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
    const target = assertDevelopmentTargetUrl('course', 'postgresql://course:password@127.0.0.1:5433/course_db?schema=public');

    await expect(verifyDevelopmentTarget(target, { ClientClass: ClientMock as any })).rejects.toThrow(
      'local host 127.0.0.1:5433, database course_db, schema public',
    );
  });
});
