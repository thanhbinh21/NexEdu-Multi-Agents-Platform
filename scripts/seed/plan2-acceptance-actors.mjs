#!/usr/bin/env node

import bcrypt from 'bcryptjs';
import pg from 'pg';
import { resolveAndVerifyDevelopmentTargets } from '../lib/development-targets.mjs';
import { loadDevelopmentIdentityEnv, resolveDevelopmentIdentities } from '../lib/development-identities.cjs';

loadDevelopmentIdentityEnv();
resolveDevelopmentIdentities();
const [{ connectionString }] = await resolveAndVerifyDevelopmentTargets(['auth']);
const password = process.env.NEXEDU_P2_TEST_PASSWORD;
const passwordHash = await bcrypt.hash(password, 10);
const client = new pg.Client({ connectionString });

try {
  await client.connect();
  await client.query('BEGIN');
  await client.query(
    `INSERT INTO users (id, email, password, name, role, source_type, status, username, created_at, updated_at)
     VALUES ($1, $2, $3, $4, 'ADMIN'::"UserRole", 'CREDENTIALS', 'ACTIVE'::"UserStatus", $5, NOW(), NOW())
     ON CONFLICT (id) DO UPDATE SET
       email = EXCLUDED.email,
       password = EXCLUDED.password,
       name = EXCLUDED.name,
       role = EXCLUDED.role,
       source_type = EXCLUDED.source_type,
       status = EXCLUDED.status,
       username = EXCLUDED.username,
       updated_at = NOW()`,
    [
      'nexedu-p2-acceptance-admin',
      'p2-admin@nexedu.test',
      passwordHash,
      'NexEdu Plan 2 Acceptance Admin',
      'nexedu_p2_admin',
    ],
  );
  await client.query('COMMIT');
  console.log('Seeded dedicated Plan 2 Admin on the verified Auth development target.');
} catch (error) {
  await client.query('ROLLBACK').catch(() => undefined);
  throw error;
} finally {
  await client.end();
}
