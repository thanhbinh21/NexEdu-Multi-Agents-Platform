import { describe, expect, it, vi } from 'vitest';
import { personalCommandHash, runPersonalCommand, PersonalRoadmapError } from '../../src/modules/roadmap-knowledge/roadmap/personal-roadmap-command.js';

const commandId = 'f159aa8a-56e8-4493-844c-ce4736133e56';
function store() {
  let receipt: any = null;
  const tx: any = { personalRoadmapCommand: {
    findUnique: vi.fn(async () => receipt),
    create: vi.fn(async ({ data }: any) => { receipt = data; return receipt; }),
  } };
  const prisma: any = { ...tx, $transaction: vi.fn(async (fn: any) => fn(tx)) };
  return { prisma, tx };
}
describe('personal roadmap command receipts', () => {
  it('authorizes before mutation and binds proof after receipt in the same transaction', async () => {
    const { prisma, tx } = store();
    const order: string[] = [];
    const boundary = {
      authorize: async (client: unknown, prepared: unknown) => { expect(client).toBe(tx); expect(prepared).toBe('prepared'); order.push('authorize'); },
      afterReceipt: async (client: unknown) => { expect(client).toBe(tx); expect(tx.personalRoadmapCommand.create).toHaveBeenCalledOnce(); order.push('proof'); },
    };
    await runPersonalCommand(prisma, 'owner', 'CREATE', null, commandId, {}, async () => { order.push('effect'); return { planId: 'p', revision: 1, commandId, replayed: false }; }, async () => 'prepared', boundary);
    expect(order).toEqual(['authorize', 'effect', 'proof']);
    await runPersonalCommand(prisma, 'owner', 'CREATE', null, commandId, {}, async () => { throw new Error('must replay'); }, async () => { throw new Error('source unavailable'); }, boundary);
    expect(order).toEqual(['authorize', 'effect', 'proof']);
  });
  it('hashes sorted object keys but preserves actor, operation, target and array order', () => {
    expect(personalCommandHash('a', 'SAVE', 'p', { b: 2, a: 1 })).toBe(personalCommandHash('a', 'SAVE', 'p', { a: 1, b: 2 }));
    const original = personalCommandHash('a', 'SAVE', 'p', { order: ['x', 'y'] });
    for (const [actor, op, id, payload] of [['b', 'SAVE', 'p', { order: ['x', 'y'] }], ['a', 'ARCHIVE', 'p', { order: ['x', 'y'] }], ['a', 'SAVE', 'q', { order: ['x', 'y'] }], ['a', 'SAVE', 'p', { order: ['y', 'x'] }]] as const) {
      expect(personalCommandHash(actor, op, id, payload)).not.toBe(original);
    }
  });
  it('replays original acknowledgement before dependency or CAS work', async () => {
    const { prisma, tx } = store();
    const mutation = vi.fn(async () => ({ planId: 'p', revision: 2, commandId, replayed: false }));
    await runPersonalCommand(prisma, 'owner', 'SAVE', 'p', commandId, { expectedRevision: 1 }, mutation);
    mutation.mockRejectedValue(new Error('Course unavailable'));
    await expect(runPersonalCommand(prisma, 'owner', 'SAVE', 'p', commandId, { expectedRevision: 1 }, mutation)).resolves.toMatchObject({ revision: 2, replayed: true });
    expect(mutation).toHaveBeenCalledTimes(1);
    expect(tx.personalRoadmapCommand.create).toHaveBeenCalledTimes(1);
  });
  it('rejects reuse across payloads, operation or target without writes', async () => {
    const { prisma } = store();
    const mutation = vi.fn(async () => ({ planId: 'p', revision: 1, commandId, replayed: false }));
    await runPersonalCommand(prisma, 'owner', 'CREATE', null, commandId, { title: 'one' }, mutation);
    await expect(runPersonalCommand(prisma, 'owner', 'CREATE', null, commandId, { title: 'two' }, mutation)).rejects.toMatchObject({ code: 'COMMAND_MISMATCH', statusCode: 409 });
    expect(mutation).toHaveBeenCalledTimes(1);
  });
  it('does not persist a receipt on validation or CAS failure', async () => {
    const { prisma, tx } = store();
    await expect(runPersonalCommand(prisma, 'owner', 'SAVE', 'p', commandId, {}, async () => { throw new PersonalRoadmapError('REVISION_CONFLICT', 409, 'stale'); })).rejects.toMatchObject({ code: 'REVISION_CONFLICT' });
    expect(tx.personalRoadmapCommand.create).not.toHaveBeenCalled();
  });
  it.each(['40001', '40P01'])('maps Prisma raw-query SQLSTATE %s to the optimistic conflict contract', async (sqlState) => {
    const { prisma } = store();
    prisma.$transaction.mockRejectedValue(Object.assign(new Error('raw query failed'), { code: 'P2010', meta: { code: sqlState } }));
    await expect(runPersonalCommand(prisma, 'owner', 'SAVE', 'p', commandId, {}, async () => ({ planId: 'p', revision: 2, commandId, replayed: false })))
      .rejects.toMatchObject({ code: 'REVISION_CONFLICT', statusCode: 409 });
  });
});
