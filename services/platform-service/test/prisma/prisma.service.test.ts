import { describe, expect, it, vi } from 'vitest';
import { PrismaService } from '../../src/prisma/prisma.service.js';

describe('Notification PrismaService lifecycle', () => {
  it('disconnects at application shutdown, after worker module-destroy drains', async () => {
    const prisma = Object.create(PrismaService.prototype) as PrismaService;
    const disconnect = vi.fn().mockResolvedValue(undefined);
    prisma.$disconnect = disconnect;

    await prisma.onApplicationShutdown();

    expect(disconnect).toHaveBeenCalledOnce();
    expect('onModuleDestroy' in prisma).toBe(false);
  });
});
