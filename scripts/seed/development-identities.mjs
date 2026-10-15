#!/usr/bin/env node
import { PrismaClient } from '../../services/auth-service/src/generated/prisma/index.js';
import { loadDevelopmentIdentityEnv, resolveDevelopmentIdentities, synchronizeDevelopmentUser } from '../lib/development-identities.cjs';
import { resolveAndVerifyDevelopmentTargets } from '../lib/development-targets.mjs';

loadDevelopmentIdentityEnv();
const identities = resolveDevelopmentIdentities();
const [{ connectionString }] = await resolveAndVerifyDevelopmentTargets(['auth']);
const db = new PrismaClient({ datasources: { db: { url: connectionString } } });
try {
  await db.$transaction(async (tx) => {
    for (const { password, ...identity } of identities) await synchronizeDevelopmentUser(tx, identity, password);
  }, { timeout: 30_000 });
  console.log('Synchronized reusable Learner/Creator/Admin/Reviewer development identities on the verified Auth target.');
} catch {
  console.error('Development identity synchronization failed; check identity collisions and development database availability.');
  process.exitCode = 1;
} finally {
  await db.$disconnect();
}
