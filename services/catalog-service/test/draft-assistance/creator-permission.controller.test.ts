import { beforeEach, describe, expect, it, vi } from 'vitest';
vi.mock('../../src/infrastructure/clients/auth-client.js', () => ({ checkCreatorMutationEligibility: vi.fn() }));
import { checkCreatorMutationEligibility } from '../../src/infrastructure/clients/auth-client.js';
import { DraftAssistanceController } from '../../src/modules/creator-assistance/draft-assistance/draft-assistance.controller.js';

function response() {
  const result: any = { statusCode: 0, body: null };
  result.status = (code: number) => { result.statusCode = code; return result; };
  result.json = (body: unknown) => { result.body = body; return result; };
  return result;
}

describe('Existing draft assistance Creator permission', () => {
  beforeEach(() => vi.clearAllMocks());
  it.each(['createProposal', 'applyProposal', 'rejectProposal'] as const)('%s denies revoked credentials before service side effects', async (method) => {
    vi.mocked(checkCreatorMutationEligibility).mockResolvedValue({ allowed: false, statusCode: 403, message: 'Credential revoked' });
    const service: any = { createProposal: vi.fn(), applyProposal: vi.fn(), rejectProposal: vi.fn() };
    const res = response();
    await new DraftAssistanceController(service)[method]({ headers: { 'x-user-id': 'creator-a', 'x-user-role': 'CREATOR' }, params: {}, body: {} } as any, res);
    expect(res.statusCode).toBe(403);
    expect(service[method]).not.toHaveBeenCalled();
  });
  it('keeps an unavailable permission dependency distinct from revocation', async () => {
    vi.mocked(checkCreatorMutationEligibility).mockResolvedValue({ allowed: false, statusCode: 503, message: 'Authorization unavailable' });
    const service: any = { applyProposal: vi.fn() };
    const res = response();
    await new DraftAssistanceController(service).applyProposal({ headers: { 'x-user-id': 'creator-a', 'x-user-role': 'CREATOR' }, params: {}, body: {} } as any, res);
    expect(res.statusCode).toBe(503);
    expect(service.applyProposal).not.toHaveBeenCalled();
  });
  it('preserves the existing draft preparation exception through the checked helper', async () => {
    vi.mocked(checkCreatorMutationEligibility).mockResolvedValue({ allowed: true });
    const service: any = { applyProposal: vi.fn().mockResolvedValue({ status: 'APPLIED' }) };
    const res = response();
    await new DraftAssistanceController(service).applyProposal({ headers: { 'x-user-id': 'creator-a', 'x-user-role': 'CREATOR', 'x-trace-id': 'trace' }, params: { proposalId: 'proposal-a' }, body: {} } as any, res);
    expect(res.statusCode).toBe(200);
    expect(checkCreatorMutationEligibility).toHaveBeenCalledWith('creator-a', 'CREATOR', 'trace');
    expect(service.applyProposal).toHaveBeenCalledTimes(1);
  });
});
