import { describe, expect, it, vi } from 'vitest';
import { PrismaService } from '../../src/infrastructure/database/prisma.service.js';

describe('Catalog candidate startup schema guard', () => {
  it.each([false, undefined])('fails closed before startup work when schema compatibility is %s', async (ready) => {
    const database = {
      $connect: vi.fn().mockResolvedValue(undefined),
      $queryRaw: vi.fn().mockResolvedValue(ready === undefined ? [] : [{ ready }]),
      $disconnect: vi.fn().mockResolvedValue(undefined),
    };
    await expect(PrismaService.prototype.onModuleInit.call(database as never)).rejects.toThrow('CATALOG_RELEASE_SCHEMA_REQUIRED');
    expect(database.$disconnect).toHaveBeenCalledOnce();
  });

  it('accepts a result attesting to the release schema', async () => {
    const database = {
      $connect: vi.fn().mockResolvedValue(undefined),
      $queryRaw: vi.fn().mockResolvedValue([{ ready: true }]),
      $disconnect: vi.fn().mockResolvedValue(undefined),
    };
    await expect(PrismaService.prototype.onModuleInit.call(database as never)).resolves.toBeUndefined();
    expect(database.$disconnect).not.toHaveBeenCalled();
  });
});
