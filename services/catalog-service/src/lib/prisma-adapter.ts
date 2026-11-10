import { PrismaPg } from '@prisma/adapter-pg';

function positiveInteger(value: string | null, fallback: number): number {
  const parsed = Number(value);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : fallback;
}

// Use node-postgres for Neon on Windows, where Prisma's native TLS engine is unavailable.
export function createCoursePrismaAdapter(connectionString?: string): PrismaPg {
  const rawConnectionString = connectionString || process.env.DATABASE_URL || process.env.DIRECT_URL;
  if (!rawConnectionString) {
    throw new Error('DATABASE_URL or DIRECT_URL is required for Course Prisma.');
  }

  const url = new URL(rawConnectionString);
  const sslMode = url.searchParams.get('sslmode');
  const ssl = sslMode && sslMode !== 'disable'
    ? { rejectUnauthorized: !['require', 'prefer', 'no-verify'].includes(sslMode) }
    : undefined;
  const connectionLimit = positiveInteger(url.searchParams.get('connection_limit'), 10);
  const connectionTimeoutMillis = positiveInteger(url.searchParams.get('connect_timeout'), 15) * 1000;

  // These Prisma/libpq parameters have no meaning to node-postgres.
  url.searchParams.delete('sslmode');
  url.searchParams.delete('channel_binding');
  url.searchParams.delete('pgbouncer');
  url.searchParams.delete('connection_limit');
  url.searchParams.delete('pool_timeout');

  return new PrismaPg({
    connectionString: url.toString(),
    ...(ssl ? { ssl } : {}),
    max: connectionLimit,
    connectionTimeoutMillis,
  });
}
