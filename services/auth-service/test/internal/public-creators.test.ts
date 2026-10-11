import 'reflect-metadata';
import { describe, expect, it, vi } from 'vitest';
import { INTERNAL_SCOPES_METADATA_KEY } from '@lms/nestjs-common';
import { InternalController } from '../../src/internal/internal.controller';
import { InternalService } from '../../src/internal/internal.service';

describe('public Creator projection', () => {
  it('returns only eligible Creator IDs with an exact count and a capped result set', async () => {
    const rows = Array.from({ length: 500 }, (_, index) => ({
      id: `creator-${String(index + 1).padStart(3, '0')}`,
      candidateCount: 501n,
    }));
    const prisma = { $queryRaw: vi.fn().mockResolvedValue(rows) };

    const result = await new InternalService(prisma as any).getPublicCreators('trace-public-creators');

    expect(result).toMatchObject({
      success: true,
      code: 200,
      trace_id: 'trace-public-creators',
      data: {
        creators: rows.slice(0, 500).map(({ id }) => ({ id })),
        candidateCount: 501,
        truncated: true,
      },
    });
    expect(result.data.creators).toHaveLength(500);
    expect(Object.keys(result.data.creators[0] ?? {})).toEqual(['id']);

    const query = prisma.$queryRaw.mock.calls[0]?.[0] as { sql: string; values: unknown[] };
    const sql = query.sql;
    expect(sql).toContain('"creator_credentials"');
    expect(sql).toContain('"instructor_requests"');
    expect(sql).toContain("'APPLICATION'");
    expect(sql).toContain('COUNT(*) OVER()');
    expect(query.values).toContain(500);
  });

  it('reports a valid empty projection without marking it unavailable', async () => {
    const prisma = { $queryRaw: vi.fn().mockResolvedValue([]) };

    const result = await new InternalService(prisma as any).getPublicCreators('trace-empty-creators');

    expect(result.data).toEqual({ creators: [], candidateCount: 0, truncated: false });
  });

  it('excludes historical technical acceptance identities from the public Creator directory', async () => {
    const prisma = { $queryRaw: vi.fn().mockResolvedValue([]) };

    await new InternalService(prisma as any).getPublicCreators('trace-public-creators-fixtures');

    const query = prisma.$queryRaw.mock.calls[0]?.[0] as { sql: string; values: unknown[] };
    expect(query.sql).toContain('u.id NOT IN');
    expect(query.values).toEqual(expect.arrayContaining([
      '9edd9ba1-ed80-4457-98e7-51cad06eaf2f',
      '3753beef-308f-4c58-9761-9006a6ffd3d0',
      '0fe5d5d1-1925-4000-875f-423648cd87f5',
      '25354009-e755-4027-9040-d1a8cacb8e33',
    ]));
  });

  it('protects the bulk projection with the Creator read scope', async () => {
    const scopes = Reflect.getMetadata(INTERNAL_SCOPES_METADATA_KEY, InternalController.prototype.getPublicCreators);
    expect(scopes).toEqual(['auth:creator:read']);
  });
});
