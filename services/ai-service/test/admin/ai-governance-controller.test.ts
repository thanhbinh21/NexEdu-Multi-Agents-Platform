import { afterEach, describe, expect, it, vi } from 'vitest';
import { consumeAdminReauthProof, serviceBodyHash } from '@lms/nestjs-common';
import { AdminActorClient } from '../../src/integrations/auth/admin-actor.client.js';
import { AdminAiGovernanceController } from '../../src/admin/admin-ai-governance.controller.js';
import { governanceDefaults } from '../../src/capabilities/ai-governance.service.js';
vi.mock('@lms/nestjs-common', async original => ({ ...await original<typeof import('@lms/nestjs-common')>(),
  consumeAdminReauthProof: vi.fn() }));

const request = { headers: { authorization: 'Bearer current-token', 'x-user-id': 'admin', 'x-trace-id': 'trace' } };
afterEach(() => { vi.restoreAllMocks(); vi.clearAllMocks(); });

describe('Admin AI feature governance authorization', () => {
  it('returns only the durable feature groups after verifying the current ENV Admin', async () => {
    const verifyAdmin = vi.spyOn(AdminActorClient.prototype, 'assertAdminActor').mockResolvedValue(undefined);
    const config = { revision: 4, config: governanceDefaults(), updatedAt: null };
    const controller = new AdminAiGovernanceController({ read: async () => config } as never, { assertAdminActor: verifyAdmin } as never);
    const response = { status: vi.fn() };
    const result = await controller.get(request, response) as any;
    expect(verifyAdmin).toHaveBeenCalledWith('current-token', 'admin', 'trace');
    expect(Object.keys(result.data.config.features)).toEqual([
      'learning-assistant', 'career-intelligence', 'creator-assistance', 'image-generation', 'transcription',
    ]);
    expect(result.data.config.models).toBeUndefined();
  });

  it('requires current ENV Admin and step-up for a feature change, without an AI capability grant', async () => {
    const verifyAdmin = vi.spyOn(AdminActorClient.prototype, 'assertAdminActor').mockResolvedValue(undefined);
    vi.mocked(consumeAdminReauthProof).mockResolvedValue({ valid: true, code: 200, message: 'OK' });
    const mutation = { expectedRevision: 4, idempotencyKey: 'pause-learning-ai', reason: 'Maintenance',
      features: { 'learning-assistant': { enabled: false } } };
    const update = vi.fn(async (_actor: string, _mutation: unknown, authorize: () => Promise<void>) => {
      await authorize();
      return { revision: 5, config: governanceDefaults(), receiptId: 'receipt', replayed: false };
    });
    const controller = new AdminAiGovernanceController({ update } as never, { assertAdminActor: verifyAdmin } as never);
    const response = { status: vi.fn() };
    const result = await controller.features(request, response, { mutation, reauthToken: 'step-up-token-value' }) as any;
    expect(result.success).toBe(true);
    expect(consumeAdminReauthProof).toHaveBeenCalledWith({ caller: 'ai-service', actorId: 'admin', traceId: 'trace',
      operation: 'ai.features.update', targetId: 'ai', payloadHash: serviceBodyHash(mutation), reauthToken: 'step-up-token-value' });
    expect(response.status).toHaveBeenCalledWith(200);
  });

  it('fails closed when Auth cannot verify the current Admin', async () => {
    vi.mocked(consumeAdminReauthProof).mockClear();
    vi.spyOn(AdminActorClient.prototype, 'assertAdminActor').mockRejectedValue({ statusCode: 503 });
    const update = vi.fn();
    const controller = new AdminAiGovernanceController({ update } as never, { assertAdminActor: vi.fn().mockRejectedValue({ statusCode: 503 }) } as never);
    const response = { status: vi.fn() };
    const result = await controller.features(request, response, {}) as any;
    expect(result.code).toBe(503);
    expect(update).not.toHaveBeenCalled();
    expect(consumeAdminReauthProof).not.toHaveBeenCalled();
  });
});
