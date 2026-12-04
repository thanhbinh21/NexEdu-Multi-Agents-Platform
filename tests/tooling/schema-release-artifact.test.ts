import fs from 'node:fs';
import { createHash } from 'node:crypto';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { createSchemaRelease, verifySchemaRelease } from '../../scripts/operations/package-schema-release.mjs';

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
      'ai_unified_artifacts', 'ai_learner_preferences']) {
      expect(aiBranch?.[1]).toContain(`('${table}', 'SELECT, INSERT, UPDATE, DELETE')`);
    }
    for (const table of ['ai_study_session_commands', 'ai_learner_preference_commands']) {
      expect(aiBranch?.[1]).toContain(`('${table}', 'SELECT, INSERT, DELETE')`);
    }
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
    expect(release.manifest.files.some((file: { path: string }) => file.path === `${key.split('/')[0]}/prisma/migrations/${key.split('/')[1]}/migration.sql`)).toBe(true);
    fs.renameSync(migration, migration.replace('ai_access_grants', 'other_change'));
    expect(() => createSchemaRelease(root, { forwardMigrations: [key.replace('ai_access_grants', 'other_change')] })).toThrow(/not allowlisted/);
  });
});
