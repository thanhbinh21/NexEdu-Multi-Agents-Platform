import { describe, expect, it, vi } from 'vitest';
import { InternalController } from '../../src/internal/internal.controller';

describe('Payment Admin reauthentication', () => {
  it('cannot consume an Auth-owned proof through the inter-service endpoint', async () => {
    const consumeReauthProof = vi.fn();
    const controller = new InternalController({} as never, { consumeReauthProof } as never);
    const proof = {
      actorId: 'admin-1', operation: 'USER_EXPORT', targetId: 'users', payloadHash: 'hash', reauthToken: 'proof-1',
    };

    await expect(controller.consumeAdminReauth(proof, 'trace-1')).rejects.toMatchObject({ status: 403 });
    expect(consumeReauthProof).not.toHaveBeenCalled();
  });

  it('passes the exact Payment action payload into the proof consumer', async () => {
    const consumeReauthProof = vi.fn().mockResolvedValue({ data: { valid: true } });
    const controller = new InternalController({} as never, { consumeReauthProof } as never);
    const proof = {
      actorId: 'admin-1', operation: 'PAYOUT_SETTLE', targetId: 'payout-1', payloadHash: 'hash', reauthToken: 'proof-1',
    };

    await expect(controller.consumeAdminReauth(proof, 'trace-1')).resolves.toEqual({ data: { valid: true } });
    expect(consumeReauthProof).toHaveBeenCalledWith(proof, 'trace-1');
  });
});
