import { createRequire } from 'node:module';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import bcrypt from 'bcryptjs';

const require = createRequire(import.meta.url);
const {
  loadDevelopmentIdentityEnv,
  resolveDevelopmentIdentities,
  synchronizeDevelopmentUser,
  createDevelopmentSession,
} = require('../../scripts/lib/development-identities.cjs') as {
  loadDevelopmentIdentityEnv: (options: { envPath: string; env: Record<string, string | undefined> }) => void;
  resolveDevelopmentIdentities: (env: Record<string, string | undefined>) => Array<Record<string, any>>;
  synchronizeDevelopmentUser: (db: any, identity: Record<string, any>, password: string) => Promise<unknown>;
  createDevelopmentSession: (input: Record<string, any>, gateway?: string) => Promise<any>;
};

describe('reusable development identities', () => {
  it('refuses scenario provisioning outside development, non-test mailboxes and privilege escalation', async () => {
    vi.stubEnv('NODE_ENV', 'production');
    await expect(createDevelopmentSession({ email: 'fixture@nexedu.test', password: 'development-fixture-password', name: 'Fixture' })).rejects.toThrow('development');
    vi.stubEnv('NODE_ENV', 'development');
    await expect(createDevelopmentSession({ email: 'outside@example.com', password: 'development-fixture-password', name: 'Fixture' })).rejects.toThrow('nexedu.test');
    await expect(createDevelopmentSession({ email: 'fixture@nexedu.test', password: 'development-fixture-password', name: 'Fixture', accountType: 'ADMIN' })).rejects.toThrow('role');
    await expect(createDevelopmentSession({ email: 'fixture@nexedu.test', password: 'development-fixture-password', name: 'Fixture' }, 'https://public.example.com')).rejects.toThrow('loopback');
  });

  let temporaryDirectory: string | undefined;

  afterEach(() => {
    vi.unstubAllEnvs();
    if (temporaryDirectory) rmSync(temporaryDirectory, { recursive: true, force: true });
    temporaryDirectory = undefined;
  });

  it('loads only verification config from root without leaking service secrets or overriding shell values', () => {
    temporaryDirectory = mkdtempSync(join(tmpdir(), 'nexedu-identity-env-'));
    const envPath = join(temporaryDirectory, '.env');
    writeFileSync(envPath, [
      'NODE_ENV=development',
      'E2E_PASSWORD=file-development-password',
      'E2E_ADMIN_EMAIL=admin@nexedu.test # local actor',
      'E2E_BASE_URL=http://localhost:3010',
      'GATEWAY_URL=http://localhost:8000',
      'DATABASE_URL_AUTH=private-db',
      'GEMINI_API_KEY=private-provider',
      'KONG_JWT_SECRET=private-gateway',
    ].join('\n'));
    const env: Record<string, string | undefined> = { E2E_PASSWORD: 'shell-development-password' };

    loadDevelopmentIdentityEnv({ envPath, env });

    expect(env).toEqual({
      NODE_ENV: 'development',
      E2E_PASSWORD: 'shell-development-password',
      E2E_ADMIN_EMAIL: 'admin@nexedu.test',
      E2E_BASE_URL: 'http://localhost:3010',
      GATEWAY_URL: 'http://localhost:8000',
      NEXEDU_DEMO_PASSWORD: 'shell-development-password',
      NEXEDU_P2_TEST_PASSWORD: 'shell-development-password',
    });
  });

  it('uses the configured demo password as the canonical E2E and P2 alias', () => {
    temporaryDirectory = mkdtempSync(join(tmpdir(), 'nexedu-identities-'));
    const envPath = join(temporaryDirectory, '.env');
    writeFileSync(envPath, [
      'NEXEDU_DEMO_PASSWORD=local-demo-password-123',
      'E2E_PASSWORD=stale-e2e-password-456',
      'NEXEDU_P2_TEST_PASSWORD=stale-p2-password-789',
      'E2E_STUDENT_FREE_EMAIL=learner-override@nexedu.test',
    ].join('\n'));
    const env: Record<string, string | undefined> = {
      NODE_ENV: 'development',
      E2E_PASSWORD: 'process-e2e-password-000',
    };

    loadDevelopmentIdentityEnv({ envPath, env });

    expect(env.NEXEDU_DEMO_PASSWORD).toBe('local-demo-password-123');
    expect(env.E2E_PASSWORD).toBe('local-demo-password-123');
    expect(env.NEXEDU_P2_TEST_PASSWORD).toBe('local-demo-password-123');
    expect(env.E2E_STUDENT_FREE_EMAIL).toBe('learner-override@nexedu.test');
  });

  it('falls back to an existing E2E password when no demo password is configured', () => {
    const env: Record<string, string | undefined> = {
      NODE_ENV: 'development',
      E2E_PASSWORD: 'manual-e2e-password-123',
    };

    loadDevelopmentIdentityEnv({ envPath: join(tmpdir(), 'missing-nexedu-env'), env });

    expect(env.NEXEDU_DEMO_PASSWORD).toBe('manual-e2e-password-123');
    expect(env.NEXEDU_P2_TEST_PASSWORD).toBe('manual-e2e-password-123');
  });

  it('rejects production mode and missing development credentials', () => {
    expect(() => resolveDevelopmentIdentities({ NODE_ENV: 'development' })).toThrow('E2E_PASSWORD');
    expect(() => resolveDevelopmentIdentities({
      NODE_ENV: 'production', E2E_PASSWORD: 'manual-e2e-password-123',
    })).toThrow('development');
  });

  it('rejects malformed configured identity emails with a generic message', () => {
    expect(() => resolveDevelopmentIdentities({
      NODE_ENV: 'development',
      NEXEDU_DEMO_PASSWORD: 'local-demo-password-123',
      E2E_ADMIN_EMAIL: 'not-an-email',
    })).toThrow('E2E_ADMIN_EMAIL must be a valid email.');
  });

  it('trims and lowercases configured emails before returning stable identities', () => {
    const identities = resolveDevelopmentIdentities({
      NODE_ENV: 'development',
      NEXEDU_DEMO_PASSWORD: 'local-demo-password-123',
      E2E_STUDENT_FREE_EMAIL: ' Learner@NexEdu.Test ',
      E2E_INSTRUCTOR_EMAIL: ' Creator@NexEdu.Test ',
      E2E_ADMIN_EMAIL: ' Admin@NexEdu.Test ',
    });

    expect(identities.slice(0, 3).map(({ email }) => email)).toEqual([
      'learner@nexedu.test', 'creator@nexedu.test', 'admin@nexedu.test',
    ]);
  });

  it('resolves four stable Vietnamese demo identities with canonical role aliases and avatars', () => {
    const identities = resolveDevelopmentIdentities({
      NODE_ENV: 'development',
      NEXEDU_DEMO_PASSWORD: 'local-demo-password-123',
      E2E_PASSWORD: 'stale-e2e-password-456',
      E2E_STUDENT_FREE_EMAIL: 'learner@nexedu.test',
      E2E_INSTRUCTOR_EMAIL: 'creator@nexedu.test',
      E2E_ADMIN_EMAIL: 'admin@nexedu.test',
    });

    expect(identities.map(({ id, email, name, username, role, avatar }) => ({ id, email, name, username, role, avatar }))).toEqual([
      {
        id: 'nexedu-canonical-student-free', email: 'learner@nexedu.test', name: 'Nguyễn Minh Anh',
        username: 'nexedu_learner', role: 'STUDENT', avatar: '/demo/avatars/learner.svg',
      },
      {
        id: 'nexedu-canonical-creator', email: 'creator@nexedu.test', name: 'Trần Hoàng Nam',
        username: 'nexedu_creator', role: 'CREATOR', avatar: '/demo/avatars/creator.svg',
      },
      {
        id: 'nexedu-canonical-admin', email: 'admin@nexedu.test', name: 'Lê Thu Hà',
        username: 'nexedu_admin', role: 'ADMIN', avatar: '/demo/avatars/admin.svg',
      },
      {
        id: 'nexedu-knowledge-reviewer', email: 'knowledge-reviewer@nexedu.test', name: 'Phạm Quang Huy',
        username: 'nexedu_knowledge_reviewer', role: 'ADMIN', avatar: '/demo/avatars/independent-reviewer.svg',
      },
    ]);
    expect(identities.map(({ password }) => password)).toEqual(Array(4).fill('local-demo-password-123'));
  });

  it('upserts the same identity idempotently without replacing its unchanged password hash', async () => {
    const password = 'stable-demo-password-123';
    const existingHash = await bcrypt.hash(password, 4);
    const users = new Map<string, Record<string, any>>();
    const db = {
      user: {
        findUnique: vi.fn(async ({ where }: any) => where.id
          ? users.get(where.id) ?? null
          : [...users.values()].find((user) => user.email === where.email) ?? null),
        upsert: vi.fn(async ({ where, update, create }: any) => {
          const user = { ...(users.get(where.id) ?? create), ...(users.has(where.id) ? update : {}) };
          users.set(where.id, user);
          return user;
        }),
      },
      refreshToken: { deleteMany: vi.fn() },
    };
    const identity = {
      id: 'nexedu-canonical-student-free', email: 'learner@nexedu.test', name: 'Nguyễn Minh Anh',
      username: 'nexedu_learner', role: 'STUDENT', status: 'ACTIVE', avatar: '/demo/avatars/learner.svg',
    };
    users.set(identity.id, { ...identity, password: existingHash, sourceType: 'CREDENTIALS' });

    await synchronizeDevelopmentUser(db, identity, password);
    const firstHash = users.get(identity.id)?.password;
    await synchronizeDevelopmentUser(db, identity, password);

    expect(db.user.upsert).toHaveBeenCalledTimes(2);
    expect(users.get(identity.id)?.password).toBe(firstHash);
    expect(await bcrypt.compare(password, users.get(identity.id)!.password)).toBe(true);
    expect(db.refreshToken.deleteMany).not.toHaveBeenCalled();
    expect(users.get(identity.id)).toMatchObject({ avatar: '/demo/avatars/learner.svg', role: 'STUDENT' });
    expect(users.get(identity.id)?.passwordSetAt).toBeInstanceOf(Date);
    expect(users.get(identity.id)?.legacyAuthAllowed).toBe(true);
    expect(users.get(identity.id)?.emailVerifiedAt).toBeUndefined();
  });

  it('repairs password, role, and status while preserving the account and revoking old refresh tokens once', async () => {
    const password = 'stable-demo-password-123';
    const users = new Map<string, Record<string, any>>();
    const originalUser = {
      id: 'stable-student', email: 'learner@nexedu.test', name: 'Old Student', username: 'old_student',
      role: 'LEARNER', status: 'SUSPENDED', password: await bcrypt.hash('obsolete-unit-fixture', 4),
    };
    users.set(originalUser.id, originalUser);
    const db = {
      user: {
        findUnique: vi.fn(async ({ where }: any) => where.id
          ? users.get(where.id) ?? null
          : [...users.values()].find((user) => user.email === where.email) ?? null),
        upsert: vi.fn(async ({ where, update }: any) => {
          const user = { ...users.get(where.id), ...update };
          users.set(where.id, user);
          return user;
        }),
      },
      refreshToken: { deleteMany: vi.fn(async () => ({ count: 1 })) },
    };
    const identity = {
      id: 'stable-student', email: 'learner@nexedu.test', name: 'Student', username: 'student',
      role: 'STUDENT', status: 'ACTIVE', avatar: '/demo/avatars/learner.svg',
    };

    await synchronizeDevelopmentUser(db, identity, password);
    const firstHash = users.get(identity.id)?.password;
    await synchronizeDevelopmentUser(db, identity, password);

    expect(users.get(identity.id)).toMatchObject({
      id: 'stable-student', email: 'learner@nexedu.test', role: 'STUDENT', status: 'ACTIVE',
    });
    expect(await bcrypt.compare(password, users.get(identity.id)!.password)).toBe(true);
    expect(users.get(identity.id)?.password).toBe(firstHash);
    expect(db.refreshToken.deleteMany).toHaveBeenCalledTimes(1);
    expect(db.refreshToken.deleteMany).toHaveBeenCalledWith({ where: { userId: identity.id } });
  });

  it('refuses an email collision without overwriting either account', async () => {
    const owner = { id: 'unrelated-account', email: 'learner@nexedu.test', role: 'INSTRUCTOR', status: 'ACTIVE' };
    const users = new Map([[owner.id, owner]]);
    const db = {
      user: {
        findUnique: vi.fn(async ({ where }: any) => where.id
          ? users.get(where.id) ?? null
          : [...users.values()].find((user) => user.email === where.email) ?? null),
        upsert: vi.fn(),
      },
      refreshToken: { deleteMany: vi.fn() },
    };

    await expect(synchronizeDevelopmentUser(db, {
      id: 'nexedu-canonical-student-free', email: 'learner@nexedu.test', name: 'Student',
      username: 'nexedu_learner', role: 'STUDENT', status: 'ACTIVE',
    }, 'stable-demo-password-123')).rejects.toThrow('belongs to another account');

    expect(users.size).toBe(1);
    expect(users.get(owner.id)).toBe(owner);
    expect(db.user.upsert).not.toHaveBeenCalled();
    expect(db.refreshToken.deleteMany).not.toHaveBeenCalled();
  });
});
