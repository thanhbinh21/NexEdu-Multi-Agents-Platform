import { PrismaClient } from '../../services/auth-service/src/generated/prisma/index.js';
import { loadDevelopmentIdentityEnv, resolveDevelopmentIdentities, synchronizeDevelopmentUser } from '../lib/development-identities.cjs';
import { resolveAndVerifyDevelopmentTargets } from '../lib/development-targets.mjs';

loadDevelopmentIdentityEnv();
const reviewer = resolveDevelopmentIdentities().find(actor => actor.role === 'ADMIN');
const [{ connectionString }] = await resolveAndVerifyDevelopmentTargets(['auth']);
const db = new PrismaClient({ datasources: { db: { url: connectionString } } });
try {
  await synchronizeDevelopmentUser(db, {
    id: 'nexedu-knowledge-importer', email: 'knowledge-importer@nexedu.test', name: 'Knowledge Dataset Importer',
    username: 'knowledge_importer', role: 'ADMIN', status: 'ACTIVE',
  }, reviewer.password);
  await synchronizeDevelopmentUser(db, {
    id: 'nexedu-knowledge-reviewer', email: 'knowledge-reviewer@nexedu.test', name: 'Knowledge Technical Reviewer',
    username: 'knowledge_reviewer', role: 'ADMIN', status: 'ACTIVE',
  }, reviewer.password);
  console.log('Development importer and technical reviewer ready; canonical publication still requires explicit separate review.');
} catch {
  console.error('Importer actor setup failed; no credential values are logged.');
  process.exitCode = 1;
} finally { await db.$disconnect(); }
