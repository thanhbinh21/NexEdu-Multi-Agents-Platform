const bcrypt = require('bcryptjs');
const { PrismaClient } = require('../services/auth-service/src/generated/prisma/index.js');
const { loadDevelopmentIdentityEnv, resolveDevelopmentIdentities } = require('./lib/development-identities.cjs');
const { createHmac } = require('node:crypto');
const { parseEnv } = require('node:util');
const fs = require('node:fs');
const path = require('node:path');

async function main() {
  loadDevelopmentIdentityEnv();
  const [identity] = resolveDevelopmentIdentities();
  const { resolveAndVerifyDevelopmentTargets } = await import('./lib/development-targets.mjs');
  const [{ connectionString }] = await resolveAndVerifyDevelopmentTargets(['auth'], { includeGenericOverrides: false });
  const db = new PrismaClient({ datasources: { db: { url: connectionString } } });
  const authEnv = parseEnv(fs.readFileSync(path.resolve(__dirname, '../services/auth-service/.env'), 'utf8'));
  if (authEnv.NODE_ENV !== 'development' || !authEnv.REDIS_URL || !authEnv.AUTH_OTP_SECRET) {
    throw new Error('Auth Development rate-limit config is unavailable.');
  }
  const { createClient } = require('redis');
  const redis = createClient({ url: authEnv.REDIS_URL });
  try {
    await redis.connect();
    const user = await db.user.findUnique({ where: { id: identity.id }, select: {
      email: true, role: true, status: true, password: true, sourceType: true, legacyAuthAllowed: true,
    } });
    const matches = await db.user.findMany({ where: { email: { equals: identity.email, mode: 'insensitive' } },
      select: { id: true }, take: 2 });
    const diagnostics = await db.$queryRawUnsafe(
      "SELECT action,actor_role AS role,COUNT(*)::int AS count FROM audit_logs " +
      "WHERE action IN ('AUTH_LOGIN_FAILURE','USER_LOGIN') AND created_at>NOW()-INTERVAL '20 minutes' " +
      'GROUP BY action,actor_role ORDER BY action,role',
    );
    const rateLimitKey = `auth:login-failures:15m:${createHmac('sha256', authEnv.AUTH_OTP_SECRET).update(identity.email).digest('hex')}`;
    const [failedLogins, failureWindowTtl] = await Promise.all([redis.get(rateLimitKey), redis.ttl(rateLimitKey)]);
    process.stdout.write(JSON.stringify({
      found: !!user,
      normalizedEmailMatchCount: matches.length,
      onlyExpectedIdentity: matches.length === 1 && matches[0]?.id === identity.id,
      emailMatches: !!user && user.email.toLowerCase() === identity.email,
      role: user?.role ?? null, status: user?.status ?? null,
      passwordMatches: !!user && await bcrypt.compare(identity.password, user.password),
      sourceType: user?.sourceType ?? null, legacyAuthAllowed: user?.legacyAuthAllowed ?? null,
      diagnostics, failedLoginCount: Number(failedLogins ?? 0), failureWindowTtl,
    }));
  } finally { await Promise.all([db.$disconnect(), redis.quit()]); }
}

main().catch((error) => {
  process.stderr.write(JSON.stringify({
    errorName: typeof error?.name === 'string' ? error.name : 'UnknownError',
    code: typeof error?.code === 'string' ? error.code : null,
    databaseCode: typeof error?.meta?.code === 'string' ? error.meta.code : null,
  }) + '\n');
  process.exitCode = 1;
});
