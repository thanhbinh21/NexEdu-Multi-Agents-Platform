import { describe, expect, it, vi } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { loadDevelopmentIdentityEnv, resolveDevelopmentIdentities, synchronizeDevelopmentUser } from '../../scripts/lib/development-identities.cjs';

describe('reusable development identities', () => {
  it('loads only verification config from root without leaking service secrets or overriding shell', () => {
    const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'nexedu-identity-env-'));
    const file = path.join(directory, '.env');
    const env: Record<string, string> = { E2E_PASSWORD: 'shell-development-password' };
    try {
      fs.writeFileSync(file, [
        'NODE_ENV=development', 'E2E_PASSWORD="file-development-password"',
        'E2E_ADMIN_EMAIL=admin@nexedu.test # local actor', 'E2E_BASE_URL=http://localhost:3010',
        'GATEWAY_URL=http://localhost:8000', 'DATABASE_URL_AUTH=private-db',
        'GEMINI_API_KEY=private-provider', 'KONG_JWT_SECRET=private-gateway',
      ].join('\n'));
      loadDevelopmentIdentityEnv({ envPath: file, env });
      expect(env).toEqual({
        NODE_ENV: 'development', E2E_PASSWORD: 'shell-development-password',
        E2E_ADMIN_EMAIL: 'admin@nexedu.test', E2E_BASE_URL: 'http://localhost:3010',
        GATEWAY_URL: 'http://localhost:8000', NEXEDU_DEMO_PASSWORD: 'shell-development-password',
        NEXEDU_P2_TEST_PASSWORD: 'shell-development-password',
      });
    } finally { fs.rmSync(directory, { recursive: true, force: true }); }
  });

  const env = { NODE_ENV: 'development', E2E_PASSWORD: 'test-only-password-for-unit-check', E2E_INSTRUCTOR_EMAIL: 'configured.creator@nexedu.test' };

  it('uses the existing regression convention and rejects missing credentials or production', () => {
    const identities = resolveDevelopmentIdentities(env);
    expect(identities.map(({ role, email }) => ({ role, email }))).toEqual([
      { role: 'STUDENT', email: 'learner@nexedu.test' },
      { role: 'INSTRUCTOR', email: 'configured.creator@nexedu.test' },
      { role: 'ADMIN', email: 'admin@nexedu.test' },
    ]);
    expect(() => resolveDevelopmentIdentities({ NODE_ENV: 'development' })).toThrow('E2E_PASSWORD');
    expect(() => resolveDevelopmentIdentities({ ...env, NODE_ENV: 'production' })).toThrow('development');
  });

  it('repairs password/role/status without changing identity, and is stable on repeat', async () => {
    const bcrypt = await import('bcryptjs');
    let user: any = { id: 'stable-student', email: 'learner@nexedu.test', password: await bcrypt.hash('obsolete-unit-fixture', 4), role: 'LEARNER', status: 'SUSPENDED' };
    let revocations = 0;
    const db: any = {
      user: {
        findUnique: async ({ where }: any) => where.id === user.id || where.email === user.email ? user : null,
        upsert: async ({ update }: any) => { user = { ...user, ...update }; return user; },
      },
      refreshToken: { deleteMany: async () => { revocations++; } },
    };
    const input = { id: 'stable-student', email: user.email, name: 'Student', username: 'student', role: 'STUDENT', status: 'ACTIVE' };
    await synchronizeDevelopmentUser(db, input, env.E2E_PASSWORD);
    expect(user.id).toBe('stable-student');
    expect(user.role).toBe('STUDENT');
    expect(user.status).toBe('ACTIVE');
    expect(await bcrypt.compare(env.E2E_PASSWORD, user.password)).toBe(true);
    const firstHash = user.password;
    await synchronizeDevelopmentUser(db, input, env.E2E_PASSWORD);
    expect(user.password).toBe(firstHash);
    expect(revocations).toBe(1);
  });

  it('keeps old/template aliases consistent with the configured regression password', () => {
    const keys = ['E2E_PASSWORD', 'NEXEDU_DEMO_PASSWORD', 'NEXEDU_P2_TEST_PASSWORD'];
    const original = keys.map((key) => process.env[key]);
    const load = vi.spyOn(process, 'loadEnvFile').mockImplementation(() => {});
    try {
      process.env.E2E_PASSWORD = env.E2E_PASSWORD;
      process.env.NEXEDU_DEMO_PASSWORD = 'replace-with-generated-development-password';
      process.env.NEXEDU_P2_TEST_PASSWORD = 'obsolete-test-only-alias';
      loadDevelopmentIdentityEnv();
      expect(process.env.NEXEDU_DEMO_PASSWORD).toBe(env.E2E_PASSWORD);
      expect(process.env.NEXEDU_P2_TEST_PASSWORD).toBe(env.E2E_PASSWORD);
    } finally {
      load.mockRestore();
      keys.forEach((key, index) => { if (original[index] === undefined) delete process.env[key]; else process.env[key] = original[index]; });
    }
  });
});
