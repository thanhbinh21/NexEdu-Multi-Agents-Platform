import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const sepayConfig = vi.hoisted(() => ({ loadSePayConfig: vi.fn() }));
vi.mock('../../src/lib/sepay.js', async (importOriginal) => ({
  ...await importOriginal<typeof import('../../src/lib/sepay.js')>(),
  ...sepayConfig,
}));

const { classifyOrderSources, payoutMode, payoutSource } = await import('../../src/lib/payout-source.js');

function event(orderId: string, eventType: string, payload: Record<string, unknown>, metadata: Record<string, unknown> | null = null, version = 1) {
  return { orderId, eventType, payload, metadata, version };
}

function setup(events: unknown[] = [], receipts: unknown[] = [], audits: unknown[] = [], allocations: unknown[] = []) {
  const tx = {
    orderEvent: { findMany: vi.fn().mockResolvedValue(events) },
    paymentProviderTransaction: { findMany: vi.fn().mockResolvedValue(receipts) },
    paymentWebhookAudit: { findMany: vi.fn().mockResolvedValue(audits) },
    payoutAllocation: { findMany: vi.fn().mockResolvedValue(allocations) },
  };
  return tx;
}

describe('payout source provenance', () => {
  beforeEach(() => vi.clearAllMocks());
  afterEach(() => vi.unstubAllEnvs());

  it('uses the webhook mode only when verified event, receipt, and signed audit match', async () => {
    const tx = setup(
      [event('order-live', 'PAYMENT_VERIFIED', { provider: 'sepay', providerTransactionId: 'tx-live', amountVerified: true, webhookMode: 'live' }, { source: 'sepay-webhook' })],
      [{ orderId: 'order-live', provider: 'sepay', providerTransactionId: 'tx-live' }],
      [{ orderId: 'order-live', provider: 'sepay', providerTransactionId: 'tx-live', signatureValid: true, outcome: 'COMPLETED' }],
    );

    await expect(classifyOrderSources(tx as never, ['order-live'])).resolves.toEqual(new Map([['order-live', 'live']]));
    expect(tx.paymentWebhookAudit.findMany).toHaveBeenCalledWith(expect.objectContaining({
      where: expect.objectContaining({ signatureValid: true, outcome: 'COMPLETED' }),
    }));
  });

  it('returns unknown when a signed receipt or its exact verified event is missing', async () => {
    const tx = setup(
      [event('order-test', 'PAYMENT_VERIFIED', { provider: 'sepay', providerTransactionId: 'tx-test', amountVerified: true, webhookMode: 'test' }, { source: 'sepay-webhook' })],
      [{ orderId: 'order-test', provider: 'sepay', providerTransactionId: 'tx-test' }],
      [{ orderId: 'order-test', provider: 'sepay', providerTransactionId: 'other-tx', signatureValid: true, outcome: 'COMPLETED' }],
    );

    await expect(classifyOrderSources(tx as never, ['order-test'])).resolves.toEqual(new Map([['order-test', null]]));
  });

  it('classifies only explicitly annotated finance demo rows as test without a provider receipt', async () => {
    const identity = { source: 'admin-finance-demo-expansion', provenance: 'DEVELOPMENT', demo: true };
    const tx = setup([
      event('arbitrary-order-id', 'ORDER_CREATED', {}, identity, 1),
      event('arbitrary-order-id', 'ORDER_COMPLETED', {}, identity, 2),
      event('arbitrary-order-id', 'PAYOUT_SOURCE_VERIFIED', {
        webhookMode: 'test', source: identity.source, provenance: identity.provenance, demo: identity.demo,
      }, null, 3),
    ]);

    await expect(classifyOrderSources(tx as never, ['arbitrary-order-id']))
      .resolves.toEqual(new Map([['arbitrary-order-id', 'test']]));
  });

  it('rejects a seed annotation when the original seed identity does not match', async () => {
    const tx = setup([
      event('arbitrary-order-id', 'ORDER_CREATED', {}, { source: 'other-seed', provenance: 'DEVELOPMENT', demo: true }, 1),
      event('arbitrary-order-id', 'ORDER_COMPLETED', {}, { source: 'other-seed', provenance: 'DEVELOPMENT', demo: true }, 2),
      event('arbitrary-order-id', 'PAYOUT_SOURCE_VERIFIED', {
        webhookMode: 'test', source: 'admin-finance-demo-expansion', provenance: 'DEVELOPMENT', demo: true,
      }, null, 3),
    ]);

    await expect(classifyOrderSources(tx as never, ['arbitrary-order-id']))
      .resolves.toEqual(new Map([['arbitrary-order-id', null]]));
  });

  it('returns no payout source when reserved allocations mix origins', async () => {
    const tx = setup(
      [
        event('order-test', 'PAYMENT_VERIFIED', { provider: 'sepay', providerTransactionId: 'tx-test', amountVerified: true, webhookMode: 'test' }, { source: 'sepay-webhook' }),
        event('order-live', 'PAYMENT_VERIFIED', { provider: 'sepay', providerTransactionId: 'tx-live', amountVerified: true, webhookMode: 'live' }, { source: 'sepay-webhook' }),
      ],
      [
        { orderId: 'order-test', provider: 'sepay', providerTransactionId: 'tx-test' },
        { orderId: 'order-live', provider: 'sepay', providerTransactionId: 'tx-live' },
      ],
      [
        { orderId: 'order-test', provider: 'sepay', providerTransactionId: 'tx-test', signatureValid: true, outcome: 'COMPLETED' },
        { orderId: 'order-live', provider: 'sepay', providerTransactionId: 'tx-live', signatureValid: true, outcome: 'COMPLETED' },
      ],
      [{ earning: { orderId: 'order-test' } }, { earning: { orderId: 'order-live' } }],
    );

    await expect(payoutSource(tx as never, 'payout-mixed')).resolves.toBeNull();
    expect(tx.payoutAllocation.findMany).toHaveBeenCalledWith(expect.objectContaining({ where: { payoutId: 'payout-mixed', status: 'RESERVED' } }));
  });

  it('accepts an explicitly configured and validated runtime mode', () => {
    vi.stubEnv('SEPAY_WEBHOOK_MODE', 'test');
    sepayConfig.loadSePayConfig.mockReturnValue({ webhookMode: 'test' });
    expect(payoutMode()).toBe('test');
    expect(sepayConfig.loadSePayConfig).toHaveBeenCalledOnce();
  });

  it('classifies a legacy sandbox receipt only from an exact matching source annotation', async () => {
    const tx = setup(
      [
        event('legacy-provider-order', 'PAYMENT_VERIFIED', { provider: 'sepay', providerTransactionId: 'sandbox-tx', amountVerified: true }, { source: 'sepay-webhook' }, 2),
        event('legacy-provider-order', 'ORDER_COMPLETED', {}, { source: 'sepay-webhook' }, 3),
        event('legacy-provider-order', 'PAYOUT_SOURCE_VERIFIED', {
          webhookMode: 'test', source: 'sepay-sandbox-api', providerTransactionId: 'sandbox-tx',
        }, null, 4),
      ],
      [{ orderId: 'legacy-provider-order', provider: 'sepay', providerTransactionId: 'sandbox-tx' }],
      [{ orderId: 'legacy-provider-order', provider: 'sepay', providerTransactionId: 'sandbox-tx', signatureValid: true, outcome: 'COMPLETED' }],
    );

    await expect(classifyOrderSources(tx as never, ['legacy-provider-order']))
      .resolves.toEqual(new Map([['legacy-provider-order', 'test']]));
  });

  it('rejects a conflicting legacy provider mode annotation', async () => {
    const tx = setup(
      [
        event('legacy-provider-order', 'PAYMENT_VERIFIED', { provider: 'sepay', providerTransactionId: 'sandbox-tx', amountVerified: true }, { source: 'sepay-webhook' }, 2),
        event('legacy-provider-order', 'ORDER_COMPLETED', {}, { source: 'sepay-webhook' }, 3),
        event('legacy-provider-order', 'PAYOUT_SOURCE_VERIFIED', {
          webhookMode: 'live', source: 'sepay-sandbox-api', providerTransactionId: 'sandbox-tx',
        }, null, 4),
      ],
      [{ orderId: 'legacy-provider-order', provider: 'sepay', providerTransactionId: 'sandbox-tx' }],
      [{ orderId: 'legacy-provider-order', provider: 'sepay', providerTransactionId: 'sandbox-tx', signatureValid: true, outcome: 'COMPLETED' }],
    );

    await expect(classifyOrderSources(tx as never, ['legacy-provider-order']))
      .resolves.toEqual(new Map([['legacy-provider-order', null]]));
  });

  it('fails closed when the SePay runtime mode is absent or invalid', () => {
    vi.stubEnv('SEPAY_WEBHOOK_MODE', '');
    sepayConfig.loadSePayConfig.mockImplementation(() => { throw new Error('bad config'); });
    expect(payoutMode()).toBeNull();
    expect(sepayConfig.loadSePayConfig).not.toHaveBeenCalled();
  });
});
