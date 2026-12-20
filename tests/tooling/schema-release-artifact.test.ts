import fs from 'node:fs';
import { createHash } from 'node:crypto';
import os from 'node:os';
import path from 'node:path';
import { EventEmitter } from 'node:events';
import { executeProductionMigration } from '../../scripts/operations/migrate-production.mjs';
import { afterEach, describe, expect, it } from 'vitest';
import { createSchemaRelease, verifySchemaRelease, verifyStandaloneSchemaRelease } from '../../scripts/operations/package-schema-release.mjs';

const temporaryRoots: string[] = [];

function createRepositoryFixture() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'nexedu-schema-release-'));
  temporaryRoots.push(root);
  for (const service of ['auth', 'catalog', 'learning', 'payment', 'platform', 'ai']) {
    const prisma = path.join(root, 'services', `${service}-service`, 'prisma');
    const baseline = path.join(prisma, 'migrations', '0_baseline');
    fs.mkdirSync(baseline, { recursive: true });
    fs.writeFileSync(path.join(prisma, 'schema.prisma'), `datasource ${service}\n`);
    fs.writeFileSync(path.join(prisma, 'migrations', 'migration_lock.toml'), 'provider = "postgresql"\n');
    fs.writeFileSync(path.join(baseline, 'migration.sql'), `CREATE SCHEMA ${service};\n`);
  }
  const releaseSupport = path.join(root, 'scripts', 'operations', 'release');
  fs.mkdirSync(releaseSupport, { recursive: true });
  fs.copyFileSync(
    path.resolve(import.meta.dirname, '../../scripts/operations/release/runtime-role-grants.sql'),
    path.join(releaseSupport, 'runtime-role-grants.sql'),
  );
  return root;
}

afterEach(() => {
  for (const root of temporaryRoots.splice(0)) fs.rmSync(root, { recursive: true, force: true });
});

describe('schema-only release artifact', () => {
  it('excludes demo assets, seed scripts, nested tests and credential material from Docker builds', () => {
    const ignore = fs.readFileSync(path.resolve(import.meta.dirname, '../../.dockerignore'), 'utf8').replace(/\r\n/g, '\n');

    for (const entry of [
      'scripts/seed',
      'scripts/research',
      'scripts/verification',
      'apps/web-client/public/demo',
      '/services/platform-service/uploads',
      '/scripts/operations/release',
      '**/test/**',
      '**/tests/**',
      '**/secrets/**',
      '**/credentials/**',
      '*.pem',
      '*.key',
      '*.credentials.json',
      '*.secret.json',
    ]) expect(ignore).toContain(entry);
  });

  it('creates a deterministic six-owner artifact with per-file SHA-256 and no repository fixtures', () => {
    const root = createRepositoryFixture();
    const releaseRoot = path.join(root, 'artifacts', 'release');
    fs.mkdirSync(path.join(root, 'archive', 'prisma-migrations-phase1-lineage'), { recursive: true });
    fs.mkdirSync(path.join(root, 'scripts', 'seed'), { recursive: true });
    fs.writeFileSync(path.join(root, 'archive', 'prisma-migrations-phase1-lineage', 'old.sql'), 'legacy');
    fs.writeFileSync(path.join(root, 'scripts', 'seed', 'demo.mjs'), 'demo');

    const first = createSchemaRelease(root);
    const second = createSchemaRelease(root);
    expect(verifySchemaRelease(root)).toEqual(first);
    const manifest = JSON.parse(fs.readFileSync(path.join(first.directory, 'MANIFEST.json'), 'utf8'));

    expect(second).toEqual(first);
    expect(manifest.owners).toEqual(['ai', 'auth', 'catalog', 'learning', 'payment', 'platform']);
    expect(manifest.files.map((file: { path: string }) => file.path)).toHaveLength(19);
    expect(manifest.files.some((file: { path: string }) => file.path === 'runtime-role-grants.sql')).toBe(true);
    for (const file of manifest.files as Array<{ path: string; sha256: string }>) {
      const bytes = fs.readFileSync(path.join(first.directory, file.path));
      expect(file.sha256).toBe(createHash('sha256').update(bytes).digest('hex'));
      expect(file.path).not.toMatch(/archive|seed|test|demo|secret/i);
    }
    expect(first.directory.startsWith(releaseRoot)).toBe(true);
  });

  it('requires an explicit release entry for every active forward migration', () => {
    const packageJson = JSON.parse(fs.readFileSync(path.resolve(import.meta.dirname, '../../package.json'), 'utf8'));
    const declared = new Set([...packageJson.scripts['schema:release:package'].matchAll(/--allow-forward=([^ ]+)/g)].map((match: RegExpMatchArray) => match[1]));
    for (const service of ['ai', 'auth', 'catalog', 'learning', 'payment', 'platform']) {
      const migrationRoot = path.resolve(import.meta.dirname, `../../services/${service}-service/prisma/migrations`);
      for (const entry of fs.readdirSync(migrationRoot, { withFileTypes: true })) {
        if (entry.isDirectory() && entry.name !== '0_baseline') {
          expect(declared, `${service}-service/${entry.name}`).toContain(`${service}-service/${entry.name}`);
        }
      }
    }
    expect(declared.has('ai-service/20261210121000_align_unified_child_deadline')).toBe(true);
    expect(declared.has('ai-service/20261216000100_ai_account_consent')).toBe(true);
    expect(declared.has('ai-service/20261216000200_ai_account_consent_runtime_grant')).toBe(true);
    expect(declared.has('ai-service/20261219000100_study_session_count_20')).toBe(true);
    expect(declared.has('learning-service/20261219010000_unique_active_creator_path_certificates')).toBe(true);
    expect(declared.has('payment-service/20261220000100_payment_outbox_recovery_commands')).toBe(true);
    expect(declared.size).toBe(38);
    const verified = new Set([...packageJson.scripts['schema:release:verify'].matchAll(/--allow-forward=([^ ]+)/g)].map((match: RegExpMatchArray) => match[1]));
    expect(verified).toEqual(declared);
    expect([...declared].filter(name => name.startsWith('ai-service/20261211')).sort()).toEqual([
      'ai-service/20261211190000_ai_learner_memory',
      'ai-service/20261211200000_ai_learner_memory_runtime_grant',
      'ai-service/20261211210000_ai_conversation_learner_memory',
    ]);
  });

  it('includes a checksummed secret-free runtime ACL recipe that excludes the Prisma ledger', () => {
    const root = createRepositoryFixture();
    const release = createSchemaRelease(root);
    const recipe = release.manifest.files.find((file: { path: string }) => file.path === 'runtime-role-grants.sql');
    expect(recipe).toBeDefined();
    const bytes = fs.readFileSync(path.join(release.directory, 'runtime-role-grants.sql'));
    const sql = bytes.toString('utf8');

    expect(recipe.sha256).toBe(createHash('sha256').update(bytes).digest('hex'));
    expect(sql).toMatch(/ALTER DEFAULT PRIVILEGES FOR ROLE/);
    expect(sql).toMatch(/_prisma_migrations/);
    expect(sql).toMatch(/REVOKE ALL/);
    const aiBranch = sql.match(/IF v_owner = 'ai' THEN([\s\S]*?)ELSE/);
    expect(aiBranch).not.toBeNull();
    expect(aiBranch?.[1]).toContain('ai_agent_job_outbox');
    expect(aiBranch?.[1]).toContain('ai_transcription_requests');
    for (const table of ['ai_unified_runs', 'ai_run_step_reservations', 'ai_study_sessions', 'ai_child_tasks',
      'ai_unified_artifacts', 'ai_learner_preferences', 'ai_learner_memories', 'ai_account_consents', 'research_delegations']) {
      expect(aiBranch?.[1]).toContain(`('${table}', 'SELECT, INSERT, UPDATE, DELETE')`);
    }
    for (const table of ['ai_study_session_commands', 'ai_learner_preference_commands']) {
      expect(aiBranch?.[1]).toContain(`('${table}', 'SELECT, INSERT, DELETE')`);
    }
    expect(aiBranch?.[1]).not.toContain('_prisma_migrations');
    expect(aiBranch?.[1]).not.toMatch(/ALTER DEFAULT PRIVILEGES.*GRANT/i);
    expect(sql).toMatch(/ELSE[\s\S]*ALTER DEFAULT PRIVILEGES FOR ROLE[\s\S]*GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES/);
    expect(sql).not.toMatch(/postgres(?:ql)?:\/\/|(?:password|secret|token)\s*=/i);
  });

  it('rejects an active owner migration tree without its clean baseline', () => {
    const root = createRepositoryFixture();
    fs.rmSync(path.join(root, 'services', 'catalog-service', 'prisma', 'migrations', '0_baseline'), { recursive: true });

    expect(() => createSchemaRelease(root)).toThrow(/0_baseline/);
  });

  it('rejects migrations outside the explicit forward-migration allowlist', () => {
    const root = createRepositoryFixture();
    const migration = path.join(root, 'services', 'catalog-service', 'prisma', 'migrations', '20250101000000_legacy');
    fs.mkdirSync(migration, { recursive: true });
    fs.writeFileSync(path.join(migration, 'migration.sql'), 'CREATE TABLE legacy_data (id text);\n');

    expect(() => createSchemaRelease(root)).toThrow(/not allowlisted/);
  });

  it('includes and verifies only an explicitly allowlisted forward migration', () => {
    const root = createRepositoryFixture();
    const migration = path.join(root, 'services', 'catalog-service', 'prisma', 'migrations', '20261127123000_forward_change');
    fs.mkdirSync(migration, { recursive: true });
    fs.writeFileSync(path.join(migration, 'migration.sql'), 'CREATE TABLE forward_change (id text);\n');
    const options = { forwardMigrations: ['catalog-service/20261127123000_forward_change'] };

    const release = createSchemaRelease(root, options);

    expect(verifySchemaRelease(root, options)).toEqual(release);
    expect(release.manifest.files.some((file: { path: string }) => file.path === 'catalog-service/prisma/migrations/20261127123000_forward_change/migration.sql')).toBe(true);
  });

  it('verifies without creating a missing release artifact', () => {
    const root = createRepositoryFixture();
    expect(() => verifySchemaRelease(root)).toThrow(/not been packaged/);
    expect(fs.existsSync(path.join(root, 'artifacts'))).toBe(false);
  });

  it('requires explicit production authorization and exact target identity before spawning migration', async () => {
    const root = createRepositoryFixture();
    const release = createSchemaRelease(root);
    let spawned = false;
    const args = { release: release.directory, owner: 'auth', expectedTarget: 'db.example:5432/authdb', apply: true };

    await expect(executeProductionMigration(args, {
      env: { NODE_ENV: 'production', DIRECT_URL: 'postgresql://user:secret@db.example:5432/authdb' },
      run: async () => { spawned = true; return 0; },
    })).rejects.toThrow(/authorization/);
    expect(spawned).toBe(false);

    await expect(executeProductionMigration(args, {
      env: {
        NODE_ENV: 'production', NEXEDU_P3_MIGRATION_AUTHORIZED: 'true',
        DIRECT_URL: 'postgresql://user:secret@db.example:5432/otherdb',
        DATABASE_URL: 'postgresql://runtime:secret@db.example:5432/authdb',
      },
      run: async () => { spawned = true; return 0; },
    })).rejects.toThrow(/target/);
    expect(spawned).toBe(false);
  });

  it('invokes one owner from the verified artifact using the identity-checked direct URL', async () => {
    const root = createRepositoryFixture();
    const release = createSchemaRelease(root);
    const directUrl = 'postgresql://migrator:secret@db.example:5432/authdb';
    let invocation: { args: string[]; env: NodeJS.ProcessEnv } | undefined;
    const code = await executeProductionMigration(
      { release: release.directory, owner: 'auth', expectedTarget: 'db.example:5432/authdb', apply: true },
      {
        env: { NODE_ENV: 'production', NEXEDU_P3_MIGRATION_AUTHORIZED: 'true', DIRECT_URL: directUrl, DATABASE_URL: 'postgresql://runtime:secret@pooler.example:5432/authdb' },
        run: async (args: string[], env: NodeJS.ProcessEnv) => { invocation = { args, env }; return 0; },
        spawnProcess: (_command: string, _args: string[], _options: unknown) => {
          const child = new EventEmitter();
          queueMicrotask(() => child.emit('close', 0));
          return child;
        },
      },
    );
    expect(code).toBe(0);
    expect(invocation?.args).toEqual(['--schema', path.join(release.directory, 'auth-service', 'prisma', 'schema.prisma')]);
    expect(invocation?.env.DATABASE_URL).toBe(`${directUrl}?sslmode=require`);
    expect(invocation?.env.DIRECT_URL).toBe(`${directUrl}?sslmode=require`);
  });

  it('runs the packaged runtime ACL after migrations with role checks and a protected pgpass file', async () => {
    const root = createRepositoryFixture();
    const release = createSchemaRelease(root);
    const calls: string[] = [];
    let passFilePath = '';
    const directUrl = 'postgresql://auth_migrator:p%3A%5Css@db.example:5432/authdb?sslmode=require';
    const runtimeUrl = 'postgresql://auth_runtime:runtime-password@pooler.example:5432/authdb';
    const code = await executeProductionMigration(
      { release: release.directory, owner: 'auth', expectedTarget: 'db.example:5432/authdb', apply: true },
      {
        env: { NODE_ENV: 'production', NEXEDU_P3_MIGRATION_AUTHORIZED: 'true', DIRECT_URL: directUrl, DATABASE_URL: runtimeUrl, PGPASSWORD: 'must-not-be-used', JWT_SECRET: 'not-for-psql' },
        run: async () => { calls.push('migrate'); return 0; },
        runPrisma: async (_args: string[], env: NodeJS.ProcessEnv) => {
          calls.push('migrate');
          expect(env.DATABASE_URL).toBe(`${directUrl.replace('?sslmode=require', '')}?sslmode=require`);
          expect(env.JWT_SECRET).toBeUndefined();
          return 0;
        },
        spawnProcess: (command: string, args: string[], options: { env: NodeJS.ProcessEnv }) => {
          calls.push('acl');
          expect(command).toMatch(/^psql(?:\.exe)?$/);
          expect(args).toContain(path.join(release.directory, 'runtime-role-grants.sql'));
          expect(args).toContain('owner=auth');
          expect(args).toContain('expected_database=authdb');
          expect(args).toContain('runtime_role=auth_runtime');
          expect(args).toContain('migration_role=auth_migrator');
          expect(args.join(' ')).not.toContain('p:\\ss');
          const passFile = options.env.PGPASSFILE!;
          passFilePath = passFile;
          if (process.platform !== 'win32') expect(fs.statSync(passFile).mode & 0o777).toBe(0o600);
          expect(fs.readFileSync(passFile, 'utf8')).toContain('auth_migrator:p\\:\\\\ss');
          expect(options.env.PGSSLMODE).toBe('require');
          expect(options.env.PGPASSWORD).toBeUndefined();
          expect(options.env.DIRECT_URL).toBeUndefined();
          expect(options.env.DATABASE_URL).toBeUndefined();
          const child = new EventEmitter();
          queueMicrotask(() => child.emit('close', 0));
          return child;
        },
      },
    );
    expect(code).toBe(0);
    expect(calls).toEqual(['migrate', 'acl']);
    expect(fs.existsSync(passFilePath)).toBe(false);
  });

  it('uses the AI-specific runtime and migration URL bindings', async () => {
    const root = createRepositoryFixture();
    const release = createSchemaRelease(root);
    const directUrl = 'postgresql://ai_migrator:secret@ai-db.example:5432/aidb';
    let databaseEnv: NodeJS.ProcessEnv | undefined;
    let aclDetails: { owner: string; runtimeRole: string; migrationRole: string } | undefined;
    const code = await executeProductionMigration(
      { release: release.directory, owner: 'ai', expectedTarget: 'ai-db.example:5432/aidb', apply: true },
      {
        env: {
          NODE_ENV: 'production', NEXEDU_P3_MIGRATION_AUTHORIZED: 'true',
          DIRECT_URL_AI: directUrl, DATABASE_URL_AI: 'postgresql://ai_runtime:secret@pooler.example:5432/aidb',
          DIRECT_URL: 'postgresql://wrong:secret@wrong.example:5432/wrong',
          DATABASE_URL: 'postgresql://wrong:secret@wrong.example:5432/wrong',
        },
        run: async (_args: string[], env: NodeJS.ProcessEnv) => { databaseEnv = env; return 0; },
        runPsql: async (details: { owner: string; runtimeRole: string; migrationRole: string }) => { aclDetails = details; return 0; },
      },
    );
    expect(code).toBe(0);
    expect(databaseEnv?.DATABASE_URL_AI).toBe(`${directUrl}?sslmode=require`);
    expect(databaseEnv?.DIRECT_URL_AI).toBe(`${directUrl}?sslmode=require`);
    expect(aclDetails).toMatchObject({ owner: 'ai', runtimeRole: 'ai_runtime', migrationRole: 'ai_migrator' });
  });

  it('rejects missing or weak migration TLS modes before spawning either database command', async () => {
    const root = createRepositoryFixture();
    const release = createSchemaRelease(root);
    let spawned = 0;
    for (const sslmode of ['disable', 'allow', 'prefer']) {
      await expect(executeProductionMigration(
        { release: release.directory, owner: 'auth', expectedTarget: 'db.example:5432/authdb', apply: true },
        {
          env: {
            NODE_ENV: 'production', NEXEDU_P3_MIGRATION_AUTHORIZED: 'true',
            DIRECT_URL: `postgresql://auth_migrator:secret@db.example:5432/authdb?sslmode=${sslmode}`,
            DATABASE_URL: 'postgresql://auth_runtime:secret@pooler.example:5432/authdb',
          },
          run: async () => { spawned += 1; return 0; },
          spawnProcess: () => { spawned += 1; throw new Error('psql must not run'); },
        },
      )).rejects.toThrow(/TLS/);
    }
    expect(spawned).toBe(0);
  });

  it('stops before migrations when runtime and migration role/database identities do not match safely', async () => {
    const root = createRepositoryFixture();
    const release = createSchemaRelease(root);
    let migrations = 0;
    const base = { NODE_ENV: 'production', NEXEDU_P3_MIGRATION_AUTHORIZED: 'true', DIRECT_URL: 'postgresql://auth_migrator:secret@db.example:5432/authdb' };
    for (const runtimeUrl of [
      'postgresql://auth_migrator:secret@pooler.example:5432/authdb',
      'postgresql://auth_runtime:secret@pooler.example:5432/otherdb',
    ]) {
      await expect(executeProductionMigration(
        { release: release.directory, owner: 'auth', expectedTarget: 'db.example:5432/authdb', apply: true },
        { env: { ...base, DATABASE_URL: runtimeUrl }, run: async () => { migrations += 1; return 0; }, runPrisma: async () => { migrations += 1; return 0; } },
      )).rejects.toThrow(/role|database/i);
    }
    expect(migrations).toBe(0);
  });

  it('does not run ACL grants if Prisma migration fails', async () => {
    const root = createRepositoryFixture();
    const release = createSchemaRelease(root);
    let acl = 0;
    const code = await executeProductionMigration(
      { release: release.directory, owner: 'auth', expectedTarget: 'db.example:5432/authdb', apply: true },
      {
        env: { NODE_ENV: 'production', NEXEDU_P3_MIGRATION_AUTHORIZED: 'true', DIRECT_URL: 'postgresql://auth_migrator:secret@db.example:5432/authdb', DATABASE_URL: 'postgresql://auth_runtime:secret@db.example:5432/authdb' },
        run: async () => 7,
        runPrisma: async () => 7,
        runPsql: async () => { acl += 1; return 0; },
      },
    );
    expect(code).toBe(7);
    expect(acl).toBe(0);
  });

  it('returns ACL failure after migration so deployment cannot treat the release as complete', async () => {
    const root = createRepositoryFixture();
    const release = createSchemaRelease(root);
    const code = await executeProductionMigration(
      { release: release.directory, owner: 'auth', expectedTarget: 'db.example:5432/authdb', apply: true },
      {
        env: { NODE_ENV: 'production', NEXEDU_P3_MIGRATION_AUTHORIZED: 'true', DIRECT_URL: 'postgresql://auth_migrator:secret@db.example:5432/authdb', DATABASE_URL: 'postgresql://auth_runtime:secret@pooler.example:5432/authdb' },
        run: async () => 0,
        runPsql: async () => 9,
      },
    );
    expect(code).toBe(9);
  });

  it('verifies standalone release hashes and rejects artifact tampering before migration', async () => {
    const root = createRepositoryFixture();
    const release = createSchemaRelease(root);
    const artifact = verifyStandaloneSchemaRelease(release.directory);
    expect(artifact.sha256).toBe(release.sha256);
    fs.appendFileSync(path.join(release.directory, 'runtime-role-grants.sql'), '-- modified\n');
    await expect(executeProductionMigration(
      { release: release.directory, owner: 'auth', expectedTarget: 'db.example:5432/authdb', apply: true },
      { env: { NODE_ENV: 'production', NEXEDU_P3_MIGRATION_AUTHORIZED: 'true', DIRECT_URL: 'postgresql://u:p@db.example:5432/authdb', DATABASE_URL: 'postgresql://runtime:p@db.example:5432/authdb' }, run: async () => 0 },
    )).rejects.toThrow(/checksum|content address/i);
  });

  it('preserves the applied Auth access-grant migration name only when explicitly allowlisted', () => {
    const root = createRepositoryFixture();
    const key = 'auth-service/202611280001_ai_access_grants';
    const migration = path.join(root, 'services', 'auth-service', 'prisma', 'migrations', key.split('/')[1]);
    fs.mkdirSync(migration, { recursive: true });
    fs.writeFileSync(path.join(migration, 'migration.sql'), 'CREATE TABLE ai_access_grants (id text);\n');
    expect(() => createSchemaRelease(root)).toThrow(/not allowlisted/);
    const options = { forwardMigrations: [key] };
    const release = createSchemaRelease(root, options);
    expect(verifySchemaRelease(root, options)).toEqual(release);
    expect(verifyStandaloneSchemaRelease(release.directory).sha256).toBe(release.sha256);
    expect(release.manifest.files.some((file: { path: string }) => file.path === `${key.split('/')[0]}/prisma/migrations/${key.split('/')[1]}/migration.sql`)).toBe(true);
    fs.renameSync(migration, migration.replace('ai_access_grants', 'other_change'));
    expect(() => createSchemaRelease(root, { forwardMigrations: [key.replace('ai_access_grants', 'other_change')] })).toThrow(/not allowlisted/);
  });
});
