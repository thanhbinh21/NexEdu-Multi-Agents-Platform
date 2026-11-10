import { beforeEach, describe, expect, it, vi } from 'vitest';
import { PrismaService } from '../../src/prisma/prisma.service.js';

describe('Payment PrismaService lifecycle', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('disconnects at application shutdown after the HTTP server drains', async () => {
    const prisma = new PrismaService();
    const disconnect = vi.spyOn(prisma, '$disconnect').mockResolvedValue();
    const shutdown = (prisma as unknown as { onApplicationShutdown: () => Promise<void> })
      .onApplicationShutdown;

    await shutdown.call(prisma);

    expect(disconnect).toHaveBeenCalledOnce();
  });
});
