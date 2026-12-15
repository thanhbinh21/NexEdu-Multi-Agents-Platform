import { randomUUID, createHash } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { hashEvidence } from '@lms/nestjs-common';
import type { Request, Response } from 'express';
import { resolveDevelopmentTarget, verifyDevelopmentTarget } from '../../../../scripts/lib/development-targets.mjs';
import { PrismaService } from '../../src/prisma/prisma.service.js';
import { PayoutController } from '../../src/payout/payout.controller.js';

// Exercise bank reconciliation in the isolated transaction fixture, with no provider calls.
vi.mock('../../src/lib/payout-source.js', async original => ({
  ...await original<typeof import('../../src/lib/payout-source.js')>(),
  payoutMode: () => 'live',
}));

const proofBook = vi.hoisted(() => new Map<string, { actorId: string; targetId: string; payloadHash: string }>());
vi.mock('@lms/nestjs-common', async original => ({
  ...(await original<typeof import('@lms/nestjs-common')>()),
  verifyAdminCapability: async () => ({ allowed: true, code: 200 }),
  consumeAdminReauthProof: async (input: { reauthToken: string; operation: string; actorId: string; targetId: string; payloadHash: string }) => {
    const saved = proofBook.get(input.reauthToken);
    if (!saved || input.operation !== 'PAYOUT_SETTLE' || saved.actorId !== input.actorId || saved.targetId !== input.targetId || saved.payloadHash !== input.payloadHash) {
      return { valid: false, code: 403, message: 'Proof mismatch' };
    }
    proofBook.delete(input.reauthToken);
    return { valid: true, code: 200, proofId: randomUUID() };
  },
}));
vi.mock('../../src/lib/audit.js', () => ({ writeAuditLog: async () => undefined }));

describe.runIf(process.env.NODE_ENV === 'development')('payout reconciliation against the guarded Payment Development database', () => {
  const db = new PrismaService();
  const controller = new PayoutController(db);
  const approver = randomUUID();
  const initiator = randomUUID();
  const reviewer = randomUUID();
  const traceId = randomUUID();
  const createdPayoutIds: string[] = [];
  const createdEarningIds: string[] = [];

  beforeAll(async () => {
    const target = resolveDevelopmentTarget('payment');
    expect(process.env.NODE_ENV).toBe('development');
    if (process.env.DATABASE_URL !== target.connectionString) throw new Error('Use the guarded Payment Development database wrapper.');
    await verifyDevelopmentTarget(target);
    const [identity] = await db.$queryRaw<Array<{ database: string; schema: string }>>`SELECT current_database() AS database, current_schema() AS schema`;
    expect(identity).toEqual({ database: target.database, schema: target.schema });
    vi.stubEnv('PAYOUT_MANUAL_APPROVAL_ENABLED', 'true');
    // The fixture Auth boundary uses only in-process proofs. This key binds fixture destinations.
    vi.stubEnv('INTERNAL_SERVICE_SECRET', traceId);
  }, 30_000);
  afterAll(async () => {
    try {
      if (createdPayoutIds.length > 0) {
        await db.payoutAttempt.deleteMany({ where: { payoutId: { in: createdPayoutIds } } });
        await db.payoutAllocation.deleteMany({ where: { payoutId: { in: createdPayoutIds } } });
        await db.payout.deleteMany({ where: { id: { in: createdPayoutIds } } });
        await db.outboxEvent.deleteMany({ where: { traceId, eventKey: { in: createdPayoutIds } } });
      }
      if (createdEarningIds.length > 0) {
        await db.instructorEarning.deleteMany({ where: { id: { in: createdEarningIds } } });
        const where = { orderId: { in: createdEarningIds } };
        await db.paymentWebhookAudit.deleteMany({ where });
        await db.paymentProviderTransaction.deleteMany({ where });
        await db.orderEvent.deleteMany({ where });
        await db.order.deleteMany({ where: { id: { in: createdEarningIds }, traceId } });
      }
    } finally {
      vi.unstubAllEnvs();
      await db.$disconnect();
    }
  });

  type Operation = 'getPayoutTransferDetails' | 'reconcilePayoutTransfer' | 'startPayoutTransfer' | 'markPayoutTransferUncertain' | 'settlePayout' | 'updatePayout';
  async function call(operation: Operation, id: string, body: unknown = {}, actor = reviewer, key: string = randomUUID()) {
    const req = { body, headers: { 'x-user-id': actor, 'x-trace-id': traceId, 'idempotency-key': key } } as unknown as Request;
    let result: { code: number; data: any } | undefined;
    const res = { locals: { userId: actor }, status() { return this; }, json(value: typeof result) { result = value; } } as unknown as Response;
    await controller[operation](req, res, id);
    if (!result) throw new Error('Missing controller response');
    return result;
  }

  async function fixture(status: 'APPROVED' | 'PENDING' = 'APPROVED', eventMode: 'live' | 'test' = 'live') {
    const id = randomUUID(), attemptId = randomUUID(), instructorId = randomUUID(), earningId = randomUUID();
    createdPayoutIds.push(id);
    createdEarningIds.push(earningId);
    const destination = { bankName: 'Synthetic bank', accountHolder: 'Synthetic fixture', bankAccount: '000000000001', approvedBy: approver };
    const amount = 50_000;
    await db.$transaction(async tx => {
      const orderId = earningId;
      const providerTransactionId = 'FIXTURE-' + orderId;
      await tx.order.create({ data: {
        id: orderId, instructorId, userId: randomUUID(), amount, traceId, paymentCode: providerTransactionId,
        status: 'COMPLETED', paidAt: new Date(), providerTransactionId,
        providerTransactions: { create: { provider: 'sepay', providerTransactionId, amount } },
        webhookAudits: { create: { provider: 'sepay', providerTransactionId, signatureValid: true,
          outcome: 'COMPLETED', payload: { fixture: traceId } } },
      } });
      await tx.orderEvent.create({ data: {
        orderId, version: 1, eventType: 'PAYMENT_VERIFIED', occurredAt: new Date(),
        payload: { provider: 'sepay', providerTransactionId, amountVerified: true, webhookMode: eventMode },
        metadata: { source: 'sepay-webhook', fixture: traceId },
      } });
      await tx.instructorEarning.create({ data: { id: earningId, instructorId, orderId, grossAmount: amount, platformFee: 0, netAmount: amount, status: 'AVAILABLE' } });
      await tx.payout.create({ data: { id, instructorId, status, amount, bankAccountMasked: '********0001',
        destinationSnapshot: destination, attemptCount: status === 'APPROVED' ? 1 : 0, adminNote: 'Synthetic reconciliation DB regression',
        ...(status === 'APPROVED' ? { transferStartedBy: initiator, transferStartedAt: new Date() } : {}),
        allocations: { create: { earningId, amount, status: 'RESERVED' } },
        ...(status === 'APPROVED' ? { attempts: { create: { id: attemptId, attemptNumber: 1, status: 'UNKNOWN', actorId: initiator, amount,
          createdAt: new Date(Date.now() - 60_000), destinationSnapshot: destination } } } : {}),
      } });
    });
    console.info('Retained synthetic payout fixture', { id, attemptId, instructorId, earningId, traceId });
    if (status === 'PENDING') return { id, attemptId, destinationFingerprint: '', amount };
    const detail = await call('getPayoutTransferDetails', id);
    expect(detail.code).toBe(200);
    expect(JSON.stringify(detail.data)).not.toContain(destination.bankAccount);
    const { destinationFingerprint } = detail.data.attempts[0];
    expect(destinationFingerprint).toMatch(/^[a-f0-9]{64}$/);
    return { id, attemptId, destinationFingerprint, amount };
  }

  type Fixture = Awaited<ReturnType<typeof fixture>>;
  function command(f: Fixture, outcome: 'SENT' | 'NOT_SENT', ref?: string) {
    const instruction = 'DEV:' + randomUUID().toUpperCase();
    return {
      commandId: randomUUID(), attemptId: f.attemptId, outcome, reason: 'Synthetic independent evidence fixture',
      evidence: { reference: 'FIXTURE-' + instruction, instructionReference: instruction,
        documentSha256: createHash('sha256').update('synthetic evidence for ' + instruction).digest('hex'),
        observedAt: new Date().toISOString(), amountVnd: f.amount, destinationFingerprint: f.destinationFingerprint,
        reviewedBankEvidence: true, finalResult: outcome === 'SENT' ? 'DEBIT_CONFIRMED' : 'NOT_EXECUTED_NO_PENDING' },
      ...(ref ? { bankTransferReference: ref } : {}),
    };
  }
  function token(actorId: string, targetId: string, payload: unknown) {
    const value = randomUUID();
    proofBook.set(value, { actorId, targetId, payloadHash: hashEvidence(payload) });
    return value;
  }
  function submit(f: Fixture, c: ReturnType<typeof command>, actor = reviewer) {
    const reauthToken = token(actor, f.id, { purpose: 'PAYOUT_TRANSFER_RECONCILIATION', payoutId: f.id, ...c });
    return call('reconcilePayoutTransfer', f.id, { ...c, reauthToken }, actor);
  }
  async function settle(id: string, bankReference: string, key: string) {
    const { id: attemptId, destinationFingerprint, amountVnd } = (await call('getPayoutTransferDetails', id)).data.attempts[0];
    return call('settlePayout', id, { manualTransferConfirmed: true, attemptId, debitConfirmed: true, bankReference,
      reauthToken: token(reviewer, id, { payoutId: id, attemptId, settlementReference: bankReference, amountVnd, destinationFingerprint, debitConfirmed: true }) }, reviewer, key);
  }

  it('approves only source-matched requests and creates one transfer attempt in the same transition', async () => {
    const rejectedSource = await fixture('PENDING', 'test');
    expect((await call('updatePayout', rejectedSource.id, { status: 'APPROVED' }, approver)).code).toBe(409);
    expect(await db.payout.findUniqueOrThrow({ where: { id: rejectedSource.id } })).toMatchObject({ status: 'PENDING', attemptCount: 0 });
    expect(await db.payoutAttempt.count({ where: { payoutId: rejectedSource.id } })).toBe(0);

    const eligible = await fixture('PENDING');
    expect((await call('updatePayout', eligible.id, { status: 'APPROVED' }, approver)).code).toBe(200);
    expect(await db.payout.findUniqueOrThrow({ where: { id: eligible.id } })).toMatchObject({ status: 'APPROVED', attemptCount: 1, transferStartedBy: approver });
    expect(await db.payoutAttempt.findMany({ where: { payoutId: eligible.id }, select: { attemptNumber: true, actorId: true, status: true } }))
      .toEqual([{ attemptNumber: 1, actorId: approver, status: 'IN_PROGRESS' }]);
    expect((await call('updatePayout', eligible.id, { status: 'APPROVED' }, reviewer)).code).toBe(409);
    expect(await db.payoutAttempt.count({ where: { payoutId: eligible.id } })).toBe(1);
  }, 120_000);

  it('resolves the original attempts, excludes a shared bank reference and retains each receipt and allocation exactly once', async () => {
    const left = await fixture(), right = await fixture();
    const bankRef = 'DEV-' + randomUUID();
    const contenders = [left, right].map(f => ({ f, c: command(f, 'SENT', bankRef) }));
    const results = await Promise.all(contenders.map(({ f, c }) => submit(f, c)));
    expect(results.map(r => r.code).sort()).toEqual([200, 409]);
    const winnerIndex = results.findIndex(r => r.code === 200);
    const { f: sent, c: sentCommand } = contenders[winnerIndex];
    const held = contenders[1 - winnerIndex].f;
    expect(await db.payoutAttempt.findUniqueOrThrow({ where: { id: held.attemptId } })).toMatchObject({ status: 'UNKNOWN', reconciliationCommandId: null });
    expect(await db.payoutAllocation.count({ where: { payoutId: sent.id, status: 'RESERVED' } })).toBe(1);
    expect((await call('startPayoutTransfer', sent.id)).code).toBe(409);
    expect((await call('updatePayout', sent.id, { status: 'REJECTED', adminNote: 'Synthetic rejection must be fenced' })).code).toBe(409);
    expect((await settle(sent.id, 'MISMATCH', randomUUID())).code).toBe(409);
    const settleKey = randomUUID();
    expect((await Promise.all([settle(sent.id, bankRef, settleKey), settle(sent.id, bankRef, settleKey)])).map(r => r.code)).toEqual([200, 200]);
    expect((await settle(sent.id, 'MISMATCH', settleKey)).code).toBe(409);
    expect(await db.payoutAttempt.findUniqueOrThrow({ where: { id: sent.attemptId } })).toMatchObject({ status: 'SETTLED', actorId: initiator, providerReference: bankRef });
    expect(await db.payoutAllocation.count({ where: { payoutId: sent.id, status: 'SETTLED' } })).toBe(1);
    expect(await db.outboxEvent.count({ where: { traceId, eventKey: sent.id } })).toBe(1);
    expect((await call('reconcilePayoutTransfer', sent.id, sentCommand)).data).toMatchObject({ status: 'VERIFIED_SENT', duplicate: true });
    expect((await call('reconcilePayoutTransfer', sent.id, { ...sentCommand, reason: 'Changed evidence' })).code).toBe(409);
    expect((await call('reconcilePayoutTransfer', sent.id, sentCommand, approver)).code).toBe(409);

    const notSent = command(held, 'NOT_SENT');
    const duplicates = await Promise.all([submit(held, notSent), submit(held, notSent)]);
    expect(duplicates.map(r => r.data.duplicate).sort()).toEqual([false, true]);
    expect(await db.payoutAllocation.count({ where: { payoutId: held.id, status: 'RESERVED' } })).toBe(1);
    expect(await db.payoutAttempt.findUniqueOrThrow({ where: { id: held.attemptId } })).toMatchObject({ status: 'FAILED', actorId: initiator });
    const starts = await Promise.all([call('startPayoutTransfer', held.id, {}, initiator), call('startPayoutTransfer', held.id, {}, initiator)]);
    expect(starts.map(r => r.code).sort()).toEqual([201, 409]);
    expect(await db.payoutAttempt.count({ where: { payoutId: held.id } })).toBe(2);
    expect((await settle(held.id, 'DEV-' + randomUUID(), randomUUID())).code).toBe(200);
  }, 120_000);
});
